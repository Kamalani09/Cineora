import React, { createContext, useContext, useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { formatDuration } from "date-fns";
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api/v1",
  withCredentials: true,
  headers: { "X-Cineora": "1" },
});
export const Context = createContext(null),
  useApp = () => useContext(Context);
let token, refreshing;
export function authorize(data) {
  token = data?.token;
  return data?.user ?? null;
}
api.interceptors.request.use((c) => {
  if (token) c.headers.Authorization = "Bearer " + token;
  return c;
});
export function restore() {
  if (!refreshing) {
    const run = () =>
      api.post("/auth/refresh").then((r) => authorize(r.data.data));
    refreshing = (
      navigator.locks ? navigator.locks.request("cineora", run) : run()
    ).finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}
api.interceptors.response.use(
  (r) => r,
  async (e) => {
    const c = e.config;
    if (
      e.response?.status === 401 &&
      !c.retry &&
      !/^\/auth\/(login|register|refresh)$/.test(c.url)
    ) {
      c.retry = true;
      if (c.headers.Authorization === "Bearer " + token || !token)
        await restore();
      return api(c);
    }
    throw e;
  },
);
export const message = (e) => e.response?.data?.message || e.message;
export function useData(url, poll = 0) {
  const [result, set] = useState({}),
    [version, bump] = useState(0);
  useEffect(() => {
    if (!url) return;
    let live = true;
    const load = () =>
      api
        .get(url)
        .then((r) => {
          if (live) set({ url, data: r.data.data });
        })
        .catch((e) => {
          if (live) set({ url, error: message(e) });
        });
    load();
    const timer = poll && setInterval(load, poll);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [url, version, poll]);
  return [
    result.url === url ? result.data : null,
    () => bump((n) => n + 1),
    result.url === url ? result.error : null,
  ];
}
export function useAction() {
  const [busy, set] = useState(false);
  return [
    busy,
    async (fn) => {
      if (busy) return;
      set(true);
      try {
        await fn();
      } catch (e) {
        toast.error(message(e));
      } finally {
        set(false);
      }
    },
  ];
}
export function State({ error }) {
  return error ? (
    <p role="alert">{error}</p>
  ) : (
    <div className="skeleton" role="status">
      Loading…
    </div>
  );
}
export const money = (n) => "₹" + (n / 100).toLocaleString("en-IN"),
  when = (d, time = false) =>
    new Date(d).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      ...(time ? {} : { day: "numeric", month: "short", year: "numeric" }),
      hour: "numeric",
      minute: "2-digit",
    }),
  duration = (m) =>
    formatDuration({ hours: Math.floor(m / 60), minutes: m % 60 });
export const day = (n = 0) =>
  new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
export function Art({ src, alt = "", ...props }) {
  return (
    <img
      {...props}
      alt={alt}
      src={src}
      onError={(e) => {
        if (!e.target.src.endsWith("/images/0.svg"))
          e.target.src = "/images/0.svg";
      }}
    />
  );
}
export const tiers = ["Silver", "Gold", "Platinum", "Recliner"];
export function Select({ label, values, value, onChange, all = true }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {all && <option value="">{label}</option>}
      {values.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
}
