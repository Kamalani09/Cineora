const {
  User,
  Movie,
  Theatre,
  Show,
  Booking,
  Review,
  Session,
  Payment,
  AuditLog,
  transaction,
  check,
  audit,
} = require("./db");
const { page, escape, text } = require("./catalog");
const { z } = require("zod");
async function review(req) {
  const user = req.user.id,
    movie = req.params.id;
  return transaction(async () => {
    check(
      await Booking.exists({
        user,
        movie,
        end: { $lte: new Date() },
        status: "confirmed",
      }),
      403,
      "Only viewers with a completed booking can review",
    );
    const key = { user, movie };
    if (req.method === "DELETE") await Review.deleteOne(key);
    else {
      const input = z
        .object({
          stars: z.number().int().min(1).max(5),
          text: z.string().trim().min(2).max(900),
        })
        .parse(req.body);
      await Review.updateOne(key, input, { upsert: true });
    }
    const all = await Review.find({ movie });
    await Movie.updateOne(
      { _id: movie },
      {
        rating: all.reduce((a, b) => a + b.stars, 0) / (all.length || 1),
        count: all.length,
      },
    );
    return true;
  });
}
function getDailyAggregation() {
  return Booking.aggregate([
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt",
            timezone: "Asia/Kolkata",
          },
        },
        bookings: { $sum: 1 },
        revenue: {
          $sum: {
            $cond: [
              { $eq: ["$status", "confirmed"] },
              { $divide: ["$total", 100] },
              0,
            ],
          },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);
}

async function stats() {
  const daily = await getDailyAggregation();
  const occupancy = await Show.aggregate([
    { $match: { cancelled: { $ne: true } } },
    { $project: { theatre: 1, seats: { $objectToArray: "$seats" } } },
    {
      $group: {
        _id: "$theatre",
        capacity: { $sum: { $size: "$seats" } },
        sold: {
          $sum: {
            $size: {
              $filter: {
                input: "$seats",
                as: "s",
                cond: { $ifNull: ["$$s.v.booking", false] },
              },
            },
          },
        },
      },
    },
    {
      $lookup: {
        from: "theatres",
        localField: "_id",
        foreignField: "_id",
        as: "hall",
      },
    },
  ]);
  const sum = (k) => occupancy.reduce((a, x) => a + x[k], 0);
  const confirmed = await Booking.countDocuments({ status: "confirmed" }),
    cancelled = await Booking.countDocuments({ status: "cancelled" });
  return {
    metrics: {
      customers: await User.countDocuments({ role: "customer" }),
      movies: await Movie.countDocuments(),
      theatres: await Theatre.countDocuments(),
      shows: await Show.countDocuments(),
      confirmed,
      cancelled,
      tickets: sum("sold"),
      "occupancy %": Math.round((100 * sum("sold")) / (sum("capacity") || 1)),
      today:
        daily.find(
          (x) =>
            x._id ===
            new Date(Date.now() + 19800000).toISOString().slice(0, 10),
        )?.bookings || 0,
      "simulated ₹": daily.reduce((a, x) => a + x.revenue, 0),
    },
    daily,
    occupancy: occupancy.map((x) => ({
      _id: x.hall[0].name,
      percent: Math.round((100 * x.sold) / x.capacity),
    })),
    popular: (await Movie.find().sort({ sold: -1 }).limit(8)).map((x) => ({
      _id: x.title,
      tickets: x.sold,
    })),
    status: [
      { _id: "Confirmed", count: confirmed },
      { _id: "Cancelled", count: cancelled },
    ],
  };
}
async function manage(req) {
  const models = {
    users: User,
    bookings: Booking,
    payments: Payment,
    logs: AuditLog,
    ...require("./catalog").resources,
  };
  const key = req.params.kind;
  check(Object.hasOwn(models, key));
  const query = {};
  if (key === "users" && req.query.search) {
    const pattern = new RegExp(escape(text.parse(req.query.search)), "i");
    query.$or = [{ email: pattern }, { name: pattern }];
  }
  if (key === "bookings" && req.query.user)
    query.user = require("./catalog").id.parse(req.query.user);
  const docs = await models[key]
    .find(query)
    .sort({ createdAt: -1 })
    .skip((page.parse(req.query.page) - 1) * 50)
    .limit(50)
    .lean();
  if (key === "shows")
    for (const s of docs) {
      s.occupancy =
        Object.values(s.seats).filter((v) => v.booking).length +
        "/" +
        Object.keys(s.seats).length;
      delete s.seats;
    }
  return docs;
}
async function suspend(req) {
  const suspended = z.boolean().parse(req.body.suspended);
  return transaction(async () => {
    const u = await User.findOneAndUpdate(
      { _id: req.params.id, role: "customer" },
      { suspended },
    );
    check(u, 404);
    if (suspended)
      await Session.updateMany({ user: u.id }, { revoked: new Date() });
    await audit(req.user.id, "update user", u.id, { suspended });
    return true;
  });
}
module.exports = { stats, review, manage, suspend };
