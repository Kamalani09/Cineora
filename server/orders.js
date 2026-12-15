const { z } = require("zod");
const { randomUUID } = require("crypto");
const {
  Show,
  Hold,
  Booking,
  Payment,
  Movie,
  transaction,
  check,
  audit,
} = require("./db");
const { id, populate } = require("./catalog");
const conflict = (ok) =>
  check(ok, 409, "Selected seats are no longer available");
async function reserve(req) {
  const { show, seats } = z
    .object({
      show: id,
      seats: z
        .array(z.string().regex(/^[A-Z][1-9]\d?$/))
        .min(1)
        .max(6),
    })
    .parse(req.body);
  check(new Set(seats).size === seats.length);
  return transaction(async () => {
    const s = await populate(Show.findById(show));
    check(
      s &&
        s.movie.status === "Now Showing" &&
        s.theatre.active &&
        !s.cancelled &&
        s.start > Date.now(),
      409,
      "Show closed",
    );
    check(seats.every((k) => s.seats[k]));
    const subtotal = seats.reduce((n, k) => n + s.seats[k].price, 0),
      fee = seats.length * 2000;
    const expires = new Date(
      Math.min(
        +s.start,
        Date.now() +
          1000 * Number(process.env.SEAT_HOLD_DURATION_SECONDS || 300),
      ),
    );
    const hold = new Hold({
      user: req.user.id,
      show,
      movie: s.movie.id,
      seats,
      subtotal,
      fee,
      total: subtotal + fee,
      start: s.start,
      end: s.end,
      expires,
      status: "active",
      details: {
        title: s.movie.title,
        poster: s.movie.poster,
        theatre: s.theatre.name,
        city: s.theatre.city,
        screen: s.screen.name,
        format: s.format,
        language: s.language,
        tiers: seats.map((k) => s.seats[k].tier),
      },
    });
    const where = {
        _id: show,
        start: { $gt: new Date() },
        cancelled: { $ne: true },
        $and: [],
      },
      set = {};
    for (const k of seats) {
      const p = "seats." + k;
      where.$and.push({
        [p]: { $exists: true },
        [p + ".booking"]: { $exists: false },
        $or: [
          { [p + ".hold"]: { $exists: false } },
          { [p + ".expires"]: { $lte: new Date() } },
        ],
      });
      set[p + ".hold"] = hold.id;
      set[p + ".expires"] = expires;
    }
    conflict((await Show.updateOne(where, { $set: set })).matchedCount);
    return hold.save();
  });
}
async function changeSeats(order, field, owner, booking) {
  const where = { _id: order.show },
    unset = {},
    set = {};
  for (const k of order.seats) {
    const p = "seats." + k + ".";
    where[p + field] = owner;
    unset[p + field] = 1;
    if (field === "hold") unset[p + "expires"] = 1;
    if (booking) {
      where[p + "expires"] = { $gt: new Date() };
      set[p + "booking"] = booking;
    }
  }
  conflict(
    (
      await Show.updateOne(where, {
        $unset: unset,
        ...(booking ? { $set: set } : {}),
      })
    ).matchedCount,
  );
}
const active = (h) =>
  check(
    h?.status === "active" && h.expires > Date.now(),
    410,
    "Reservation expired or released",
  );
async function pay(req) {
  const { hold, outcome } = z
    .object({
      hold: id,
      outcome: z.enum(["success", "failed", "cancelled", "timeout"]),
    })
    .parse(req.body);
  const user = req.user.id;
  return transaction(async () => {
    const h = await Hold.findOne({ _id: hold, user });
    check(h, 404, "Reservation not found");
    if (h.status === "confirmed") return Booking.findOne({ hold, user });
    active(h);
    let booking;
    if (outcome === "success") {
      const { show, movie, seats, details, total, subtotal, fee, start, end } =
        h;
      booking = new Booking({
        user,
        hold,
        show,
        movie,
        seats,
        details,
        total,
        subtotal,
        fee,
        start,
        end,
        status: "confirmed",
        ticket: randomUUID(),
      });
      await booking.save();
      await Movie.updateOne({ _id: movie }, { $inc: { sold: seats.length } });
    }
    await changeSeats(h, "hold", hold, booking?.id);
    h.status = booking ? "confirmed" : "released";
    await h.save();
    await Payment.create({ user, hold, outcome, amount: h.total });
    return booking || { outcome, show: h.show };
  });
}
async function cancel(req) {
  return transaction(async () => {
    const b = await Booking.findOne({ _id: req.params.id, user: req.user.id });
    check(b, 404, "Ticket not found");
    check(
      b.status === "confirmed" && +b.start > Date.now() + 7200000,
      409,
      "Cancellation closes two hours before the show",
    );
    await changeSeats(b, "booking", b.id);
    b.status = "cancelled";
    await b.save();
    conflict(
      (
        await Payment.updateOne(
          { hold: b.hold, outcome: "success" },
          { $set: { outcome: "refunded", refundAt: new Date() } },
        )
      ).matchedCount,
    );
    await Movie.updateOne(
      { _id: b.movie },
      { $inc: { sold: -b.seats.length } },
    );
    await audit(req.user.id, "cancel booking", b.id, { refund: b.total });
    return b;
  });
}
async function cleanup() {
  for (const h of await Hold.find({
    status: "active",
    expires: { $lte: new Date() },
  }).limit(100)) {
    for (const k of h.seats) {
      const p = "seats." + k + ".";
      await Show.updateOne(
        {
          _id: h.show,
          [p + "hold"]: h.id,
          [p + "expires"]: { $lte: new Date() },
        },
        { $unset: { [p + "hold"]: 1, [p + "expires"]: 1 } },
      );
    }
    await Hold.updateOne(
      { _id: h.id, status: "active" },
      { $set: { status: "expired" } },
    );
  }
}
module.exports = { reserve, pay, cancel, active, cleanup };
