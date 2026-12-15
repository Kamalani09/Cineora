import React, { useState, useEffect } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  Heart,
  Star,
  ChevronLeft,
  ChevronRight,
  Ticket,
  MapPin,
  ArrowRight,
} from "lucide-react";
import {
  useApp,
  useData,
  State,
  api,
  Art,
  Select,
  duration,
  day,
  when,
  money,
  useAction,
} from "./core";
import toast from "react-hot-toast";
const filters = {
  languages: ["English", "Hindi", "Telugu", "Tamil", "Malayalam", "Kannada"],
  genres: ["Drama", "Adventure", "Romance", "Thriller", "Mystery", "Sci-Fi"],
  formats: ["2D", "3D", "IMAX"],
  certificate: ["U", "UA 13+", "A"],
  status: ["Now Showing", "Coming Soon"],
  sort: ["sold", "rating", "release"],
};
function Like({ movie }) {
  const { user, setUser } = useApp(),
    nav = useNavigate(),
    [busy, run] = useAction();
  const saved = user?.wishlist.includes(movie._id);
  return (
    <button
      className="like"
      aria-label={(saved ? "Remove " : "Save ") + movie.title}
      disabled={busy}
      onClick={() =>
        user
          ? run(async () =>
              setUser(
                (await api.put("/wishlist/" + movie._id, { add: !saved })).data
                  .data,
              ),
            )
          : nav("/login")
      }
    >
      <Heart fill={saved ? "#ff3158" : "none"} />
    </button>
  );
}
function Rating({ m }) {
  return (
    <span className="rating">
      <Star size={15} fill="#ffc457" color="#ffc457" />
      {m.count ? m.rating.toFixed(1) + " / 5" : "New"}
    </span>
  );
}
export function Cards({ items }) {
  return items.length ? (
    <div className="cards">
      {items.map((m) => (
        <article key={m._id}>
          <Link to={"/movie/" + m._id}>
            <Art loading="lazy" src={m.poster} alt={m.title} />
            <h3>{m.title}</h3>
          </Link>
          <Like movie={m} />
          <p>{m.genres.join(" · ")}</p>
          <small>
            {m.languages.join(" / ")} · {m.certificate}
          </small>
          <div className="row justify-between">
            <Rating m={m} />
            <Link
              className="accent"
              to={
                "/movie/" +
                m._id +
                (m.status === "Now Showing" ? "?book=1" : "")
              }
            >
              {m.status === "Now Showing" ? "Book" : "Details"} →
            </Link>
          </div>
        </article>
      ))}
    </div>
  ) : (
    <p>No movies here yet.</p>
  );
}
function Shelf({ title, url, limit = 5 }) {
  const [data, , err] = useData(url);
  return (
    <section>
      <div className="row justify-between">
        <h2>{title}</h2>
        <Link className="accent row" to={url}>
          View all <ArrowRight size={16} />
        </Link>
      </div>
      {data ? (
        <Cards items={data.items.slice(0, limit)} />
      ) : (
        <State error={err} />
      )}
    </section>
  );
}
const now = "/movies?status=Now+Showing";
export function Home() {
  const [data, , err] = useData(now),
    [i, set] = useState(0);
  const movies = data?.items.slice(0, 4),
    m = movies?.[i];
  return (
    <>
      {m ? (
        <div className="hero">
          <Art src={m.backdrop} />
          <div className="copy">
            <b className="eyebrow">● &nbsp; NOW SHOWING</b>
            <h1>{m.title}</h1>
            <div className="row">
              <Rating m={m} />
              <span className="badge">{m.certificate}</span>
              {duration(m.minutes)} · {m.languages.join(" / ")}
            </div>
            <p>
              {m.genres.join(" • ")} &nbsp; | &nbsp; {m.formats.join(" · ")}
            </p>
            <p>{m.synopsis}</p>
            <div className="row">
              <Link className="btn primary" to={"/movie/" + m._id + "?book=1"}>
                <Ticket />
                Book Tickets
              </Link>
              <Link className="btn" to={"/movie/" + m._id}>
                View Details
              </Link>
            </div>
          </div>
          <div className="arrows row">
            <button
              aria-label="Previous film"
              onClick={() => set((i + movies.length - 1) % movies.length)}
            >
              <ChevronLeft />
            </button>
            {movies.map((x, n) => (
              <button
                key={x._id}
                className={"dot " + (i === n ? "current" : "")}
                aria-label={x.title}
                onClick={() => set(n)}
              />
            ))}
            <button
              aria-label="Next film"
              onClick={() => set((i + 1) % movies.length)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      ) : (
        <State error={err || (data ? "No featured films" : "")} />
      )}
      <Shelf title="Now Showing" url={now} />
      <Shelf title="Coming Soon" url="/movies?status=Coming+Soon" />
      {["languages", "genres"].map((k) => (
        <section key={k}>
          <h2>Browse by {k === "languages" ? "Language" : "Genre"}</h2>
          <div className="row">
            {filters[k].map((x) => (
              <Link className="btn" key={x} to={"/movies?" + k + "=" + x}>
                {x}
              </Link>
            ))}
          </div>
        </section>
      ))}
      <Shelf title="Recommended Movies" url={now + "&sort=rating"} />
      <Shelf title="Popular Movies" url={now + "&sort=sold"} />
      <Theatres short />
    </>
  );
}
export function Movies() {
  const [q, set] = useSearchParams(),
    [search, type] = useState(q.get("search") || "");
  function update(k, v) {
    const next = new URLSearchParams(q);
    next.delete("page");
    if (v) next.set(k, v);
    else next.delete(k);
    set(next, { replace: true });
  }
  useEffect(() => {
    const t = setTimeout(() => {
      if (search.trim() !== (q.get("search") || ""))
        update("search", search.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [search]);
  const [data, , err] = useData("/movies?" + q),
    p = Number(q.get("page") || 1);
  return (
    <>
      <h2>Movies</h2>
      <div className="row filters">
        <input
          autoFocus
          aria-label="Search"
          placeholder="Search movies…"
          value={search}
          onChange={(e) => type(e.target.value)}
        />
        {Object.entries(filters).map(([k, values]) => (
          <Select
            key={k}
            label={k}
            values={values}
            value={q.get(k) || ""}
            onChange={(v) => update(k, v)}
          />
        ))}
        <button
          onClick={() => {
            set({});
            type("");
          }}
        >
          Reset
        </button>
      </div>
      {data ? (
        <>
          <Cards items={data.items} />
          <div className="row">
            <button disabled={p === 1} onClick={() => update("page", p - 1)}>
              Previous
            </button>
            Page {p}
            <button
              disabled={p * 12 >= data.total}
              onClick={() => update("page", p + 1)}
            >
              Next
            </button>
          </div>
        </>
      ) : (
        <State error={err} />
      )}
    </>
  );
}
export function Wishlist() {
  const { user } = useApp();
  const [data, , err] = useData("/wishlist?ids=" + user.wishlist.join(","));
  return (
    <>
      <h2>Wishlist</h2>
      {data ? <Cards items={data} /> : <State error={err} />}
    </>
  );
}
export function Theatres({ short }) {
  const { city } = useApp(),
    [items, , err] = useData("/theatres?city=" + encodeURIComponent(city)),
    [id, set] = useState("");
  return (
    <section>
      <h2>
        {short ? "Popular theatres" : "Theatres"} in {city}
      </h2>
      {items ? (
        items.length ? (
          items.map((x) => (
            <div key={x._id} className="panel row justify-between">
              <div>
                <h3 className="row">
                  <MapPin />
                  {x.name}
                </h3>
                <p>
                  {x.address} · {x.amenities.join(" · ")}
                </p>
              </div>
              {short ? (
                <Link className="btn" to="/theatres">
                  Theatres
                </Link>
              ) : (
                <button onClick={() => set(x._id)}>Showtimes</button>
              )}
            </div>
          ))
        ) : (
          <p>No theatres available.</p>
        )
      ) : (
        <State error={err} />
      )}
      {!short && <Times theatre={id} />}
    </section>
  );
}
function Times({ movie = "", theatre = "" }) {
  const { city } = useApp(),
    [date, pick] = useState(day()),
    [f, set] = useState({});
  const [data, , err] = useData(
    "/shows?" +
      new URLSearchParams({
        date,
        city,
        ...(movie ? { movie } : {}),
        ...(theatre ? { theatre } : {}),
      }),
    30000,
  );
  const rows = data?.filter((x) =>
    Object.entries(f).every(
      ([k, v]) =>
        !v ||
        (k === "Time"
          ? ["Morning", "Afternoon", "Evening", "Night"][
              [12, 16, 20, 24].findIndex(
                (h) =>
                  new Date(+new Date(x.start) + 19800000).getUTCHours() < h,
              )
            ] === v
          : k === "Max ₹"
            ? Math.min(...x.layout.prices) <= v * 100
            : x[k] === v),
    ),
  );
  return (
    <section id="times">
      <h2>Showtimes · {city}</h2>
      <div className="row">
        {Array.from({ length: 7 }, (_, i) => (
          <button
            key={i}
            className={date === day(i) ? "primary" : ""}
            onClick={() => pick(day(i))}
          >
            {i
              ? new Date(day(i)).toLocaleDateString("en-IN", {
                  weekday: "short",
                  day: "numeric",
                  timeZone: "Asia/Kolkata",
                })
              : "Today"}
          </button>
        ))}
      </div>
      <div className="row my-4">
        {Object.entries({
          language: filters.languages,
          format: filters.formats,
          Time: ["Morning", "Afternoon", "Evening", "Night"],
          "Max ₹": [150, 200, 250, 350],
        }).map(([k, v]) => (
          <Select
            key={k}
            label={k}
            values={v}
            value={f[k] || ""}
            onChange={(value) => set({ ...f, [k]: value })}
          />
        ))}
      </div>
      {!rows ? (
        <State error={err} />
      ) : !rows.length ? (
        <p>No shows match this selection. Try another date.</p>
      ) : (
        rows.map((s) => (
          <div className="panel row justify-between" key={s._id}>
            <div>
              <h3>
                {!movie && s.movie.title + " · "}
                {s.theatre.name}
              </h3>
              <p>
                {s.theatre.amenities.join(" · ")} · {s.screen.name}
              </p>
              <small>
                {s.language} · {s.format} · From{" "}
                {money(Math.min(...s.layout.prices))}
              </small>
            </div>
            <div>
              <p>
                {s.status} · {s.available} seats
              </p>
              {s.status !== "Closed" && s.available > 0 && (
                <Link className="btn time" to={"/seats/" + s._id}>
                  {when(s.start, true)}
                </Link>
              )}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
function Reviews({ movie, reload }) {
  const { user } = useApp(),
    [p, page] = useState(1),
    [stars, rate] = useState(5),
    [text, write] = useState(""),
    [busy, run] = useAction();
  const path = "/movies/" + movie._id + "/reviews",
    [items, refresh, error] = useData(path + "?page=" + p);
  const save = (remove) =>
    run(async () => {
      if (remove) await api.delete(path);
      else await api.put(path, { stars: Number(stars), text });
      write("");
      refresh();
      reload();
      toast.success("Reviews updated");
    });
  return (
    <section>
      <h2>Reviews ({movie.count})</h2>
      {user && (
        <div className="row">
          <Select
            label="Stars"
            all={false}
            values={[1, 2, 3, 4, 5]}
            value={stars}
            onChange={rate}
          />
          <input
            placeholder="Review after watching"
            value={text}
            onChange={(e) => write(e.target.value)}
          />
          <button disabled={busy} onClick={() => save(false)}>
            Save review
          </button>
        </div>
      )}
      {items ? (
        items.length ? (
          items.map((r) => (
            <div className="panel" key={r._id}>
              {r.user.name} · {r.stars}/5<p>{r.text}</p>
              {user?._id === r.user._id && (
                <div className="row">
                  <button
                    onClick={() => {
                      write(r.text);
                      rate(r.stars);
                    }}
                  >
                    Edit
                  </button>
                  <button onClick={() => save(true)}>Delete</button>
                </div>
              )}
            </div>
          ))
        ) : (
          <p>No reviews yet.</p>
        )
      ) : (
        <State error={error} />
      )}
      {p > 1 && <button onClick={() => page(p - 1)}>Previous</button>}
      {p * 5 < movie.count && <button onClick={() => page(p + 1)}>Next</button>}
    </section>
  );
}
export function Detail() {
  const { id } = useParams(),
    [q] = useSearchParams(),
    [m, reload, error] = useData("/movies/" + id);
  useEffect(() => {
    if (m && q.has("book")) document.getElementById("times")?.scrollIntoView();
  }, [!!m, id, q]);
  if (!m) return <State error={error} />;
  return (
    <>
      <div className="hero detail">
        <Art src={m.backdrop} />
        <Art className="poster" src={m.poster} />
        <div className="copy">
          <h1>{m.title}</h1>
          <Rating m={m} /> · {m.certificate} · {duration(m.minutes)} ·{" "}
          {m.release.slice(0, 10)}
          <p>
            {m.genres.join(" / ")} · {m.languages.join(" / ")} ·{" "}
            {m.formats.join(" / ")}
          </p>
          <p>{m.synopsis}</p>
          <p>
            Directed by {m.director} · {m.cast.join(", ")}
          </p>
          <div className="row">
            {m.status === "Now Showing" ? (
              <a className="btn primary" href="#times">
                Book Tickets
              </a>
            ) : (
              "Coming soon"
            )}
            <Like movie={m} />
          </div>
        </div>
      </div>
      {m.status === "Now Showing" && <Times movie={id} />}
      <Reviews movie={m} reload={reload} />
    </>
  );
}
