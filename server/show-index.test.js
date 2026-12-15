const { connect, Show } = require("./db");

test("show lookups retain movie, screen and theatre indexes with start second", async () => {
  const close = await connect(true);
  try {
    const indexes = await Show.collection.indexes();
    // Field order matters for a compound index.
    const keys = indexes.map(({ key }) => Object.entries(key));
    for (const field of ["movie", "screen", "theatre"]) {
      expect(keys).toContainEqual([[field, 1], ["start", 1]]);
    }
  } finally {
    await close();
  }
}, 120000);