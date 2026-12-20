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
  const view = page.getByRole("button", { name: "View match", exact: true });
  await expect(view).toBeVisible();
  const box = await view.boundingBox();
  await swipe(295, box.y + box.height / 2, -182);
  await expect(active("Matches")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "matches" && !url.searchParams.has("match"));

  await swipe(292, 97, -184);
  await expect(active("Rankings")).toHaveAttribute("aria-current", "page");
  // Exercise the populated header as well as the title while data is loading.
  const search = page.getByRole("button", { name: "Find player", exact: true });
  await expect(search).toBeVisible();
  await search.tap();
  const directory = page.getByRole("dialog", { name: "Find player" });
  const input = await directory.getByRole("searchbox").boundingBox();
  await swipe(292, input.y + input.height / 2, -184);
  await expect(directory).toBeVisible();
  await directory.getByRole("button", { name: "Close dialog" }).click();
  await expect(directory).toHaveCount(0);
  await expect(active("Rankings")).toHaveAttribute("aria-current", "page");
  await swipe(292, 97, -184);
  await expect(active("Clubs")).toHaveAttribute("aria-current", "page");
  await swipe(292, 97, -184);
  const account = page.getByRole("dialog", { name: "You", exact: true });
  await expect(account).toBeVisible();

  const sheet = await account.boundingBox();
  await swipe(96, sheet.y + 31, 185);
  await expect(account).toHaveCount(0);
  await expect(active("Clubs")).toHaveAttribute("aria-current", "page");
  await swipe(96, 97, 185);
  await expect(active("Rankings")).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(active("Clubs")).toHaveAttribute("aria-current", "page");
  await page.goForward();
  await expect(active("Rankings")).toHaveAttribute("aria-current", "page");
});

test("vertical scrolling, the calendar rail and Settings keep their own gestures", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(home);
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  const swipe = await touchSwipe(page);
  await swipe(182, 678, 14, -255);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(page).toHaveURL(/tab=home/);

  await page.goto(home.replace("tab=home", "tab=matches") + "&section=calendar");
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  const dates = page.getByRole("group", { name: "Quick calendar dates" }).locator(".ballers-date-strip");
  await expect(dates).toBeVisible();
  await dates.scrollIntoViewIfNeeded();
  await dates.evaluate(node => { node.scrollLeft = 0; });
  const rail = await dates.boundingBox();
  await swipe(rail.x + rail.width - 23, rail.y + rail.height / 2, -125);
  await expect.poll(() => dates.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  await expect(page).toHaveURL(/section=calendar/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.goto(home + "&panel=settings");
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await expect(settings).toBeVisible();
  const bounds = await settings.boundingBox();
  await swipe(260, bounds.y + 28, -155);
  await expect(settings).toBeVisible();
  await settings.getByRole("button", { name: "Close dialog" }).click();
  await expect(page).toHaveURL(url => !url.searchParams.has("panel"));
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
  await expect(page.getByRole("button", { name: "View match", exact: true })).toBeVisible();
});

test("match reports retain the rail gesture and scroll position when the report closes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const stories = ["A late winner", "Sunday cup recap", "A point on the road"].map((headline, index) => ({
    _id: String(index + 1).padStart(24, "0"), headline, summary: "A report from the test fixture.", createdAt: "2026-12-13",
  }));
  await page.route(url => url.pathname.endsWith("/news"), route => route.fulfill({ json: stories }));
  await page.goto(home);
  const rail = page.getByRole("list", { name: "Recent match reports" });
  await rail.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
  const first = rail.getByRole("button").first();
  await first.focus();
  await first.press("ArrowRight");
  await expect(rail.getByRole("button").nth(1)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(first).toBeFocused();
  const bounds = await rail.boundingBox();
  const swipe = await touchSwipe(page);
  await swipe(bounds.x + bounds.width - 30, bounds.y + 40, -190);
  const left = () => rail.evaluate(element => element.scrollLeft);
  await expect.poll(left).toBeGreaterThan(60);
  await expect(page.getByRole("navigation", { name: "Ballers mobile navigation" })
    .getByRole("button", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");

  const report = rail.getByRole("button", { name: /Sunday cup recap/ });
  await report.focus();
  // Both touch momentum and keyboard focus can scroll this snapping rail.
  // Compare the settled position before and after opening the report.
  let position = await left();
  let stable = 0;
  await expect.poll(async () => {
    const offset = await left();
    stable = offset === position && offset > 60 ? stable + 1 : 0;
    position = offset;
    return stable;
  }, { intervals: [80] }).toBe(3);
  await report.press("Enter");
  const sheet = page.getByRole("dialog", { name: "Sunday cup recap" });
  await sheet.getByRole("button", { name: "Close dialog" }).click();
  await expect(report).toBeFocused();
  await expect.poll(left).toBe(position);
});
