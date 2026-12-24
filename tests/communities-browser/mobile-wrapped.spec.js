import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import { WRAPPED_RELEASE_AT, WRAPPED_YEAR, wrappedReleaseStatus } from "../../shared/wrappedRelease.js";

test.skip(({ isMobile }) => !isMobile, "Ballers Wrapped is a signed-in mobile Home experience.");

const viewer = "65a000000000000000000002";
const route = /\/api\/(?:workspaces\/[^/]+\/)?wrapped(?:\?.*)?$/;
const home = "/?" + new URLSearchParams({ community: foundingCommunityId, tab: "home", e2eRole: "viewer", e2ePlayerId: viewer });
const payload = {
  ...wrappedReleaseStatus(WRAPPED_RELEASE_AT),
  community: { matches: 34, goals: 244, players: 16 },
  personal: { name: "Wrapped fixture player", goals: 7 },
  slides: [
    { id: "season", scope: "community", eyebrow: "2026 · YOUR COMMUNITY", title: "A year under the lights", value: "34", detail: "Recorded matches in 2026." },
    { id: "goals", scope: "community", eyebrow: "THE SEASON IN NUMBERS", title: "Goals on the record", value: "244", detail: "Across all recorded matches." },
    { id: "personal", scope: "personal", eyebrow: "YOUR SEASON", title: "Goals scored", value: "7", detail: "Your scoring contribution." },
  ],
};
const setup = async page => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("gg-ballers-theme", "dark");
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: false, companion: true }));
  });
};
const readDialog = page => page.getByRole("dialog", { name: "Ballers Wrapped " + WRAPPED_YEAR });

test("Wrapped fails closed, then opens the server's season and supports swipe, keyboard, sharing and Back", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  let response = { ...wrappedReleaseStatus(WRAPPED_RELEASE_AT - 1000), revealed: true, slides: payload.slides };
  let requests = 0;
  await page.route(route, intercepted => { requests++; return intercepted.fulfill({ json: response }); });
  await page.goto(home);
  await expect.poll(() => requests).toBeGreaterThan(0);
  const opener = page.getByRole("button", { name: "Open Ballers Wrapped " + WRAPPED_YEAR });
  const dialog = readDialog(page);
  await expect(opener).toHaveCount(0);
  await page.evaluate(() => {
    window.wrappedRealDateNow = Date.now;
    Date.now = () => 1890000000000;
    history.pushState({ ...history.state, directory: "home-wrapped-2026" }, "");
    dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
  });
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => history.state?.directory)).not.toBe("home-wrapped-2026");
  await page.evaluate(() => { Date.now = window.wrappedRealDateNow; delete window.wrappedRealDateNow; });
  response = payload;
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await expect(opener).toBeVisible();
  // The compact foil ticket is a voxel honours display, not the kickoff
  // football. The latter stays decoded separately for the real intro.
  await expect(opener.locator("img")).toHaveCount(0);
  await expect(opener.locator(".bl-wrapped-ticket-scene")).toBeVisible();
  await expect(opener.locator(".bl-wrapped-ticket-scene i")).toHaveCSS("animation-name", "none");
  const field = page.locator(".bl-mobile-home-field");
  const shortcuts = page.getByRole("region", { name: "Matchday shortcuts" });
  if (await field.isVisible()) expect((await opener.boundingBox()).y).toBeGreaterThanOrEqual((await field.boundingBox()).y + (await field.boundingBox()).height - 1);
  expect((await opener.boundingBox()).y).toBeLessThan((await shortcuts.boundingBox()).y);
  await opener.tap();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".bl-wrapped-intro-canvas")).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: "A year under the lights" })).toBeVisible();
  await expect(dialog.locator(".bl-wrapped-value")).toHaveText("34");
  await expect(dialog.locator(".bl-wrapped-segments i")).toHaveCount(payload.slides.length);
  await expect(dialog.locator(".bl-wrapped-segments i").first()).toHaveAttribute("data-current", "true");
  expect(await page.locator("#root").evaluate(node => node.inert)).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(dialog.locator(".bl-wrapped-value")).toHaveText("244");
  await expect(dialog.locator(".bl-wrapped-segments i").nth(1)).toHaveAttribute("data-current", "true");
  await expect(dialog.locator(".bl-wrapped-segments i").first()).toHaveAttribute("data-passed", "true");
  const stage = dialog.locator(".bl-wrapped-globe-stage");
  const box = await stage.boundingBox();
  await page.mouse.move(box.x + box.width * .73, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .25, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(dialog.locator(".bl-wrapped-value")).toHaveText("7");
  await dialog.getByRole("button", { name: "Explore the ball" }).click();
  await expect(dialog.getByText("Drag the ball to explore your season.")).toBeVisible();
  await page.evaluate(() => {
    // Test the isolated explicit download route, not an OS share sheet.
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => false });
  });
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Share this season card" }).click();
  expect((await download).suggestedFilename()).toBe("Ballers-Wrapped-2026.png");
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  expect(await page.locator("#root").evaluate(node => node.inert)).toBe(false);
  await page.goForward();
  await expect(dialog.getByRole("heading", { name: "A year under the lights" })).toBeVisible();
  await dialog.getByRole("button", { name: "Replay reveal" }).click();
  await expect(dialog.locator(".bl-wrapped-intro-canvas")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("Wrapped uses the existing Pip, runs the articulated slow-motion kick, then restores the live dock", async ({ page }) => {
  test.slow();
  await setup(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route(route, intercepted => intercepted.fulfill({ json: payload }));
  await page.goto(home);
  const opener = page.getByRole("button", { name: "Open Ballers Wrapped " + WRAPPED_YEAR });
  const actor = page.locator(".gg-companion-token");
  await expect(actor).toBeVisible();
  await expect(opener).toBeVisible();
  // Preserve an identity marker on the real DOM element across the reveal.
  await actor.evaluate(node => { node.dataset.wrappedTestIdentity = "original"; });
  await opener.tap();
  const dialog = readDialog(page);
  const stage = page.locator(".gg-companion-stage[data-wrapped]");
  await expect(dialog.locator(".bl-wrapped-intro-canvas")).toBeVisible();
  await expect(stage).toHaveCount(1);
  await expect(stage.locator(".gg-footballer")).toHaveAttribute("data-action", "wrapped-kick", { timeout: 8_000 });
  await expect(dialog.getByRole("heading", { name: "A year under the lights" })).toBeVisible({ timeout: 12_000 });
  await expect(stage).toHaveCount(0);
  await expect(actor).toHaveCount(1);
  await expect(actor).toHaveAttribute("data-wrapped-test-identity", "original");
  await dialog.getByRole("button", { name: "Replay reveal" }).click();
  await expect(dialog.locator(".bl-wrapped-intro-canvas")).toBeVisible();
  await dialog.getByRole("button", { name: "Skip reveal" }).click();
  await expect(dialog.getByRole("heading", { name: "A year under the lights" })).toBeVisible();
  await dialog.getByRole("button", { name: "Close Ballers Wrapped" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(stage).toHaveCount(0);
  await expect(actor).toBeVisible();
  await page.getByRole("navigation", { name: "Ballers mobile navigation" }).getByRole("button", { name: "Matches" }).tap();
  await expect(page.getByRole("navigation", { name: "Ballers mobile navigation" }).getByRole("button", { name: "Matches" })).toHaveAttribute("aria-current", "page");
});

test("Unavailable or unauthenticated Wrapped never exposes a cached season or personal card", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  let requests = 0;
  await page.route(route, intercepted => {
    requests++;
    return intercepted.fulfill({ status: 503, json: {} });
  });
  await page.goto(home);
  await expect.poll(() => requests).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "Open Ballers Wrapped " + WRAPPED_YEAR })).toHaveCount(0);
  await expect(readDialog(page)).toHaveCount(0);
  const before = requests;
  await page.goto("/?e2eRole=guest");
  await expect(page.getByRole("heading", { name: "Your football. On the record." })).toBeVisible();
  await expect(readDialog(page)).toHaveCount(0);
  expect(requests).toBe(before);
});
