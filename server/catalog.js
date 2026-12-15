const { z } = require("zod");
const {
  check,
  transaction,
  Movie,
  Screen,
  Theatre,
  Show,
  audit,
} = require("./db");
const text = z.string().trim().min(1).max(160),
  id = z.string().regex(/^[a-f0-9]{24}$/),
  list = z.array(text).min(1).max(30);
const picture = z
  .string()
  .max(500)
  .regex(/^(https:\/\/[^\s]+|\/images\/[\w.-]+)$/);
const prices = z.array(z.number().int().min(1).max(1000000)).length(4);
const schemas = {
  movies: z.object({
    title: text,
    poster: picture,
    backdrop: picture,
    genres: list,
    languages: list,
    formats: z.array(z.enum(["2D", "3D", "IMAX"])).min(1),
    certificate: text,
    cast: list,
    director: text,
    release: z.coerce.date(),
    minutes: z.number().int().min(1).max(480),
    synopsis: z.string().trim().min(5).max(3000),
    status: z.enum(["Now Showing", "Coming Soon", "Archived"]),
  }),
  theatres: z.object({
    name: text,
    city: text,
    address: text,
    amenities: list,
    active: z.boolean(),
  }),
  screens: z
    .object({
      name: text,
      theatre: id,
      rows: z.number().int().min(4).max(26),
      columns: z.number().int().min(2).max(20),
      aisle: z.number().int().positive(),
      prices,
      active: z.boolean(),
    })
    .refine((x) => x.aisle < x.columns, "Aisle must be inside row"),
  shows: z.object({
    movie: id,
    screen: id,
    start: z.coerce.date(),
    format: text,
    language: text,
    prices: prices.optional(),
  }),
};
function inventory(layout) {
  const seats = {};
  for (let i = 0; i < layout.rows; i++)
    for (let j = 1; j <= layout.columns; j++) {
      const tier = Math.floor((i * 4) / layout.rows);
      seats[String.fromCharCode(65 + i) + j] = {
        tier,
        price: layout.prices[tier],
      };
    }
  return seats;
}
function snapshot(movie, screen, theatre, start, language, format, override) {
  const end = new Date(+start + movie.minutes * 60000);
  const layout = {
    rows: screen.rows,
    columns: screen.columns,
    aisle: screen.aisle,
    prices: override || screen.prices,
  };
  return {
    movie: movie._id,
    screen: screen._id,
    theatre: theatre._id,
    start,
    end,
    until: new Date(+end + Number(process.env.CLEANING_MINUTES || 15) * 60000),
    language,
    format,
    layout,
    seats: inventory(layout),
  };
}
async function schedule(x) {
  const screen = await Screen.findOneAndUpdate(
    { _id: x.screen, active: true },
    { $inc: { revision: 1 } },
    { returnDocument: "after" },
  );
  check(screen, 409, "Screen unavailable");
  const theatre = await Theatre.findOne({ _id: screen.theatre, active: true });
  const movie = await Movie.findById(x.movie);
  check(
    theatre &&
      movie?.status === "Now Showing" &&
      x.start > Date.now() &&
      x.start >= movie.release &&
      movie.languages.includes(x.language) &&
      movie.formats.includes(x.format),
    422,
    "Check release, time, theatre, language and format",
  );
  const data = snapshot(
    movie,
    screen,
    theatre,
    x.start,
    x.language,
    x.format,
    x.prices,
  );
  check(
    !(await Show.exists({
      screen: x.screen,
      cancelled: { $ne: true },
      start: { $lt: data.until },
      until: { $gt: data.start },
    })),
    409,
    "Screen occupied including cleaning time",
  );
  return Show.create(data);
}
const cache = new (require("node-cache"))({ maxKeys: 400 });
let generation = 0;
function clear() {
  generation++;
  cache.flushAll();
}
async function cached(req, seconds, fn) {
  const key = generation + req.originalUrl;
  const hit = cache.get(key);
  if (hit) {
    if (process.env.NODE_ENV === "development")
      console.log("Catalogue cache hit");
    return hit;
  }
  const value = JSON.parse(JSON.stringify(await fn()));
  if (cache.keys().length >= 400) cache.flushAll();
  cache.set(key, value, seconds);
  return value;
}
const page = z.coerce.number().int().min(1).max(1000).default(1);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
async function movies(req) {
  const q = z
    .object({
      search: text.optional(),
      genres: text.optional(),
      formats: text.optional(),
      languages: text.optional(),
      certificate: text.optional(),
      status: z.enum(["Coming Soon", "Now Showing"]).optional(),
      sort: z.enum(["sold", "rating", "release"]).default("sold"),
      page,
    })
    .strict()
    .parse(req.query);
  const { search, sort, page: p, ...filters } = q;
  if (search) filters.title = new RegExp(escape(search), "i");
  filters.status ??= { $ne: "Archived" };
  return {
    items: await Movie.find(filters)
      .sort({ [sort]: -1, _id: 1 })
      .skip((p - 1) * 12)
      .limit(12),
    total: await Movie.countDocuments(filters),
  };
}
const populate = (q) => q.populate("movie theatre screen");
const free = (seat) =>
  !seat.booking && (!seat.hold || new Date(seat.expires) <= Date.now());
function publicShow(doc, full = false) {
  const { seats, ...s } = doc.toObject();
  const capacity = Object.keys(seats).length,
    available = Object.values(seats).filter(free).length;
  const closed =
    s.cancelled ||
    s.start <= Date.now() ||
    !s.theatre.active ||
    s.movie.status !== "Now Showing";
  return {
    ...s,
    capacity,
    available,
    status: closed
      ? "Closed"
      : !available
        ? "Sold out"
        : available <= capacity * 0.1
          ? "Almost full"
          : available <= capacity * 0.35
            ? "Filling fast"
            : "Available",
    seats: full
      ? Object.fromEntries(
          Object.entries(seats).map(([k, v]) => [
            k,
            {
              tier: v.tier,
              price: v.price,
              state: v.booking ? "Booked" : free(v) ? "Available" : "Held",
            },
          ]),
        )
      : undefined,
  };
}
async function shows(req) {
  const q = z
    .object({
      city: text,
      movie: id.optional(),
      theatre: id.optional(),
      date: z.string().regex(/^\d{4}-\d\d-\d\d$/),
    })
    .parse(req.query);
  const day = new Date(q.date + "T00:00:00+05:30");
  check(Number.isFinite(+day));
  const theatres = await Theatre.find({
    city: q.city,
    active: true,
    ...(q.theatre ? { _id: q.theatre } : {}),
  });
  const rows = await populate(
    Show.find({
      theatre: { $in: theatres },
      ...(q.movie ? { movie: q.movie } : {}),
      cancelled: { $ne: true },
      start: { $gte: day, $lt: new Date(+day + 86400000) },
    }).sort({ start: 1 }),
  );
  return rows
    .filter((s) => s.movie.status === "Now Showing")
    .map((s) => publicShow(s));
}
const resources = {
  movies: Movie,
  theatres: Theatre,
  screens: Screen,
  shows: Show,
};
async function save(req) {
  const key = req.params.kind,
    Model = resources[key];
  check(Object.hasOwn(resources, key));
  return transaction(async () => {
    const editing = req.params.id;
    let row, changes;
    if (key === "shows" && editing) {
      check(
        req.body?.cancelled === true,
        422,
        "Explicit cancellation required",
      );
      const current = await Show.findById(editing);
      check(
        current &&
          current.start > Date.now() &&
          !current.cancelled &&
          Object.values(current.seats).every(free),
        409,
        "Cannot cancel a started, booked, held or cancelled show",
      );
      current.cancelled = true;
      row = await current.save();
      changes = { cancelled: true };
    } else {
      changes = schemas[key].parse(req.body);
      if (key === "screens")
        check(await Theatre.exists({ _id: changes.theatre }));
      if (editing && key === "screens")
        check(
          await Screen.exists({ _id: editing, theatre: changes.theatre }),
          409,
          "Cannot move screens",
        );
      row =
        key === "shows"
          ? await schedule(changes)
          : editing
            ? await Model.findByIdAndUpdate(editing, changes, {
                returnDocument: "after",
              })
            : await Model.create(changes);
      check(row, 404);
    }
    await audit(
      req.user.id,
      (editing ? "update " : "create ") + key,
      row.id,
      changes,
    );
    return row.id;
  });
}
module.exports = {
  snapshot,
  inventory,
  resources,
  save,
  publicShow,
  populate,
  shows,
  movies,
  id,
  page,
  text,
  clear,
  cached,
  free,
  escape,
};
