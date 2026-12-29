import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const viewer = "65a000000000000000000002";
const id = value => value.toString(16).padStart(24, "0");
const rows = Array.from({ length: 24 }, (_, index) => ({
  playerId: index === 0 ? viewer : id(1300 + index), rank: index + 1, name: "Sample Player " + (index + 1),
  position: ["Forward", "Midfielder", "Defender", "Goalkeeper"][index % 4],
  ggRating: 8.61 - index * .1, matches: 12, goals: 6, assists: 3,
  offensiveRating: 8.64, defensiveRating: 7.5,
}));

test.skip(({ isMobile }) => !isMobile, "Exercises the signed-in phone dock and touch gestures.");

test("Companion follows page ledges but stays fixed on the dock and opens all four actions", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("gg-ballers-theme", "dark");
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: false, companion: true }));
  });
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?stats\/leaderboard(?:\?.*)?$/, route =>
    route.fulfill({ json: { leaderboard: rows, offensive: rows, defensive: rows } }));
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?matches\/pending-votes(?:\?.*)?$/, route =>
    route.fulfill({ json: [] }));
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?clubs\/home(?:\?.*)?$/, route =>
    route.fulfill({ json: {} }));
  await page.goto("/?" + new URLSearchParams({ community: foundingCommunityId, tab: "rankings",
    e2eRole: "viewer", e2ePlayerId: viewer }));
  const stage = page.locator(".gg-companion-stage:not([data-in-flow])");
  const character = stage.locator(".gg-companion-token");
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  const tile = dock.getByRole("button", { name: "Rankings" });
  const panel = page.locator('[data-companion-surface="ranking-filters"]:visible');
  const position = property => stage.evaluate((node, name) => parseFloat(node.style.getPropertyValue(name)), property);
  const feet = () => position("--companion-y");
  const x = () => position("--companion-x");
  const move = target => target.evaluate(element => window.dispatchEvent(new CustomEvent("gg:companion", {
    detail: { type: "move", target: element, pose: "stand" },
  })));
  await expect(character).toBeVisible();
  await expect(panel).toBeVisible();
  await move(tile);
  await expect.poll(async () => Math.abs(await feet() - (await dock.boundingBox()).y)).toBeLessThan(2);
  const initialX = await x();
  const initialY = await feet();
  await page.evaluate(() => scrollTo(0, 450));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  // Take the next animation frame before checking the scroll result.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await x()).toBeCloseTo(initialX, 0);
  expect(await feet()).toBeCloseTo(initialY, 0);
  await expect(character).toHaveAttribute("data-pose", "stand");
  // Simulate a dynamic mobile browser toolbar moving the dock before JS
  // receives another animation frame. The character must move in that frame.
  await expect(stage).toHaveAttribute("data-dock-attached", "");
  // Real shared compositor ancestry, not a separately fixed CSS follower.
  const dockLayer = page.locator(".bl-phone-dock-layer");
  await expect(dockLayer.locator(".gg-companion-stage")).toHaveCount(1);
  expect(await stage.evaluate(node => getComputedStyle(node).position)).toBe("absolute");
  const dockShift = await dockLayer.evaluate(node => {
    const token = document.querySelector(".gg-companion-token");
    const prior = node.style.bottom;
    const before = node.getBoundingClientRect().top;
    node.style.bottom = "72px";
    const next = node.getBoundingClientRect().top;
    const result = { movement: next - before, gap: token.getBoundingClientRect().bottom - next };
    node.style.bottom = prior;
    return result;
  });
  expect(Math.abs(dockShift.movement)).toBeGreaterThan(30);
  expect(Math.abs(dockShift.gap)).toBeLessThan(2);
  // Simulate browser toolbar showing/hiding while scroll is compositor-led.
  // No JS animation frame may update either the actor or its anchor offsets.
  await page.evaluate(async () => {
    window.__companionTestRaf = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 0;
    // Drain any draw already queued before we freeze the animation loop.
    await new Promise(resolve => window.__companionTestRaf(() => window.__companionTestRaf(resolve)));
  });
  try {
    for (const height of [640, 700, 760, 700]) {
      await page.setViewportSize({ width: 390, height });
      await page.evaluate(() => scrollBy(0, 80));
      await expect.poll(async () => {
        const sprite = await character.boundingBox();
        const nav = await dock.boundingBox();
        return Math.abs(sprite.y + sprite.height - nav.y);
      }).toBeLessThan(2);
      expect(await feet()).toBeCloseTo(initialY, 0);
    }
  } finally {
    await page.evaluate(() => {
      window.requestAnimationFrame = window.__companionTestRaf;
      delete window.__companionTestRaf;
      window.dispatchEvent(new Event("resize"));
    });
  }
  await panel.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await move(panel);
  await expect(stage).toHaveAttribute("data-content-anchored", "");
  await expect(dockLayer.locator(".gg-companion-stage")).toHaveCount(0);
  await expect.poll(async () => Math.abs(await feet() - (await panel.boundingBox()).y)).toBeLessThan(2);
  const panelBefore = (await panel.boundingBox()).y;
  const feetBefore = await feet();
  // The browser's compositor must keep the sprite attached without the
  // Companion animation loop updating coordinates, even on a busy frame.
  const immediate = await panel.evaluate(async node => {
    const actor = document.querySelector(".gg-companion-token");
    const stage = actor.parentElement;
    const prior = stage.style.getPropertyValue("--companion-y");
    const before = node.getBoundingClientRect().top;
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 0;
    try {
      scrollBy(0, 120);
      await new Promise(resolve => setTimeout(resolve, 160));
      const after = node.getBoundingClientRect().top;
      return { movement: after - before, gap: actor.getBoundingClientRect().bottom - after,
        prior, current: stage.style.getPropertyValue("--companion-y") };
    } finally {
      window.requestAnimationFrame = raf;
      window.dispatchEvent(new Event("resize"));
    }
  });
  expect(Math.abs(immediate.movement)).toBeGreaterThan(20);
  expect(immediate.current).toBe(immediate.prior);
  expect(Math.abs(immediate.gap)).toBeLessThan(2);
  await expect.poll(async () => Math.abs((await panel.boundingBox()).y - panelBefore)).toBeGreaterThan(20);
  await expect.poll(async () => Math.abs((await feet() - feetBefore) - ((await panel.boundingBox()).y - panelBefore))).toBeLessThan(2);
  await page.evaluate(() => scrollBy(0, 700));
  await expect(stage).toHaveAttribute("data-content-offscreen", "");
  // The hidden ledge is still the actor's support, not a reason to fall.
  await expect(stage.locator(".gg-companion-token")).toHaveAttribute("data-pose", "stand");
  await expect.poll(async () => Math.abs(await feet() - (await panel.boundingBox()).y)).toBeLessThan(2);
  await panel.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(character).toBeVisible();
  await expect(stage).not.toHaveAttribute("data-content-offscreen", "");
  await move(tile);
  await expect.poll(async () => Math.abs(await feet() - (await dock.boundingBox()).y)).toBeLessThan(2);
  const box = await character.boundingBox();
  const finger = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  const client = await page.context().newCDPSession(page);
  try {
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger] });
    await expect(character).toHaveAttribute("aria-expanded", "true");
    await expect(stage.locator(".gg-companion-touch-menu [data-companion-action]")).toHaveCount(4);
    for (const action of ["games", "world", "emote", "celebration"]) {
      await expect(stage.locator(".gg-companion-touch-menu [data-companion-action=" + action + "]")).toHaveCount(1);
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(character).toHaveAttribute("aria-expanded", "false");
    await expect(character).toHaveAttribute("data-pose", "stand");
    // A second hold chooses Games through the original radial gesture.
    const beforeTiles = await dock.locator(":scope > button").evaluateAll(nodes => nodes.map(node => {
      const { x, y, width, height } = node.getBoundingClientRect(); return { x, y, width, height };
    }));
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger] });
    await expect(character).toHaveAttribute("aria-expanded", "true");
    const icon = await stage.locator('.gg-companion-touch-menu [data-companion-action="games"] circle').boundingBox();
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{
      x: Math.round(icon.x + icon.width / 2), y: Math.round(icon.y + icon.height / 2),
    }] });
    await expect(stage).toHaveAttribute("data-menu-direction", "games");
    await expect(stage.locator(".gg-companion-touch-menu text, [data-companion-label]")).toHaveCount(0);
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(character).toHaveAttribute("aria-expanded", "false");
    await expect(stage.locator(".gg-companion-touch-menu")).toHaveCount(0);
    await expect(stage.locator(".gg-companion-speech")).toBeHidden();
    await page.getByRole("dialog", { name: "Companion games" }).getByRole("button", { name: /INFERNO KEEP-UP/ }).click();
    const arena = page.getByRole("dialog", { name: "Inferno Keep-Up" });
    await expect(arena).toBeVisible();
    await expect(arena.getByRole("button", { name: "TAP TO START" })).toBeVisible();
    await expect(arena.locator(".gg-inferno-tile")).toHaveCount(5);
    const inGame = await arena.locator(".gg-inferno-tile").evaluateAll(nodes => nodes.map(node => {
      const { x, y, width, height } = node.getBoundingClientRect(); return { x, y, width, height };
    }));
    for (const [i, tile] of inGame.entries()) {
      expect(tile.width).toBeCloseTo(beforeTiles[i].width, 0);
      expect(tile.height).toBeCloseTo(beforeTiles[i].height, 0);
      expect(tile.y).toBeLessThan(beforeTiles[i].y - 10);
    }
    await expect(arena.locator(".gg-inferno-timer")).toHaveText("00:00");
    await arena.getByRole("button", { name: "TAP TO START" }).tap();
    await expect(arena).toHaveAttribute("data-phase", "playing");
    await arena.getByRole("button", { name: "Pause Inferno Keep-Up" }).tap();
    await expect(arena).toHaveAttribute("data-phase", "paused");
    await arena.getByRole("button", { name: "RETURN TO BALLERS" }).tap();
    await expect(arena).toHaveCount(0);
    await expect(tile).toHaveAttribute("aria-current", "page");
    await expect(character).toBeVisible();
    // Real touch fling in the no-preference mode; observe a transient edge
    // bounce and the subsequent gravity landing rather than merely snapping.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await move(tile);
    await expect.poll(async () => Math.abs(await feet() - (await dock.boundingBox()).y)).toBeLessThan(2);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await character.evaluate(node => {
      node.dataset.testBounce = "";
      const watch = new MutationObserver(() => {
        if (node.dataset.edge?.endsWith("-bounce")) node.dataset.testBounce = node.dataset.edge;
      });
      watch.observe(node, { attributes: true, attributeFilter: ["data-edge"] });
      setTimeout(() => watch.disconnect(), 6000);
    });
    const grab = await character.boundingBox();
    const origin = { x: Math.round(grab.x + grab.width / 2), y: Math.round(grab.y + grab.height / 2) };
    const right = page.viewportSize().width - 8;
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [origin] });
    for (const fraction of [.25, .5, .75, 1]) {
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{
        x: Math.round(origin.x + (right - origin.x) * fraction),
        y: Math.round(origin.y - 280 * fraction),
      }] });
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(character).toHaveAttribute("data-test-bounce", /(?:left|right)-bounce/);
    await expect(character).toHaveAttribute("data-pose", "stand");
    await expect.poll(async () => Math.abs(await feet() - (await dock.boundingBox()).y)).toBeLessThan(2);
  } finally {
    await client.detach();
  }
});
