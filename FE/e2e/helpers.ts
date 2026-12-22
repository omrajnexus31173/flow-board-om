import { expect, type Page, type BrowserContext, type Locator, type ConsoleMessage, type Response } from "@playwright/test";

/** Dialog locator (modals use role="dialog"). */
export const dialog = (page: Page) => page.getByRole("dialog");

/**
 * Below the lg breakpoint the workspace sidebar (org switcher, board list) lives in a drawer.
 * Opens that drawer when its toggle is visible; the drawer closes itself on navigation.
 */
export async function openSidebarIfNeeded(page: Page) {
  const toggle = page.getByRole("button", { name: "Open navigation" });
  if (await toggle.isVisible()) {
    await toggle.click();
    await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
  }
}

/** Closes the workspace drawer if it is open (it covers the page on small screens). */
export async function closeSidebarIfOpen(page: Page) {
  const drawer = page.getByRole("dialog", { name: "Navigation" });
  if (await drawer.isVisible()) await page.getByRole("button", { name: "Close navigation" }).click();
}

/** Below the lg breakpoint the public header links move into the mobile menu. */
export async function openPublicMenuIfNeeded(page: Page) {
  const toggle = page.getByRole("button", { name: "Open menu" });
  if (await toggle.isVisible()) await toggle.click();
}


let seq = 0;
/** Unique, valid username (3–30 chars, allowed charset). */
export function uniqueName(prefix = "e2e"): string {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq}`.slice(0, 28);
}

export interface TestAccount {
  username: string;
  email: string;
  password: string;
}

export function newAccount(prefix?: string): TestAccount {
  const username = uniqueName(prefix);
  return { username, email: `${username}@example.com`, password: "Password123" };
}

/** Signs up through the real registration form. Ends on /app. */
export async function signUpViaUI(page: Page, account: TestAccount) {
  await page.goto("/signup");
  await page.getByLabel("Username", { exact: true }).fill(account.username);
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByLabel("Confirm password").fill(account.password);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hi " + account.username);
}

/** Logs in through the real login form. Ends on /app. */
export async function logInViaUI(page: Page, identifier: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(identifier);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
}

/** Registers a user through the API inside the given context (fast setup for second users). */
export async function registerViaApi(context: BrowserContext, account: TestAccount) {
  const res = await context.request.post("/api/auth/register", {
    data: { username: account.username, email: account.email, password: account.password },
  });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { accessToken: string; user: { id: string; username: string } };
}

export interface ProblemCollector {
  /** Console errors, uncaught exceptions and failed or 5xx API responses. */
  problems(): string[];
  /** Responses with a 4xx status (for asserting expected rejections). */
  responses4xx(): string[];
}

/**
 * Records everything a user would see as an error in the browser console or network panel.
 * Pass `allow` to ignore specific, deliberately triggered failures (for example a wrong password).
 */
export function collectProblems(page: Page, allow: RegExp[] = []): ProblemCollector {
  const problems: string[] = [];
  const fourXX: string[] = [];
  const ok = (text: string) => allow.some((re) => re.test(text));

  page.on("console", (msg: ConsoleMessage) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    // Chrome reports every non-2xx response as "Failed to load resource"; the URL is in location().
    if (/Failed to load resource/.test(text)) {
      const url = msg.location().url;
      const entry = `${text} ${url}`;
      if (!ok(entry)) problems.push(`console: ${entry}`);
      return;
    }
    if (!ok(text)) problems.push(`console: ${text}`);
  });
  page.on("pageerror", (err) => {
    if (!ok(err.message)) problems.push(`pageerror: ${err.message}`);
  });
  page.on("requestfailed", (req) => {
    const failure = req.failure()?.errorText ?? "";
    if (ok(req.url())) return;
    if (failure.includes("ERR_ABORTED")) return;
    const text = `requestfailed ${req.method()} ${req.url()} ${failure}`;
    if (!ok(text)) problems.push(text);
  });
  page.on("response", (res: Response) => {
    const url = res.url();
    if (!url.includes("/api/")) return;
    const status = res.status();
    const line = `${status} ${res.request().method()} ${new URL(url).pathname}`;
    if (ok(line) || ok(`status of ${status} ${url}`)) return;
    if (status >= 500) problems.push(`server error ${line}`);
    else if (status >= 400) fourXX.push(line);
  });
  return { problems: () => problems, responses4xx: () => fourXX };
}

/** The Kanban column region for a status label such as "Up Next". */
export function column(page: Page, title: string): Locator {
  return page.getByRole("region", { name: new RegExp(`^${title} column`) });
}

/** A card's title button inside the board. */
export function cardTitle(page: Page, title: string): Locator {
  // The accessible name includes the card description, so match the title as a prefix.
  return page.getByRole("main").getByRole("button", { name: new RegExp(`^${escapeRe(title)}(\\s|$)`) });
}

/** Drag handle for a card (dnd-kit listeners are attached to it). */
/**
 * The part of a target column that is inside the viewport. Phone columns can sit partly off-screen
 * in the horizontal scroller; dropping on a point outside the viewport cannot work.
 */
async function visibleTarget(page: Page, target: Locator) {
  // Bring the column to the middle of the viewport: dropping near a scroll edge would auto-scroll the board.
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  const vw = page.viewportSize()?.width ?? 0;
  if (!box) return null;
  const left = Math.max(box.x, 8);
  const right = Math.min(box.x + box.width, vw - 8);
  if (right <= left) throw new Error("drag target column is not visible in the viewport");
  return { x: (left + right) / 2 - box.width / 2, y: box.y, width: box.width, height: box.height };
}

export function dragHandle(page: Page, title: string): Locator {
  return page.getByRole("button", { name: new RegExp(`^Drag ${escapeRe(title)}\\.`) });
}

export function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Moves a card with the mouse: press on the handle, travel in steps, release over the target column. */
export async function dragWithMouse(page: Page, title: string, targetColumn: string) {
  const handle = dragHandle(page, title);
  const target = column(page, targetColumn);
  // The DragOverlay copy lingers for its drop animation; wait for the real handle to be alone.
  await expect(handle).toHaveCount(1);
  await handle.scrollIntoViewIfNeeded();
  const from = await handle.boundingBox();
  const to = await visibleTarget(page, target);
  if (!from || !to) throw new Error("drag: element not visible");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  const steps = 12;
  const tx = to.x + to.width / 2;
  const ty = Math.min(to.y + 120, to.y + to.height - 20);
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(
      from.x + from.width / 2 + ((tx - from.x - from.width / 2) * i) / steps,
      from.y + from.height / 2 + ((ty - from.y - from.height / 2) * i) / steps,
    );
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

/**
 * Moves a card with real touch events (CDP Input.dispatchTouchEvent). dnd-kit's TouchSensor
 * needs a short press before dragging, so the press is held for longer than its 180ms delay.
 */
export async function dragWithTouch(page: Page, title: string, targetColumn: string) {
  const handle = dragHandle(page, title);
  const target = column(page, targetColumn);
  // The touch sensor needs a 180ms hold before it starts the drag.
  await expect(handle).toHaveCount(1);
  await handle.scrollIntoViewIfNeeded();
  const from = await handle.boundingBox();
  if (!from) throw new Error("touch drag: handle not visible");
  const vw = page.viewportSize()?.width ?? 0;
  const cdp = await page.context().newCDPSession(page);
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const moveTo = async (to: { x: number; y: number }, steps = 12) => {
    for (let i = 1; i <= steps; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: start.x + ((to.x - start.x) * i) / steps, y: start.y + ((to.y - start.y) * i) / steps }],
      });
      await page.waitForTimeout(20);
    }
  };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: start.x, y: start.y }] });
  await page.waitForTimeout(350);
  const initial = await target.boundingBox();
  if (vw < 1024 && initial && (initial.x < 8 || initial.x + initial.width > vw - 8)) {
    // Phone: the target column is partly off-screen. dnd-kit auto-scrolls the board toward it while the
    // finger is held near an edge; that is too fast to steer from a test, so the same scroll is applied
    // directly while the touch is still down. dnd-kit then re-measures the columns on its scroll listener.
    await page.evaluate((name) => {
      const col = document.querySelector<HTMLElement>(`section[aria-label^="${name} column"]`);
      col?.scrollIntoView({ inline: "center", block: "nearest" });
    }, targetColumn);
    await page.waitForTimeout(150);
  }
  const box = await target.boundingBox();
  if (!box) throw new Error("touch drag: target column not visible");
  const left = Math.max(box.x, 8);
  const right = Math.min(box.x + box.width, vw - 8);
  if (right <= left) throw new Error("touch drag: target column is not visible in the viewport");
  const end = { x: (left + right) / 2, y: Math.min(box.y + 120, box.y + box.height - 20) };
  await moveTo(end);
  await page.waitForTimeout(50);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

/** Asserts the document does not scroll horizontally (no layout overflow). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(1);
}

export async function createOrg(page: Page, name: string, description = "") {
  await page.goto("/app/organizations?new=1");
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByLabel("Name", { exact: true }).fill(name);
  if (description) await dialog(page).getByLabel("Description").fill(description);
  await dialog(page).getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return page.url().split("/organizations/")[1];
}

export async function createBoard(page: Page, name: string) {
  await page.getByRole("button", { name: /^(New board|Create board)$/ }).first().click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByLabel("Name", { exact: true }).fill(name);
  await dialog(page).getByRole("button", { name: "Create board" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link", { name: new RegExp(name) }).first()).toBeVisible();
}

export async function openBoard(page: Page, name: string) {
  await page.getByRole("main").getByRole("link", { name: new RegExp(name) }).first().click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

export async function createCard(page: Page, title: string, description = "") {
  await page.getByRole("button", { name: "New card" }).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByLabel("Title", { exact: true }).fill(title);
  if (description) await dialog(page).getByLabel("Description").fill(description);
  await dialog(page).getByRole("button", { name: "Create card" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(column(page, "Up Next").getByText(title, { exact: true })).toBeVisible();
}
