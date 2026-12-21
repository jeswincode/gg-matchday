import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const pickerUrl = "/?communities=1&e2eRole=viewer&e2ePlayerId=65a000000000000000000002";
const nextName = "Northbank Athletic";
const previousName = "GG Matchday";
const longName = "South London Sunday Football League and Community Sports Association";
const launch = page => page.locator(".bl-launch");
const track = page => page.getByRole("group", { name: "Your communities" });
const card = (page, name) => track(page).getByRole("button", { name: new RegExp(`^(Open|Select) ${name}$`) });
const handoff = page => page.locator("[data-mobile-handoff]");
const workspace = page => page.locator(".community-app-brand");
const footer = page => page.getByRole("heading", { name: "Get the Ballers app" });

async function appearance(page, width, height, theme, reducedMotion = "no-preference") {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion });
  await page.addInitScript(value => { if (!localStorage.getItem("gg-ballers-theme")) localStorage.setItem("gg-ballers-theme", value); }, theme);
  await page.route("**/api/communities/me", async route => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ response, json: { ...data, profile: { ...data.profile, username: "sam_pat", displayName: "Sam Patel" } } });
  });
}

async function directoryFixture(page, withNeighbors = false) {
  const founding = { id: foundingCommunityId, brand: { name: previousName, monogram: "GG" }, role: "member" };
  const neighbors = [
    { id: "e".repeat(64), brand: { name: nextName, monogram: "NA" }, role: "member" },
    { id: "f".repeat(64), brand: { name: longName, monogram: "SL" }, role: "member" },
  ];
  await page.route("**/api/communities/directory", route => route.fulfill({
    json: { items: withNeighbors ? [founding, ...neighbors] : [founding], next: null },
  }));
  await page.route(url => /\/workspaces\/[ef]{64}\/stats\/overview$/.test(url.pathname), route =>
    route.fulfill({ json: { matches: 24, goals: 91, players: 16 } }));
}

async function center(page, name, width) {
  await expect.poll(async () => {
    const bounds = await card(page, name).boundingBox();
    return bounds ? Math.abs(bounds.x + bounds.width / 2 - width / 2) : Infinity;
  }).toBeLessThan(1);
}

async function roomPixels(page) {
  return page.locator("#ballers-community-arena :is(.bl-wall-type, .bl-glass-reflection, .bl-picker-floor-fire canvas)").evaluateAll(canvases =>
    canvases.map(canvas => {
      const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      let hash = 0;
      for (let index = 0; index < pixels.length; index += 13) hash = Math.imul(hash, 31) + pixels[index] | 0;
      return hash;
    }));
}

async function touch(page) {
  const cdp = await page.context().newCDPSession(page);
  return (type, x, y) => cdp.send("Input.dispatchTouchEvent", {
    type, touchPoints: type === "touchEnd" ? [] : [{ x, y }],
  });
}

test.skip(({ isMobile }) => !isMobile, "The desktop room keeps its existing presentation and entry.");

for (const [width, height, theme] of [
  [390, 844, "dark"], [390, 844, "gold"], [320, 568, "dark"], [320, 568, "gold"],
]) {
  test(`mobile room at ${width}px in ${theme} follows touch and stays through workspace preparation`, async ({ page }, info) => {
    test.slow();
    await appearance(page, width, height, theme);
    await directoryFixture(page, true);
    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        const loader = document.querySelector(".bl-launch[data-reveal]");
        const room = document.querySelector(".bl-picker-scene");
        if (!loader || !room) return;
        const target = room.closest("[data-mobile-reveal-target]");
        document.documentElement.dataset.testReveal = [
          getComputedStyle(loader).animationName,
          target && getComputedStyle(target).animationName,
          getComputedStyle(room.querySelector(".bl-arena-world")).animationName,
        ].join(" ");
        document.documentElement.dataset.testRevealInteractive = String(!target?.inert && getComputedStyle(loader).pointerEvents === "none");
        observer.disconnect();
      });
      observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-reveal"] });
    });
    await page.goto(pickerUrl);
    await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", theme);
    await expect(launch(page)).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-test-reveal", "bl-mobile-launch-out bl-mobile-destination-in none");
    await expect(page.locator("html")).toHaveAttribute("data-test-reveal-interactive", "true");
    await expect(card(page, previousName)).toBeFocused();
    await expect(track(page).getByRole("button")).toHaveCount(5);
    const face = card(page, previousName).locator(".bl-card-face > .bl-card-surface");
    await expect(face.locator(".bl-card-sweep")).toHaveCSS("opacity", "1");
    expect(await face.evaluate(node => getComputedStyle(node, "::after").backgroundImage)).toContain("154deg");
    const fire = page.locator(".bl-picker-floor-fire");
    const layers = fire.locator("canvas");
    await expect(layers).toHaveCount(3);
    await expect(fire).toHaveCSS("pointer-events", "none");
    await expect(layers.nth(1)).toHaveCSS("animation-name", "bl-seam-flicker");
    await expect(layers.nth(2)).toHaveCSS("animation-duration", "7.4s");
    const flames = fire.locator(".bl-floor-flame:not([hidden])");
    await expect.poll(() => flames.count()).toBeGreaterThanOrEqual(3);
    const anchors = () => flames.evaluateAll(clusters => clusters.map(cluster => [cluster.style.left, cluster.style.top]));
    const stationaryFlames = await anchors();
    const timings = await flames.evaluateAll(clusters => clusters.map(cluster => getComputedStyle(cluster).animationDelay));
    expect(new Set(timings).size).toBe(stationaryFlames.length);
    await expect(flames.first()).toHaveCSS("animation-name", "bl-flame-tip-flicker");
    expect(await flames.first().evaluate(cluster => getComputedStyle(cluster, "::after").backgroundColor))
      .toBe(theme === "gold" ? "rgb(184, 239, 136)" : "rgb(245, 238, 255)");
    await expect.poll(() => layers.first().evaluate(canvas => {
      // The base pass leaves embers in the floor band and nothing near the header.
      const context = canvas.getContext("2d");
      const sample = (top, height) => context.getImageData(0, top, canvas.width, height).data.some((value, i) => i % 4 === 3 && value > 10);
      const middle = Math.floor(canvas.height * .63);
      return sample(middle, canvas.height - middle) && !sample(0, middle);
    })).toBe(true);
    expect(await face.evaluate(node => getComputedStyle(node, "::before").backgroundColor))
      .toBe(theme === "gold" ? "rgb(228, 186, 120)" : "rgb(208, 159, 255)");
    await center(page, previousName, width);
    const arena = page.locator("#ballers-community-arena");
    const room = await arena.boundingBox();
    const initial = await card(page, previousName).boundingBox();
    const neighbor = await card(page, nextName).boundingBox();
    const floorCenter = height * .49 + Math.sin(.20) * height * .74 / (.22 + .43);
    expect(initial.y + initial.height).toBeCloseTo(floorCenter, 0);
    expect(neighbor.x).toBeLessThan(width);
    expect(neighbor.height).toBeLessThan(initial.height);
    const curveDrop = neighbor.y + neighbor.height - initial.y - initial.height;
    expect(curveDrop).toBeGreaterThan(4);
    expect(curveDrop).toBeLessThan(25);
    const left = await track(page).locator('.bl-community-plate[aria-current="true"]').locator("xpath=preceding-sibling::button[1]").boundingBox();
    expect(left.y + left.height).toBeGreaterThan(initial.y + initial.height);
    await expect(page.getByRole("group", { name: "Community navigation" })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath(`room-${theme}.png`), scale: "css" });

    await page.evaluate(() => document.fonts.ready);
    const originalRoom = await roomPixels(page);
    const beam = arena.locator(".bl-floor-lights span").first();
    await expect(beam).toHaveCSS("animation-play-state", "paused");
    const send = await touch(page);
    const y = Math.round(initial.y + initial.height / 2);
    await send("touchStart", width - 38, y);
    for (let index = 1; index <= 12; index++) {
      await send("touchMove", width - 38 - index * Math.round(width * .46 / 12), y);
    }
    await expect(card(page, nextName)).toHaveAttribute("aria-current", "true");
    expect(await anchors()).toEqual(stationaryFlames);
    expect(await roomPixels(page)).toEqual(originalRoom);
    await expect(card(page, previousName)).toBeFocused();
    expect(Math.abs((await card(page, nextName).boundingBox()).x + (await card(page, nextName).boundingBox()).width / 2 - width / 2)).toBeGreaterThan(5);
    await send("touchEnd");
    await center(page, nextName, width);
    expect(await roomPixels(page)).toEqual(originalRoom);
    await expect(page).not.toHaveURL(/community=/);

    await send("touchStart", Math.round(width * .20), y);
    for (let index = 1; index <= 4; index++) {
      await send("touchMove", Math.round(width * (.20 + index * .16)), y);
    }
    await send("touchEnd");
    await center(page, previousName, width);
    await expect.poll(() => roomPixels(page)).toEqual(originalRoom);
    await send("touchStart", Math.round(width / 2), Math.round(room.y + room.height * .78));
    for (let index = 1; index <= 9; index++) {
      await send("touchMove", Math.round(width / 2), Math.round(room.y + room.height * .78 - index * height * .06));
    }
    await send("touchEnd");
    await expect(footer(page)).toBeInViewport();
    await page.getByRole("button", { name: "Back to community picker" }).click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);

    await page.reload();
    await expect(card(page, previousName)).toBeFocused();
    const roomNode = await arena.elementHandle();
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route("**/api/auth/me", async route => { await pending; await route.continue(); });
    try {
      await card(page, previousName).tap();
      await expect(handoff(page).getByRole("status")).toHaveText("Connecting to GG Matchday…");
      expect(await roomNode.evaluate(node => node === document.getElementById("ballers-community-arena"))).toBe(true);
      await expect(arena.locator(".bl-community-plate[aria-current='true']")).toBeVisible();
      await expect(workspace(page)).toHaveCSS("visibility", "hidden");
      await expect(page.locator(".bl-arrival-status")).toHaveCount(0);
      await expect(handoff(page).locator(".bl-room-progress")).toHaveCSS("opacity", "1");
      await handoff(page).getByRole("button", { name: "Cancel" }).tap();
      await expect(handoff(page)).toHaveCount(0);
      await expect(card(page, previousName)).toBeFocused();
      await card(page, previousName).tap();
      await expect(handoff(page)).toHaveAttribute("data-phase", "waiting");
    } finally { release(); }
    await expect(handoff(page)).toHaveCount(0);
    await expect(workspace(page).locator(".bl-mobile-home h1")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Ballers mobile navigation" })).toBeVisible();
  });
}

test("the mobile footer stays flush when the browser viewport grows or shrinks", async ({ page }) => {
  await appearance(page, 390, 758, "dark", "reduce");
  await directoryFixture(page);
  await page.goto(pickerUrl);
  await expect(card(page, previousName)).toBeFocused();
  const panel = page.locator("#ballers-app");
  const down = page.getByRole("button", { name: "View Ballers app download" });
  await down.tap();

  const cdp = await page.context().newCDPSession(page);
  for (const height of [758, 844, 758]) {
    await page.setViewportSize({ width: 390, height });
    await cdp.send("Emulation.setSmallViewportHeightDifferenceOverride", { difference: height - 758 });
    await expect.poll(() => panel.evaluate(element => {
      const { top, bottom } = element.getBoundingClientRect();
      return Math.max(Math.abs(top), Math.abs(bottom - window.innerHeight));
    })).toBeLessThan(2);
    await expect(down).not.toBeInViewport();
  }

  const back = panel.getByRole("button", { name: "Back to community picker" });
  await expect(back).toBeInViewport();
  await back.tap();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(card(page, previousName)).toBeFocused();
});

test("a long title and all totals fit the short Gold picker", async ({ page }) => {
  await appearance(page, 320, 568, "gold", "reduce");
  await directoryFixture(page, true);
  await page.goto(pickerUrl);
  await expect(card(page, previousName)).toBeFocused();
  const next = page.getByRole("button", { name: "Next community" });
  await next.tap();
  await expect(card(page, nextName)).toBeFocused();
  await next.tap();
  const longPlate = card(page, longName);
  await expect(longPlate).toBeFocused();
  const label = longPlate.locator(".bl-card-face > .bl-card-surface .bl-plate-caption");
  await expect(label.locator("strong")).toHaveText(longName);
  expect(await label.locator("strong").evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
  await expect(label.locator(".bl-plate-totals")).toBeInViewport({ ratio: 1 });
});

test("reduced motion keeps a one-community picker and explicit activation", async ({ page }) => {
  await appearance(page, 320, 640, "dark", "reduce");
  await directoryFixture(page);
  await page.goto(pickerUrl);
  await expect(launch(page)).toHaveCount(0);
  await center(page, previousName, 320);
  await page.evaluate(() => document.fonts.ready);
  const stationaryRoom = await roomPixels(page);
  const layers = page.locator(".bl-picker-floor-fire canvas");
  await expect(layers.first()).toBeVisible();
  await expect(layers.nth(1)).toHaveCSS("animation-name", "none");
  await expect(layers.nth(1)).toBeHidden();
  const brightFlame = page.locator(".bl-floor-flame:not([hidden])").first();
  await expect(brightFlame).toHaveCSS("animation-name", "none");
  await expect(brightFlame).toBeHidden();
  const side = track(page).getByRole("button", { name: "Create or join a community, panel 4" });
  await side.tap({ position: { x: 14, y: 110 } });
  await expect(side).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await roomPixels(page)).toEqual(stationaryRoom);
  await side.press("Enter");
  await expect(page.getByRole("dialog", { name: "Create or join a community" })).toBeVisible();
});

test("the mobile account keeps live presence, theme and profile controls", async ({ page }) => {
  await appearance(page, 390, 844, "dark");
  await directoryFixture(page);
  let count = 1;
  await page.route("**/api/presence", route => route.fulfill({ json: { count, windowSeconds: 60 } }));
  await page.goto(pickerUrl);
  await expect(card(page, previousName)).toBeFocused();
  const online = page.getByRole("button", { name: "1 user online" });
  await expect(online).toHaveText("1 online");
  count = 3;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  const updated = page.getByRole("button", { name: "3 users online" });
  await expect(updated).toHaveText("3 online");
  await updated.tap();
  await expect(page.getByRole("dialog", { name: "Live Ballers" })).toContainText("3 accounts online");
  await page.keyboard.press("Escape");
  await expect(updated).toBeFocused();

  const avatar = page.getByRole("button", { name: "Ballers account" });
  const menu = page.getByRole("group", { name: "Ballers account", exact: true });
  await expect(menu).toBeHidden();
  await avatar.tap();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Ballers home" })).toHaveAttribute("href", "/");
  await menu.getByRole("button", { name: "Gold" }).tap();
  await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", "gold");
  await expect(menu.getByRole("button", { name: "Gold" })).toHaveAttribute("aria-pressed", "true");
  await menu.getByRole("button", { name: "Account profile settings" }).tap();
  await expect(menu).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Account profile settings" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(card(page, previousName)).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", "gold");
});

test("a failed account check can be retried after a single community selection", async ({ page }) => {
  await appearance(page, 390, 844, "dark");
  await directoryFixture(page);
  let denied = true;
  const checks = [];
  // React development mode can abort the first mount. Count completed access checks.
  page.on("response", response => {
    if (response.url().endsWith("/api/auth/me")) checks.push(response.status());
  });
  await page.route("**/api/auth/me", route => denied
    ? route.fulfill({ status: 403, json: { message: "Access check failed" } })
    : route.continue());
  await page.goto(pickerUrl);
  const selected = card(page, previousName);
  await expect(selected).toBeFocused();
  await selected.evaluate(button => { button.click(); button.click(); });
  const retry = page.getByRole("button", { name: "Retry account sync" });
  await expect(retry).toBeVisible();
  await expect(handoff(page)).toHaveCount(0);
  expect(checks).toEqual([403]);
  denied = false;
  await retry.tap();
  await expect(retry).toHaveCount(0);
  await expect(workspace(page).locator(".bl-mobile-home h1")).toBeVisible();
  await expect.poll(() => checks).toEqual([403, 200]);
  await page.goBack();
  await expect(selected).toBeFocused();
});

test("long names keep the same five header and dock positions, including after Back", async ({ page }) => {
  await appearance(page, 320, 760, "gold", "reduce");
  await directoryFixture(page, true);
  await page.goto(pickerUrl);
  await expect(card(page, previousName)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(card(page, longName)).toBeFocused();
  await card(page, longName).tap();
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  const switcher = page.getByRole("button", { name: "Switch community, current community " + longName });
  await expect(dock).toBeVisible();
  await page.goBack();
  await expect(card(page, longName)).toBeFocused();
  await center(page, longName, 320);
  await card(page, longName).tap();
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 760 });
    let geometry;
    for (const label of ["Home", "Matches", "Rankings", "Clubs", "You"]) {
      const tab = dock.getByRole("button", { name: label, exact: true });
      await tab.tap();
      await expect(tab).toHaveAttribute("aria-current", "page");
      await expect(switcher).toBeVisible();
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      const bar = page.locator("[data-night-bar]:visible");
      await expect(bar).toHaveCount(1);
      expect(await bar.boundingBox()).toMatchObject({ x: 0, y: 0, width, height: 60 });
      const boxes = [await switcher.boundingBox(), await dock.boundingBox()];
      geometry ??= boxes;
      expect(boxes).toEqual(geometry);
      expect(boxes[1].y + boxes[1].height).toBe(760);
      expect(await switcher.locator("span").evaluate(node => node.scrollWidth > node.clientWidth)).toBe(true);
      await expect(bar.locator(label === "You" ? ".bl-close-you" : ".bl-night-wordmark")).toBeVisible();
    }
  }
});
