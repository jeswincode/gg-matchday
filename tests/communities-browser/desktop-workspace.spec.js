import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop workspace starts at 768px");
  await page.emulateMedia({ reducedMotion: "reduce" });
});

for (const theme of ["dark", "gold"]) {
  test(`desktop ${theme} • navigate from Calendar to a report and return to search`, async ({ page }) => {
    test.slow();
    await page.addInitScript(value => localStorage.setItem("gg-ballers-theme", value), theme);
    await page.goto("/?e2eRole=editor&tab=home");
    await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
    const nav = page.getByRole("navigation", { name: "Matchday features" });
    const link = name => nav.getByRole("link", { name, exact: true });
    await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", theme);
    await link("Discover").press("ArrowDown");
    await expect(link("Matchday news")).toBeFocused();
    await page.keyboard.press("Escape");
    await page.getByRole("navigation", { name: "Matchday shortcuts" }).getByRole("button", { name: "Calendar" }).press("Enter");
    await expect(link("Discover")).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".calendar-grid")).toBeVisible();
    await page.getByRole("button", { name: "Next month" }).click();
    await page.getByRole("button", { name: "Previous month" }).click();
    await page.locator(".mc-tabs").getByText("Results", { exact: true }).click();
    const results = page.getByRole("searchbox", { name: "Search loaded results" });
    await results.fill("no such fixture");
    await expect(page.getByText("No results for these filters.")).toBeVisible();
    await results.fill("Rating Side");
    const dates = page.getByRole("combobox", { name: "Match date" });
    await dates.selectOption({ index: 1 });
    const selectedDay = await dates.inputValue();
    const day = page.getByRole("button", { name: "Results on " + selectedDay });
    await expect(day).toHaveAttribute("aria-pressed", "true");
    await day.click();
    await expect(dates).toHaveValue("");
    await day.click();
    await expect(dates).toHaveValue(selectedDay);
    const match = page.locator(".mc-result-list .gg-match-open").first();
    await match.click();
    const report = page.locator(".bl-report");
    const side = report.locator(".bl-report-sides button").last();
    await side.click();
    await expect(side).toHaveAttribute("aria-pressed", "true");
    await report.getByRole("button", { name: "View lineups", exact: false }).click();
    await expect(report.getByText("Recorded lineups")).toBeVisible();
    await report.getByRole("button", { name: "Stats", exact: true }).click();
    await expect(report.getByText("Player performances")).toBeVisible();
    await report.getByRole("button", { name: "Lineups", exact: true }).click();
    await expect(report.getByText("Recorded lineups")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(report).toHaveCount(0);
    await expect(match).toBeFocused();
    await expect(dates).toHaveValue(selectedDay);
    await expect(results).toHaveValue("Rating Side");

    await link("Rankings").click();
    const search = page.getByRole("searchbox", { name: "Find player" });
    await search.fill("No player by this name");
    await expect(page.getByText("No matching players.", { exact: true }).first()).toBeVisible();
    await search.fill("Player One");
    await page.getByRole("button", { name: "Full stats", exact: true }).click();
    const goals = page.getByRole("button", { name: "Sort by Goals", exact: true });
    await goals.click();
    await expect(goals.locator("..")).toHaveAttribute("aria-sort", "descending");
    await page.locator(".gg-leaderboard-table .gg-player-link").first().click();
    await page.locator(".player-profile .back-button").click();
    await expect(search).toHaveValue("Player One");
    await expect(goals.locator("..")).toHaveAttribute("aria-sort", "descending");
    await expect(page.locator(".gg-leaderboard-table .gg-player-link").first()).toBeFocused();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(nav).toBeInViewport();
    await link("Squad").click();
    const formation = page.locator(".gg-lineup-select select");
    await formation.selectOption("4-4-2");
    await expect(formation).toHaveValue("4-4-2");
    const sort = page.locator(".bl-roster-order").getByRole("button", { name: /Rating/ });
    await sort.click();
    await expect(sort).toHaveAttribute("aria-pressed", "true");
  });
}

test("a viewer can browse the archive at 768px without editor actions", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 680 });
  await page.goto("/?e2eRole=viewer&e2ePlayerId=65a000000000000000000002&tab=matches");
  await expect(page.locator(".mc-result-list .gg-match-open").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Record match" })).toHaveCount(0);
  await expect(page.locator(".mc-result-list").getByRole("button", { name: /Edit|Delete/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
});

test("desktop navigation floats over the journal and supports keyboard and dismissal", async ({ page }) => {
  await page.goto("/?e2eRole=editor&tab=home");
  const nav = page.getByRole("navigation", { name: "Matchday features" });
  const rankings = nav.getByRole("link", { name: "Rankings", exact: true });
  await rankings.hover();
  const links = nav.getByRole("list", { name: "Rankings links" });
  await expect(links).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(links).toHaveCSS("border-top-width", "0px");
  await expect(links).toHaveCSS("box-shadow", "none");
  await expect(page.locator(".bl-feature-shade")).toBeVisible();
  await rankings.press("ArrowDown");
  await expect(links.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(links.getByRole("link").last()).toBeFocused();
  await page.keyboard.press("Home");
  await expect(links.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(links).toHaveCount(0);
  await expect(nav.getByRole("button", { name: "Rankings options" })).toBeFocused();
});

test("selected career trophy survives a profile visit and restores its control", async ({ page }) => {
  await page.goto("/?e2eRole=editor&tab=rankings&section=honours");
  await expect(page.getByText("Ballers Hall of Honours", { exact: true })).toBeVisible();
  const records = page.getByRole("region", { name: "Career records" });
  const wins = records.getByRole("button", { name: /Most wins/ });
  await wins.click();
  const featured = page.getByRole("region", { name: "Featured career record" });
  await expect(featured.locator(".bl-trophy-display svg[data-career-trophy]")).toHaveAttribute("data-career-trophy", "wins");
  await featured.getByRole("button").click();
  await page.locator(".player-profile .back-button").click();
  await expect(wins).toHaveAttribute("aria-pressed", "true");
  await expect(featured.getByRole("button")).toBeFocused();
});

test("locker room links to the field and the comparison supports swapping and adding players", async ({ page }) => {
  test.slow();
  await page.goto("/?e2eRole=editor&tab=clubs");
  await page.locator(".bl-locker-links").getByRole("button", { name: /View squad/ }).click();
  await expect(page.locator(".clubs-squad-panel")).toBeFocused();
  await page.getByRole("group", { name: "Club sections" }).getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page.locator(".calendar-grid")).toBeVisible();
  await page.goto("/?e2eRole=editor&tab=players&action=compare");
  const slots = page.locator(".compare-selector-grid select");
  await slots.nth(0).selectOption({ index: 1 });
  await slots.nth(1).selectOption({ index: 2 });
  const first = await slots.first().inputValue();
  const second = await slots.nth(1).inputValue();
  await page.getByRole("button", { name: "Compare 2 players" }).click();
  const dialog = page.getByRole("dialog", { name: "Player Comparison" });
  await dialog.getByRole("button", { name: "Swap players" }).press("Enter");
  await expect(dialog.getByRole("combobox").first()).toHaveValue(second);
  await expect(dialog.getByRole("combobox").nth(1)).toHaveValue(first);
  await dialog.getByRole("combobox").nth(2).selectOption({ index: 3 });
  await dialog.getByRole("button", { name: "Update comparison" }).click();
  await expect(dialog.locator(".compare-player-strip .compare-player-card")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("the grouped honours subtitle follows the desktop breakpoint even without sign-in", async ({ page }) => {
  await page.setViewportSize({ width: 767, height: 800 });
  await page.goto("/tests/communities-browser/fixtures/grouped-honours.html");
  const caption = page.getByText("Ballers Hall of Honours", { exact: true });
  await expect(page.getByRole("heading", { level: 1, name: "Hall of Fame" })).toBeVisible();
  await expect(caption).toHaveCount(0);
  await page.setViewportSize({ width: 768, height: 800 });
  await expect(caption).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(caption).toHaveCount(0);
});
