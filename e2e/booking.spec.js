const { test, expect } = require("@playwright/test");
const shot = (page, name) =>
  page.screenshot({ path: "test-results/screenshots/" + name + ".png" });
const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).click({ timeout: 8000 });
async function login(page, email, password) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await click(page, "Sign in");
  await expect(page.locator("h1")).toBeVisible();
}
test("guest protection and mobile seat layout", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/admin");
  await expect(page).toHaveURL(/login/);
  await page.goto("/");
  await page.getByRole("link", { name: "Book Tickets" }).click();
  await page.locator("#times button").nth(3).click();
  await page.locator(".time").first().click();
  await click(page, "A1 Available");
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360);
  await expect(page.getByText("Sign in to reserve")).toBeVisible();
  await shot(page, "mobile-seats");
});
test("desktop registration to refund", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await shot(page, "home");
  await page.getByLabel("City").selectOption("Mumbai");
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Test Viewer");
  await page.getByLabel("Email").fill("viewer@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Pass12345");
  await page.getByLabel("Confirm password").fill("Pass12345");
  await click(page, "Register");
  await page
    .getByRole("link", { name: "Book Tickets" })
    .click({ timeout: 9000 });
  await expect(page.getByText("Showtimes · Mumbai")).toBeVisible();
  await page.locator("#times button").nth(1).click();
  await page.locator(".time").first().click({ timeout: 8000 });
  await click(page, "A1 Available");
  await shot(page, "seats");
  await click(page, "Continue");
  await expect(page.getByRole("timer")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("button", { name: /Pay ₹/ }).click();
  await expect(page.getByText("Booking confirmed")).toBeVisible();
  await shot(page, "ticket");
  const pending = page.waitForEvent("download");
  await click(page, "Download PDF");
  const file = await pending;
  const path = await file.path();
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = await getDocument({
    data: new Uint8Array(require("node:fs").readFileSync(path)),
  }).promise;
  expect(pdf.numPages).toBe(1);
  const sheet = await pdf.getPage(1);
  const content = (await sheet.getTextContent()).items
    .map((i) => i.str)
    .join(" ");
  for (const text of [
    "CONFIRMED",
    "A1",
    "INR",
    "BOOKING ID",
    page.url().split("/").pop(),
  ])
    expect(content).toContain(text);
  await pdf.destroy();
  await file.saveAs("test-results/sample.pdf");
  page.once("dialog", (d) => d.accept());
  await click(page, "Cancel booking");
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
test("mobile search, wishlist, history and logout", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "anika@cineora.test", "CustomerTest123");
  await shot(page, "mobile");
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 390);
  await page.getByRole("link", { name: "Movies", exact: true }).click();
  await page.getByPlaceholder("Search movies…").fill("Afterlight");
  await expect(page.locator("article")).toHaveCount(1);
  await click(page, "Save Afterlight");
  await expect(page.getByLabel("Remove Afterlight")).toBeVisible();
  await page.goto("/wishlist");
  await expect(page.locator("article")).toHaveCount(1);
  await page.goto("/bookings");
  await click(page, "Completed");
  await expect(page.getByText("Afterlight").first()).toBeVisible();
  await page.goto("/account");
  await click(page, "Log out");
  await expect(page).toHaveURL(/login/);
});
test("admin dashboard, movie and show creation", async ({ page }) => {
  await login(page, "admin@example.test", "CinemaTest123");
  await page.goto("/admin");
  await expect(page.getByText("customers", { exact: true })).toBeVisible();
  await shot(page, "admin");
  await click(page, "movies");
  await click(page, "Add movie");
  for (const [key, val] of Object.entries({
    title: "Sunfall",
    director: "Dee",
    cast: "One, Two",
    synopsis: "A special film.",
    release: "2020-01-01",
  }))
    await page.getByLabel(key, { exact: true }).fill(val);
  await click(page, "Save");
  await expect(page.getByText(/Sunfall/).first()).toBeVisible();
  await click(page, "shows");
  await click(page, "Add show");
  await page
    .getByRole("combobox", { name: "movie", exact: true })
    .selectOption({ label: "Sunfall" });
  await page
    .getByRole("combobox", { name: "screen", exact: true })
    .selectOption({ index: 1 });
  await page.getByLabel("start (IST)").fill("2035-12-31T14:00");
  await click(page, "Save");
  await expect(page.getByText(/2035/).first()).toBeVisible();
});
test("two browser sessions compete for one seat", async ({ browser }) => {
  const pages = await Promise.all([browser.newPage(), browser.newPage()]);
  await Promise.all(
    pages.map(async (p, i) => {
      await login(
        p,
        (i ? "dev" : "anika") + "@cineora.test",
        "CustomerTest123",
      );
      await p.getByRole("link", { name: "Book Tickets" }).click();
      await p.locator("#times button").nth(2).click();
      await p.locator(".time").first().click();
      await click(p, "B2 Available");
    }),
  );
  const replies = pages.map((p) =>
    p.waitForResponse((r) => r.url().endsWith("/holds")),
  );
  await Promise.all(pages.map((p) => click(p, "Continue")));
  expect((await Promise.all(replies)).map((x) => x.status()).sort()).toEqual([
    201, 409,
  ]);
  await Promise.all(pages.map((p) => p.close()));
});
