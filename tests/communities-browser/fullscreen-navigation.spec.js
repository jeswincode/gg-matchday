import { test, expect } from "@playwright/test";
import { openFeature } from "../e2e/entry-helpers.js";

test("the crest keeps single-press navigation separate from fullscreen", async ({ page }, info) => {
  test.slow();
  const mobile = info.project.name === "chromium-mobile";
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?e2eRole=editor&tab=home");
  await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
  const crest = page.getByRole("button", {
    name: mobile ? "Top of the community picker" : "Back to GG Matchday home", exact: true,
  });
  if (mobile) {
    await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: /^Switch community/ }).tap();
    const setup = page.getByRole("button", { name: "Continue to communities" });
    await setup.or(crest).first().waitFor();
    if (await setup.isVisible()) {
      await page.getByRole("textbox", { name: /Ballers ID/ }).fill("fullscreen_test");
      await setup.tap();
    }
    await expect(crest).toBeVisible();
    const box = await crest.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  } else {
    await openFeature(page, "Rankings", "Best offensive");
    await expect(page.locator("#rankings-offensive")).toBeInViewport();
    await crest.dblclick();
  }
  const fullscreen = () => page.evaluate(() => document.fullscreenElement === document.documentElement);
  await expect.poll(fullscreen).toBe(true);
  await expect(page.locator(".bl-matchday-sidebar")).toHaveCount(0);
  if (mobile) {
    // Other isolated community tests may create memberships before this test.
    // Select GG Matchday explicitly instead of assuming it is the initial panel.
    const picker = page.getByRole("group", { name: "Your communities" });
    const cards = picker.locator("button.bl-community-plate");
    await expect(picker.locator('button[aria-label="Open GG Matchday"], button[aria-label="Select GG Matchday"]')).toHaveCount(1);
    const ggIndex = await cards.evaluateAll(nodes => nodes.findIndex(node =>
      /^(Open|Select) GG Matchday$/.test(node.getAttribute("aria-label"))));
    expect(ggIndex).toBeGreaterThanOrEqual(0);
    const selected = picker.locator("button.bl-community-plate[aria-current='true']");
    await expect(selected).toHaveCount(1);
    const currentIndex = await cards.evaluateAll(nodes => nodes.findIndex(node => node.getAttribute("aria-current") === "true"));
    for (let i = currentIndex; i !== ggIndex;) {
      const step = Math.sign(ggIndex - i);
      await selected.press(step > 0 ? "ArrowRight" : "ArrowLeft");
      i += step;
      await expect(cards.nth(i)).toHaveAttribute("aria-current", "true");
    }
    await expect(cards.nth(ggIndex)).toHaveAccessibleName("Open GG Matchday");
    await cards.nth(ggIndex).tap();
    await page.getByRole("navigation", { name: "Ballers mobile navigation" }).getByRole("button", { name: "Rankings" }).tap();
    await expect(page.locator(".bl-mobile-rankings h1")).toBeVisible();
  } else await expect(page).toHaveURL(/section=offensive/);
  await page.goBack();
  await expect(page.locator(mobile ? ".bl-mobile-home" : "[data-ballers-matchday-hero]")).toBeVisible();
  await expect.poll(fullscreen).toBe(true);
  await page.goForward();
  if (mobile) await expect(page.locator(".bl-mobile-rankings h1")).toBeVisible();
  else await expect(page.locator("#rankings-offensive")).toBeVisible();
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
