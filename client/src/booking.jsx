import React, { useState, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import {
  useAction,
  useData,
  useApp,
  api,
  money,
  when,
  State,
  Art,
  tiers,
} from "./core";
import toast from "react-hot-toast";
export function SeatMap({ show, selected, toggle }) {
  return (
    <div className="map">
      <div className="screen">SCREEN</div>
      {Array.from({ length: show.layout.rows }, (_, r) => {
        const row = String.fromCharCode(65 + r),
          first = show.seats[row + 1],
          prev = show.seats[String.fromCharCode(64 + r) + 1];
        return (
          <div key={row}>
            {prev?.tier !== first.tier && (
              <p>
                {tiers[first.tier]} · {money(first.price)}
              </p>
            )}
            <div className="seatrow">
              <b>{row}</b>
              {Array.from({ length: show.layout.columns }, (_, j) => {
                const k = row + (j + 1),
                  s = show.seats[k],
                  state = selected.includes(k) ? "Selected" : s.state;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-label={k + " " + state}
                    aria-pressed={state === "Selected"}
                    className={"seat " + state}
                    style={{ marginLeft: j === show.layout.aisle ? "4%" : 0 }}
                    disabled={
                      s.state !== "Available" || show.status === "Closed"
                    }
                    onClick={() => toggle(k)}
                  >
                    {j + 1}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="row justify-center my-6">
        {["Available", "Selected", "Held", "Booked"].map((x) => (
          <small key={x} className="row">
            <i className={"seat " + x} />
            {x}
          </small>
        ))}
      </div>
    </div>
  );
}
export function Seats() {
  const { id } = useParams(),
    nav = useNavigate(),
    { user } = useApp(),
    [s, refresh, error] = useData("/shows/" + id + "/seats", 6000),
    [keys, set] = useState([]),
    [busy, run] = useAction();
  useEffect(() => {
    if (s) set((old) => old.filter((k) => s.seats[k]?.state === "Available"));
  }, [s]);
  if (!s) return <State error={error} />;
  function toggle(k) {
    if (keys.includes(k)) set(keys.filter((x) => x !== k));
    else if (keys.length < 6) set([...keys, k]);
    else toast.error("Choose up to six seats");
  }
  return (
    <>
      <h2>{s.movie.title}</h2>
      <p>
        {s.theatre.name} · {s.screen.name} · {when(s.start)} IST · {s.language}{" "}
        · {s.format}
      </p>
      <SeatMap show={s} selected={keys} toggle={toggle} />
      <div className="panel row justify-between summary">
        <div>
          {keys.join(", ") || "Select up to six seats"}
          <h3>
            {money(keys.reduce((a, k) => a + s.seats[k].price, 0))} before fees
          </h3>
        </div>
        {s.status === "Closed" ? (
          "Closed"
        ) : !user ? (
          <Link
            className="btn primary"
            state={{ from: "/seats/" + id }}
            to="/login"
          >
            Sign in to reserve
          </Link>
        ) : (
          <button
            className="primary"
            disabled={!keys.length || busy}
            onClick={() =>
              run(async () => {
                try {
                  const h = await api.post("/holds", { show: id, seats: keys });
                  nav("/checkout/" + h.data.data._id);
                } finally {
                  refresh();
                }
              })
            }
          >
            {busy ? "Reserving…" : "Continue"}
          </button>
        )}
      </div>
    </>
  );
}
function Summary({ b }) {
  const d = b.details;
  return (
    <div className="row">
      <Art src={d.poster} className="thumb" />
      <div>
        <h3>{d.title}</h3>
        <p>
          {d.theatre} · {d.screen}
        </p>
        <p>
          {when(b.start)} IST · {d.language} {d.format}
        </p>
        <strong>
          {b.seats.map((k, i) => k + " " + tiers[d.tiers[i]]).join(", ")}
        </strong>
        <p>
          {b.seats.length} ticket(s) · {money(b.total)}
        </p>
      </div>
    </div>
  );
}
export function Clock({ h }) {
  const [end] = useState(
      () => Date.now() + new Date(h.expires).getTime() - h.now,
    ),
    [now, set] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.ceil((end - now) / 1000));
  return (
    <strong role="timer">
      {s
        ? Math.floor(s / 60) +
          ":" +
          String(s % 60).padStart(2, "0") +
          " remaining"
        : "Reservation expired"}
    </strong>
  );
}
export function Checkout() {
  const { id } = useParams(),
    [h, , error] = useData("/holds/" + id),
    nav = useNavigate(),
    [busy, run] = useAction();
  if (!h)
    return (
      <>
        <State error={error} />
        {error && <Link to="/movies">Find another show</Link>}
      </>
    );
  function pay(outcome) {
    run(async () => {
      const b = (await api.post("/bookings/confirm", { hold: id, outcome }))
        .data.data;
      if (b.ticket) nav("/ticket/" + b._id, { replace: true });
      else {
        toast.error("Payment " + b.outcome + " · seats released");
        nav("/seats/" + b.show, { replace: true });
      }
    });
  }
  return (
    <div className="narrow">
      <h2>Checkout</h2>
      <div className="panel">
        <Clock h={h} />
        <Summary b={h} />
        <hr />
        <p>
          Tickets {money(h.subtotal)} + convenience fee {money(h.fee)}
        </p>
        <h3>Total {money(h.total)}</h3>
      </div>
      <h3>Simulated payment</h3>
      <p>No money will be charged. Choose a demo outcome.</p>
      <div className="row">
        {["success", "failed", "cancelled", "timeout"].map((x) => (
          <button
            disabled={busy}
            key={x}
            className={x === "success" ? "primary" : ""}
            onClick={() => pay(x)}
          >
            {x === "success" ? "Pay " + money(h.total) : x}
          </button>
        ))}
      </div>
    </div>
  );
}
export function Ticket() {
  const qr = React.useRef(null);
  const { id } = useParams(),
    [b, reload, error] = useData("/bookings/" + id),
    [busy, run] = useAction();
  if (!b) return <State error={error} />;
  const active = b.status === "confirmed";
  return (
    <div className="narrow">
      <div className="panel ticket">
        <b className="brand">◖ CINEORA</b>
        <h2>{active ? "Booking confirmed" : "Cancelled"}</h2>
        <Summary b={b} />
        <hr />
        <p>Booking ID {id}</p>
        <strong>{active ? "Paid" : "Refunded"} · Simulation</strong>
        <QRCodeSVG value={b.ticket} size={148} marginSize={3} />
        <small>{b.ticket}</small>
      </div>
      <div className="row noPrint">
        <QRCodeCanvas
          hidden
          ref={qr}
          value={b.ticket}
          size={600}
          marginSize={4}
        />
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const { downloadTicket } = await import("./ticketPdf");
              await downloadTicket(b, qr.current);
            })
          }
        >
          Download PDF
        </button>
        <button onClick={() => window.print()}>Print ticket</button>
        <Link to="/bookings">My bookings</Link>
        {active && Date.parse(b.start) > Date.now() + 7200000 && (
          <button
            disabled={busy}
            onClick={() => {
              if (confirm("Cancel this booking and simulate a full refund?"))
                run(async () => {
                  await api.patch("/bookings/" + id + "/cancel");
                  reload();
                });
            }}
          >
            Cancel booking
          </button>
        )}
      </div>
      <p>Cancellation closes two hours before showtime.</p>
    </div>
  );
}
export function History() {
  const [list, , error] = useData("/bookings/me"),
    [tab, set] = useState("Upcoming");
  const rows = list?.filter(
    (b) =>
      (b.status === "cancelled"
        ? "Cancelled"
        : Date.parse(b.end) <= Date.now()
          ? "Completed"
          : "Upcoming") === tab,
  );
  return (
    <>
      <h2>My bookings</h2>
      <div className="row">
        {["Upcoming", "Completed", "Cancelled"].map((x) => (
          <button
            key={x}
            onClick={() => set(x)}
            className={tab === x ? "primary" : ""}
          >
            {x}
          </button>
        ))}
      </div>
      {!list ? (
        <State error={error} />
      ) : rows.length ? (
        rows.map((b) => (
          <div className="panel row justify-between" key={b._id}>
            <Summary b={b} />
            <Link className="btn" to={"/ticket/" + b._id}>
              {b.status === "confirmed" ? "Paid" : "Refunded"} · View ticket
            </Link>
          </div>
        ))
      ) : (
        <p>No {tab.toLowerCase()} bookings.</p>
      )}
    </>
  );
}
