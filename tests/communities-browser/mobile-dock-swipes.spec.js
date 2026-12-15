import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity";

const home = "/?" + new URLSearchParams({
  community: foundingCommunityId, e2eRole: "viewer", e2ePlayerId: "65a000000000000000000002", tab: "home",
});

test.skip(({ isMobile }) => !isMobile, "The five-tab swipe gesture is for the signed-in mobile workspace.");

async function touchSwipe(page) {
  const session = await page.context().newCDPSession(page);
  return async (x, y, dx, dy = 0) => {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (const step of [.15, .35, .6, .82, 1]) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx * step, y: y + dy * step }] });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
}

test("native swipes follow the dock, preserve history and leave the account sheet", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(home);
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await expect(dock.getByRole("button", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  const swipe = await touchSwipe(page);
  const active = label => dock.getByRole("button", { name: label, exact: true });
  const view = page.getByRole("button", { name: "View result", exact: true });
  await expect(view).toBeVisible();
  const box = await view.boundingBox();
  await swipe(295, box.y + box.height / 2, -182);
  await expect(active("Matches")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "matches" && !url.searchParams.has("match"));

  await swipe(292, 305, -184);
  await expect(active("Rankings")).toHaveAttribute("aria-current", "page");
  await swipe(292, 305, -184);
  await expect(active("Clubs")).toHaveAttribute("aria-current", "page");
  await swipe(292, 305, -184);
  const account = page.getByRole("dialog", { name: "Account", exact: true });
  await expect(account).toBeVisible();

  const sheet = await account.boundingBox();
  await swipe(96, sheet.y + 31, 185);
  await expect(account).toHaveCount(0);
  await expect(active("Clubs")).toHaveAttribute("aria-current", "page");
  await swipe(96, 280, 185);
  await expect(active("Rankings")).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(active("Clubs")).toHaveAttribute("aria-current", "page");
  await page.goForward();
  await expect(active("Rankings")).toHaveAttribute("aria-current", "page");
});

test("vertical scrolling, the calendar rail and Settings keep their own gestures", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(home);
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  const swipe = await touchSwipe(page);
  await swipe(182, 678, 14, -255);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(page).toHaveURL(/tab=home/);

  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await dock.getByRole("button", { name: "Matches", exact: true }).click();
  await expect(page).toHaveURL(/tab=matches/);
  await page.getByRole("button", { name: "Fixtures", exact: true }).tap();
  await page.locator(".bl-mobile-matches").getByRole("button", { name: "Calendar", exact: true }).tap();
  const dates = page.getByRole("group", { name: "Quick calendar dates" });
  await expect(dates).toBeVisible();
  await dates.scrollIntoViewIfNeeded();
  const rail = await dates.boundingBox();
  await swipe(290, rail.y + rail.height / 2, -185);
  await expect(page).toHaveURL(/section=calendar/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await dock.getByRole("button", { name: "You", exact: true }).click();
  await page.getByRole("dialog", { name: "Account", exact: true }).getByRole("button", { name: "Settings", exact: true }).tap();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  const bounds = await settings.boundingBox();
  await swipe(260, bounds.y + 28, -155);
  await expect(settings).toBeVisible();
  await settings.getByRole("button", { name: "Close dialog" }).tap();
  await expect(page).toHaveURL(/section=calendar/);
});

test("mobile releases the workspace while results are still loading", async ({ page }) => {
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route(url => url.pathname.endsWith("/matches") && url.searchParams.has("page"), async route => {
    await hold;
    await route.continue();
  });
  try {
    await page.goto(home);
    const launch = page.locator(".bl-launch");
    await expect(launch).toHaveCount(0);
    await expect(page.locator(".bl-mobile-home").getByRole("status").filter({ hasText: "Loading matches…" })).toBeVisible();
    const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
    await dock.getByRole("button", { name: "Rankings", exact: true }).tap();
    await expect(page.getByRole("heading", { name: "Rankings", level: 1 })).toBeVisible();
    await dock.getByRole("button", { name: "Home", exact: true }).tap();
  } finally { release(); }
  await expect(page.getByRole("button", { name: "View result", exact: true })).toBeVisible();
});
