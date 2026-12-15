const { z } = require("zod"),
  bcrypt = require("bcryptjs"),
  jwt = require("jsonwebtoken"),
  crypto = require("crypto");
const { Session, User, check, transaction } = require("./db");
const { rateLimit } = require("express-rate-limit");
function limit(
  max,
  minutes = 1,
  byUser = false,
  skipSuccessfulRequests = false,
) {
  return rateLimit({
    windowMs: minutes * 60000,
    limit: max,
    skipSuccessfulRequests,
    ...(byUser ? { keyGenerator: (req) => req.user.id } : {}),
    message: {
      success: false,
      message: "Too many attempts. Try again later.",
      code: "LIMIT",
    },
  });
}
const name = z.string().trim().min(2).max(70),
  email = z.string().trim().toLowerCase().email().max(180);
const password = z
  .string()
  .min(8)
  .refine((s) => Buffer.byteLength(s) <= 72, "Password exceeds 72 bytes");
const credentials = z.object({ email, password });
const registration = credentials
  .extend({ name, confirm: z.string() })
  .refine((x) => x.password === x.confirm, "Passwords must match");
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
const cookie = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/api/v1/auth",
};
const live = () => ({ expires: { $gt: new Date() }, revoked: null });
async function protect(req, res, next) {
  let claims;
  try {
    claims = jwt.verify(
      req.get("Authorization")?.slice(7),
      process.env.JWT_ACCESS_SECRET,
      { algorithms: ["HS256"] },
    );
  } catch {
    check(false, 401, "Sign in required");
  }
  req.session = await Session.findOne({
    _id: claims.sid,
    user: claims.sub,
    ...live(),
  });
  check(req.session, 401, "Session ended");
  req.user = await User.findById(claims.sub);
  check(req.user && !req.user.suspended, 403, "Account unavailable");
  next();
}
function admin(req, res, next) {
  check(req.user.role === "admin", 403, "Administrator access required");
  next();
}
async function issue(user, res, session, raw) {
  res.cookie("refresh", session.id + "." + raw, {
    ...cookie,
    expires: session.expires,
  });
  return {
    user,
    token: jwt.sign(
      { sub: user.id, sid: session.id },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: "15m" },
    ),
  };
}
const random = () => crypto.randomBytes(32).toString("hex");
async function login(req, res) {
  const x = credentials.parse(req.body);
  const u = await User.findOne({ email: x.email }).select("+password");
  check(
    u && (await bcrypt.compare(x.password, u.password)),
    401,
    "Email or password incorrect",
  );
  check(!u.suspended, 403, "Account suspended");
  const raw = random();
  const s = await Session.create({
    user: u.id,
    hash: hash(raw),
    activity: new Date(),
    expires: new Date(Date.now() + 604800000),
    device: req.get("user-agent")?.slice(0, 160),
  });
  return issue(await User.findById(u.id), res, s, raw);
}
async function refresh(req, res) {
  const token = req.cookies.refresh || "";
  check(/^[a-f0-9]{24}\.[a-f0-9]{64}$/.test(token), 401, "No session");
  const [sid, secret] = token.split("."),
    raw = random();
  const s = await Session.findOneAndUpdate(
    { _id: sid, hash: hash(secret), ...live() },
    { $set: { hash: hash(raw), activity: new Date() } },
    { returnDocument: "after" },
  );
  check(s, 401, "Expired or reused session");
  const user = await User.findById(s.user);
  check(user && !user.suspended, 403, "Account suspended");
  return issue(user, res, s, raw);
}
function routes(r, send) {
  r.post(
    "/auth/register",
    limit(5, 15),
    send(async (req, res) => {
      const x = registration.parse(req.body);
      await User.create({
        name: x.name,
        email: x.email,
        password: await bcrypt.hash(x.password, 12),
      });
      return login(req, res);
    }, 201),
  );
  r.post("/auth/login", limit(5, 15, false, true), send(login));
  r.post("/auth/refresh", limit(60), send(refresh));
  r.get(
    "/auth/me",
    protect,
    send((req) => req.user),
  );
  r.patch(
    "/auth/me",
    protect,
    send((req) =>
      User.findByIdAndUpdate(
        req.user.id,
        { name: name.parse(req.body.name) },
        { returnDocument: "after" },
      ),
    ),
  );
  r.get(
    "/auth/sessions",
    protect,
    send(async (req) => ({
      current: req.session.id,
      items: await Session.find({ user: req.user.id, ...live() }).select(
        "-hash",
      ),
    })),
  );
  r.delete(
    "/auth/sessions/:id",
    protect,
    send((req) =>
      Session.updateOne(
        { _id: req.params.id, user: req.user.id },
        { revoked: new Date() },
      ),
    ),
  );
  for (const mode of ["logout", "logout-all", "password"])
    r.post(
      "/auth/" + mode,
      protect,
      send(async (req, res) => {
        await transaction(async () => {
          if (mode === "password") {
            const u = await User.findById(req.user.id).select("+password");
            check(
              await bcrypt.compare(
                z.string().parse(req.body.current),
                u.password,
              ),
              400,
              "Incorrect current password",
            );
            u.password = await bcrypt.hash(
              password.parse(req.body.password),
              12,
            );
            await u.save();
          }
          await Session.updateMany(
            {
              user: req.user.id,
              ...(mode === "logout" ? { _id: req.session.id } : {}),
            },
            { revoked: new Date() },
          );
        });
        res.clearCookie("refresh", cookie);
        return true;
      }),
    );
}
module.exports = { routes, protect, admin, limit };
