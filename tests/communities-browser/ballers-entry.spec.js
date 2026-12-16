import { expect, test } from "@playwright/test";
import { stadiumWords } from "../../src/features/ballers/stadiumWords.js";

test("Ballers shows its saved theme and pixel cursor before the application script loads", async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem("gg-theme", "golden"));
  let release;
  const bundle = new Promise(resolve => { release = resolve; });
  await page.route("**/src/main.jsx", async route => { await bundle; await route.continue(); });
  await page.goto("/?e2eRole=guest", { waitUntil: "commit" });
  const firstFrame = page.locator("#bl-first-frame");
  try {
    await expect(firstFrame).toBeVisible();
    await expect(firstFrame).toHaveCSS("background-color", "rgb(16, 9, 5)");
    await expect(page.locator("#gg-favicon")).toHaveAttribute("href", "/ballers-arcade-crest-gold.v1.svg");
    if (info.project.name === "chromium-desktop") await expect(firstFrame).toHaveCSS("cursor", /data:image\/svg.*e4ba78.*2 2/);
  } finally { release(); }
  await expect(page.getByRole("banner").getByRole("button", { name: "Open Ballers" })).toBeVisible();
  await expect(firstFrame).toHaveCount(0);
});

test("the launch waits for both databases and the public showcase leads to login and signup", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  let connect;
  const waiting = new Promise(resolve => { connect = resolve; });
  let checks = 0;
  await page.route("**/api/health", async route => {
    checks += 1;
    if (checks === 1) {
      await route.fulfill({ status: 503, json: { communities: true, database: "connected", clubsDatabase: "disconnected" } });
    } else {
      await waiting;
      await route.continue();
    }
  });
  await page.goto("/?e2eRole=guest");
  try {
    await expect(page.getByRole("status").filter({ hasText: "Connecting to Matchday" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open Ballers" })).toHaveCount(0);
  } finally { connect(); }
  const top = page.getByRole("banner").getByRole("button", { name: "Open Ballers" });
  await expect(top).toBeVisible();
  const showcase = page.getByRole("region", { name: "Matchday showcase" });
  const live = page.getByRole("button", { name: "Live Ballers" });
  await expect(live.locator(".bl-action-badge")).toHaveText(/^\d+$/);
  await live.click();
  await expect(page.getByRole("dialog", { name: "Live Ballers" })).toContainText("Signed-in accounts active across Ballers");
  await page.keyboard.press("Escape");
  await expect(live).toBeFocused();
  await expect(showcase.getByRole("heading", { name: "Latest result" })).toBeVisible();
  await expect(showcase.getByText("E2E Rating Explanation Match")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("landing.png") });
  await showcase.getByRole("button", { name: "Fixtures" }).click();
  await expect(showcase.getByRole("heading", { name: "Next kickoff" })).toBeVisible();
  await showcase.getByRole("button", { name: "Rankings" }).click();
  await expect(showcase.getByRole("heading", { name: "Season rankings" })).toBeVisible();
  await expect(showcase.getByRole("button", { name: "Play showcase" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bring your football community." })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await top.click();
  const login = page.getByRole("dialog", { name: "Sign in to Ballers" });
  await expect(login).toBeVisible();
  await expect(login.locator(".gg-modal-head")).toHaveCSS("background-color", "rgb(18, 12, 27)");
  await expect(login.getByRole("heading")).toHaveCSS("color", "rgb(245, 238, 255)");
  await page.screenshot({ path: test.info().outputPath("login.png") });
  await login.getByRole("button", { name: "Sign up" }).click();
  await expect(page.getByRole("dialog", { name: "Create your account" })).toBeVisible();
  await expect(page.getByRole("button", { name: /as a guest|continue as guest/i })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(top).toBeFocused();
});

test("a signed-out legacy match link waits for login and the signed-in member reaches the exact result", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const response = await request.get("http://127.0.0.1:5000/api/matches");
  const match = (await response.json()).find(entry => entry.name === "E2E Rating Explanation Match");
  const legacy = "/?tab=calendar&match=" + match._id;
  await page.goto(legacy + "&e2eRole=guest");
  await expect(page.getByRole("dialog", { name: "Sign in to Ballers" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: /Matchday tabs|Main navigation/ })).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp("match=" + match._id));
  await page.goto(legacy + "&e2eRole=viewer&e2ePlayerId=65a000000000000000000002");
  await expect(page.getByRole("heading", { name: match.name, exact: true }).last()).toBeVisible();
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp("match=" + match._id));
});

test("a service that stays down can be retried from the loader", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  let restored = false;
  await page.route("**/api/health", route => restored ? route.continue() :
    route.fulfill({ status: 503, json: { communities: true, database: "disconnected", clubsDatabase: "connected" } }));
  await page.goto("/?e2eRole=guest");
  const retry = page.getByRole("button", { name: "Retry connection" });
  await expect(retry).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("button", { name: "Open Ballers" })).toHaveCount(0);
  restored = true;
  await retry.click();
  await expect(page.getByRole("banner").getByRole("button", { name: "Open Ballers" })).toBeVisible();
});

test("the masked wordmark fills in Gold and leaves through the frame without fading", async ({ page, isMobile }) => {
  test.skip(isMobile, "The mobile wordmark crossfades over the mounted destination.");
  await page.addInitScript(() => {
    if (!localStorage.getItem("gg-theme")) {
      localStorage.setItem("gg-theme", "golden");
      localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: true }));
    }
  });
  let release;
  const holding = new Promise(resolve => { release = resolve; });
  await page.route("**/api/health", async route => {
    await holding;
    await route.continue();
  });
  await page.goto("/?e2eRole=guest");
  const splash = page.locator(".bl-launch");
  try {
    // The production CSS optimizer expresses this duration in seconds.
    await page.addStyleTag({ content: ".bl-launch { --bl-transition: 4.65s; }" });
    await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", "gold");
    await expect(splash.locator(".bl-pixel-fill")).toHaveCSS("--bl-progress", "24%");
    await expect(splash.locator(".bl-pixel-mask")).toHaveCSS("mask-image", /ballers-wordmark-mask\.svg/);
    await expect(splash.locator(".bl-pixel-mask")).toHaveCSS("clip-path", /^inset\(0px(?: 0% 0px 0px)?\)$/);
    await expect(splash.locator(".bl-launch-light")).toHaveCSS("opacity", "0");
    await page.screenshot({ path: test.info().outputPath("gold-loader.png") });
  } finally { release(); }
  await expect(splash).toHaveAttribute("data-reveal", "true");
  await expect(splash.locator(".bl-pixel-fill")).toHaveCSS("--bl-progress", "100%");
  const exit = await splash.locator(".bl-launch-word").evaluate(element => {
    const animation = element.getAnimations().find(value => value.animationName === "bl-word-out");
    return animation?.effect.getKeyframes().map(frame => ({ moving: Boolean(frame.transform), fades: "opacity" in frame }));
  });
  expect(exit?.length).toBeGreaterThan(2);
  expect(exit.every(frame => frame.moving && !frame.fades)).toBe(true);
  const wall = page.locator(".bl-hero .bl-arena-world");
  await expect(wall).toHaveCSS("animation-name", "bl-camera-land");
  const revealedWall = await wall.elementHandle();
  const phases = await splash.evaluate(element => {
    function frames(target) {
      return target.getAnimations()[0].effect.getKeyframes();
    }
    return {
      lightPeak: frames(element.querySelector(".bl-launch-light")).find(frame => Number(frame.opacity) >= .9).offset,
      wallStarts: frames(element.querySelector(".bl-launch-blackout")).filter(frame => frame.opacity === "1").at(-1).offset,
      wordStarts: frames(element.querySelector(".bl-launch-word")).filter(frame => frame.transform.includes("scale(1)")).at(-1).offset,
      cameraStarts: frames(document.querySelector(".bl-hero .bl-arena-world")).find(frame => frame.offset > 0).offset,
      floorStarts: frames(document.querySelector(".bl-hero .bl-arena-floor")).filter(frame => frame.opacity === "0").at(-1).offset,
      contentStarts: frames(document.querySelector(".bl-hero-inner")).filter(frame => frame.opacity === "0").at(-1).offset,
    };
  });
  expect(phases.lightPeak).toBeLessThanOrEqual(phases.wallStarts);
  expect(phases.wallStarts).toBeLessThan(phases.wordStarts);
  expect(phases.wordStarts).toBeLessThan(phases.cameraStarts);
  expect(phases.cameraStarts).toBeLessThan(phases.floorStarts);
  expect(phases.floorStarts).toBeLessThan(phases.contentStarts);
  await expect(splash).toHaveCount(0);
  expect(await revealedWall.evaluate(element => element === document.querySelector(".bl-hero .bl-arena-world"))).toBe(true);
  const themes = page.getByRole("group", { name: "Ballers theme" });
  await expect(themes.getByRole("button", { name: "Gold" })).toHaveAttribute("aria-pressed", "true");
  await themes.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", "dark");
  await page.reload();
  await expect(themes.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
});

test("one continuous word dome stays painted at both edges while panning and reflects into the floor", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?e2eRole=guest");
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const hero = page.locator(".bl-hero");
  expect(stadiumWords.length).toBeGreaterThan(180);
  expect(new Set(stadiumWords.map(word => Math.round(word.y))).size).toBeGreaterThan(90);
  const spanish = stadiumWords.filter(word => /TIQUI-TACA|TIRO LIBRE|EL CLÁSICO|PASE FILTRADO|GOLAZO/.test(word.text));
  expect(spanish.length).toBeLessThan(stadiumWords.length / 12);
  expect(spanish.length).toBeGreaterThan(1);
  const wall = hero.locator("canvas.bl-wall-type");
  await expect(hero.locator(".bl-arena-vault")).toHaveCount(0);
  const floor = hero.locator(".bl-arena-floor");
  const [wallSpace, floorSpace] = await Promise.all([wall.boundingBox(), floor.boundingBox()]);
  expect(wallSpace.y + wallSpace.height).toBeGreaterThan(floorSpace.y);
  await expect(floor).toHaveCSS("border-top-width", "0px");
  const reflection = hero.locator("canvas.bl-glass-reflection");
  const [left, center, right] = await reflection.evaluate(canvas => {
    const context = canvas.getContext("2d");
    return [.05, .50, .95].map(fraction => {
      const pixels = context.getImageData(Math.round(canvas.width * fraction), 0, 1, canvas.height).data;
      for (let offset = 3; offset < pixels.length; offset += 4) {
        if (pixels[offset] > 32) return Math.floor(offset / 4);
      }
      return -1;
    });
  });
  expect(center).toBeGreaterThan(0);
  expect(Math.min(left, right) - center).toBeGreaterThan(1);
  const mirrorBefore = await reflection.evaluate(canvas => canvas.toDataURL());
  await expect(hero.locator(".bl-floor-lights span")).toHaveCount(6);
  if (info.project.name === "chromium-mobile") return;
  const world = hero.locator(".bl-arena-world");
  const before = await wall.evaluate(canvas => canvas.toDataURL());
  const scene = await hero.boundingBox();
  async function edgeInk() {
    return wall.evaluate(canvas => {
      const width = Math.ceil(canvas.width * .055);
      const top = Math.floor(canvas.height * .1);
      const height = Math.floor(canvas.height * .44);
      return [0, canvas.width - width].map(left => {
        const pixels = canvas.getContext("2d").getImageData(left, top, width, height).data;
        let visible = 0;
        for (let index = 3; index < pixels.length; index += 4) visible += Number(pixels[index] > 24);
        return visible;
      });
    });
  }
  await page.mouse.move(scene.x + scene.width - 4, scene.y + scene.height / 2);
  await expect.poll(() => wall.evaluate(canvas => canvas.toDataURL())).not.toBe(before);
  await expect.poll(async () => Math.min(...await edgeInk())).toBeGreaterThan(25);
  await page.mouse.move(scene.x + 4, scene.y + scene.height / 2);
  await expect.poll(async () => Math.min(...await edgeInk())).toBeGreaterThan(25);
  await expect.poll(() => reflection.evaluate(canvas => canvas.toDataURL())).not.toBe(mirrorBefore);
  expect((await floor.boundingBox()).y).toBeCloseTo(floorSpace.y);
  await expect(hero).toHaveCSS("cursor", /dark-pixel\.svg.*2 2/);
  const dark = page.getByRole("button", { name: "Dark", exact: true });
  await dark.hover();
  await expect(dark.locator(".bl-action-preview")).toBeVisible();
  await expect(dark.locator(".bl-action-preview")).toHaveCSS("opacity", "1");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(world).toHaveCSS("transition-property", "none");
  await expect(floor).toHaveCSS("animation-name", "none");
  await expect(hero.locator(".bl-floor-lights span").first()).toHaveCSS("animation-name", "none");
});
