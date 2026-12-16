const {
  Movie,
  Theatre,
  User,
  Screen,
  Show,
  Booking,
  Payment,
  Review,
  Hold,
  check,
} = require("./db");
const { snapshot } = require("./catalog");
const titles = [
  "Afterlight",
  "The Last Monsoon",
  "Red Meridian",
  "Paper Moons",
  "Black Tide",
  "Valley of Fire",
  "Neon Signal",
  "A Quiet Summer",
  "The Crossing",
  "Lost in Orbit",
  "Salt & Sky",
  "Night Train",
  "Echo Hills",
  "The North Wall",
  "Wild Bloom",
  "Cloud Atlas 9",
  "Last Light",
  "Mirage",
];
const genres = [
  "Sci-Fi",
  "Romance",
  "Thriller",
  "Drama",
  "Mystery",
  "Adventure",
];
const languages = [
  "English",
  "Telugu",
  "Hindi",
  "Tamil",
  "Malayalam",
  "Kannada",
];
const stories = [
  "A stranded pilot follows a mysterious transmission across a dying planet. Every step toward home takes her further into the past.",
  "Two strangers return to the same hillside station each year until a missing letter changes their plans.",
  "A courier races the sunset to deliver the last surviving map of a vanished city.",
  "A young painter builds a world from the postcards her father never sent.",
  "A lighthouse keeper hears her own voice on a distress call from the open sea.",
  "Three siblings cross a forbidden valley to find the source of a river running dry.",
];
async function seed() {
  const env = process.env;
  check(
    env.NODE_ENV !== "production" && !env.MONGODB_URI,
    400,
    "Seed only runs on the embedded development replica",
  );
  const bcrypt = require("bcryptjs");
  const customer = await bcrypt.hash(env.SEED_CUSTOMER_PASSWORD, 12);
  const users = [];
  for (const [name, email, role, password] of [
    [
      "Raja",
      env.SEED_ADMIN_EMAIL,
      "admin",
      await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12),
    ],
    ["Anika", "anika@cineora.test", "customer", customer],
    ["Dev", "dev@cineora.test", "customer", customer],
  ]) {
    users.push(
      await User.findOneAndUpdate(
        { email },
        { $setOnInsert: { name, email, role, password } },
        { upsert: true, returnDocument: "after" },
      ),
    );
  }
  await loadCatalogue(users);
}

async function loadCatalogue(users) {
  const movies = [];
  for (const [i, title] of titles.entries()) {
    const poster = "/images/" + i + ".svg";
    movies.push(
      await Movie.findOneAndUpdate(
        { poster },
        {
          $setOnInsert: {
            title,
            poster,
            backdrop: "/images/w" + i + ".svg",
            genres: [genres[i % 6], genres[(i + 3) % 6]],
            languages: [languages[i % 6], languages[(i + 1) % 6]],
            formats: ["2D", i % 2 ? "3D" : "IMAX"],
            cast: ["Mira Roy", "Ravi Das", "Arun Rao"],
            director: ["Arya Dev", "Meena Shah", "Kiran Raj"][i % 3],
            minutes: 110 + i,
            release: new Date(Date.now() + (i - 15) * 86400000),
            certificate: i % 3 ? "U" : "UA 13+",
            status: i < 15 ? "Now Showing" : "Coming Soon",
            synopsis: stories[i % 6],
          },
        },
        { upsert: true, returnDocument: "after" },
      ),
    );
  }
  const midnight =
    Math.floor((Date.now() + 19800000) / 86400000) * 86400000 - 19800000;
  for (const city of [
    "Hyderabad",
    "Bengaluru",
    "Chennai",
    "Vijayawada",
    "Visakhapatnam",
    "Mumbai",
  ]) {
    for (let a = 0; a < 2; a++) {
      const name = (a ? "Studio Eight" : "Prism Cinemas") + " · " + city;
      const theatre = await Theatre.findOneAndUpdate(
        { name },
        {
          $setOnInsert: {
            name,
            city,
            active: true,
            address: a ? "Park Avenue" : "Lake Road",
            amenities: ["Parking", "Dolby Atmos", "Accessible"],
          },
        },
        { upsert: true, returnDocument: "after" },
      );
      for (let b = 0; b < 2; b++) {
        const key = { theatre: theatre.id, name: "Audi " + (b + 1) };
        const screen = await Screen.findOneAndUpdate(
          key,
          {
            $setOnInsert: {
              ...key,
              rows: 8,
              columns: 10,
              aisle: 5,
              active: true,
              prices: [15000, 20000, 25000, 35000],
            },
          },
          { upsert: true, returnDocument: "after" },
        );
        const bulk = [];
        for (let day = 0; day < 7; day++)
          for (let slot = 0; slot < 5; slot++) {
            const movie = movies[(a * 10 + b * 5 + slot) % 15],
              start = new Date(
                midnight + day * 86400000 + (9 + slot * 3) * 3600000,
              );
            const data = snapshot(
              movie,
              screen,
              theatre,
              start,
              movie.languages[a],
              movie.formats[b],
            );
            bulk.push({
              updateOne: {
                filter: { screen: screen.id, start },
                update: { $setOnInsert: data },
                upsert: true,
              },
            });
          }
        await Show.bulkWrite(bulk);
        if (users && city === "Hyderabad" && !a && !b)
          for (const [i, movie] of movies.slice(0, 8).entries()) {
            const user = users[1 + (i % 2)].id;
            if (await Review.exists({ user, movie: movie.id })) continue;
            const start = new Date(midnight - (i + 1) * 86400000 + 36000000);
            const data = snapshot(
              movie,
              screen,
              theatre,
              start,
              movie.languages[0],
              "2D",
            );
            const s = await Show.create(data);
            const order = {
              user,
              show: s.id,
              movie: movie.id,
              start,
              end: s.end,
              seats: ["A1"],
              subtotal: 15000,
              fee: 2000,
              total: 17000,
              details: {
                title: movie.title,
                poster: movie.poster,
                theatre: name,
                screen: screen.name,
                tiers: [0],
              },
              createdAt: new Date(+start - 3600000),
            };
            const h = await Hold.create({
              ...order,
              status: "confirmed",
              expires: start,
            });
            const ticket = await Booking.create({
              ...order,
              hold: h.id,
              status: "confirmed",
              ticket: require("crypto").randomUUID(),
            });
            await Show.updateOne(
              { _id: s.id },
              { "seats.A1.booking": ticket.id },
            );
            await Payment.create({
              hold: h.id,
              user,
              outcome: "success",
              amount: 17000,
              createdAt: order.createdAt,
            });
            const stars = i % 2 ? 4 : 5;
            await Review.create({
              user,
              movie: movie.id,
              stars,
              text:
                i % 2
                  ? "The soundtrack stayed with me."
                  : "Beautiful colours and a moving final scene.",
            });
            await Movie.updateOne(
              { _id: movie.id },
              { rating: stars, count: 1, sold: 1 },
            );
          }
      }
    }
  }
  console.log(
    "Demo ready",
    await Movie.countDocuments(),
    await Show.countDocuments(),
  );
}
module.exports = seed;
module.exports.demo = async function demo() {
  check(Movie.db.name === "cineora_demo", 400, "Use a dedicated cineora_demo database");
  await loadCatalogue();
};
