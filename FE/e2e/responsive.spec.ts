import { test, expect } from "@playwright/test";
import {
  collectProblems,
  column,
  createBoard,
  createOrg,
  expectNoHorizontalOverflow,
  newAccount,
  openBoard,
  openSidebarIfNeeded,
  signUpViaUI,
} from "./helpers";

test.describe("responsive layout", () => {
  test("public pages have no horizontal overflow at this viewport", async ({ page }) => {
    for (const path of ["/", "/about", "/pricing", "/faq", "/contact", "/privacy", "/login", "/signup"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });

  test("workspace pages have no horizontal overflow and the board is usable", async ({ page }) => {
    const seen = collectProblems(page);
    const account = newAccount("resp");
    await signUpViaUI(page, account);
    await expectNoHorizontalOverflow(page);
    await createOrg(page, "Responsive org");
    await expectNoHorizontalOverflow(page);
    await createBoard(page, "Responsive board");
    await openBoard(page, "Responsive board");
    await expectNoHorizontalOverflow(page);

    // Columns stay usable: at least 200px wide (three side by side on tablet, scrollable on phones).
    const width = await column(page, "Done").evaluate((el) => el.getBoundingClientRect().width);
    expect(width).toBeGreaterThanOrEqual(200);
    expect(seen.problems()).toEqual([]);
  });

  test("sidebar is fixed on desktop and a drawer below the lg breakpoint", async ({ page }, testInfo) => {
    await signUpViaUI(page, newAccount("sidebar"));
    const sidebar = page.locator("aside").first();
    if (testInfo.project.name === "desktop") {
      await expect(sidebar).toBeVisible();
      await expect(page.getByRole("button", { name: "Open navigation" })).toBeHidden();
    } else {
      await expect(sidebar).toBeHidden();
      await openSidebarIfNeeded(page);
      const drawer = page.getByRole("dialog", { name: "Navigation" });
      await expect(drawer).toBeVisible();
      await expect(drawer.getByRole("link", { name: "Organizations" })).toBeVisible();
      await page.getByRole("button", { name: "Close navigation" }).click();
      await expect(drawer).toHaveCount(0);
    }
  });

  test("the org switcher menu fits on screen", async ({ page }) => {
    await signUpViaUI(page, newAccount("switchfit"));
    await createOrg(page, "Fit org");
    await openSidebarIfNeeded(page);
    await page.getByRole("button", { name: /Organization.*Fit org/ }).first().click();
    const menu = page.getByRole("menu").first();
    await expect(menu).toBeVisible();
    const box = await menu.boundingBox();
    const viewport = page.viewportSize();
    expect(box && viewport && box.x >= 0 && box.x + box.width <= viewport.width + 1).toBeTruthy();
  });
});
