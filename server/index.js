require("dotenv").config({ path: "server/.env", quiet: true });
const { connect, check, Movie } = require("./db");
async function alreadyRunning(mode, port) {
  const url = "http://localhost:" + port;
  let running = false;
  try {
    const options = { signal: AbortSignal.timeout(2000), redirect: "error" };
    const health = await fetch(url + "/api/v1/health", options);
    const result = await health.json();
    running = result.success && result.data?.ready;
  } catch {
    // A stopped server is normal on first launch.
  }
  if (running) {
    check(!mode, 409, "Stop the local Cineora server before running " + mode);
    console.log("Cineora is already running at " + url);
    return true;
  }
  // A second process on another port must not open the same database.
  const fs = require("node:fs");
  let pid;
  try {
    pid = Number(fs.readFileSync(".data/mongod.lock", "utf8").trim());
    if (!Number.isSafeInteger(pid) || pid <= 0) return false;
    process.kill(pid, 0); // Existence check only. No signal is sent.
  } catch (error) {
    if (["ENOENT", "ESRCH"].includes(error.code)) return false;
    throw error;
  }
  throw new Error(
    "Local database is in use (PID " +
      pid +
      "). Check the original server terminal or wait for startup to finish. Leave .data intact.",
  );
}

async function start() {
  const env = process.env,
    mode = process.argv[2];
  check(
    env.JWT_ACCESS_SECRET?.length >= 32,
    500,
    "Run node server/setup.js or configure a secret",
  );
  check(
    Number(env.CLEANING_MINUTES || 15) >= 0 &&
      Number(env.SEAT_HOLD_DURATION_SECONDS || 300) > 0,
  );
  if (mode === "e2e")
    check(
      env.NODE_ENV === "test" && !env.MONGODB_URI,
      403,
      "Isolated test environment required",
    );
  if (
    !env.MONGODB_URI &&
    env.NODE_ENV === "development" &&
    (await alreadyRunning(mode, env.PORT || 4100))
  )
    return;
  const close = await connect(mode === "e2e");
  if (mode === "reset") {
    check(
      !env.MONGODB_URI && env.NODE_ENV === "development",
      403,
      "Only local development reset allowed",
    );
    await require("mongoose").connection.dropDatabase();
  }
  if (
    ["seed", "reset", "e2e"].includes(mode) ||
    (!env.MONGODB_URI && !(await Movie.exists({})))
  )
    await require("./seed")();
  if (["seed", "reset"].includes(mode)) return close();
  if (env.CINEORA_DEMO === "1" && env.NODE_ENV === "production") {
    try {
      await require("./seed").demo();
    } catch (error) {
      await close();
      throw error;
    }
  }
  const timer = setInterval(
    () =>
      require("./orders")
        .cleanup()
        .catch((e) => console.error(e.name)),
    60000,
  );
  const server = require("./app").listen(env.PORT || 4100, () =>
    console.log("Cineora listening", env.PORT || 4100),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, async () => {
      clearInterval(timer);
      server.close();
      await close();
      process.exit();
    });
}
start().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
