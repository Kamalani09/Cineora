const m = require("mongoose");
const { Schema } = m,
  id = Schema.Types.ObjectId;
function model(name, fields, indexes = []) {
  const schema = new Schema(fields, { timestamps: true });
  for (const [key, options] of indexes) schema.index(key, options);
  return m.model(name, schema);
}
const required = { type: String, required: true };
const ref = (name) => ({ type: id, ref: name, required: true });
const User = model("User", {
  name: required,
  email: { ...required, unique: true },
  password: { ...required, select: false },
  role: { type: String, enum: ["admin", "customer"], default: "customer" },
  suspended: Boolean,
  wishlist: [ref("Movie")],
});
const Session = model("Session", {
  user: ref("User"),
  hash: required,
  device: String,
  activity: Date,
  expires: { type: Date, expires: 0 },
  revoked: Date,
});
const Movie = model("Movie", {
  title: { ...required, index: true },
  status: {
    type: String,
    index: true,
    enum: ["Coming Soon", "Now Showing", "Archived"],
  },
  poster: String,
  backdrop: String,
  genres: [String],
  languages: [String],
  formats: [String],
  cast: [String],
  director: String,
  synopsis: String,
  minutes: Number,
  certificate: String,
  release: Date,
  rating: { type: Number, default: 0 },
  count: { type: Number, default: 0 },
  sold: { type: Number, default: 0 },
});
const Theatre = model("Theatre", {
  name: required,
  city: { ...required, index: true },
  address: String,
  amenities: [String],
  active: Boolean,
});
const Screen = model("Screen", {
  theatre: ref("Theatre"),
  name: required,
  rows: Number,
  columns: Number,
  aisle: Number,
  prices: [Number],
  active: Boolean,
  revision: Number,
});
const Show = model(
  "Show",
  {
    movie: ref("Movie"),
    theatre: ref("Theatre"),
    screen: ref("Screen"),
    start: Date,
    end: Date,
    until: Date,
    language: String,
    format: String,
    cancelled: Boolean,
    layout: Object,
    seats: Object,
  },
  [
    [{ movie: 1, start: 1 }],
    [{ screen: 1, start: 1 }],
    [{ theatre: 1, start: 1 }],
  ],
);
const order = {
  user: ref("User"),
  show: ref("Show"),
  movie: ref("Movie"),
  seats: [String],
  subtotal: Number,
  fee: Number,
  total: Number,
  details: Object,
  start: Date,
  end: Date,
};
const Hold = model("Hold", {
  ...order,
  expires: Date,
  status: {
    type: String,
    enum: ["active", "expired", "confirmed", "released"],
  },
});
const Booking = model(
  "Booking",
  {
    ...order,
    hold: { type: id, unique: true },
    ticket: { ...required, unique: true },
    status: { type: String, enum: ["confirmed", "cancelled"] },
  },
  [[{ user: 1, createdAt: -1 }]],
);
const Payment = model("Payment", {
  hold: { type: id, unique: true },
  user: ref("User"),
  amount: Number,
  outcome: {
    type: String,
    enum: ["success", "failed", "cancelled", "timeout", "refunded"],
  },
  refundAt: Date,
});
const Review = model(
  "Review",
  { movie: ref("Movie"), user: ref("User"), stars: Number, text: required },
  [[{ user: 1, movie: 1 }, { unique: true }]],
);
const AuditLog = model("AuditLog", {
  actor: ref("User"),
  action: String,
  resource: String,
  changes: Object,
});
const audit = (actor, action, resource, changes) =>
  AuditLog.create({ actor, action, resource: String(resource), changes });
function check(ok, status = 400, message = "Invalid request") {
  if (!ok) throw Object.assign(new Error(message), { status });
}
m.set("transactionAsyncLocalStorage", true);
const transaction = (fn) => m.connection.transaction(fn);
async function connect(temporary = false) {
  let replica,
    uri = process.env.MONGODB_URI;
  if (temporary || !uri) {
    check(
      temporary || process.env.NODE_ENV !== "production",
      500,
      "Production requires MONGODB_URI",
    );
    const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
    require("fs").mkdirSync(".data", { recursive: true });
    replica = await MongoMemoryReplSet.create({
      binary: { version: "7.0.24" },
      instanceOpts: temporary
        ? [{}]
        : [{ dbPath: require("path").resolve(".data"), port: 27298 }],
      replSet: { count: 1, storageEngine: "wiredTiger" },
    });
    uri = replica.getUri("cineora");
  }
  async function close() {
    try {
      await m.disconnect();
    } finally {
      await replica?.stop({ doCleanup: temporary, force: false });
    }
  }
  try {
    await m.connect(uri);
    const hello = await m.connection.db.admin().command({ hello: 1 });
    check(
      hello.setName || hello.msg === "isdbgrid",
      500,
      "Transactions require a replica set",
    );
    await Promise.all(Object.values(m.models).map((x) => x.init()));
    return close;
  } catch (error) {
    await close();
    throw error;
  }
}
module.exports = {
  connect,
  check,
  transaction,
  audit,
  User,
  Session,
  Movie,
  Theatre,
  Screen,
  Show,
  Hold,
  Booking,
  Payment,
  Review,
  AuditLog,
};
