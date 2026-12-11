import { expect, test } from "@playwright/test";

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

test("the masked wordmark fills in Gold and leaves through the frame without fading", async ({ page }) => {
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
    await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", "gold");
    await expect(splash.locator(".bl-pixel-fill")).toHaveCSS("--bl-progress", "24%");
    await expect(splash.locator(".bl-pixel-mask")).toHaveCSS("mask-image", /data:image\/svg/);
    await expect(splash.locator(".bl-pixel-mask")).toHaveCSS("clip-path", /^inset\(0px(?: 0% 0px 0px)?\)$/);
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
  await expect(splash.locator(".bl-arena-world")).toHaveCSS("animation-name", "bl-camera-land");
  await expect(splash).toHaveCount(0);
  const themes = page.getByRole("group", { name: "Ballers theme" });
  await expect(themes.getByRole("button", { name: "Gold" })).toHaveAttribute("aria-pressed", "true");
  await themes.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", "dark");
  await page.reload();
  await expect(themes.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
});
