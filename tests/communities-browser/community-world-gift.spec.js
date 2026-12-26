import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import { COMMUNITY_WORLD_RELEASE_AT, communityWorldReleaseStatus } from "../../shared/communityWorldRelease.js";

test.skip(({ isMobile }) => !isMobile, "Community World entrance is rendered on signed-in mobile Home.");

const pageUrl = "/?community=" + foundingCommunityId + "&tab=home&e2eRole=viewer&e2ePlayerId=65a000000000000000000002";
const sealed = { ...communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT - 600_000), revealed: true };
// Editorial generation is intentionally disabled in the isolated CI database.
// Supply real-shaped synthetic stories so the intended coupon is rendered.
const stories = [
  { _id: "000000000000000000000087", headline: "Northbank edge a five-goal thriller", summary: "A one-goal win for Northbank Athletic.", createdAt: "2026-12-13" },
  { _id: "000000000000000000000088", headline: "A late goal seals a memorable comeback", summary: "The team fought back in the second half.", createdAt: "2026-12-12" },
];

for (const width of [320, 390, 430]) for (const palette of ["dark", "gold"]) {
  test(`World parcel is opaque and matches the coupon at ${width}px in ${palette}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(value => {
      localStorage.setItem("gg-ballers-theme", value);
      localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: value === "gold", companion: true }));
    }, palette);
    let status = sealed;
    let requests = 0;
    let arcadeArtRequests = 0;
    page.on("request", request => { if (request.url().includes("/floodlights/arcade-world-")) arcadeArtRequests++; });
    await page.route("**/api/community-world/status", route => {
      requests++;
      // Contradictory pre-release availability must still fail closed.
      return route.fulfill({ json: status });
    });
    const self = { id: "fixture-session", name: "Player", x: .498, y: .695, zone: "world", look: {}, facing: "right", action: "stand" };
    const snapshot = () => ({ self, players: [self], serverNow: Date.now() });
    await page.route("**/api/world/room", route => route.fulfill({ json: snapshot() }));
    await page.route("**/api/world/room/*/stream", route => route.fulfill({ contentType: "text/event-stream", body: "event: snapshot\ndata: " + JSON.stringify(snapshot()) + "\n\n" }));
    await page.route(/\/api\/world\/room\/[^/]+$/, route => route.fulfill({ json: {} }));
    await page.route("**/api/world/clubhouses", route => route.fulfill({ json: { clubs: [] } }));
    await page.route(/\/api\/(?:communities\/[^/]+\/)?news(?:\?.*)?$/, route => route.fulfill({ json: stories }));
    await page.goto(pageUrl);
    const momentsRegion = page.getByRole("region", { name: "Matchday moments" });
    const frontCoupon = momentsRegion.locator(".bl-moments li[data-depth='0'] button");
    await expect(frontCoupon).toBeVisible();
    const gift = page.getByRole("img", { name: /Sealed New Year gift/ });
    const opener = page.getByRole("button", { name: "Open Community World" });
    const dialog = page.getByRole("dialog", { name: "Community World" });
    await expect(gift).toBeVisible();
    await expect.poll(() => requests).toBeGreaterThanOrEqual(1);
    await gift.scrollIntoViewIfNeeded();
    await expect(gift).toContainText("1 Jan · 12:00 AM IST");
    await expect(gift).not.toContainText(/Community World|arcade/i);
    await expect(gift.locator("button, img")).toHaveCount(0);
    await expect(opener).toHaveCount(0);
    await expect(dialog).toHaveCount(0);
    expect(arcadeArtRequests).toBe(0);
    // The read occurs after the lazy editorial subtree and ResizeObserver
    // have both committed the current coupon geometry.
    await expect.poll(async () => {
      const [surface, coupon] = await Promise.all([gift.locator(".bl-world-gift").boundingBox(), frontCoupon.boundingBox()]);
      return surface && coupon ? Math.max(Math.abs(surface.width - coupon.width), Math.abs(surface.height - coupon.height)) : Infinity;
    }).toBeLessThan(.51);
    const giftBox = await gift.boundingBox();
    const surface = await gift.locator(".bl-world-gift").boundingBox();
    const moments = await momentsRegion.boundingBox();
    const coupon = await frontCoupon.boundingBox();
    const more = await page.getByRole("region", { name: "More from Matchday" }).boundingBox();
    expect(giftBox.width).toBeCloseTo(moments.width, 0);
    expect(surface.width).toBeCloseTo(coupon.width, 0);
    expect(surface.height).toBeCloseTo(coupon.height, 0);
    expect(surface.x).toBeCloseTo(coupon.x, 0);
    await expect(gift.locator(".bl-gift-object")).toHaveCSS("border-radius", "14px");
    expect(giftBox.height).toBeCloseTo(surface.height, 0);
    expect(giftBox.y).toBeGreaterThanOrEqual(moments.y + moments.height);
    expect(giftBox.y + giftBox.height).toBeLessThanOrEqual(more.y);
    await expect(gift.locator(".bl-gift-front")).toHaveCSS("background-image", /gradient/);
    await expect(gift.locator(".bl-gift-object")).toHaveCSS("overflow", "hidden");
    const url = page.url();
    // The device clock does not grant access; an authoritative response is required.
    await page.evaluate(() => { window.giftRealDateNow = Date.now; Date.now = () => 1798828200000; });
    await gift.tap();
    await page.evaluate(() => { Date.now = window.giftRealDateNow; delete window.giftRealDateNow; });
    await expect(dialog).toHaveCount(0);
    await expect(opener).toHaveCount(0);
    expect(page.url()).toBe(url);
    // Even an old direct history entry cannot reveal the wrapped contents.
    await page.evaluate(() => {
      history.pushState({ ...history.state, directory: "home-arcade-world" }, "");
      window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    });
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => history.state?.directory)).not.toBe("home-arcade-world");
    // Foreground reconnect across the exact boundary activates the old arcade.
    status = communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(opener).toBeVisible();
    await expect(gift).toHaveCount(0);
    await expect(dialog).toHaveCount(0);
    const image = opener.locator("img");
    await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    await expect(image).toHaveAttribute("src", "/floodlights/arcade-world-" + palette + ".webp");
    const actual = await opener.boundingBox();
    expect(actual.width).toBeCloseTo(giftBox.width, 0);
    // Post-release console retains its original art dimensions.
    expect(actual.height).toBeCloseTo(Math.min(actual.width * 1.1, actual.width + 32) / 2, 0);
    await opener.tap();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "COMMUNITY WORLD" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Show facilities" })).toBeVisible();
    await page.goBack();
    await expect(dialog).toHaveCount(0);
    await page.goForward();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Close Community World" }).click();
    await expect(dialog).toHaveCount(0);
  });
}

test("World entrance remains sealed when time status is unavailable", async ({ page }) => {
  await page.route(/\/api\/(?:communities\/[^/]+\/)?news(?:\?.*)?$/, route => route.fulfill({ json: [] }));
  await page.route("**/api/community-world/status", route => route.fulfill({ status: 503, json: {} }));
  await page.goto(pageUrl);
  const gift = page.getByRole("img", { name: /Sealed New Year gift/ });
  await expect(gift).toBeVisible();
  const outer = await gift.boundingBox();
  const fallback = await gift.locator(".bl-world-gift").boundingBox();
  expect(fallback.height).toBe(146);
  expect(fallback.width).toBeCloseTo(outer.width - 14, 0);
  await expect(page.getByRole("button", { name: "Open Community World" })).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Community World" })).toHaveCount(0);
});
