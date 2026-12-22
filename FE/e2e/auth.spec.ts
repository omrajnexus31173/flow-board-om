import { test, expect } from "@playwright/test";
import { collectProblems, expectNoHorizontalOverflow, logInViaUI, newAccount, signUpViaUI } from "./helpers";

test.describe("authentication", () => {
  test("signup validates username, email, password rules and confirmation before calling the API", async ({ page }) => {
    const seen = collectProblems(page);
    await page.goto("/signup");
    await page.getByLabel("Username", { exact: true }).fill("ab");
    await page.getByLabel("Email", { exact: true }).fill("nope");
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page.getByLabel("Confirm password").fill("different");
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(page.getByText("Username must be at least 3 characters.")).toBeVisible();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByText("Your password does not meet all requirements.")).toBeVisible();
    await expect(page.getByText("Passwords do not match.")).toBeVisible();
    // Password requirement checklist updates as the user types.
    await expect(page.getByRole("list", { name: "Password requirements" }).getByText("At least 8 characters")).toBeVisible();
    expect(seen.problems()).toEqual([]);
  });

  test("password requirement checklist turns green as rules are met", async ({ page }) => {
    await page.goto("/signup");
    const list = page.getByRole("list", { name: "Password requirements" });
    await page.getByLabel("Password", { exact: true }).fill("abc12345");
    await expect(list.locator("li").nth(0)).toHaveClass(/text-green/);
    await expect(list.locator("li").nth(1)).toHaveClass(/text-green/);
    await expect(list.locator("li").nth(2)).toHaveClass(/text-green/);
  });

  test("password visibility toggle reveals and hides the password", async ({ page }) => {
    await page.goto("/login");
    const input = page.getByLabel("Password", { exact: true });
    await expect(input).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(input).toHaveAttribute("type", "text");
    await expect(page.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(input).toHaveAttribute("type", "password");
  });

  test("sign up creates an account and lands in the workspace", async ({ page }) => {
    const seen = collectProblems(page);
    await signUpViaUI(page, newAccount("signup"));
    await expect(page.getByText(/create your first organization/i)).toBeVisible();
    expect(seen.problems()).toEqual([]);
  });

  test("duplicate username shows the server's conflict message", async ({ page, browser }) => {
    const account = newAccount("dupe");
    const ctx = await browser.newContext();
    await signUpViaUI(await ctx.newPage(), account);
    await ctx.close();

    const seen = collectProblems(page, [/status of 409 .*\/api\/auth\/register/]);
    await page.goto("/signup");
    await page.getByLabel("Username", { exact: true }).fill(account.username);
    await page.getByLabel("Email", { exact: true }).fill(`other.${account.email}`);
    await page.getByLabel("Password", { exact: true }).fill("Password123");
    await page.getByLabel("Confirm password").fill("Password123");
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Username is already taken");
    expect(seen.problems()).toEqual([]);
  });

  test("login with a wrong password shows a generic error", async ({ page }) => {
    const account = newAccount("wrongpw");
    await page.goto("/signup");
    await signUpViaUI(page, account);
    await page.goto("/app/account");
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    const seen = collectProblems(page, [/status of 401 .*\/api\/auth\/login/]);
    await page.goto("/login");
    await page.getByLabel("Email or username").fill(account.username);
    await page.getByLabel("Password", { exact: true }).fill("NotTheRightOne1");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Invalid email, username, or password");
    expect(seen.problems()).toEqual([]);
  });

  test("login accepts email or username, and the session survives a full page reload", async ({ page }) => {
    const account = newAccount("persist");
    await signUpViaUI(page, account);
    // Log out, then log back in with the email address.
    await page.goto("/app/account");
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await logInViaUI(page, account.email, account.password);
    // Hard reload of a protected deep link keeps the session (refresh cookie is httpOnly).
    await page.reload();
    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Hi " + account.username);
  });

  test("logout ends the session and protected routes redirect to login", async ({ page }) => {
    await signUpViaUI(page, newAccount("logout"));
    await page.goto("/app/account");
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/app/organizations");
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("after login, a protected deep link returns the user to where they were going", async ({ page }) => {
    const account = newAccount("deeplink");
    await signUpViaUI(page, account);
    await page.goto("/app/account");
    await page.getByRole("button", { name: "Log out" }).click();
    await page.goto("/app/organizations");
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email or username").fill(account.username);
    await page.getByLabel("Password", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/organizations$/);
  });

  test("login and signup pages are usable at mobile width without overflow", async ({ page }) => {
    await page.goto("/login");
    await expectNoHorizontalOverflow(page);
    await page.goto("/signup");
    await expectNoHorizontalOverflow(page);
  });
});
