const express = require("express"),
  { z } = require("zod");
const {
  User,
  Movie,
  Show,
  Theatre,
  Hold,
  Booking,
  Review,
  check,
  audit,
} = require("./db");
const catalog = require("./catalog"),
  orders = require("./orders"),
  community = require("./community"),
  auth = require("./auth");
const { protect, admin, limit } = auth;
const app = express(),
  r = express.Router();
const origin = process.env.CLIENT_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:5173";
if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use(
  require("helmet")({
    contentSecurityPolicy: {
      directives: { "img-src": ["'self'", "data:", "https:"] },
    },
  }),
  require("cors")({ origin, credentials: true }),
  express.json({ limit: "24kb" }),
  require("cookie-parser")(),
);
if (process.env.NODE_ENV === "development")
  app.use(require("morgan")(":method :status :response-time ms"));
app.use("/api/v1", r);
r.use((req, res, next) => {
  if (!["GET", "HEAD"].includes(req.method))
    check(
      (!req.get("origin") ||
        req.get("origin") === origin ||
        (process.env.NODE_ENV === "development" &&
          req.get("origin") ===
            "http://localhost:" + (process.env.PORT || 4100))) &&
        req.get("X-Cineora") === "1",
      403,
      "Invalid origin or request header",
    );
  res.set("Cache-Control", "no-store");
  next();
});
const send =
  (fn, status = 200) =>
  async (req, res) => {
    const data = await fn(req, res);
    check(data != null, 404, "Record not found");
    if (req.method !== "GET" && !req.path.startsWith("/auth")) catalog.clear();
    res.status(status).json({ success: true, data });
  };
auth.routes(r, send);
r.get(
  "/health",
  send(() => ({ ready: require("mongoose").connection.readyState === 1 })),
);
r.get(
  "/movies",
  send((req) => catalog.cached(req, 60, () => catalog.movies(req))),
);
r.get(
  "/movies/:id",
  send((req) =>
    catalog.cached(req, 120, () =>
      Movie.findOne({ _id: req.params.id, status: { $ne: "Archived" } }),
    ),
  ),
);
r.get(
  "/theatres",
  send((req) =>
    catalog.cached(req, 120, () =>
      Theatre.find({
        active: true,
        ...(req.query.city ? { city: catalog.text.parse(req.query.city) } : {}),
      }),
    ),
  ),
);
r.get("/shows", send(catalog.shows));
r.get(
  "/shows/:id/seats",
  send(async (req) => {
    const s = await catalog.populate(Show.findById(req.params.id));
    return s && catalog.publicShow(s, true);
  }),
);
r.get(
  "/movies/:id/reviews",
  send((req) =>
    Review.find({ movie: req.params.id })
      .populate("user", "name")
      .sort({ createdAt: -1 })
      .skip((catalog.page.parse(req.query.page) - 1) * 5)
      .limit(5),
  ),
);
r.use(protect);
r.get(
  "/wishlist",
  send((req) =>
    Movie.find({
      _id: { $in: req.user.wishlist },
      status: { $ne: "Archived" },
    }),
  ),
);
r.put(
  "/wishlist/:id",
  send(async (req) => {
    check(await Movie.exists({ _id: req.params.id }), 404);
    return User.findByIdAndUpdate(
      req.user.id,
      {
        [z.boolean().parse(req.body.add) ? "$addToSet" : "$pull"]: {
          wishlist: req.params.id,
        },
      },
      { returnDocument: "after" },
    );
  }),
);
r.route("/movies/:id/reviews")
  .put(send(community.review))
  .delete(send(community.review));
r.post("/holds", limit(10, 1, true), send(orders.reserve, 201));
r.get(
  "/holds/:id",
  send(async (req) => {
    const h = await Hold.findOne({ _id: req.params.id, user: req.user.id });
    orders.active(h);
    return { ...h.toObject(), now: Date.now() };
  }),
);
r.post("/bookings/confirm", limit(5, 1, true), send(orders.pay));
r.get(
  "/bookings/me",
  send((req) => Booking.find({ user: req.user.id }).sort({ createdAt: -1 })),
);
r.get(
  "/bookings/:id",
  send((req) => Booking.findOne({ _id: req.params.id, user: req.user.id })),
);
r.patch("/bookings/:id/cancel", send(orders.cancel));
r.use("/admin", admin);
r.get("/admin/stats", send(community.stats));
r.post(
  "/admin/verify",
  send(async (req) => {
    const b = await Booking.findOne({
      ticket: z.string().uuid().parse(req.body.ticket),
    });
    check(b, 404, "Unknown ticket");
    await audit(req.user.id, "verify booking", b.id, { status: b.status });
    return {
      status: b.status,
      start: b.start,
      seats: b.seats,
      details: b.details,
    };
  }),
);
r.patch("/admin/users/:id", send(community.suspend));
r.get("/admin/:kind", send(community.manage));
r.post("/admin/:kind", send(catalog.save, 201));
r.patch("/admin/:kind/:id", send(catalog.save));
r.use((req, res) =>
  res.status(404).json({ success: false, message: "Unknown endpoint" }),
);
const dist = require("path").resolve("client/dist");
app.use(express.static(dist));
app.get("/{*path}", (req, res) => res.sendFile(dist + "/index.html"));
app.use((err, req, res, next) => {
  const status =
    err instanceof z.ZodError
      ? 422
      : err.name === "CastError"
        ? 400
        : err.code === 11000
          ? 409
          : err.status || 500;
  if (status >= 500) console.error(err.name, err.code);
  res.status(status).json({
    success: false,
    message:
      status >= 500
        ? "Service error"
        : err.code === 11000
          ? "Record already exists"
          : err.issues?.[0]?.message ||
            (err.name === "CastError" ? "Invalid identifier" : err.message),
    code: "HTTP_" + status,
  });
});
module.exports = app;
