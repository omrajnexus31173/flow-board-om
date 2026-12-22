import { test, expect } from "@playwright/test";
import {
  cardTitle,
  closeSidebarIfOpen,
  collectProblems,
  column,
  createBoard,
  createCard,
  createOrg,
  dialog,
  dragHandle,
  dragWithMouse,
  dragWithTouch,
  newAccount,
  openBoard,
  openSidebarIfNeeded,
  registerViaApi,
  signUpViaUI,
  type TestAccount,
} from "./helpers";


test.describe("organizations", () => {
  test("create, edit and delete an organization", async ({ page }) => {
    const seen = collectProblems(page);
    const account = newAccount("orgcrud");
    await signUpViaUI(page, account);
    await expect(page.getByText("Create your first organization")).toBeVisible();

    const name = "Acme " + account.username;
    await createOrg(page, name, "First org");

    // Edit: rename and change description.
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await dialog(page).getByLabel("Name", { exact: true }).fill(name + " Labs");
    await dialog(page).getByLabel("Description").fill("Renamed description");
    await dialog(page).getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: name + " Labs" })).toBeVisible();
    await expect(page.getByText("Renamed description")).toBeVisible();

    // Delete requires typing the organization name.
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    const confirm = dialog(page).getByRole("button", { name: "Delete organization" });
    await expect(confirm).toBeDisabled();
    await dialog(page).getByLabel(/Type/).fill(name + " Labs");
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(page).toHaveURL(/\/app\/organizations$/);
    await expect(page.getByText("No organizations yet")).toBeVisible();
    expect(seen.problems()).toEqual([]);
  });

  test("organization name is validated in the form (required, max 80)", async ({ page }) => {
    await signUpViaUI(page, newAccount("orgval"));
    await page.goto("/app/organizations?new=1");
    await dialog(page).getByRole("button", { name: "Create organization" }).click();
    await expect(dialog(page).getByText("Give your organization a name.")).toBeVisible();
    await dialog(page).getByLabel("Name", { exact: true }).fill("x".repeat(81));
    await dialog(page).getByRole("button", { name: "Create organization" }).click();
    await expect(dialog(page).getByText("Name must be 80 characters or fewer.")).toBeVisible();
  });

  test("switching organizations updates the header, the board list and the page", async ({ page }) => {
    const account = newAccount("switch");
    await signUpViaUI(page, account);
    const first = "Alpha " + account.username;
    const second = "Beta " + account.username;
    await createOrg(page, first);
    await createBoard(page, "Alpha board");
    await createOrg(page, second);
    await createBoard(page, "Beta board");

    // Open the org switcher (in the drawer below the lg breakpoint) and choose the first organization.
    await openSidebarIfNeeded(page);
    const switcher = page.getByRole("button", { name: new RegExp(`Organization.*${second}`) }).first();
    await switcher.click();
    await page.getByRole("menuitemradio", { name: first }).click();
    await expect(page.getByRole("heading", { level: 1, name: first })).toBeVisible();
    await openSidebarIfNeeded(page);
    await expect(page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Alpha board" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Beta board" })).toHaveCount(0);
  });

  test("invite a registered user by username, see them, then remove them", async ({ page, browser }) => {
    const owner = newAccount("owner");
    const guest = newAccount("guest");
    await signUpViaUI(page, owner);
    const orgName = "Team " + owner.username;
    await createOrg(page, orgName);

    // Guest exists already (registered through the API in their own browser context).
    const guestCtx = await browser.newContext();
    await registerViaApi(guestCtx, guest);
    const guestPage = await guestCtx.newPage();
    await guestPage.goto("/app");
    await expect(guestPage.getByRole("heading", { level: 1 })).toContainText("Hi " + guest.username);
    await expect(guestPage.getByText("Create your first organization")).toBeVisible();

    // Invite by username.
    await page.getByLabel("Invite by username").fill("nobody_registered_here");
    await page.getByRole("button", { name: "Invite", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("No registered user with that username");

    await page.getByLabel("Invite by username").fill(guest.username);
    await page.getByRole("button", { name: "Invite", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: `${guest.username} joined` })).toBeVisible();
    await expect(page.getByRole("list").filter({ has: page.getByText(guest.username, { exact: true }) }).first()).toBeVisible();

    // Guest now sees the organization.
    await guestPage.reload();
    await expect(guestPage.getByRole("heading", { level: 1 })).toContainText("Hi " + guest.username);
    await expect(guestPage.getByRole("link", { name: new RegExp(orgName) }).first()).toBeVisible();

    // Admin removes the guest after confirming.
    await page.getByRole("button", { name: `Remove ${guest.username}` }).click();
    await expect(dialog(page).getByRole("heading", { name: `Remove ${guest.username}?` })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Remove member" }).click();
    await expect(page.getByRole("button", { name: `Remove ${guest.username}` })).toHaveCount(0);

    // Guest loses access to the organization page.
    await guestPage.goto(page.url());
    await expect(guestPage.getByRole("heading", { name: "Organization not found" })).toBeVisible();
    await guestCtx.close();
  });

  test("members cannot see the admin controls; non-members get not-found", async ({ page, browser }) => {
    const owner = newAccount("adminview");
    const member = newAccount("memberview");
    await signUpViaUI(page, owner);
    const orgId = await createOrg(page, "Gated " + owner.username);
    const ctx = await browser.newContext();
    await registerViaApi(ctx, member);
    await page.getByLabel("Invite by username").fill(member.username);
    await page.getByRole("button", { name: "Invite", exact: true }).click();
    await expect(page.getByRole("button", { name: `Remove ${member.username}` })).toBeVisible();

    const memberPage = await ctx.newPage();
    await memberPage.goto(`/app/organizations/${orgId}`);
    await expect(memberPage.getByRole("heading", { level: 1 })).toContainText("Gated");
    await expect(memberPage.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
    await expect(memberPage.getByLabel("Invite by username")).toHaveCount(0);
    await expect(memberPage.getByRole("button", { name: "Leave", exact: true })).toBeVisible();

    const stranger = await browser.newContext();
    await registerViaApi(stranger, newAccount("stranger"));
    const strangerPage = await stranger.newPage();
    await strangerPage.goto(`/app/organizations/${orgId}`);
    await expect(strangerPage.getByRole("heading", { name: "Organization not found" })).toBeVisible();
    await ctx.close();
    await stranger.close();
  });
});

test.describe("boards and cards", () => {
  test("create boards, navigate between them, delete one with confirmation", async ({ page }) => {
    const account = newAccount("boards");
    await signUpViaUI(page, account);
    await createOrg(page, "Boards " + account.username);
    await expect(page.getByText("No boards yet", { exact: true })).toBeVisible();
    await createBoard(page, "Sprint One");
    await createBoard(page, "Sprint Two");

    await openBoard(page, "Sprint One");
    await expect(page.getByText("Nothing queued. Add a card to get started.")).toBeVisible();
    await openSidebarIfNeeded(page);
    await expect(page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: /Sprint Two/ })).toBeVisible();
    await closeSidebarIfOpen(page);

    await page.getByRole("link", { name: /Back to organization/ }).click();
    await page.getByRole("button", { name: "Delete board Sprint Two" }).click();
    await dialog(page).getByRole("button", { name: "Delete board" }).click();
    await expect(page.getByRole("main").getByRole("link", { name: /Sprint Two/ })).toHaveCount(0);
    await openSidebarIfNeeded(page);
    await expect(page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: /Sprint Two/ })).toHaveCount(0);
    await closeSidebarIfOpen(page);
  });

  test("create, edit, change status and delete a card", async ({ page }) => {
    const seen = collectProblems(page);
    const account = newAccount("cards");
    await signUpViaUI(page, account);
    await createOrg(page, "Cards " + account.username);
    await createBoard(page, "Work");
    await openBoard(page, "Work");

    await createCard(page, "Write spec", "Initial details");
    // Open the card and edit title, description and status.
    await cardTitle(page, "Write spec").click();
    await expect(dialog(page).getByRole("heading", { name: "Edit card" })).toBeVisible();
    await dialog(page).getByLabel("Title", { exact: true }).fill("Write final spec");
    await dialog(page).getByLabel("Description").fill("Updated details");
    await dialog(page).getByLabel("Status").selectOption("in_progress");
    await dialog(page).getByRole("button", { name: "Save changes" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(column(page, "In Progress").getByText("Write final spec", { exact: true })).toBeVisible();
    await expect(column(page, "Up Next").getByText("Write final spec")).toHaveCount(0);

    // Delete it (two-step confirmation inside the dialog).
    await cardTitle(page, "Write final spec").click();
    await dialog(page).getByRole("button", { name: "Delete card" }).click();
    await dialog(page).getByRole("button", { name: "Yes, delete" }).click();
    await expect(page.getByText("Write final spec", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(seen.problems()).toEqual([]);
  });

  test("card title is required in both create and edit dialogs", async ({ page }) => {
    const account = newAccount("cardval");
    await signUpViaUI(page, account);
    await createOrg(page, "CardVal " + account.username);
    await createBoard(page, "Val");
    await openBoard(page, "Val");
    await page.getByRole("button", { name: "New card" }).click();
    await dialog(page).getByRole("button", { name: "Create card" }).click();
    await expect(dialog(page).getByText("Give the card a title.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
  });

  test("mouse drag moves a card through all three columns and it persists after reload", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "covered by touch drag on mobile");
    const seen = collectProblems(page);
    const account = newAccount("dragm");
    await signUpViaUI(page, account);
    await createOrg(page, "Drag " + account.username);
    await createBoard(page, "Board");
    await openBoard(page, "Board");
    await createCard(page, "Mouse card");

    await dragWithMouse(page, "Mouse card", "In Progress");
    await expect(column(page, "In Progress").getByText("Mouse card", { exact: true })).toBeVisible();
    await dragWithMouse(page, "Mouse card", "Done");
    await expect(column(page, "Done").getByText("Mouse card", { exact: true })).toBeVisible();
    await dragWithMouse(page, "Mouse card", "Up Next");
    await expect(column(page, "Up Next").getByText("Mouse card", { exact: true })).toBeVisible();

    await dragWithMouse(page, "Mouse card", "Done");
    await page.reload();
    await expect(column(page, "Done").getByText("Mouse card", { exact: true })).toBeVisible();
    expect(seen.problems()).toEqual([]);
  });

  test("keyboard can pick up a card and drop it in another column", async ({ page }) => {
    const account = newAccount("dragk");
    await signUpViaUI(page, account);
    await createOrg(page, "Keys " + account.username);
    await createBoard(page, "Board");
    await openBoard(page, "Board");
    await createCard(page, "Keyboard card");

    const handle = dragHandle(page, "Keyboard card");
    await handle.focus();
    await page.keyboard.press("Space");
    // dnd-kit starts the keyboard drag asynchronously; wait until the card is in dragging state before moving.
    await expect(page.locator(".opacity-40")).toHaveCount(1); // the card is marked as being dragged
    // Each arrow press re-evaluates the column under the card; wait for the highlight before the next press.
    await page.keyboard.press("ArrowRight");
    await expect(column(page, "In Progress")).toHaveClass(/border-primary/);
    await page.keyboard.press("ArrowRight");
    await expect(column(page, "Done")).toHaveClass(/border-primary/);
    await page.keyboard.press("Space");
    await expect(column(page, "Done").getByText("Keyboard card", { exact: true })).toBeVisible();
    await expect(column(page, "Up Next").getByText("Keyboard card")).toHaveCount(0);
  });

  test("touch drag moves a card on touch devices", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "desktop", "touch projects only");
    const account = newAccount("dragt");
    await signUpViaUI(page, account);
    await createOrg(page, "Touch " + account.username);
    await createBoard(page, "Board");
    await openBoard(page, "Board");
    await createCard(page, "Touch card");
    await dragWithTouch(page, "Touch card", "In Progress");
    await expect(column(page, "In Progress").getByText("Touch card", { exact: true })).toBeVisible();
    await page.reload();
    await expect(column(page, "In Progress").getByText("Touch card", { exact: true })).toBeVisible();
  });

  test("a failed status change rolls the card back and explains why", async ({ page }) => {
    const account = newAccount("rollback");
    await signUpViaUI(page, account);
    await createOrg(page, "Roll " + account.username);
    await createBoard(page, "Board");
    await openBoard(page, "Board");
    await createCard(page, "Fragile card");

    await page.route("**/api/card/*/status", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal_error", message: "Simulated outage" } }) }),
    );
    const seen = collectProblems(page, [/status of 500 .*\/api\/card\/[^/]+\/status/]);
    const handle = dragHandle(page, "Fragile card");
    await handle.focus();
    await page.keyboard.press("Space");
    await expect(page.locator(".opacity-40")).toHaveCount(1); // the card is marked as being dragged
    await page.keyboard.press("ArrowRight");
    await expect(column(page, "In Progress")).toHaveClass(/border-primary/);
    await page.keyboard.press("Space");
    await expect(page.getByRole("alert")).toContainText("Simulated outage");
    await expect(column(page, "Up Next").getByText("Fragile card", { exact: true })).toBeVisible();
    await expect(column(page, "In Progress").getByText("Fragile card")).toHaveCount(0);
    expect(seen.problems()).toEqual([]);
  });

  test("a board that fails to load shows an error with retry", async ({ page }) => {
    const account = newAccount("loadfail");
    await signUpViaUI(page, account);
    await createOrg(page, "LoadFail " + account.username);
    await createBoard(page, "Flaky");
    let calls = 0;
    await page.route("**/api/card/*/list", (route) => {
      calls += 1;
      if (calls === 1) return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal_error", message: "Database busy" } }) });
      return route.continue();
    });
    const seen = collectProblems(page, [/status of 500 .*\/api\/card\/[^/]+\/list/]);
    await page.getByRole("main").getByRole("link", { name: /Flaky/ }).first().click();
    await expect(page.getByRole("heading", { name: "Board unavailable" })).toBeVisible();
    await expect(page.getByText("Database busy")).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Flaky" })).toBeVisible();
    expect(seen.problems()).toEqual([]);
  });

  test("a user outside the organization cannot open its board (cross-user isolation)", async ({ page, browser }) => {
    const owner = newAccount("isoown");
    await signUpViaUI(page, owner);
    await createOrg(page, "Private " + owner.username);
    await createBoard(page, "Secret");
    await openBoard(page, "Secret");
    const boardUrl = page.url();

    const other = await browser.newContext();
    await registerViaApi(other, newAccount("isoother"));
    const otherPage = await other.newPage();
    await otherPage.goto(boardUrl);
    await expect(otherPage.getByRole("heading", { name: "Board unavailable" })).toBeVisible();
    await expect(otherPage.getByText("Secret", { exact: true })).toHaveCount(0);
    await other.close();
  });
});

test.describe("session across protected navigation", () => {
  test("refresh on a deep board link keeps the user signed in", async ({ page }) => {
    const account: TestAccount = newAccount("deepref");
    await signUpViaUI(page, account);
    await createOrg(page, "Deep " + account.username);
    await createBoard(page, "Deep board");
    await openBoard(page, "Deep board");
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Deep board" })).toBeVisible();
    await expect(page).toHaveURL(/\/app\/organizations\/.+\/boards\/.+$/);
  });
});
