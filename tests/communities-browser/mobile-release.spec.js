import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const entry = "/?" + new URLSearchParams({
  community: foundingCommunityId, e2eRole: "admin", e2ePlayerId: "65a000000000000000000002",
});

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!isMobile, "Phone shell only");
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/communities/me", async route => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ response, json: { ...data, profile: { ...data.profile, username: "sam_patel" } } });
  });
});

test("Admin sections can be closed by touch and Escape without header interference", async ({ page }) => {
  await page.goto(entry + "&tab=home");
  await page.locator("#bl-dock-you").tap();
  await page.getByRole("dialog", { name: "You", exact: true }).getByRole("button", { name: "Admin", exact: true }).tap();
  const menu = page.getByRole("button", { name: "Open admin sections" });
  const close = page.locator(".admin-mobile-close");
  await menu.tap();
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(close).toBeHidden();
  await menu.tap();
  await close.tap();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.tap();
  await page.locator(".admin-nav-item").filter({ hasText: "Clubs operations" }).tap();
  const sections = page.getByRole("button", { name: "Open Clubs admin sections" });
  await sections.tap();
  await page.locator(".clubs-admin-menu-close").tap();
  await expect(sections).toHaveAttribute("aria-expanded", "false");
});

test("narrow squad controls keep formation names readable and markers inside the pitch", async ({ page }) => {
  await page.goto(entry + "&tab=players&section=squad");
  const select = page.locator(".gg-lineup-select select:visible");
  await expect(select).toBeVisible();
  await expect.poll(async () => (await select.boundingBox())?.width ?? 0).toBeGreaterThan(120);
  const options = await select.locator("option").allTextContents();
  expect(options).toHaveLength(7);
  for (const option of options) {
    await select.selectOption(option);
    await expect(select).toHaveValue(option);
    const markers = page.locator(".ballers-pitch-marker");
    await expect(markers).toHaveCount(11);
    expect(await markers.evaluateAll(nodes => nodes.every(node => {
      const box = node.getBoundingClientRect();
      const field = node.parentElement.getBoundingClientRect();
      return box.x >= field.x - 1 && box.right <= field.right + 1 && box.y >= field.y - 1 && box.bottom <= field.bottom + 1;
    }))).toBe(true);
  }
});
