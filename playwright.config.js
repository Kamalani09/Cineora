module.exports = {
  testDir: "e2e",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://localhost:4210",
    channel: process.platform === "win32" ? "msedge" : undefined,
  },
  webServer: {
    command: "node server/index.js e2e",
    url: "http://localhost:4210/api/v1/health",
    timeout: 120000,
    env: {
      PORT: "4210",
      CLIENT_URL: "http://localhost:4210",
      NODE_ENV: "test",
      MONGODB_URI: "",
      JWT_ACCESS_SECRET: require("crypto").randomUUID(),
      SEED_ADMIN_EMAIL: "admin@example.test",
      SEED_ADMIN_PASSWORD: "CinemaTest123",
      SEED_CUSTOMER_PASSWORD: "CustomerTest123",
    },
  },
};
