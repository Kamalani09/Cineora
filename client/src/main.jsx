import React, { useState, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  Navigate,
  useLocation,
} from "react-router-dom";
import { Search, Heart, MapPin, Clapperboard } from "lucide-react";
import { Toaster } from "react-hot-toast";
import { Context, useApp, restore, State, Select, useData } from "./core";
import { Home, Movies, Detail, Theatres, Wishlist } from "./catalog";
import { Seats, Checkout, History, Ticket } from "./booking";
import { Account, Login } from "./account";
import "@fontsource/inter/400.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/900.css";
import "./style.css";
const Admin = lazy(() => import("./admin"));
function Guard({ children, admin }) {
  const { user } = useApp(),
    loc = useLocation();
  if (user === undefined) return <State />;
  if (!user)
    return <Navigate replace to="/login" state={{ from: loc.pathname }} />;
  return admin && user.role !== "admin" ? <Navigate to="/" /> : children;
}
function App() {
  const [user, setUser] = useState(),
    [city, set] = useState(localStorage.city || "Hyderabad"),
    loc = useLocation(),
    [halls] = useData("/theatres");
  useEffect(() => {
    restore()
      .then(setUser)
      .catch(() => setUser(null));
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  return (
    <Context.Provider value={{ user, setUser, city }}>
      <Toaster />
      <header>
        <nav>
          <Link className="brand" to="/">
            <span>
              <Clapperboard size={18} />
            </span>
            CINEORA
          </Link>
          <div className="links">
            {["Home", "Movies", "Theatres"].map((x) => (
              <NavLink key={x} to={x === "Home" ? "/" : "/" + x.toLowerCase()}>
                {x}
              </NavLink>
            ))}
            {user?.role === "admin" && <Link to="/admin">Admin</Link>}
          </div>
          <Link aria-label="Search movies" to="/movies">
            <Search />
          </Link>
          <div className="location">
            <MapPin size={17} />
            <Select
              label="City"
              all={false}
              values={[...new Set([city, ...(halls || []).map((h) => h.city)])]}
              value={city}
              onChange={(v) => {
                localStorage.city = v;
                set(v);
              }}
            />
          </div>
          <Link aria-label="Wishlist" to="/wishlist">
            <Heart />
          </Link>
          <Link className="btn primary" to={user ? "/account" : "/login"}>
            {user ? user.name.split(" ")[0] : "Sign In"}
          </Link>
        </nav>
      </header>
      <main>
        <Suspense fallback={<State />}>
          <Routes>
            {Object.entries({
              "/": <Home />,
              "/movies": <Movies />,
              "/theatres": <Theatres />,
              "/movie/:id": <Detail />,
              "/login": <Login key="login" />,
              "/register": <Login key="register" signup />,
              "/seats/:id": <Seats />,
            }).map(([path, element]) => (
              <Route key={path} path={path} element={element} />
            ))}
            {Object.entries({
              "/checkout/:id": <Checkout />,
              "/ticket/:id": <Ticket />,
              "/bookings": <History />,
              "/wishlist": <Wishlist />,
              "/account": <Account />,
              "/admin": <Admin />,
            }).map(([path, el]) => (
              <Route
                key={path}
                path={path}
                element={<Guard admin={path === "/admin"}>{el}</Guard>}
              />
            ))}
            <Route
              path="*"
              element={<Link to="/">Page missing · Go home</Link>}
            />
          </Routes>
        </Suspense>
      </main>
      <footer>
        CINEORA · Your next big-screen experience starts here.
        <p>
          Demonstration only · Fictional listings and simulated payments · All
          times IST
        </p>
      </footer>
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
