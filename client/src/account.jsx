import React from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Link, useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import {
  api,
  useApp,
  useData,
  useAction,
  authorize,
  State,
  when,
} from "./core";
export function Login({ signup = false }) {
  const {
      register,
      handleSubmit,
      setError,
      formState: { errors, isSubmitting },
    } = useForm(),
    { setUser } = useApp(),
    nav = useNavigate(),
    location = useLocation();
  const fields = signup
    ? ["name", "email", "password", "confirm"]
    : ["email", "password"];
  async function submit(x) {
    const result = z
      .object({
        email: z.string().trim().email(),
        password: z
          .string()
          .min(8)
          .refine(
            (v) => new TextEncoder().encode(v).length <= 72,
            "Use up to 72 bytes",
          ),
        ...(signup
          ? { name: z.string().trim().min(2), confirm: z.string() }
          : {}),
      })
      .safeParse(x);
    if (!result.success) {
      for (const issue of result.error.issues)
        setError(issue.path[0], { message: issue.message });
      return;
    }
    if (signup && x.confirm !== x.password) {
      setError("confirm", { message: "Passwords must match" });
      return;
    }
    try {
      const r = await api.post("/auth/" + (signup ? "register" : "login"), x);
      setUser(authorize(r.data.data));
      nav(location.state?.from || "/", { replace: true });
    } catch (e) {
      setError("root", { message: e.response?.data.message || e.message });
    }
  }
  return (
    <form noValidate className="panel form" onSubmit={handleSubmit(submit)}>
      <h2>{signup ? "Create account" : "Sign in"}</h2>
      {fields.map((k) => (
        <label key={k}>
          {
            {
              name: "Full name",
              email: "Email",
              password: "Password",
              confirm: "Confirm password",
            }[k]
          }
          <input
            type={
              ["password", "confirm"].includes(k)
                ? "password"
                : k === "email"
                  ? "email"
                  : "text"
            }
            {...register(k)}
          />
          {errors[k] && <small role="alert">{errors[k].message}</small>}
        </label>
      ))}
      <p role="alert">{errors.root?.message}</p>
      <button className="primary" disabled={isSubmitting}>
        {isSubmitting ? "Please wait…" : signup ? "Register" : "Sign in"}
      </button>
      <Link
        className="accent"
        state={location.state}
        to={signup ? "/login" : "/register"}
      >
        {signup ? "Already registered? Sign in" : "Create account"}
      </Link>
    </form>
  );
}
export function Account() {
  const [password, setPassword] = React.useState("");
  const passwordError =
    password.length < 8
      ? "Use at least 8 characters."
      : new TextEncoder().encode(password).length > 72
        ? "Use at most 72 bytes."
        : "";
  const invalid = password.length > 0 && Boolean(passwordError);
  const { user, setUser } = useApp(),
    [data, reload, error] = useData("/auth/sessions"),
    [busy, run] = useAction();
  const exit = (path) =>
    run(async () => {
      await api.post("/auth/" + path);
      setUser(authorize(null));
    });
  return (
    <div className="narrow">
      <h2>{user.name}</h2>
      <p>{user.email}</p>
      <div className="row">
        <Link className="btn" to="/bookings">
          My bookings
        </Link>
        {user.role === "admin" && (
          <Link className="btn primary" to="/admin">
            Admin
          </Link>
        )}
        <button onClick={() => exit("logout")}>Log out</button>
      </div>
      {["Profile", "Password"].map((k) => (
        <form
          className="panel"
          key={k}
          onSubmit={(e) => {
            e.preventDefault();
            if (k === "Password" && passwordError) return;
            const x = Object.fromEntries(new FormData(e.target));
            run(async () => {
              if (k === "Profile")
                setUser((await api.patch("/auth/me", x)).data.data);
              else {
                await api.post("/auth/password", x);
                setUser(authorize(null));
              }
              toast.success("Saved");
            });
          }}
        >
          <h3>{k}</h3>
          {k === "Profile" ? (
            <input aria-label="Name" name="name" defaultValue={user.name} />
          ) : (
            <>
              <label htmlFor="current-password">Current password</label>
              <input
                id="current-password"
                name="current"
                type="password"
                required
                autoComplete="current-password"
              />
              <label htmlFor="new-password">New password</label>
              <input
                id="new-password"
                name="password"
                type="password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={invalid}
                aria-describedby="new-password-feedback"
              />
              <p id="new-password-feedback" aria-live="polite">
                {invalid
                  ? passwordError
                  : "Use at least 8 characters and at most 72 bytes."}
              </p>
            </>
          )}
          <button
            disabled={busy || (k === "Password" && Boolean(passwordError))}
          >
            Update {k}
          </button>
        </form>
      ))}
      <h3>Active sessions</h3>
      {data ? (
        data.items.map((s) => (
          <div className="panel" key={s._id}>
            <p>{s.device}</p>Last login or refresh · {when(s.activity)}{" "}
            {s._id === data.current ? (
              " · Current"
            ) : (
              <button
                onClick={() =>
                  run(async () => {
                    await api.delete("/auth/sessions/" + s._id);
                    reload();
                  })
                }
              >
                Revoke
              </button>
            )}
          </div>
        ))
      ) : (
        <State error={error} />
      )}
      <button onClick={() => exit("logout-all")}>Log out everywhere</button>
    </div>
  );
}
