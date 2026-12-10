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
  await expect(login.locator(".gg-modal-head")).toHaveCSS("background-color", "rgb(16, 24, 18)");
  await expect(login.getByRole("heading")).toHaveCSS("color", "rgb(241, 244, 233)");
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
