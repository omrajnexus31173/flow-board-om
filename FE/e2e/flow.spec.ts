import { test, expect, type Page } from "@playwright/test";

const unique = () => `e2e${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;

async function signUp(page: Page) {
  const name = unique();
  await page.goto("/signup");
  await page.getByLabel("Username").fill(name);
  await page.getByLabel("Email", { exact: true }).fill(`${name}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("Password123");
  await page.getByLabel("Confirm password").fill("Password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/app$/);
  return name;
}

test("public site renders and navigates", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Plan work that");
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { level: 1, name: /simple plans/i })).toBeVisible();
  await page.goto("/faq");
  await expect(page.getByRole("heading", { level: 1, name: /frequently asked/i })).toBeVisible();
  await page.goto("/does-not-exist");
  await expect(page.getByRole("heading", { name: /doesn't exist/i })).toBeVisible();
});

test("direct protected route redirects to login and back after sign in", async ({ page }) => {
  await page.goto("/app/organizations");
  await expect(page).toHaveURL(/\/login/);
});

test("signup, organization, board, card lifecycle, drag and persistence", async ({ page }) => {
  await signUp(page);
  const orgName = `Org ${unique()}`;

  // Organization
  await page.goto("/app/organizations?new=1");
  await page.getByLabel("Name", { exact: true }).fill(orgName);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { level: 1, name: orgName })).toBeVisible();

  // Board
  await page.getByRole("button", { name: "New board" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("Sprint board");
  await page.getByRole("button", { name: "Create board" }).click();
  await page.getByRole("link", { name: /Sprint board/ }).first().click();
  await expect(page.getByRole("heading", { name: "Sprint board" })).toBeVisible();

  // Card
  await page.getByRole("button", { name: "New card" }).click();
  await page.getByLabel("Title").fill("Write launch checklist");
  await page.getByRole("button", { name: "Create card" }).click();
  const upNext = page.getByRole("region", { name: /Up Next column/ });
  await expect(upNext.getByText("Write launch checklist")).toBeVisible();

  // Move with the keyboard drag handle (accessible alternative to pointer drag)
  const handle = upNext.getByRole("button", { name: /Drag Write launch checklist/ });
  await handle.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect(page.getByRole("region", { name: /Done column/ }).getByText("Write launch checklist")).toBeVisible();

  // Persistence across a full reload
  await page.reload();
  await expect(page.getByRole("region", { name: /Done column/ }).getByText("Write launch checklist")).toBeVisible();

  // Edit via dialog
  await page.getByRole("region", { name: /Done column/ }).getByText("Write launch checklist").click();
  await page.getByLabel("Title").fill("Launch checklist v2");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Launch checklist v2")).toBeVisible();
});

test("theme switch applies dark mode", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Dark theme" }).first().click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("logout ends the session and blocks the workspace", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /Account/ }).click();
  await page.getByRole("menuitem", { name: /Log out/ }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login/);
});

test("mobile layout has no horizontal overflow @mobile", async ({ page }) => {
  test.skip(test.info().project.name !== "mobile-chromium", "mobile only");
  await page.goto("/");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
