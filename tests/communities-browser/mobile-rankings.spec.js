import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import { clubDateKey } from "../../src/features/clubs/clubPresentation.js";

const id = value => value.toString(16).padStart(24, "0");
const viewer = "65a000000000000000000002";
const firstNames = ["Alex Dias", "Sam Patel", "Taylor Fernandes", "Jordan Lee", "Cameron Reed"];
const year = Number(clubDateKey().slice(0, 4));
const season = String(year - 1);
const match = {
  _id: id(780), name: "Sunday league", date: season + "-11-23",
  teamA: { label: "Northbank Athletic", score: 3 }, teamB: { label: "Kingsway United", score: 2 },
  events: [], participants: [], votingClosed: true,
};
const rankings = page => page.getByRole("region", { name: "Rankings", exact: true });
const leaderboard = page => rankings(page).locator(".bl-ranking-list li");
const dock = page => page.getByRole("navigation", { name: "Ballers mobile navigation" });
const profile = page => page.locator("[data-mobile-profile-polished]");
const pageUrl = (params = {}) => "/?" + new URLSearchParams({
  community: foundingCommunityId, e2eRole: "viewer", e2ePlayerId: viewer, tab: "rankings", ...params,
});

async function seed(page, { longName = false, empty = false, missing = false } = {}) {
  const rows = empty ? [] : Array.from({ length: 16 }, (_, index) => ({
    playerId: id(index + 790), rank: index + 1,
    name: longName && index === 0 ? "Alexander Christopher de los Santos Fernandes" : firstNames[index] ?? "Player " + (index + 1),
    position: ["Forward", "Midfielder", "Defender", "Goalkeeper"][index % 4],
    ggRating: [8.61, 8.61, 8.25, 7.96][index] ?? 7.42,
    offensiveRating: 8.64, defensiveRating: 7.50, matches: 12, goals: 6, assists: 3,
  }));
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?(?:stats\/(?:leaderboard|award-history|player\/[^/?]+)|players\/[^/?]+(?:\/attributes)?|matches\/[^/?]+)(?:\?.*)?$/, route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/stats/leaderboard")) return route.fulfill({ json: { leaderboard: rows, offensive: rows, defensive: rows } });
    if (path.endsWith("/stats/award-history")) return route.fulfill({ json: { years: [year, Number(season)] } });
    if (path.endsWith("/matches/" + match._id)) return route.fulfill({ json: { match, voting: { counts: [], total: 0, closed: true } } });
    const row = rows.find(player => path.endsWith("/" + player.playerId) || path.endsWith("/" + player.playerId + "/attributes"));
    if (!row) return route.fallback();
    const player = { _id: row.playerId, name: row.name, position: row.position };
    if (path.endsWith("/attributes")) return route.fulfill({ json: { evidence: null } });
    if (!path.includes("/stats/player/")) return route.fulfill({ json: player });
    return route.fulfill({ json: {
      player, stats: row, matches: [match], awards: [], milestones: [], achievements: [], clasico: { matches: 0 },
      seasons: [{ ...row, year: Number(season), ggRating: missing ? null : row.ggRating, assists: missing ? null : row.assists, goals: missing ? 0 : row.goals }],
    } });
  });
  return rows;
}

async function setup(page, width, theme) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(palette => {
    localStorage.setItem("gg-ballers-theme", palette);
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: palette === "gold", companion: false }));
  }, theme);
}

test.skip(({ isMobile }) => !isMobile, "The signed-in Rankings polish is mobile only.");

for (const width of [320, 390]) {
  for (const theme of ["dark", "gold"]) {
    test(`rankings and player profile at ${width}px in ${theme}`, async ({ page }, info) => {
      await setup(page, width, theme);
      const rows = await seed(page, { longName: width === 320, missing: width === 320 });
      await page.goto(pageUrl());
      await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", theme);
      const title = rankings(page).getByRole("heading", { name: "Rankings", level: 1 });
      const squad = rankings(page).getByRole("button", { name: "Squad", exact: true });
      await expect(squad).toBeVisible();
      expect((await squad.boundingBox()).x).toBeGreaterThan((await title.boundingBox()).x + (await title.boundingBox()).width);
      await expect(rankings(page).getByRole("button", { name: "POTM voting" })).toHaveCount(0);
      await expect(title).toHaveCSS("font-family", /Ballers Display/);
      expect((await title.boundingBox()).height).toBeGreaterThan(36);
      await expect(rankings(page).getByRole("button", { name: "Overall", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(leaderboard(page)).toHaveCount(rows.length);
      await expect(leaderboard(page).nth(2)).toBeInViewport();
      await expect(leaderboard(page).nth(3)).not.toHaveAttribute("data-top-rank");
      await expect(leaderboard(page).nth(0)).toContainText(rows[0].name);
      await expect(leaderboard(page).nth(0).locator(".ballers-rank-rating")).toHaveText("8.61");
      await expect(leaderboard(page).nth(1).locator(".ballers-rank-rating")).toHaveText("8.61");
      await expect(leaderboard(page).nth(1).locator(".ballers-rank-number")).toContainText("2");
      const rank = await leaderboard(page).first().locator(".ballers-rank-number").boundingBox();
      const avatar = await leaderboard(page).first().locator(".ballers-player-avatar").boundingBox();
      expect(rank.x + rank.width).toBeLessThan(avatar.x);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect.poll(() => page.evaluate(() => [...document.fonts].some(face =>
        face.family === "Ballers Display" && face.weight === "800" && face.status === "loaded"))).toBe(true);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      if (width === 390) await page.screenshot({ path: info.outputPath("rankings-" + theme + ".png"), animations: "disabled", scale: "css" });

      const search = rankings(page).locator("#bl-search-ranked");
      expect((await search.boundingBox()).width).toBe((await rankings(page).locator(".bl-ranking-columns").boundingBox()).width);
      const footer = page.locator("#matchday-content .bl-app-footer:visible");
      await expect(footer).toBeVisible();
      expect(await footer.evaluate(node => Math.round(document.documentElement.scrollHeight - scrollY - node.getBoundingClientRect().bottom))).toBe(0);

      await leaderboard(page).first().getByRole("button").click();
      await expect(page).toHaveURL(new RegExp("player=" + rows[0].playerId));
      await expect(profile(page).getByRole("heading", { name: rows[0].name, exact: true })).toBeVisible();
      const back = profile(page).getByRole("button", { name: /Back to Rankings/ });
      const crest = page.getByRole("button", { name: /^Switch community/ });
      await expect.poll(async () => {
        const box = await crest.boundingBox();
        return (await back.boundingBox()).y - box.y - box.height;
      }).toBeGreaterThanOrEqual(0);
      expect((await back.boundingBox()).x).toBeGreaterThanOrEqual(16);
      const stats = profile(page).getByRole("region", { name: season + " season" });
      await expect(stats.getByText("Appearances", { exact: true })).toBeVisible();
      await expect(stats.getByText(width === 320 ? "—" : "8.61", { exact: true })).toHaveCount(width === 320 ? 2 : 1);
      await expect(stats.getByText(width === 320 ? "0" : "6", { exact: true })).toBeVisible();
      const recent = profile(page).getByRole("button", { name: /Sunday league/ });
      await expect(recent).toHaveCount(0);
      await expect(profile(page).getByRole("heading", { name: "Attributes & OVR" })).toBeVisible();
      const categories = profile(page).getByRole("group", { name: "Player profile views" });
      await expect(categories.getByRole("button")).toHaveText(["Overview", "Stats & history", "About"]);
      await expect(categories.getByRole("button", { name: "Overview", exact: true })).toHaveAttribute("aria-pressed", "true");
      const lead = await profile(page).locator(".bl-profile-lead").boundingBox();
      const tabs = await categories.boundingBox();
      expect(tabs.y).toBeGreaterThanOrEqual(lead.y + lead.height);
      expect(tabs.y + tabs.height).toBeLessThanOrEqual((await stats.boundingBox()).y);
      await expect(categories).toBeInViewport();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      if (width === 390) await page.screenshot({ path: info.outputPath("player-profile-" + theme + ".png"), animations: "disabled", scale: "css" });

      await categories.getByRole("button", { name: "About", exact: true }).click();
      await expect(profile(page).getByRole("heading", { name: "The player" })).toBeVisible();
      await expect(profile(page).getByRole("heading", { name: "Biography" })).toBeVisible();
      await expect(profile(page).getByRole("heading", { name: "Attributes & OVR" })).toHaveCount(0);
      await expect(recent).toHaveCount(0);
      await categories.getByRole("button", { name: "Stats & history", exact: true }).click();
      const history = profile(page).getByRole("region", { name: "Match history" });
      await expect(history).toBeVisible();
      await expect(profile(page).getByRole("heading", { name: "The player" })).toHaveCount(0);
      await expect(history.getByRole("button", { name: /Sunday league/ })).toBeVisible();
      await history.getByRole("group", { name: "Match history filter" }).getByRole("button", { name: "Clubs" }).click();
      await expect(history.getByText("No matches in this filter.")).toBeVisible();
      await history.getByRole("group", { name: "Match history filter" }).getByRole("button", { name: "All matches" }).click();
      await history.getByRole("button", { name: /Sunday league/ }).click();
      await expect(page).toHaveURL(new RegExp("match=" + match._id));
      await expect(page.getByRole("region", { name: "Final score" })).toBeVisible();
      await page.getByRole("button", { name: "← Back", exact: true }).click();
      await expect(profile(page).getByRole("button", { name: /Back to Rankings/ })).toBeVisible();
      await expect(profile(page).getByRole("button", { name: "Stats & history", exact: true })).toHaveAttribute("aria-pressed", "true");
      await profile(page).getByRole("button", { name: /Back to Rankings/ }).click();
      await expect(rankings(page).getByRole("button", { name: "Overall", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(dock(page).getByRole("button", { name: "Rankings", exact: true })).toHaveAttribute("aria-current", "page");
    });
  }
}

test("Rankings Back restores the category, filters, focused row and scroll position", async ({ page }) => {
  await setup(page, 390, "dark");
  await seed(page);
  await page.goto(pageUrl({ section: "defensive" }));
  await expect(rankings(page).getByRole("button", { name: "Defence", exact: true })).toHaveAttribute("aria-pressed", "true");
  await rankings(page).getByLabel("Season").selectOption(season);
  await rankings(page).getByLabel("Position").selectOption("defenders");
  await rankings(page).getByText("Filters", { exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Filters" });
  await sheet.getByLabel("El Clásico only").check();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toBeHidden();
  await expect(rankings(page).getByRole("status")).toHaveCount(0);
  const entry = leaderboard(page).nth(12).getByRole("button");
  await entry.scrollIntoViewIfNeeded();
  await entry.focus();
  const top = await page.evaluate(() => scrollY);
  expect(top).toBeGreaterThan(100);
  await entry.press("Enter");
  await profile(page).getByRole("button", { name: /Back to Rankings/ }).click();
  await expect(rankings(page).getByRole("button", { name: "Defence", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rankings(page).getByLabel("Season")).toHaveValue(season);
  await expect(rankings(page).getByLabel("Position")).toHaveValue("defenders");
  await expect(rankings(page).getByRole("button", { name: "Filters · active" })).toBeVisible();
  await expect(entry).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(top);
  await rankings(page).getByRole("button", { name: "Filters · active" }).click();
  await expect(sheet.getByLabel("El Clásico only")).toBeChecked();
  await page.goBack();
  await expect(sheet).toBeHidden();
});

test("an empty rankings category keeps controls, explanation and shortcuts available", async ({ page }) => {
  await setup(page, 320, "gold");
  await seed(page, { empty: true });
  await page.goto(pageUrl({ section: "offensive" }));
  await expect(rankings(page).getByRole("button", { name: "Attack", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rankings(page).getByText("No eligible players yet.")).toBeVisible();
  await rankings(page).getByText("How GG Rating works", { exact: true }).click();
  await expect(rankings(page).getByText(/Votes never affect this rating/)).toBeVisible();
  await expect(rankings(page).getByRole("button", { name: "Squad", exact: true })).toBeVisible();
  await rankings(page).getByRole("button", { name: "Overall", exact: true }).click();
  await expect(rankings(page).getByRole("button", { name: "Overall", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rankings(page).getByRole("button", { name: "Hall of Fame", exact: true })).toBeVisible();
  await rankings(page).getByRole("button", { name: "Awards", exact: true }).click();
  await expect(page).toHaveURL(/section=awards/);
});

test("Find player keeps the selected ranking, keyboard focus and scroll on return", async ({ page }) => {
  await setup(page, 430, "gold");
  await seed(page);
  await page.goto(pageUrl({ section: "defensive" }));
  await rankings(page).getByLabel("Season").selectOption(season);
  await expect(rankings(page).locator(".bl-ranking-options")).toHaveAttribute("aria-expanded", "false");
  await expect(rankings(page).locator(".bl-ranking-help + #bl-search-ranked + .bl-ranking-columns")).toBeVisible();
  const opener = rankings(page).getByRole("button", { name: "Find player" });
  const sheet = page.getByRole("dialog", { name: "Find player" });
  await opener.click();
  const input = sheet.getByRole("searchbox");
  await expect(input).toBeFocused();
  await expect(sheet.getByText("Suggestions")).toBeVisible();
  await page.setViewportSize({ width: 430, height: 390 });
  await expect(sheet.locator(".bl-action-row")).toHaveCount(12);
  await sheet.getByRole("button", { name: /Show more/ }).click();
  await expect(sheet.locator(".bl-action-row").nth(12)).toBeVisible();
  await input.fill("no such player");
  await expect(sheet.getByRole("status")).toBeInViewport({ ratio: 1 });
  await expect(sheet.getByRole("status")).toContainText("No matches");
  await input.press("Escape");
  await expect(opener).toBeFocused();
  await page.setViewportSize({ width: 430, height: 844 });
  const top = await page.evaluate(() => window.scrollY);
  await opener.click();
  await input.fill("sam");
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(rankings(page).getByLabel("Season")).toHaveValue(season);
  expect(await page.evaluate(() => window.scrollY)).toBe(top);
  await opener.click();
  await expect(input).toHaveValue("");
  await sheet.getByRole("button", { name: "A–Z" }).click();
  await input.fill("sam pat");
  await expect(sheet.getByRole("button", { name: /Sam Patel/ })).toBeVisible();
  await input.press("Enter");
  await profile(page).getByRole("button", { name: /Back to Rankings/ }).click();
  await expect(opener).toBeFocused();
  await expect(rankings(page).getByLabel("Season")).toHaveValue(season);
  await expect(rankings(page).getByRole("button", { name: "Defence" })).toHaveAttribute("aria-pressed", "true");
});

test("Rankings opens a labelled comparison and returns to the same category", async ({ page }) => {
  await setup(page, 320, "dark");
  await page.goto(pageUrl({ section: "offensive" }));
  await rankings(page).getByRole("button", { name: "Compare players" }).click();
  const compare = page.getByRole("region", { name: "Compare players" });
  for (let slot = 1; slot <= 3; slot++) {
    const select = compare.getByRole("combobox").nth(slot - 1);
    await expect(select).toBeEnabled();
    await select.selectOption({ index: slot });
  }
  await compare.getByRole("button", { name: "Compare 3 players" }).click();
  const dialog = page.getByRole("dialog", { name: "Player Comparison" });
  await expect(dialog).toHaveClass(/bl-analytics-comparison/);
  await expect(dialog).not.toHaveClass(/mc-bottom-sheet/);
  await expect(dialog).toHaveCSS("background-color", "rgb(20, 21, 25)");
  await expect(dialog.locator(".gg-modal-head")).toHaveCSS("position", "sticky");
  const table = dialog.getByRole("table", { name: "All-time player comparison" });
  await expect(table.getByRole("row", { name: /Goals/ }).getByRole("cell")).toHaveCount(3);
  expect(await table.evaluate(element => element.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await compare.getByRole("button", { name: "Back to Rankings" }).click();
  await expect(rankings(page).getByRole("button", { name: "Attack", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("new season stays selected before its first match, archive remains accessible", async ({ page }) => {
  await setup(page, 390, "dark");
  const rows = await seed(page);
  await page.route(/\/stats\/award-history(?:\?.*)?$/, route => route.fulfill({ json: { years: [Number(season)], awards: [] } }));
  await page.route(/\/stats\/leaderboard(?:\?.*)?$/, route => {
    const selected = new URL(route.request().url()).searchParams.get("year");
    const current = selected === String(year);
    return route.fulfill({ json: { leaderboard: current ? [] : rows, offensive: [], defensive: [], hasMatches: !current } });
  });
  await page.goto(pageUrl());
  const selector = rankings(page).getByLabel("Season");
  await expect(selector).toHaveValue(String(year));
  await expect(rankings(page).getByText("No matches played yet")).toBeVisible();
  await selector.selectOption(season);
  await expect(leaderboard(page)).toHaveCount(rows.length);
  await selector.selectOption(String(year));
  await expect(rankings(page).getByText("No matches played yet")).toBeVisible();
});

test("player performance keeps full-height themed charts and range controls", async ({ page }) => {
  await setup(page, 390, "gold");
  const rows=await seed(page);
  const player=rows[0];
  // A direct player link may resolve before the roster. Keep the mocked
  // player detail and roster consistent so the later roster response does
  // not (correctly for a missing player) reset the synthetic profile.
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?players(?:\?.*)?$/, route => route.fulfill({ json: [
    { _id: viewer, name: "Sam Patel", position: "Midfielder" },
    ...rows.map(row => ({ _id: row.playerId, name: row.name, position: row.position })),
  ] }));
  await page.route("**/stats/player/" + player.playerId + "/performance", r => r.fulfill({json:{
    player:{_id:player.playerId,name:player.name,position:player.position},stats:player,
    analytics:{totals:{matches:12,goals:6,assists:3,wins:8,cleanSheets:4,form:80,winRate:.66,performanceRating:8.4},
      timeline:[{matchId:"a",rating:7,cumulativeGoals:1,winRate:.5,form:.5},{matchId:"b",rating:8,cumulativeGoals:2,winRate:.66,form:.8}],last10Ratings:[],bestPosition:player.position},
  }}));
  await page.goto(pageUrl({player:player.playerId}));
  await profile(page).getByRole("button",{name:"Stats & history",exact:true}).click();
  await profile(page).getByRole("button",{name:/Performance/}).click();
  const dialog=page.getByRole("dialog",{name:player.name+" · Performance"});
  await expect(dialog).toHaveClass(/bl-analytics-performance/);
  await expect(dialog).not.toHaveClass(/mc-bottom-sheet/);
  await expect(dialog).toHaveCSS("background-color","rgb(25, 25, 23)");
  await expect(dialog.getByRole("heading",{name:"Rating progression"})).toBeVisible();
  await dialog.getByRole("button",{name:"Last 10",exact:true}).click();
  await expect(dialog.getByRole("button",{name:"Last 10",exact:true})).toHaveClass(/active/);
  expect(await dialog.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await dialog.getByRole("button",{name:"Close dialog"}).click();
  await expect(dialog).toHaveCount(0);
});


test("Dossier requests older matches on demand and keeps profile tabs independent", async ({ page }) => {
  await setup(page, 390, "dark");
  const rows = await seed(page);
  const player = rows[0];
  // Keep the direct-link detail and asynchronously loaded roster consistent.
  // Otherwise the real roster can clear this synthetic profile after it opens.
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?players(?:\?.*)?$/, route => route.fulfill({ json: [
    { _id: viewer, name: "Sam Patel", position: "Midfielder" },
    ...rows.map(row => ({ _id: row.playerId, name: row.name, position: row.position })),
  ] }));
  const history = Array.from({ length: 24 }, (_, index) => ({
    ...match, _id: id(900 + index), name: index === 23 ? "Older club fixture" : "League match " + index,
    date: new Date(Date.UTC(Number(season), 11, 24 - index)).toISOString(),
    classification: { clubMatch: index === 23, clasico: false },
    participants: [{ player: player.playerId, team: "A" }],
  }));
  let fullReads = 0;
  await page.route(new RegExp("/api/(?:workspaces/[^/]+/)?stats/player/" + player.playerId + "(?:\\?.*)?$"), route => {
    const full = new URL(route.request().url()).searchParams.get("historyLimit") === "all";
    if (full) fullReads++;
    return route.fulfill({ json: {
      player: { _id: player.playerId, name: player.name, position: player.position },
      stats: { ...player, matches: history.length, wins: 24, draws: 0, losses: 0, cleanSheetRate: 0 },
      matches: full ? history : history.slice(0, 20), awards: [], milestones: [], achievements: [], clasico: { matches: 0 },
      seasons: [{ ...player, year: Number(season), matches: 24 }, { ...player, year: Number(season) - 1, ggRating: 6.5 }],
    } });
  });
  await page.route(new RegExp("/api/(?:workspaces/[^/]+/)?players/" + player.playerId + "/attributes(?:\\?.*)?$"), route => route.fulfill({ json: {
    ovr: 60, matchesPlayed: 24, sampleStage: "established", attributes: { pace: null, shooting: 55, passing: 41, dribbling: 70, defending: 77, physical: null },
    evidence: { matchesAnalyzed: 24 },
  } }));
  await page.goto(pageUrl({ tab: "players", player: player.playerId }));
  const dossier = profile(page);
  const tabs = dossier.getByRole("group", { name: "Player profile views" });
  await expect(dossier.locator(".bl-dossier-ovr strong")).toHaveText("60");
  await expect(dossier.locator(".bl-dossier-bar").first().locator("strong")).toHaveText("—");
  await expect(dossier.getByRole("heading", { name: "Match history" })).toHaveCount(0);
  expect(fullReads).toBe(0);
  await tabs.getByRole("button", { name: "Stats & history" }).click();
  const list = dossier.getByRole("region", { name: "Match history" });
  await expect(list.locator(".bl-dossier-match")).toHaveCount(4);
  expect(fullReads).toBe(0);
  await dossier.getByLabel("Performance season").selectOption(String(Number(season) - 1));
  await expect(dossier.getByRole("heading", { name: (Number(season) - 1) + " season" })).toBeVisible();
  await list.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(list.getByRole("button", { name: /Older club fixture/ })).toBeVisible();
  await expect.poll(() => fullReads).toBeGreaterThan(0);
  await list.getByRole("button", { name: "All matches" }).click();
  await list.getByRole("button", { name: "View all" }).click();
  await expect(list.locator(".bl-dossier-match")).toHaveCount(24);
  await list.getByRole("button", { name: "Show less", exact: true }).first().click();
  await expect(list.locator(".bl-dossier-match")).toHaveCount(4);
  await tabs.getByRole("button", { name: "About" }).click();
  await expect(dossier.getByRole("heading", { name: "The player" })).toBeVisible();
  await expect(dossier.getByRole("heading", { name: "Match history" })).toHaveCount(0);
  await expect(dossier.getByRole("button", { name: "Delete Player" })).toHaveCount(0);
});
