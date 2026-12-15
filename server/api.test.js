process.env.JWT_ACCESS_SECRET = require("crypto").randomUUID();
const {
    connect,
    User,
    Show,
    Hold,
    Booking,
    Session,
    Payment,
  } = require("./db"),
  request = require("supertest")(require("./app"));
jest.setTimeout(120000);
let close, a, b, admin, movie, theatre, screen, show;
const call = (method, path, body, token) =>
  request[method]("/api/v1/" + path)
    .set("X-Cineora", "1")
    .set("Authorization", "Bearer " + token)
    .send(body);
const post = (path, body, t) => call("post", path, body, t);
const get = (path, t) => call("get", path, undefined, t);
const input = (i) => ({
  name: "Test User",
  email: i + "@example.test",
  password: "password1",
  confirm: "password1",
  role: "admin",
});
const film = {
  title: "Test Film",
  genres: ["Drama"],
  formats: ["2D"],
  languages: ["Hindi"],
  cast: ["ABC"],
  director: "Director",
  poster: "/images/0.svg",
  backdrop: "/images/w0.svg",
  release: new Date(),
  minutes: 120,
  certificate: "U",
  status: "Now Showing",
  synopsis: "A film about two friends.",
};
const schedule = () => ({
  movie,
  screen,
  start: new Date(Date.now() + 86400000),
  format: "2D",
  language: "Hindi",
});
beforeAll(async () => {
  close = await connect(true);
});
afterAll(async () => {
  await close?.();
});
test("registration normalizes email, ignores role and rejects duplicates", async () => {
  const r = await post("auth/register", input("AA")).expect(201);
  expect(r.body.data.user.role).toBe("customer");
  a = r.body.data.token;
  await post("auth/register", input("aa")).expect(409);
  b = (await post("auth/register", input("bb")).expect(201)).body.data.token;
  admin = (await post("auth/register", input("cc")).expect(201)).body.data
    .token;
  await User.updateOne({ email: "cc@example.test" }, { role: "admin" });
});
test("login, rotation rejects replay, logout revokes issued access", async () => {
  await post("auth/login", { ...input("aa"), password: "incorrect" }).expect(
    401,
  );
  const r = await post("auth/login", input("aa")).expect(200);
  const refresh = () =>
    post("auth/refresh", {}).set(
      "Cookie",
      r.headers["set-cookie"][0].split(";")[0],
    );
  const t = (await refresh().expect(200)).body.data.token;
  await refresh().expect(401);
  await post("auth/logout", {}, t).expect(200);
  await get("auth/me", t).expect(401);
});
test("expired access, session expiry and remote revocation", async () => {
  const login = async () =>
    (await post("auth/login", input("bb"))).body.data.token;
  const jwt = require("jsonwebtoken"),
    token = await login(),
    sid = jwt.decode(token).sid;
  await get(
    "auth/me",
    jwt.sign({ sid }, process.env.JWT_ACCESS_SECRET, { expiresIn: -1 }),
  ).expect(401);
  await call("delete", "auth/sessions/" + sid, {}, b).expect(200);
  await get("auth/me", token).expect(401);
  const next = await login();
  await Session.updateOne(
    { _id: jwt.decode(next).sid },
    { expires: new Date(0) },
  );
  await get("auth/me", next).expect(401);
});
test("admin permission, validation, cache invalidation and filtering", async () => {
  await post("admin/movies", film, a).expect(403);
  await post("admin/movies", { ...film, minutes: -1 }, admin).expect(422);
  const list = () => get("movies?languages=Hindi");
  expect((await list()).body.data.total).toBe(0);
  movie = (await post("admin/movies", film, admin).expect(201)).body.data;
  expect((await list()).body.data.total).toBe(1);
  expect((await get("movies?search=Z")).body.data.total).toBe(0);
});
test("create theatre and screen, serialize concurrent schedules", async () => {
  theatre = (
    await post(
      "admin/theatres",
      {
        name: "Test",
        city: "Mumbai",
        address: "Road",
        amenities: ["Food"],
        active: true,
      },
      admin,
    ).expect(201)
  ).body.data;
  screen = (
    await post(
      "admin/screens",
      {
        theatre,
        name: "Room",
        rows: 4,
        columns: 8,
        aisle: 4,
        prices: [100, 200, 300, 400],
        active: true,
      },
      admin,
    ).expect(201)
  ).body.data;
  const results = await Promise.all(
    [1, 2].map(() => post("admin/shows", schedule(), admin)),
  );
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  show = results.find((r) => r.status === 201).body.data;
  expect((await get("shows/" + show + "/seats")).body.data.available).toBe(32);
});
const lock = (seats, t) => post("holds", { show, seats }, t);
const pay = (hold, t, outcome = "success") =>
  post("bookings/confirm", { hold, outcome }, t);
test.each([
  ["A1", "A2", "A1"],
  ["B1", "B2", "B3"],
])("atomic race %s %s %s", async (x, y, z) => {
  const results = await Promise.all([lock([x, y], a), lock([y, z], b)]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  const s = await Show.findById(show);
  const held = [...new Set([x, y, z])].filter((k) => s.seats[k].hold);
  expect(held.length).toBe(2);
  expect(new Set(held.map((k) => s.seats[k].hold)).size).toBe(1);
  expect(await Hold.countDocuments({ seats: y, status: "active" })).toBe(1);
});
test("expired seat reusable immediately and stale confirmation rejected", async () => {
  const h = (await lock(["C1"], a)).body.data;
  await Show.updateOne({ _id: show }, { "seats.C1.expires": new Date(0) });
  await Hold.updateOne({ _id: h._id }, { expires: new Date(0) });
  const replacement = (await lock(["C1"], b).expect(201)).body.data;
  await pay(h._id, a).expect(410);
  await require("./orders").cleanup();
  expect((await Show.findById(show)).seats.C1.hold).toBe(replacement._id);
  expect((await Hold.findById(h._id)).status).toBe("expired");
  await lock(["C1"], a).expect(409);
});
test("failed payment frees inventory", async () => {
  const h = (await lock(["C2"], b)).body.data;
  await pay(h._id, b, "failed").expect(200);
  expect((await Hold.findById(h._id)).status).toBe("released");
  const seat = (await Show.findById(show)).seats.C2;
  expect(seat.hold).toBeUndefined();
  expect(seat.expires).toBeUndefined();
  await lock(["C2"], a).expect(201);
});
test("a conflict and a failed multi-seat payment preserve unrelated seats", async () => {
  const held = (await lock(["D5", "D6"], admin).expect(201)).body.data;
  const before = (await Show.findById(show)).seats;
  await lock(["D7", "D6"], b).expect(409);
  const afterConflict = (await Show.findById(show)).seats;
  expect(afterConflict.D7).toEqual(before.D7);
  expect(afterConflict.D6.hold).toBe(held._id);
  expect(await Hold.exists({ show, seats: "D7" })).toBeNull();
  await pay(held._id, admin, "failed").expect(200);
  const after = (await Show.findById(show)).seats;
  for (const key of ["D5", "D6"]) {
    expect(after[key].hold).toBeUndefined();
    expect(after[key].expires).toBeUndefined();
    expect(after[key].booking).toBeUndefined();
  }
  expect(after.D7).toEqual(before.D7);
  expect(await Booking.exists({ hold: held._id })).toBeNull();
});
test("payment ownership, concurrent idempotency, ticket privacy and single refund", async () => {
  const h = (await lock(["D1"], a)).body.data;
  await pay(h._id, b).expect(404);
  const [r, s] = await Promise.all([pay(h._id, a), pay(h._id, a)]);
  expect(r.status).toBe(200);
  expect(s.status).toBe(200);
  const id = r.body.data._id;
  expect(s.body.data._id).toBe(id);
  expect(await Booking.countDocuments()).toBe(1);
  await get("bookings/" + id, b).expect(404);
  const cancel = () => call("patch", "bookings/" + id + "/cancel", {}, a);
  await cancel().expect(200);
  await cancel().expect(409);
  await lock(["D1"], b).expect(201);
});
test.each(["timeout", "cancelled"])(
  "payment %s releases its own seat",
  async (outcome) => {
    const key = outcome === "timeout" ? "C3" : "C4";
    const h = (await lock([key], admin).expect(201)).body.data;
    await pay(h._id, admin, outcome).expect(200);
    expect((await Show.findById(show)).seats[key].hold).toBeUndefined();
    expect(await Booking.exists({ hold: h._id })).toBeNull();
    expect((await Payment.findOne({ hold: h._id })).outcome).toBe(outcome);
  },
);
test("payment insert failure rolls back all writes and permits retry", async () => {
  const h = (await lock(["D3"], admin).expect(201)).body.data;
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  const write = jest
    .spyOn(Payment, "create")
    .mockRejectedValueOnce(new Error("fixture failure"));
  try {
    await pay(h._id, admin).expect(500);
  } finally {
    log.mockRestore();
    write.mockRestore();
  }
  expect((await Show.findById(show)).seats.D3.hold).toBe(h._id);
  expect(await Booking.exists({ hold: h._id })).toBeNull();
  expect((await Hold.findById(h._id)).status).toBe("active");
  await pay(h._id, admin).expect(200);
});
test("ineligible review and payment rate limit", async () => {
  await call(
    "put",
    "movies/" + movie + "/reviews",
    { stars: 5, text: "Good" },
    a,
  ).expect(403);
  for (let i = 0; i < 3; i++) await pay(movie, a);
  await pay(movie, a).expect(429);
  await get("admin/stats", admin).expect(200);
});
test("daily report counts cancellations but excludes refunds across IST midnight", async () => {
  const paid = await Booking.findOne({ status: "confirmed" });
  const refunded = await Booking.findOne({ status: "cancelled" });
  expect(paid).toBeTruthy();
  expect(refunded).toBeTruthy();
  const date = new Date("2025-01-01T18:30:00Z");
  const move = (booking, createdAt) =>
    Booking.collection.updateOne({ _id: booking._id }, { $set: { createdAt } });
  try {
    await move(paid, date);
    await move(refunded, new Date(+date - 1));
    const report = (await get("admin/stats", admin).expect(200)).body.data;
    expect(report.daily).toEqual([
      { _id: "2025-01-01", bookings: 1, revenue: 0 },
      { _id: "2025-01-02", bookings: 1, revenue: paid.total / 100 },
    ]);
    expect(report.metrics["simulated ₹"]).toBe(paid.total / 100);
  } finally {
    await move(paid, paid.createdAt);
    await move(refunded, refunded.createdAt);
  }
});
test("suspension invalidates every existing customer session", async () => {
  const id = (await get("auth/me", b)).body.data._id;
  const update = (suspended) =>
    call("patch", "admin/users/" + id, { suspended }, admin);
  await update(true).expect(200);
  await get("auth/me", b).expect(401);
  await update(false).expect(200);
  await get("auth/me", b).expect(401);
  await post("auth/login", input("bb")).expect(200);
});
test("new password invalidates all sessions", async () => {
  const token = (await post("auth/login", input("aa"))).body.data.token;
  await post(
    "auth/password",
    { current: "password1", password: "updated password" },
    a,
  ).expect(200);
  await get("auth/me", a).expect(401);
  await get("auth/me", token).expect(401);
  await post("auth/login", {
    ...input("aa"),
    password: "updated password",
  }).expect(200);
});
