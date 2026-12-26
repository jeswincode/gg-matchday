import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const player = "65a000000000000000000001";
const home = "/?" + new URLSearchParams({ community: foundingCommunityId, tab: "home", e2eRole: "editor", e2ePlayerId: player });

test("Discover opens both analytics dialogs and never crowns an unranked player", async ({ page, isMobile }) => {
  test.skip(isMobile, "The editorial leader is a desktop surface.");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/stats/leaderboard", route => route.fulfill({
    json: { leaderboard: [{ name: "Ineligible", playerId: player, matches: 1, rank: null, goals: 1, assists: 0 }] },
  }));
  await page.goto(home);
  const cards = page.locator(".home-stat-actionable");
  const goals = cards.filter({ hasText: "GOALS" });
  await goals.click();
  await expect(page.getByRole("dialog", { name: "Goal Leaders" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(goals).toBeFocused();
  await expect(page.locator(".bl-editorial-leader")).toHaveCount(0);
  await cards.filter({ hasText: "SEASONS" }).click();
  await expect(page.getByRole("dialog", { name: "GG Seasons" })).toBeVisible();
  await page.locator(".season-card").first().click();
  await expect(page.locator(".season-detail-stats")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goForward();
  await expect(page.locator(".season-detail-stats")).toBeVisible();
});

test("an inert mobile launch hands focus to the requested profile", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Mobile launch uses the scene paint gate.");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(home.replace("tab=home", "tab=players") + "&player=" + player);
  await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator('.bl-profile-identity h2:visible')).toBeFocused();
});

test("calendar spacer cells stay out of the accessible controls", async ({ page, isMobile }) => {
  test.skip(isMobile, "Mobile renders real dates only.");
  await page.goto(home.replace("tab=home", "tab=matches") + "&section=calendar");
  const grid = page.locator(".calendar-grid:visible").first();
  await expect(grid).toBeVisible();
  await expect(grid.getByRole("button", { name: "", exact: true })).toHaveCount(0);
});
