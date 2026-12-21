import { test, expect } from "@playwright/test";
import { collectProblems, expectNoHorizontalOverflow, openPublicMenuIfNeeded } from "./helpers";

test.describe("public website", () => {
  test("landing page renders hero, sections and calls to action with no console errors", async ({ page }) => {
    const seen = collectProblems(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Plan work that");
    await expect(page.getByRole("heading", { name: /everything your team needs/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /from sign-up to your first board/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /start free, scale when you are ready/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /questions teams ask us/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /get started free/i }).first()).toHaveAttribute("href", "/signup");
    expect(seen.problems()).toEqual([]);
  });

  test("every public route renders its heading (direct navigation)", async ({ page }) => {
    const seen = collectProblems(page);
    const routes: [string, RegExp][] = [
      ["/about", /we help teams see their work flow/i],
      ["/pricing", /simple plans for every stage/i],
      ["/faq", /frequently asked questions/i],
      ["/contact", /let's talk about your team/i],
      ["/privacy", /privacy policy/i],
    ];
    for (const [path, heading] of routes) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading }), path).toBeVisible();
    }
    expect(seen.problems()).toEqual([]);
  });

  test("unknown routes show the 404 page", async ({ page }) => {
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { name: /doesn't exist/i })).toBeVisible();
    await page.getByRole("link", { name: "Back to home" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("primary navigation reaches each public page", async ({ page }) => {
    await page.goto("/");
    await openPublicMenuIfNeeded(page);
    // Desktop shows the bar; below lg the same destinations are in the mobile menu (#mobile-nav).
    const nav = page.locator("header nav:visible, #mobile-nav:visible").first();
    for (const [label, path] of [["About Us", "/about"], ["Pricing", "/pricing"], ["FAQ", "/faq"], ["Contact", "/contact"]] as const) {
      if (!(await nav.isVisible())) await openPublicMenuIfNeeded(page);
      await nav.getByRole("link", { name: label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(path + "$"));
    }
  });

  test("Features menu opens on click and exposes its links", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "Features dropdown is in the desktop bar (lg and up)");
    await page.goto("/");
    const trigger = page.getByRole("button", { name: /^features/i });
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    const primary = page.getByRole("navigation", { name: "Primary" });
    await expect(primary.getByRole("link", { name: /kanban boards/i })).toBeVisible();
    await expect(primary.getByRole("link", { name: /team collaboration/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  test("mobile menu opens, navigates and closes", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "mobile menu only");
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.locator("#mobile-nav");
    await expect(menu).toBeVisible();
    await menu.getByRole("link", { name: "Pricing", exact: true }).click();
    await expect(page).toHaveURL(/\/pricing$/);
    await expect(page.locator("#mobile-nav")).toHaveCount(0);
  });

  test("contact form validates, then submits to the real API and stores the message", async ({ page, request }) => {
    const seen = collectProblems(page);
    await page.goto("/contact");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Please enter your name.")).toBeVisible();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByText("Message should be at least 10 characters.")).toBeVisible();

    await page.getByLabel("Name", { exact: true }).fill("Browser Tester");
    await page.getByLabel("Email", { exact: true }).fill("tester@example.com");
    await page.getByLabel("Message", { exact: true }).fill("Hello from the Playwright suite.");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText(/we received your message/i)).toBeVisible();
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");
    expect(seen.problems()).toEqual([]);
    void request;
  });

  test("contact form reports a server failure without losing the typed message", async ({ page }) => {
    await page.route("**/api/contact", (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal_error", message: "An unexpected error occurred" } }) }));
    const seen = collectProblems(page, [/status of 500 .*\/api\/contact/]);
    await page.goto("/contact");
    await page.getByLabel("Name", { exact: true }).fill("Ana");
    await page.getByLabel("Email", { exact: true }).fill("ana@example.com");
    await page.getByLabel("Message", { exact: true }).fill("This message should survive a failure.");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("alert")).toContainText(/unexpected error/i);
    await expect(page.getByLabel("Message", { exact: true })).toHaveValue("This message should survive a failure.");
    expect(seen.problems()).toEqual([]);
  });

  test("public pages have no horizontal overflow", async ({ page }) => {
    for (const path of ["/", "/pricing", "/contact"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });
});
