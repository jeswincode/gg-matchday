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
  await expect(active("Home")).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#journal-matchday-moment")).not.toHaveText("Latest result");
  await swipe(295, 32, -182);
  await expect(active("Matches")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "matches" && !url.searchParams.has("match"));

  const voteButton = page.locator(".bl-matches-heading").getByRole("button", { name: "POTM voting", exact: true });
  await expect(voteButton).toBeVisible();
  const voteBounds = await voteButton.boundingBox();
  // A tap opens the vote list, but a horizontal drag over the new header action still switches tabs.
  await swipe(voteBounds.x + voteBounds.width / 2, voteBounds.y + voteBounds.height / 2, -184);
  await expect(active("Rankings")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "rankings" && !url.searchParams.has("ballot"));
  await expect(page.locator(".bl-page-heading").getByRole("button", { name: "Squad" })).toBeVisible();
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
  await expect(settings.getByRole("button", { name: "Close dialog" })).toHaveCount(0);
  await settings.getByRole("button", { name: "Back to You" }).click();
  await page.getByRole("button", { name: "Close You" }).click();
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

test("ticket gestures and Back keep the selected report without switching tabs", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const stories = ["A late winner", "Sunday cup recap", "A point on the road"].map((headline, index) => ({
    _id: String(index + 1).padStart(24, "0"), headline, summary: "A report from the test fixture.", createdAt: "2026-12-13",
  }));
  await page.route(url => url.pathname.endsWith("/news"), route => route.fulfill({ json: stories }));
  await page.goto(home);
  const rail = page.getByRole("list", { name: "Recent match reports" });
  await rail.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
  const first = rail.getByRole("button", { name: /A late winner/ });
  await first.focus();
  await first.press("ArrowRight");
  await expect(rail.getByRole("button", { name: /Sunday cup recap/ })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(first).toBeFocused();
  const bounds = await rail.boundingBox();
  const swipe = await touchSwipe(page);
  await swipe(bounds.x + bounds.width - 30, bounds.y + 40, -190);
  await expect(rail.locator("[data-depth='0']")).toContainText("Sunday cup recap");
  await expect(page.getByRole("navigation", { name: "Ballers mobile navigation" })
    .getByRole("button", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");

  const report = rail.getByRole("button", { name: /Sunday cup recap/ });
  await report.focus();
  await report.press("Enter");
  await expect(page).toHaveURL(/highlight=news/);
  await expect(page.getByRole("dialog").getByText("Sunday cup recap")).toBeVisible();
  await page.goBack();
  await expect(report).toBeFocused();
  await expect(page.getByRole("button", { name: /See all|Previous story|Next story/ })).toHaveCount(0);
  await expect(page.locator(".bl-ticket-controls")).toHaveCount(0);
  await swipe(bounds.x + 30, bounds.y + 40, 190);
  await expect(rail.locator("[data-depth='0']")).toContainText("A point on the road");
  await swipe(bounds.x + bounds.width - 30, bounds.y + 40, -190);
  await expect(rail.locator("[data-depth='0']")).toContainText("A late winner");
});

test("both ticket swipes advance with their own outgoing animation direction", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const stories = ["First story", "Second story", "Third story"].map((headline, index) => ({
    _id: String(index + 1).padStart(24, "0"), headline, summary: "A test report.", createdAt: "2026-12-13",
  }));
  await page.route(url => url.pathname.endsWith("/news"), route => route.fulfill({ json: stories }));
  await page.goto(home);
  const rail = page.getByRole("list", { name: "Recent match reports" });
  await expect(rail.locator("[data-depth='0']")).toContainText("First story");
  await rail.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await rail.evaluate(element => {
    element.dataset.exitSamples = "[]";
    element.addEventListener("animationstart", event => {
      if (event.animationName !== "bl-behind") return;
      const motion = event.target.getAnimations().find(animation => animation.animationName === "bl-behind");
      if (!motion) return;
      // Sample the actual rendered outgoing transform at its peak, without timing races.
      motion.pause();
      motion.currentTime = motion.effect.getTiming().duration * .48;
      const x = new DOMMatrixReadOnly(getComputedStyle(event.target).transform).m41;
      element.dataset.exitSamples = JSON.stringify([...JSON.parse(element.dataset.exitSamples), x]);
      motion.play();
    });
  });
  const samples = () => rail.evaluate(element => JSON.parse(element.dataset.exitSamples));
  const bounds = await rail.boundingBox();
  const swipe = await touchSwipe(page);
  await swipe(bounds.x + bounds.width - 30, bounds.y + 40, -190);
  await expect(rail.locator("[data-depth='0']")).toContainText("Second story");
  await expect(rail).toHaveAttribute("data-direction", "1");
  await expect.poll(async () => (await samples())[0] ?? 0).toBeLessThan(-20);
  await swipe(bounds.x + 30, bounds.y + 40, 190);
  await expect(rail.locator("[data-depth='0']")).toContainText("Third story");
  await expect(rail).toHaveAttribute("data-direction", "-1");
  await expect.poll(async () => (await samples())[1] ?? 0).toBeGreaterThan(20);
  await expect(page.getByRole("navigation", { name: "Ballers mobile navigation" })
    .getByRole("button", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
});

test("a dock tap can interrupt a report push without leaving a stale destination", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(home);
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  const view = page.getByRole("button", { name: "View match", exact: true });
  await expect(view).toBeVisible();
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  // Issue both clicks before the browser can finish capturing the outgoing frame.
  const interrupted = await view.evaluate(button => {
    button.click();
    const direction = document.documentElement.dataset.ballersMotion;
    document.querySelector('.bl-phone-dock button:nth-child(3)').click();
    return direction;
  });
  expect(interrupted).toBe("push");
  await expect(dock.getByRole("button", { name: "Rankings" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Squad", exact: true }).first()).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-ballers-motion");
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "rankings" && !url.searchParams.has("match"));
  await page.goBack();
  await expect(view).toBeVisible();
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "home" && !url.searchParams.has("match"));
  expect(errors).toEqual([]);
});
