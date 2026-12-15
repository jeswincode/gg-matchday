import { test, expect } from "@playwright/test";
import { openFeature } from "../e2e/entry-helpers.js";

test("the crest keeps single-press navigation separate from fullscreen", async ({ page }, info) => {
  test.slow();
  const mobile = info.project.name === "chromium-mobile";
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?e2eRole=editor&tab=home");
  await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
  await openFeature(page, "Rankings", "Best offensive");
  const crest = page.getByRole("button", {
    name: mobile ? "Open GG Matchday navigation" : "Back to GG Matchday home",
  });
  const sidebar = page.getByRole("dialog", { name: "GG Matchday" });
  const rankings = page.locator("#rankings-offensive");
  await expect(rankings).toBeInViewport();

  if (mobile) {
    const before = await page.evaluate(() => scrollY);
    const url = page.url();
    await crest.tap();
    await expect(sidebar).toBeVisible();
    await expect(page).toHaveURL(url);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(before);
    await sidebar.getByRole("button", { name: "Close navigation" }).tap();
    await expect(crest).toBeFocused();
    await expect(rankings).toBeInViewport();
    const box = await crest.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  } else await crest.dblclick();

  const fullscreen = () => page.evaluate(() => document.fullscreenElement === document.documentElement);
  await expect.poll(fullscreen).toBe(true);
  await expect(sidebar).toHaveCount(0);
  await expect(page).toHaveURL(/section=offensive/);
  await page.goBack();
  await expect(page.locator(mobile ? ".bl-mobile-home" : "[data-ballers-matchday-hero]")).toBeVisible();
  await expect.poll(fullscreen).toBe(true);
  await page.goForward();
  await expect(page).toHaveURL(/section=offensive/);
  if (mobile) await expect(rankings).toBeInViewport();
  else await expect(rankings).toBeVisible();
  await expect.poll(fullscreen).toBe(true);

  await page.reload();
  await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
  if (!await fullscreen()) {
    await page.getByRole("button", { name: "Resume fullscreen" }).click();
    await expect.poll(fullscreen).toBe(true);
  }
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(fullscreen).toBe(false);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("gg-ballers-fullscreen"))).toBeNull();
  await page.reload();
  await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Resume fullscreen" })).toHaveCount(0);
  if (!mobile) {
    await crest.click();
    await expect(page.locator("[data-ballers-matchday-hero]")).toBeVisible();
    await expect.poll(fullscreen).toBe(false);
  }
});
