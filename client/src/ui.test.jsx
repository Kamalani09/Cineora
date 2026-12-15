// @vitest-environment jsdom
import React from "react";
import { test, expect, afterEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  act,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Context, State, api } from "./core";
import { Account, Login } from "./account";
import { Seats, Checkout, Clock } from "./booking";
import { Movies, Cards } from "./catalog";
const wrap = (child) =>
  render(
    <MemoryRouter>
      <Context.Provider value={{ user: { wishlist: [] } }}>
        {child}
      </Context.Provider>
    </MemoryRouter>,
  );
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
test("password changes expose accessible length and UTF-8 limits", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: { data: { items: [] } } });
  wrap(<Account />);
  const field = screen.getByLabelText("New password");
  const submit = screen.getByRole("button", { name: "Update Password" });
  expect(screen.getByLabelText("Current password").required).toBe(true);
  const feedback = document.getElementById(
    field.getAttribute("aria-describedby"),
  );
  fireEvent.change(field, { target: { value: "short" } });
  expect(field.getAttribute("aria-invalid")).toBe("true");
  expect(feedback.textContent).toContain("8 characters");
  expect(submit.disabled).toBe(true);
  fireEvent.change(field, { target: { value: "é".repeat(37) } });
  expect(feedback.textContent).toContain("72 bytes");
  expect(submit.disabled).toBe(true);
  fireEvent.change(field, { target: { value: "Str0ngP@ss" } });
  expect(field.getAttribute("aria-invalid")).toBe("false");
  expect(submit.disabled).toBe(false);
  await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
});
test("login validates email", async () => {
  wrap(<Login />);
  fireEvent.click(screen.getByRole("button"));
  expect(await screen.findByText(/invalid email/i)).toBeTruthy();
});
test("registration checks password match", async () => {
  wrap(<Login signup />);
  for (const [label, value] of Object.entries({
    "Full name": "Raja",
    Email: "ok@test.com",
    Password: "password",
    "Confirm password": "no",
  }))
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole("button"));
  expect(await screen.findByText("Passwords must match")).toBeTruthy();
});
const film = {
  _id: "a",
  title: "Sky",
  poster: "/a",
  languages: ["Hindi"],
  genres: ["Drama"],
  status: "Now Showing",
};
test("card renders title, art and booking link", () => {
  wrap(<Cards items={[film]} />);
  expect(screen.getByAltText("Sky")).toBeTruthy();
  expect(screen.getByText(/Book/).getAttribute("href")).toContain("book=1");
});
test("search debounce and filter", async () => {
  const get = vi
    .spyOn(api, "get")
    .mockResolvedValue({ data: { data: { items: [], total: 0 } } });
  wrap(<Movies />);
  fireEvent.change(screen.getByPlaceholderText("Search movies…"), {
    target: { value: "Sky" },
  });
  await waitFor(() => expect(get).toHaveBeenCalledWith("/movies?search=Sky"));
  fireEvent.change(screen.getByLabelText("languages"), {
    target: { value: "Hindi" },
  });
  await waitFor(() =>
    expect(get).toHaveBeenCalledWith("/movies?search=Sky&languages=Hindi"),
  );
});
test("seat limit, subtotal and deselection", async () => {
  const seats = Object.fromEntries(
    Array.from({ length: 7 }, (_, i) => [
      "A" + (i + 1),
      { price: 15000, tier: 0, state: "Available" },
    ]),
  );
  vi.spyOn(api, "get").mockResolvedValue({
    data: {
      data: {
        seats,
        layout: { rows: 1, columns: 7 },
        movie: {},
        theatre: {},
        screen: {},
      },
    },
  });
  wrap(<Seats />);
  for (const el of await screen.findAllByRole("button", { name: /Available/ }))
    fireEvent.click(el);
  expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(6);
  expect(screen.getByText(/₹900/)).toBeTruthy();
  fireEvent.click(screen.getByLabelText("A1 Selected"));
  expect(screen.getByText(/₹750/)).toBeTruthy();
});
test("server relative expiry", () => {
  vi.useFakeTimers();
  wrap(<Clock h={{ now: 1000, expires: 3000 }} />);
  expect(screen.getByText(/0:02/)).toBeTruthy();
  act(() => vi.advanceTimersByTime(2500));
  expect(screen.getByText(/expired/)).toBeTruthy();
});
test("checkout uses quoted total", async () => {
  vi.spyOn(api, "get").mockResolvedValue({
    data: {
      data: {
        details: { tiers: [0] },
        seats: ["A1"],
        subtotal: 15000,
        total: 17000,
        fee: 2000,
        now: 0,
        expires: 300000,
      },
    },
  });
  wrap(<Checkout />);
  expect(await screen.findByText("Pay ₹170")).toBeTruthy();
});
test("loading and error states", () => {
  render(<State />);
  expect(screen.getByRole("status")).toBeTruthy();
  render(<State error="Try again" />);
  expect(screen.getByRole("alert").textContent).toBe("Try again");
});
