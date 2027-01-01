import { test, expect } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import {
  COMMUNITY_WORLD_RELEASE_AT,
  communityWorldReleaseStatus,
} from "../../shared/communityWorldRelease.js";
import fs from "node:fs";

const url =
  "/?community=" + foundingCommunityId + "&tab=home&e2eRole=editor&e2ePlayerId=65a000000000000000000002";
async function open(page, gold, target = url) {
  await page.addInitScript((gold) => {
    localStorage.setItem("gg-ballers-theme", gold ? "gold" : "dark");
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold, companion: true }));
  }, gold);
  await page.route("**/api/community-world/status", (route) =>
    route.fulfill({ json: communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT) }),
  );
  page.on("pageerror", (error) => console.error(error.message));
  await page.goto(target);
  await page
    .getByRole("button", { name: /Open Community World/ })
    .first()
    .click();
  return page.getByRole("dialog", { name: "Ballers Earth" });
}
async function leaveWorld(page, world) {
  const released = page.waitForResponse(
    (r) => r.request().method() === "DELETE" && r.url().includes("/world/room/"),
  );
  await world.getByRole("button", { name: "Close Ballers Earth" }).click();
  await expect(world).toHaveCount(0);
  expect((await released).ok()).toBe(true);
}
for (const gold of [false, true])
  test("Explore Riverfront " + (gold ? "gold" : "violet"), async ({ page, isMobile }) => {
    test.setTimeout(140000);
    const sizes = isMobile ? [320, 360, 390, 430] : [1024, 1440];
    await page.setViewportSize({ width: sizes.at(-1), height: isMobile ? 844 : 900 });
    console.log("Chromium", page.context().browser().version());
    const world = await open(page, gold);
    const button = (name) => world.getByRole("button", { name });
    async function shot(name) {
      if (!process.env.EARTH_CAPTURE) return;
      fs.mkdirSync(process.env.EARTH_CAPTURE, { recursive: true });
      await page.waitForTimeout(1250);
      await page.screenshot({
        scale: "css",
        path:
          process.env.EARTH_CAPTURE +
          "/" +
          [isMobile ? "phone" : "desktop", gold ? "gold" : "violet", name].join("-") +
          ".png",
      });
    }
    const zone = async (name) => expect(world).toHaveAttribute("data-zone", name);
    const visit = async (name) => {
      await button("Facility navigator").click();
      await world.locator(".be-sheet").getByRole("button", { name }).first().click();
    };
    await expect(world).toBeVisible();
    await shot("01-earth");
    await world.locator(".be-globe button").first().click();
    await expect(world.locator(".be-atlas")).toHaveAttribute("data-regional", "true");
    await shot("02-region");
    await world.locator(".be-globe button").first().click();
    await zone("world");
    await expect(world.locator("[data-prop=club] canvas").first()).toBeVisible();
    await expect(world.locator("[data-self=true]")).toBeVisible();
    await expect(world.locator(".be-stick"))[isMobile ? "toBeVisible" : "toBeHidden"]();
    await shot("03-riverfront");
    // Follow the walkable route from spawn to the rendered front steps.
    const door = await world.locator("[data-prop=hq]").evaluate((el) => {
      const anchor = el.getBoundingClientRect();
      const scale = new DOMMatrix(getComputedStyle(el.parentElement).transform).a;
      return { x: anchor.left, y: anchor.top - scale * 15 };
    });
    if (isMobile) await page.touchscreen.tap(door.x, door.y);
    else await page.mouse.click(door.x, door.y);
    await button(/Enter GG Matchday HQ/i).click({ timeout: 14000 });
    await zone("hq");
    await button(/^Leave /).click();
    await zone("world");
    for (const width of sizes) {
      await page.setViewportSize({ width, height: isMobile ? 740 : 820 });
      await expect.poll(() => world.evaluate((e) => e.scrollWidth <= innerWidth)).toBe(true);
      await button("Zoom in").click();
      await button("Zoom out").click();
    }
    const self = world.locator("[data-self=true]");
    const before = await self.getAttribute("style");
    if (isMobile) {
      const box = await world.locator(".be-stick").boundingBox();
      await page.mouse.move(box.x + box.width - 5, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(440);
      await page.mouse.up();
    } else {
      await page.keyboard.down("ArrowRight");
      await page.waitForTimeout(440);
      await page.keyboard.up("ArrowRight");
    }
    await expect.poll(() => self.getAttribute("style")).not.toBe(before);
    await button("Wave").click();
    for (const [name, id] of [
      ["HQ", "hq"],
      ["Stadium", "stadium"],
      ["Training Ground", "training"],
      ["Hall of Fame", "hall"],
      ["Players’ Lounge", "lounge"],
      ["Game Arena", "arena"],
    ]) {
      await visit(name);
      await zone(id);
      await expect(world.locator("canvas[data-interior="+(id==="arena"?"arcade":id)+"]")).toBeVisible();
      await shot(id);
      await button(/^Leave /).click();
      await zone("world");
    }
    await visit(/My Club Regression/);
    await zone(/^club:/);
    await expect(world.locator("canvas[data-interior=clubhouse]")).toBeVisible();
    await expect(world.locator("[data-prop=door]").first()).toBeVisible();
    await shot("club");
    await visit("My room");
    await zone(/^room:/);
    await expect(world.locator("canvas[data-interior=private]")).toBeVisible();
    await shot("private");
    await page.keyboard.press("Escape");
    await zone(/^club:/);
    await leaveWorld(page, world);
  });

test("Walk the approved Riverfront camera through HQ, stadium and over East Arch", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(150000);
  const size = isMobile ? { width: 390, height: 844 } : { width: 1440, height: 810 };
  await page.setViewportSize(size);
  const version = page.context().browser().version();
  const name = (version.startsWith("106.") ? "106-" : "") + (isMobile ? "mobile" : "desktop");
  const root = process.env.EARTH_WALK;
  const world = await open(page, false);
  const self = world.locator("[data-self=true]");
  const control = (name) => world.getByRole("button", { name });
  const city = () => expect(world.locator('[data-surface="Headquarters"]')).toBeVisible();
  const at = async (x, y) =>
    expect
      .poll(
        () =>
          self.evaluate((el) => {
            const { e, f } = new DOMMatrix(el.style.transform);
            return [Math.round(e), Math.round(f)];
          }),
        { timeout: 28000 },
      )
      .toEqual([x, y]);
  const click = async (x, y) => {
    const pt = await world.locator(".be-plane").evaluate(
      (el, [x, y]) => {
        const { a, e, f } = new DOMMatrix(el.style.transform);
        return [Math.round(e + a * x), Math.round(f + a * y)];
      },
      [x, y],
    );
    expect(pt[0]).toBeGreaterThan(0);
    expect(pt[0]).toBeLessThan(size.width);
    expect(pt[1]).toBeGreaterThan(0);
    expect(pt[1]).toBeLessThan(size.height);
    if (isMobile) await page.touchscreen.tap(...pt);
    else await page.mouse.click(...pt);
  };
  async function snap(id) {
    if (root) await page.screenshot({ path: root + "/" + name + "-" + id + ".png", scale: "css" });
  }
  const filename = root + "/" + name + ".webm";
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("response", (r) => {
    if (r.url().includes("/world/room/") && r.status() >= 400) errors.push(r.status());
  });
  await expect(world.locator(".be-globe button").first()).toBeVisible();
  await page.waitForTimeout(650);
  if (root) {
    fs.mkdirSync(root, { recursive: true });
    await page.screencast.start({ path: filename, size, quality: 90, fps: 25 });
  }
  try {
    await page.waitForTimeout(1050);
    await world.locator(".be-globe button").first().click();
    await expect(world.locator(".be-atlas")).toHaveAttribute("data-regional", "true");
    await page.waitForTimeout(1450);
    await world.locator(".be-globe button").first().click();
    await city();
    await at(810, 720);
    await page.waitForTimeout(900);
    await snap("plaza");
    const samples = await page.evaluate(async () => {
      const times = [];
      for (let i = 0; i < 35; i++) times.push(await new Promise((resolve) => requestAnimationFrame(resolve)));
      return times
        .slice(1)
        .map((t, i) => t - times[i])
        .sort((a, b) => a - b);
    });
    console.log(name, version, "plaza rAF median / p95 ms", samples[17], samples[32]);
    await click(810, 539);
    await at(810, 580);
    await expect(control(/Enter GG Matchday HQ/)).toBeVisible();
    await snap("threshold");
    await page.waitForTimeout(500);
    await control(/Enter GG Matchday HQ/).click();
    await expect(world).toHaveAttribute("data-zone", "hq");
    await page.waitForTimeout(1300);
    await control(/^Leave /).click();
    await city();
    await at(810, 580);
    await page.waitForTimeout(650);
    await control("Zoom in").click();
    await page.waitForTimeout(650);
    await click(846, 326);
    await page.waitForFunction(
      () => document.querySelector("[data-self=true]")?.dataset.behind === "Headquarters",
      null,
      { timeout: 18000 },
    );
    await expect(self).toHaveAttribute("data-covered", "true", { timeout: 2000 });
    await expect(world.locator(".be-tracker")).toBeVisible();
    await snap("occlusion");
    await at(840, 360);
    await page.waitForTimeout(400);
    await control("Enter Stadium").click();
    await expect(world).toHaveAttribute("data-zone", "stadium");
    await page.waitForTimeout(1400);
    await control(/^Leave /).click();
    await city();
    await at(840, 360);
    await page.waitForTimeout(700);
    const plane = world.locator(".be-plane");
    const offset = () => plane.evaluate((el) => new DOMMatrix(el.style.transform).e);
    if (!isMobile) {
      await control("Zoom in").click();
      await page.waitForTimeout(620);
    }
    const before = await offset();
    for (let n = 0; n < (isMobile ? 3 : 1); n++) {
      const start = isMobile ? 328 : 1010;
      if (isMobile) {
        const touch = await page.context().newCDPSession(page);
        const send = (type, x) =>
          touch.send("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x, y: 382 }] : [] });
        await send("touchStart", start);
        for (let i = 1; i <= 14; i++) await send("touchMove", start - i * 20);
        await send("touchEnd");
        await touch.detach();
      } else {
        await page.mouse.move(start, 382);
        await page.mouse.down();
        await page.mouse.move(42, 382, { steps: 16 });
        await page.mouse.up();
      }
    }
    await expect.poll(offset).toBeLessThan(before - 50);
    await page.waitForTimeout(420);
    if (!isMobile) {
      await control("Zoom out").click();
      await page.waitForTimeout(760);
    }
    await click(1620, 604);
    await at(1620, 604);
    await page.waitForTimeout(650);
    await snap("bridge");
    await click(1390, 640);
    await at(1380, 640);
    await page.waitForTimeout(600);
    await control("Wave").click();
    await page.waitForTimeout(1300);
    expect(errors).toEqual([]);
  } finally {
    if (root) await page.screencast.stop();
    if (await world.isVisible()) await leaveWorld(page, world);
  }
});

test("Riverfront syncs two independent members and isolates the HQ", async ({ page, browser }) => {
  test.setTimeout(80000);
  const peer = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  try {
    const a = await open(page, false);
    const b = await open(
      peer,
      false,
      new URL(url.replace("editor", "viewer").replace(/2$/, "3"), page.url()).href,
    );
    for (const world of [a, b]) {
      await world.locator(".be-atlas footer button").click();
      await expect(world.locator('[data-surface="Headquarters"]')).toBeVisible();
    }
    const other = b.locator("[data-self=false]");
    await expect(other).toHaveCount(1);
    await expect(a.locator("[data-self=false]")).toHaveCount(1);
    await page.keyboard.down("ArrowRight");
    await page.waitForTimeout(445);
    await page.keyboard.up("ArrowRight");
    await expect.poll(() => other.evaluate((el) => new DOMMatrix(el.style.transform).e)).toBeGreaterThan(810);
    await page.waitForTimeout(500);
    await a.getByRole("button", { name: "Wave" }).click();
    await expect(other).toHaveAttribute("data-gesture", "wave");
    await a.getByRole("button", { name: "Facility navigator" }).click();
    await a.locator(".be-sheet").getByRole("button", { name: /HQ/ }).click();
    await expect(a).toHaveAttribute("data-zone", "hq");
    await expect(other).toHaveCount(0);
    await expect(a.locator("[data-self=false]")).toHaveCount(0);
    await a.getByRole("button", { name: /^Leave / }).click();
    await expect(other).toHaveCount(1);
    await leaveWorld(page, a);
    await expect(other).toHaveCount(0);
    await leaveWorld(peer, b);
  } finally {
    await peer.close();
  }
});
