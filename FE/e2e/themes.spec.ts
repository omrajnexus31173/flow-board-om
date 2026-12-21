import { test, expect, type Page } from "@playwright/test";
import { collectProblems, newAccount, openPublicMenuIfNeeded, signUpViaUI } from "./helpers";

async function background(page: Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

async function themeControl(page: Page, name: "Light theme" | "Dark theme" | "System theme", isMobilePublic: boolean) {
  // On phones the public header hides the switch inside the menu; the workspace header keeps it visible.
  if (isMobilePublic) {
    await openPublicMenuIfNeeded(page);
    await page.locator("#mobile-nav").getByRole("radio", { name }).click();
    await page.getByRole("button", { name: "Close menu" }).click();
    return;
  }
  const visible = page.getByRole("radio", { name }).filter({ visible: true }).first();
  if (await visible.count()) {
    await visible.click();
  } else {
    await page.getByRole("button", { name: /Account/ }).click();
    await page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name }).click();
    await page.keyboard.press("Escape");
  }
}

test.describe("themes", () => {
  test("light, dark and system themes change the page and persist across reloads", async ({ page }, testInfo) => {
    const seen = collectProblems(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const light = await background(page);
    expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(false);

    await themeControl(page, "Dark theme", testInfo.project.name !== "desktop");
    await expect(page.locator("html")).toHaveClass(/dark/);
    const dark = await background(page);
    expect(dark).not.toBe(light);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("flowboard.theme"))).toBe("dark");

    await themeControl(page, "Light theme", testInfo.project.name !== "desktop");
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    expect(await background(page)).toBe(light);

    // System follows the OS preference.
    await themeControl(page, "System theme", testInfo.project.name !== "desktop");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    expect(seen.problems()).toEqual([]);
  });

  test("dark theme applies inside the workspace too", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await signUpViaUI(page, newAccount("darkapp"));
    await page.evaluate(() => localStorage.setItem("flowboard.theme", "dark"));
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    const bg = await background(page);
    expect(bg).toBe("rgb(11, 18, 32)"); // --c-canvas in dark mode
  });
});

test.describe("keyboard accessibility", () => {
  test("login form can be completed with the keyboard alone", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "keyboard checks run on desktop and tablet");
    const account = newAccount("kbd");
    await signUpViaUI(page, account);
    await page.goto("/app/account");
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email or username").focus();
    await page.keyboard.type(account.username);
    await page.keyboard.press("Tab");
    await page.keyboard.type(account.password);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/app$/);
  });

  test("dialogs close with Escape and return focus to the trigger", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "keyboard checks run on desktop and tablet");
    await signUpViaUI(page, newAccount("esc"));
    await page.goto("/app/organizations");
    const trigger = page.getByRole("main").getByRole("button", { name: "New organization", exact: true });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("icon-only controls have accessible names", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Show password" })).toBeVisible();
    await page.goto("/");
    await openPublicMenuIfNeeded(page);
    const toggle = page.getByRole("radiogroup", { name: "Theme" }).filter({ visible: true }).first();
    await expect(toggle).toBeVisible();
    for (const name of ["Light theme", "Dark theme", "System theme"]) {
      await expect(toggle.getByRole("radio", { name })).toBeAttached();
    }
  });
});
