import { test, expect } from "@playwright/test";
import { replayInferno, INFERNO_VERSION } from "../../shared/companionGame.js";

async function openGame(page, size, gold = false, dockIndex = null) {
  await page.setViewportSize(size);
  await page.goto("/tests/companion-game-browser/fixture.html" + (gold ? "?theme=gold" : ""));
  const actor = page.locator(".gg-companion-token");
  const dock = page.locator(".bl-phone-dock");
  await expect(actor).toBeVisible();
  if (dockIndex != null) {
    const target = dock.locator(":scope > button").nth(dockIndex);
    await target.evaluate(element => window.dispatchEvent(new CustomEvent("gg:companion", {
      detail: { type: "move", target: element, pose: "stand" },
    })));
    await expect(actor.locator("..")).toHaveAttribute("data-dock-attached", "");
    await expect.poll(async () => {
      const a = await actor.boundingBox(), t = await target.boundingBox();
      return Math.abs(a.x + a.width / 2 - (t.x + t.width / 2));
    }).toBeLessThan(4);
  }
  const original = await actor.elementHandle();
  const before = await dock.locator(":scope > button").evaluateAll(nodes => nodes.map(node => {
    const { x, y, width, height } = node.getBoundingClientRect(); return { x, y, width, height };
  }));
  const rect = await actor.boundingBox();
  const client = await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) }] });
  await expect(actor).toHaveAttribute("aria-expanded", "true");
  const icon = await page.locator('.gg-companion-touch-menu [data-companion-action="games"] circle').boundingBox();
  await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: Math.round(icon.x + icon.width / 2), y: Math.round(icon.y + icon.height / 2) }] });
  await expect(actor.locator("..")).toHaveAttribute("data-menu-direction", "games");
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.getByRole("dialog", { name: "Companion games" }).getByRole("button", { name: /INFERNO KEEP-UP/ }).click();
  const arena = page.getByRole("dialog", { name: "Inferno Keep-Up" });
  await expect(arena).toBeVisible();
  await expect(arena.locator(".gg-inferno-tile")).toHaveCount(5);
  return { arena, actor, dock, original, before, client, beforeActor: rect };
}
async function assertTileGeometry(arena, before) {
  const after = await arena.locator(".gg-inferno-tile").evaluateAll(nodes => nodes.map(node => {
    const { x, y, width, height } = node.getBoundingClientRect(); return { x, y, width, height };
  }));
  for (const [i, tile] of after.entries()) {
    expect(tile.width).toBeCloseTo(before[i].width, 0);
    expect(tile.height).toBeCloseTo(before[i].height, 0);
    expect(tile.y).toBeLessThan(before[i].y - 10);
  }
}

test("real mobile hold, unchanged tile dimensions, tap play, pause, verified input and return", async ({ page }) => {
  let submitted, savedBoard;
  const seed = 20261225;
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/start")) return route.fulfill({ json: { runId: "00000000-0000-4000-8000-123456789abc", seed, version: INFERNO_VERSION } });
    if (path.endsWith("/finish")) {
      const body = route.request().postDataJSON();
      submitted = replayInferno(seed, body.ticks, Buffer.from(body.tape, "base64"));
      expect(submitted).toBeTruthy();
      savedBoard = { gameId: "inferno-keep-up", ticks: body.ticks, ownBest: body.ticks, ownRank: 2, entries: [
        { rank: 1, name: "Sample Player", ticks: body.ticks + 1200, isYou: false },
        { rank: 2, name: "Test Player", ticks: body.ticks, isYou: true },
      ] };
      return route.fulfill({ json: savedBoard });
    }
    if (path.endsWith("/leaderboard")) return route.fulfill({ json: savedBoard ?? { entries: [], ownBest: 0 } });
    return route.fulfill({ json: [] });
  });
  const { arena, actor, dock, before, original, client } = await openGame(page, { width: 390, height: 844 });
  await expect(arena.getByRole("button", { name: "TAP TO START" })).toBeVisible();
  await assertTileGeometry(arena, before);
  await expect(arena.locator(".gg-inferno-timer")).toHaveText("00:00");
  await arena.getByRole("button", { name: "TAP TO START" }).tap();
  await expect(arena).toHaveAttribute("data-phase", "playing");
  const sprite = arena.locator(".gg-inferno-actor");
  const x = (await sprite.boundingBox()).x;
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 360, y: 570 }] });
  await expect.poll(async () => (await sprite.boundingBox()).x).toBeGreaterThan(x + 5);
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await arena.getByRole("button", { name: "Pause Inferno Keep-Up" }).tap();
  const time = await arena.locator(".gg-inferno-timer").textContent();
  await page.waitForTimeout(400);
  await expect(arena.locator(".gg-inferno-timer")).toHaveText(time);
  await arena.getByRole("button", { name: "RESUME" }).tap();
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 10, y: 570 }] });
  await expect(arena).toHaveAttribute("data-phase", "over", { timeout: 70_000 });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(arena.getByText("Test Player", { exact: true })).toBeVisible();
  expect(submitted?.ticks).toBeGreaterThan(0);
  await arena.getByRole("button", { name: "RETURN TO BALLERS" }).tap();
  await expect(arena).toHaveCount(0);
  await expect(actor).toBeVisible();
  expect(await original.evaluate(node => node === document.querySelector(".gg-companion-token"))).toBe(true);
  expect(await dock.evaluate(node => node.inert)).toBe(false);
  await expect.poll(() => page.evaluate(() => window.history.state?.directory)).toBeUndefined();
  expect(errors).toEqual([]);
  await client.detach();
});

test("gold theme and unavailable ranked connection fall back to explicit unranked practice", async ({ page }) => {
  let finished = 0;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/**", route => {
    if (route.request().url().endsWith("/start")) return route.fulfill({ status: 503, json: { message: "Ranked is offline." } });
    if (route.request().url().endsWith("/finish")) finished++;
    return route.fulfill({ json: [] });
  });
  const { arena, actor, before, client } = await openGame(page, { width: 360, height: 700 }, true);
  await expect(arena).toHaveAttribute("data-gold", "true");
  await expect(arena.getByRole("button", { name: "PLAY PRACTICE" })).toBeVisible();
  await assertTileGeometry(arena, before);
  await arena.getByRole("button", { name: "PLAY PRACTICE" }).tap();
  await expect(arena.getByText("Practice run · no ranked score")).toBeVisible();
  await arena.getByRole("button", { name: "TAP TO START" }).tap();
  await arena.getByRole("button", { name: "Pause Inferno Keep-Up" }).tap();
  await arena.getByRole("button", { name: "RETURN TO BALLERS" }).tap();
  await expect(arena).toHaveCount(0);
  await expect(actor).toBeVisible();
  expect(finished).toBe(0);
  await client.detach();
});


test("platform admin automatically plays unranked, sees community standings, and retries without saving", async ({ page }) => {
  let starts = 0, finishes = 0;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/start")) {
      starts++;
      return route.fulfill({ json: { practice: true, seed: 20261225, version: INFERNO_VERSION } });
    }
    if (path.endsWith("/finish")) finishes++;
    if (path.endsWith("/leaderboard")) return route.fulfill({ json: { entries: [
      { rank: 1, name: "Community Player", ticks: 5000, isYou: false },
    ], ownBest: 0, ownRank: null } });
    return route.fulfill({ json: [] });
  });
  const { arena, client } = await openGame(page, { width: 390, height: 844 });
  await expect(arena.getByText("Practice run · no ranked score")).toBeVisible();
  await arena.getByRole("button", { name: "TAP TO START" }).tap();
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 10, y: 570 }] });
  await expect(arena).toHaveAttribute("data-phase", "over", { timeout: 70_000 });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(arena.getByText("Practice run · not ranked")).toBeVisible();
  await expect(arena.getByText("Community Player", { exact: true })).toBeVisible();
  await expect(arena.getByText("Play a ranked run to join the community standings.")).toHaveCount(0);
  await arena.getByRole("button", { name: "PLAY AGAIN" }).tap();
  await expect(arena.getByText("Practice run · no ranked score")).toBeVisible();
  expect(starts).toBe(2);
  expect(finishes).toBe(0);
  await arena.getByRole("button", { name: "TAP TO START" }).tap();
  await arena.getByRole("button", { name: "Pause Inferno Keep-Up" }).tap();
  await arena.getByRole("button", { name: "RETURN TO BALLERS" }).tap();
  await expect(arena).toHaveCount(0);
  await client.detach();
});


test("Companion rides the original dock tile before running to kickoff and long touches never select text", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/api/**", route => {
    if (route.request().url().endsWith("/start")) return route.fulfill({ json: {
      runId: "00000000-0000-4000-8000-123456789abc", seed: 20261225, version: INFERNO_VERSION,
    } });
    return route.fulfill({ json: [] });
  });
  const { arena, actor, before, beforeActor, dock, client } = await openGame(page, { width: 390, height: 844 }, false, 0);
  const fraction = (beforeActor.x + beforeActor.width / 2 - before[0].x) / before[0].width;
  const samples = await arena.evaluate(async (root, { tile, fraction }) => {
    const node = root.querySelector(".gg-inferno-tile");
    const player = root.querySelector(".gg-inferno-actor");
    const frames = [];
    for (let i = 0; i < 12; i++) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const transform = getComputedStyle(node).transform;
      const m = transform === "none" ? new DOMMatrixReadOnly() : new DOMMatrixReadOnly(transform);
      const x = tile.width * (fraction - .5), y = -tile.height / 2;
      const px = tile.x + tile.width / 2 + m.a * x + m.c * y + m.e;
      const py = tile.y + tile.height / 2 + m.b * x + m.d * y + m.f;
      const rect = player.getBoundingClientRect();
      frames.push({ dx: Math.abs(rect.x + rect.width / 2 - px), dy: Math.abs(rect.y + rect.height * 60 / 64 - py) });
    }
    return frames;
  }, { tile: before[0], fraction });
  expect(samples.every(point => point.dx < 5 && point.dy < 5)).toBe(true);
  await expect(arena.getByRole("button", { name: "TAP TO START" })).toBeVisible();
  await assertTileGeometry(arena, before);
  const planted = await arena.locator(".gg-inferno-actor").boundingBox();
  const floor = await arena.locator(".gg-inferno-tile").nth(2).boundingBox();
  expect(Math.abs(planted.y + planted.height * 60 / 64 - floor.y)).toBeLessThan(2);
  await arena.getByRole("button", { name: "TAP TO START" }).tap();
  const noSelection = await arena.locator(".gg-inferno-timer").evaluate(node => ({
    userSelect: getComputedStyle(node).userSelect,
    contextMenuCancelled: !node.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })),
    selectionCancelled: !node.dispatchEvent(new Event("selectstart", { bubbles: true, cancelable: true })),
  }));
  expect(noSelection).toEqual({ userSelect: "none", contextMenuCancelled: true, selectionCancelled: true });
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 360, y: 480 }] });
  await expect.poll(async () => (await arena.locator(".gg-inferno-actor").boundingBox()).x).toBeGreaterThan(planted.x + 20);
  await page.waitForTimeout(750);
  expect(await page.evaluate(() => getSelection().toString())).toBe("");
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await arena.getByRole("button", { name: "Pause Inferno Keep-Up" }).tap();
  await arena.getByRole("button", { name: "RETURN TO BALLERS" }).tap();
  await expect(arena).toHaveCount(0);
  await expect(actor).toBeVisible();
  await expect(actor.locator("..")).toHaveAttribute("data-dock-attached", "");
  await expect.poll(async () => {
    const a = await actor.boundingBox();
    const tiles = await dock.locator(":scope > button").evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().top));
    return Math.min(...tiles.map(top => Math.abs(a.y + a.height - top)));
  }).toBeLessThan(4);
  await client.detach();
});

test("falling flame, full-body shield glow and slow-motion notice render through the real game view", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/**", route => {
    if (route.request().url().endsWith("/start")) return route.fulfill({ json: {
      practice: true, seed: 20261225, version: INFERNO_VERSION,
    } });
    return route.fulfill({ json: [] });
  });
  const { arena, client } = await openGame(page, { width: 390, height: 844 });
  await expect(arena.getByRole("button", { name: "TAP TO START" })).toBeVisible();
  // Drive the actual bonus triggers in the isolated browser fixture so the
  // visual regression is deterministic without changing the ranked engine.
  await page.evaluate(async () => {
    const { InfernoGame } = await import("/shared/companionGame.js");
    const step = InfernoGame.prototype.step;
    InfernoGame.prototype.step = function (input) {
      const result = step.call(this, input);
      if (this.ticks === 1) {
        this.trigger({ type: "shield", x: 100, y: 150 }, this.balls[0]);
        this.trigger({ type: "slow", x: 100, y: 150 }, this.balls[0]);
        this.fires.push({ id: 101, x: 65, y: 155, vx: 0, vy: 95, warn: 0, kind: "magma", endX: 65 });
      }
      if (this.ticks === 180) this.damage("fire", this.player.x, 600);
      return result;
    };
  });
  await arena.getByRole("button", { name: "TAP TO START" }).tap();
  const actor = arena.locator(".gg-inferno-actor");
  const sprite = actor.locator(".gg-player-art");
  await expect(actor).toHaveAttribute("data-shield", "");
  await expect(sprite).toHaveCSS("filter", /drop-shadow.*119, 221, 255/);
  await expect(arena.locator(".gg-inferno-notice")).toHaveText("SLOW MOTION ACTIVE");
  // Read a flame-only region on the real canvas: orange pixels extend upward
  // from the bright base, and there is no dark spherical center.
  expect(await arena.locator(".gg-inferno-field").evaluate(canvas => {
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const pixels = ctx.getImageData(0, 0, width, Math.floor(height * .55)).data;
    let orange = 0, hot = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b, a] = pixels.subarray(i, i + 4);
      if (a > 220 && r > 230 && g > 80 && g < 180 && b < 100) orange++;
      if (a > 220 && r > 240 && g > 200 && b > 100 && b < 240) hot++;
    }
    return orange > 30 && hot > 10;
  })).toBe(true);
  await expect(arena.locator(".gg-inferno-notice")).toHaveText("SHIELD ABSORBED");
  await expect(actor).not.toHaveAttribute("data-shield", "");
  await expect(sprite).toHaveCSS("filter", "none");
  await expect(arena.locator(".gg-inferno-notice")).toHaveText("SLOW MOTION ACTIVE");
  await expect(arena.locator(".gg-inferno-notice")).not.toHaveText("SLOW MOTION ACTIVE", { timeout: 10_000 });
  await arena.getByRole("button", { name: "Pause Inferno Keep-Up" }).tap();
  await arena.getByRole("button", { name: "RETURN TO BALLERS" }).tap();
  await expect(arena).toHaveCount(0);
  await client.detach();
});

test("saved run waits for the board without prompting another submission", async ({ page }) => {
  test.slow();
  let submissions = 0;
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/start")) return route.fulfill({ json: {
      runId: "00000000-0000-4000-8000-123456789abc", seed: 20261225, version: INFERNO_VERSION,
    } });
    if (path.endsWith("/finish")) {
      submissions++;
      return route.fulfill({ json: { entries: [], saved: true, standingsPending: true } });
    }
    if (path.endsWith("/leaderboard")) return route.fulfill({ json: {
      ownBest: 1200, ownRank: 1, entries: [{ rank: 1, name: "Recovered player", ticks: 1200, isYou: true }],
    } });
    return route.fulfill({ json: [] });
  });
  const { arena, client } = await openGame(page, { width: 390, height: 844 });
  await arena.getByRole("button", { name: "TAP TO START" }).tap();
  await page.keyboard.down("ArrowLeft");
  await expect(arena.getByText(/Run saved/)).toBeVisible({ timeout: 70_000 });
  await page.keyboard.up("ArrowLeft");
  await expect(arena.getByText("RETRY SCORE")).toHaveCount(0);
  await expect(arena.getByText("Recovered player")).toBeVisible({ timeout: 17_000 });
  expect(submissions).toBe(1);
  await arena.getByRole("button", { name: "RETURN TO BALLERS" }).tap();
  await expect(arena).toHaveCount(0);
  await client.detach();
});

test("browser Back exits a live run on the original page and releases the dock", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/**", route => route.fulfill({ json: {
    practice: true, seed: 20261225, version: INFERNO_VERSION, entries: [],
  } }));
  const { arena, actor, dock, client } = await openGame(page, { width: 390, height: 844 }, true);
  const originalURL = page.url();
  await arena.getByRole("button", { name: "TAP TO START" }).tap();
  await expect(arena).toHaveAttribute("data-phase", "playing");
  await page.goBack();
  await expect(arena).toHaveCount(0);
  await expect(page).toHaveURL(originalURL);
  await expect(actor).toBeVisible();
  expect(await dock.evaluate(node => node.inert)).toBe(false);
  await client.detach();
});
