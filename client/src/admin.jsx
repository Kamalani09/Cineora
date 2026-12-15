import React, { useState } from "react";
import { Link } from "react-router-dom";
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer } from "recharts";
import {
  api,
  useData,
  useAction,
  State,
  when,
  useApp,
  authorize,
} from "./core";
import { SeatMap } from "./booking";
import toast from "react-hot-toast";
const templates = {
  movies: {
    title: "",
    status: "Now Showing",
    poster: "/images/0.svg",
    backdrop: "/images/w0.svg",
    synopsis: "",
    director: "",
    cast: [],
    genres: ["Drama"],
    languages: ["English"],
    formats: ["2D"],
    certificate: "U",
    minutes: 120,
    release: "",
  },
  theatres: {
    name: "",
    city: "Hyderabad",
    address: "",
    amenities: ["Parking"],
    active: true,
  },
  screens: {
    theatre: "",
    name: "",
    rows: 8,
    columns: 10,
    aisle: 5,
    prices: [15000, 20000, 25000, 35000],
    active: true,
  },
  shows: {
    movie: "",
    screen: "",
    language: "English",
    format: "2D",
    start: "",
    prices: [],
  },
};
function Dashboard() {
  const [d, , e] = useData("/admin/stats");
  if (!d) return <State error={e} />;
  return (
    <>
      <div className="metrics">
        {Object.entries(d.metrics).map(([k, v]) => (
          <div className="panel" key={k}>
            <small>{k}</small>
            <h2>{v}</h2>
          </div>
        ))}
      </div>
      {[
        "daily bookings",
        "daily revenue",
        "popular tickets",
        "occupancy percent",
        "status count",
      ].map((label) => {
        const [source, key] = label.split(" ");
        return (
          <div key={label} className="panel">
            <h3>{label}</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={d[source]}>
                <XAxis dataKey="_id" fontSize={11} />
                <Tooltip contentStyle={{ background: "#18181d" }} />
                <Bar dataKey={key} fill="#ff3158" radius={5} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        );
      })}
    </>
  );
}
function Preview({ x }) {
  const { rows, columns, aisle } = x,
    prices = String(x.prices).split(",").map(Number);
  if (
    rows < 4 ||
    rows > 26 ||
    columns < 2 ||
    columns > 20 ||
    prices.length !== 4
  )
    return null;
  const seats = {};
  for (let i = 0; i < rows; i++)
    for (let j = 1; j <= columns; j++) {
      const tier = Math.floor((i * 4) / rows);
      seats[String.fromCharCode(65 + i) + j] = {
        tier,
        price: prices[tier],
        state: "Available",
      };
    }
  return (
    <fieldset disabled>
      <SeatMap
        show={{
          layout: { rows: +rows, columns: +columns, aisle: +aisle },
          seats,
        }}
        selected={[]}
      />
    </fieldset>
  );
}
function Editor({ kind, item, close }) {
  const schema = templates[kind],
    [x, set] = useState({ ...schema, ...item }),
    [busy, run] = useAction();
  const [movies] = useData("/admin/movies"),
    [screens] = useData("/admin/screens"),
    [theatres] = useData("/admin/theatres");
  const choices = {
    status: ["Coming Soon", "Now Showing", "Archived"],
    theatre: theatres || [],
    movie: movies || [],
    screen: screens || [],
  };
  function submit(e) {
    e.preventDefault();
    run(async () => {
      const data = {};
      for (const [k, v] of Object.entries(schema)) {
        const raw = x[k];
        if (k === "prices" && !String(raw)) continue;
        data[k] =
          k === "start"
            ? raw + ":00+05:30"
            : Array.isArray(v)
              ? String(raw)
                  .split(",")
                  .map((t) => (k === "prices" ? Number(t) : t.trim()))
              : typeof v === "number"
                ? Number(raw)
                : raw;
      }
      if (item._id) await api.patch("/admin/" + kind + "/" + item._id, data);
      else await api.post("/admin/" + kind, data);
      toast.success("Saved");
      close();
    });
  }
  return (
    <form className="panel" onSubmit={submit}>
      <p>
        Separate lists with commas. Prices in paise for Silver, Gold, Platinum
        and Recliner. Show prices default to screen prices.
      </p>
      <div className="metrics">
        {Object.entries(schema).map(([k, v]) => {
          const props = {
            value:
              k === "release"
                ? x[k].slice(0, 10)
                : Array.isArray(x[k])
                  ? x[k].join(",")
                  : x[k],
            onChange: (e) =>
              set({
                ...x,
                [k]: typeof v === "boolean" ? e.target.checked : e.target.value,
              }),
            required: !(k === "prices" && kind === "shows"),
          };
          return (
            <label key={k}>
              {k}
              {k === "start" ? " (IST)" : ""}
              {choices[k] ? (
                <select aria-label={k} {...props}>
                  <option value="">Choose</option>
                  {choices[k].map((o) => (
                    <option key={o._id || o} value={o._id || o}>
                      {(o.title || o.name || o) +
                        (o.theatre
                          ? " · " +
                            (theatres?.find((t) => t._id === o.theatre)?.name ||
                              "")
                          : "")}
                    </option>
                  ))}
                </select>
              ) : typeof v === "boolean" ? (
                <input
                  type="checkbox"
                  checked={x[k]}
                  onChange={props.onChange}
                />
              ) : (
                <input
                  {...props}
                  type={
                    k === "start"
                      ? "datetime-local"
                      : k === "release"
                        ? "date"
                        : typeof v === "number"
                          ? "number"
                          : "text"
                  }
                />
              )}
            </label>
          );
        })}
      </div>
      {kind === "screens" && <Preview x={x} />}
      <div className="row">
        <button disabled={busy} className="primary">
          Save
        </button>
        <button type="button" onClick={close}>
          Discard
        </button>
      </div>
    </form>
  );
}
function Manage({ kind, choose, userId }) {
  const [page, setPage] = useState(1),
    [search, setSearch] = useState(""),
    [item, edit] = useState(null),
    [busy, run] = useAction();
  const [rows, reload, error] = useData(
    "/admin/" +
      kind +
      "?page=" +
      page +
      "&search=" +
      encodeURIComponent(search) +
      (userId ? "&user=" + userId : ""),
  );
  if (item)
    return (
      <Editor
        kind={kind}
        item={item}
        close={() => {
          edit(null);
          reload();
        }}
      />
    );
  return (
    <>
      {templates[kind] && (
        <button className="primary" onClick={() => edit({})}>
          Add {kind.slice(0, -1)}
        </button>
      )}
      {kind === "users" && (
        <input
          placeholder="Search customers"
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      )}
      {!rows ? (
        <State error={error} />
      ) : !rows.length ? (
        <p>No records</p>
      ) : (
        rows.map((o) => (
          <div className="panel" key={o._id}>
            <details>
              <summary>
                {o.name ||
                  o.title ||
                  o.details?.title ||
                  o.action ||
                  o.outcome ||
                  o.format}{" "}
                · {when(o.start || o.createdAt)} {o.occupancy}{" "}
                {o.cancelled ? "Cancelled" : o.status}{" "}
                {o.suspended && "Suspended"}
              </summary>
              <pre>{JSON.stringify(o, null, 2)}</pre>
            </details>
            <div className="row">
              {templates[kind] && kind !== "shows" && (
                <button onClick={() => edit(o)}>Edit</button>
              )}
              {kind === "users" && o.role === "customer" && (
                <button onClick={() => choose("bookings", o._id)}>
                  History
                </button>
              )}
              {((kind === "users" && o.role === "customer") ||
                (kind === "shows" && !o.cancelled)) && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Confirm this change?"))
                      run(async () => {
                        await api.patch("/admin/" + kind + "/" + o._id, {
                          suspended: !o.suspended,
                          cancelled: true,
                        });
                        reload();
                      });
                  }}
                >
                  {kind === "shows"
                    ? "Cancel show"
                    : o.suspended
                      ? "Reactivate"
                      : "Suspend"}
                </button>
              )}
            </div>
          </div>
        ))
      )}
      <div className="row">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        {page}
        <button
          disabled={rows?.length !== 50}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
    </>
  );
}
function Verify() {
  const [ticket, set] = useState(""),
    [result, show] = useState(null),
    [busy, run] = useAction();
  return (
    <>
      <input
        placeholder="QR reference"
        value={ticket}
        onChange={(e) => {
          show(null);
          set(e.target.value);
        }}
      />
      <button
        disabled={busy}
        onClick={() =>
          run(async () =>
            show((await api.post("/admin/verify", { ticket })).data.data),
          )
        }
      >
        Verify ticket
      </button>
      {result && <pre>{JSON.stringify(result, null, 2)}</pre>}
    </>
  );
}
export default function Admin() {
  const [kind, set] = useState("overview"),
    [userId, user] = useState(""),
    { setUser } = useApp(),
    [, run] = useAction();
  function choose(k, id = "") {
    set(k);
    user(id);
  }
  return (
    <div className="admin">
      <aside>
        {[
          "overview",
          ...Object.keys(templates),
          "users",
          "bookings",
          "payments",
          "logs",
          "verify",
        ].map((x) => (
          <button
            key={x}
            className={kind === x ? "primary" : ""}
            onClick={() => choose(x)}
          >
            {x}
          </button>
        ))}
        <Link to="/account">Profile</Link>
        <button
          onClick={() =>
            run(async () => {
              await api.post("/auth/logout");
              setUser(authorize(null));
            })
          }
        >
          Log out
        </button>
      </aside>
      <div className="min-w-0">
        <h2>Admin / {kind}</h2>
        {kind === "overview" ? (
          <Dashboard />
        ) : kind === "verify" ? (
          <Verify />
        ) : (
          <Manage key={kind + userId} {...{ kind, choose, userId }} />
        )}
      </div>
    </div>
  );
}
