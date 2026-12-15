const fs = require("fs"),
  random = () => require("crypto").randomBytes(32).toString("hex");
if (!fs.existsSync("server/.env"))
  fs.writeFileSync(
    "server/.env",
    fs
      .readFileSync("server/.env.example", "utf8")
      .replace("JWT_ACCESS_SECRET=", "JWT_ACCESS_SECRET=" + random())
      .replace(/PASSWORD=/g, () => "PASSWORD=" + random().slice(0, 16)),
  );
