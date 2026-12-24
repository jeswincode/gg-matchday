import { expect, test } from "@playwright/test";
import { clubDateKey } from "../../src/features/clubs/clubPresentation.js";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const id = value => value.toString(16).padStart(24, "0");
const viewer = "65a000000000000000000002";
const editor = "65a000000000000000000001";
const home = { _id: id(410), name: "Northbank Athletic", logoUrl: "/ballers-mark-dark.svg" };
const away = { _id: id(411), name: "Kingsway United" };
const visitors = { _id: id(412), name: "Harbour Town" };
const sam = { _id: viewer, name: "Sam Patel" };
const alex = { _id: editor, name: "Alex Dias" };
const base = {
  _id: id(490), name: "Sunday league", date: "2026-12-13",
  teamA: { label: home.name, score: 3 }, teamB: { label: away.name, score: 2 },
  events: [{ type: "goal", player: sam }, { type: "goal", player: sam }, { type: "goal", player: alex }],
  participants: [{ player: sam, team: "A", rating: 7.8 }, { player: alex, team: "B", rating: 7.4 }],
};
const matches = [base, ...Array.from({ length: 13 }, (_, i) => ({
  ...base, _id: id(500 + i), name: "League round " + (i + 1), date: i < 2 ? base.date : `2026-12-${String(13 - i).padStart(2, "0")}`,
  teamA: { label: home.name, score: i % 5 }, teamB: { label: i % 2 ? visitors.name : away.name, score: 1 + i % 3 },
}))];
const futureDay = offset => clubDateKey(Date.now() + offset * 86_400_000);
const fixture = { _id: id(540), status: "accepted", source: "booked", clubAId: home._id, clubBId: away._id,
  fixtureDate: futureDay(2), scheduledAt: futureDay(2) + "T00:00:00+05:30" };
const secondFixture = { ...fixture, _id: id(541), clubBId: visitors._id, fixtureDate: futureDay(5),
  kickoffAt: futureDay(5) + "T18:30:00+05:30", venue: "Northbank Ground" };
const links = matches.map(match => ({ ...fixture, _id: id(700 + Number.parseInt(match._id, 16)), status: "completed",
  mainMatchId: match._id, clubBId: match.teamB.label === away.name ? away._id : visitors._id }));
const url = (section, role = "viewer") => "/?" + new URLSearchParams({
  community: foundingCommunityId, tab: "matches", e2eRole: role, e2ePlayerId: role === "editor" ? editor : viewer,
  ...(section ? { section } : {}),
});
const list = page => page.locator(".bl-mobile-matches");
const dock = page => page.getByRole("navigation", { name: "Ballers mobile navigation" });
const back = page => page.getByRole("button", { name: "← Back", exact: true });

async function appearance(page, width, palette) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(value => {
    localStorage.setItem("gg-ballers-theme", value);
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: value === "gold", companion: false }));
  }, palette);
}

async function mockMatchday(page, options = {}) {
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?(?:matches(?:\/[^/?]+)?|clubs(?:\/matches)?|stats\/calendar)(?:\?.*)?$/, route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/matches/pending-votes")) return route.fulfill({
      json: route.request().url().includes("scope=community") ? { matches: [], hasMore: false } : [],
    });
    if (path.endsWith("/clubs")) return route.fulfill({ json: [home, away, visitors] });
    if (path.endsWith("/clubs/matches")) return options.fixtures?.(route) ?? route.fulfill({ json: [fixture, secondFixture, ...links] });
    if (path.endsWith("/stats/calendar")) return route.fulfill({ json: { matches: [] } });
    if (path.endsWith("/matches")) return options.results?.(route) ?? route.fulfill({ json: options.matches ?? matches });
    const match = (options.matches ?? matches).find(item => path.endsWith("/" + item._id));
    return match ? route.fulfill({ json: { match, voting: { counts: [], total: 0, closed: true } } }) : route.fallback();
  });
}

test.skip(({ isMobile }) => !isMobile, "The signed-in Matches polish is mobile only.");

for (const width of [320, 390]) {
  for (const palette of ["dark", "gold"]) {
    test(`results, fixtures and match detail at ${width}px in ${palette}`, async ({ page }, info) => {
      await appearance(page, width, palette);
      const long = width === 320 ? { ...base,
        teamA: { label: "International Northbank Association Football and Social Club", score: 12 },
        teamB: { label: "Lower Kingsway West End Rovers Football Club", score: 10 },
      } : base;
      await mockMatchday(page, { matches: [long, ...matches.slice(1)] });
      await page.goto(url());
      await expect(list(page).getByRole("heading", { name: "Matches", exact: true })).toBeVisible();
      await expect(list(page).getByRole("button", { name: "Results", exact: true })).toHaveAttribute("aria-pressed", "true");
      const viewSelector = list(page).getByRole("group", { name: "Matches views" });
      const kickoff = list(page).getByRole("region", { name: "Next kickoff" });
      await expect(kickoff).toBeVisible();
      expect((await viewSelector.boundingBox()).y + (await viewSelector.boundingBox()).height)
        .toBeLessThanOrEqual((await kickoff.boundingBox()).y + 1);
      await expect.poll(() => page.evaluate(() => [...document.fonts].some(face =>
        face.family === "Ballers Display" && face.weight === "800" && face.status === "loaded"))).toBe(true);
      await expect(list(page).locator(".bl-match-result-row").nth(2)).toBeInViewport();
      await expect(list(page).locator(".bl-match-result-row").first().locator(".ballers-team-badge img")).toHaveCount(1);
      await expect(list(page).getByRole("button", { name: "Record match", exact: true })).toHaveCount(0);
      const vote = list(page).locator(".bl-matches-heading").getByRole("button", { name: "POTM voting", exact: true });
      await expect(vote).toBeVisible();
      await expect(vote).toHaveAttribute("aria-expanded", "false");
      await expect(list(page).locator(".bl-match-votes summary")).toHaveCount(0);
      const [titleBox, voteBox] = await Promise.all([list(page).getByRole("heading", { name: "Matches", exact: true }).boundingBox(), vote.boundingBox()]);
      expect(voteBox.x).toBeGreaterThan(titleBox.x + titleBox.width);
      expect(Math.abs(titleBox.y + titleBox.height / 2 - voteBox.y - voteBox.height / 2)).toBeLessThan(2);
      expect(voteBox.height).toBeGreaterThanOrEqual(44);
      const shot = part => width === 390 && page.screenshot({ path: info.outputPath(`matches-${part}-${palette}.png`),
        scale: "css", animations: "disabled" });
      if (width === 390) await shot("results");
      const lastResult = list(page).locator(".bl-match-result-row").last();
      await lastResult.evaluate(row => row.scrollIntoView({ block: "end", behavior: "instant" }));
      await page.evaluate(() => window.scrollBy({ top: 80, behavior: "instant" }));
      const lastBox = await lastResult.boundingBox();
      expect(lastBox.y).toBeGreaterThanOrEqual(0);
      expect(lastBox.y + lastBox.height).toBeLessThan((await dock(page).boundingBox()).y);
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
      const finalAction = await list(page).getByRole("button", { name: "El Clásico", exact: true }).boundingBox();
      expect(finalAction.y + finalAction.height).toBeLessThan((await dock(page).boundingBox()).y);
      await list(page).locator(".bl-match-result-row").first().click();
      const score = page.getByRole("region", { name: "Final score" });
      await expect(score).toContainText(`${long.teamA.label} ${long.teamA.score}, ${long.teamB.label} ${long.teamB.score}`);
      await expect(dock(page).getByRole("button", { name: "Matches", exact: true })).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("heading", { name: "Recorded scorers", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Sam Patel (2)" })).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 390) await shot("detail");
      await score.getByText("Share match", { exact: true }).click();
      await expect(score.getByLabel("Match link")).toHaveValue(new RegExp("match=" + base._id));
      await page.getByRole("button", { name: "Match stats", exact: true }).click();
      await expect(page.locator("#bl-report-recap")).toBeInViewport();
      await page.getByRole("button", { name: "Ratings", exact: true }).click();
      await expect(page.getByRole("region", { name: "Recorded lineups" })).toBeInViewport();
      await back(page).click();
      await list(page).getByRole("button", { name: "Fixtures", exact: true }).click();
      await expect(kickoff).toBeVisible();
      expect((await viewSelector.boundingBox()).y + (await viewSelector.boundingBox()).height)
        .toBeLessThanOrEqual((await kickoff.boundingBox()).y + 1);
      const rows = list(page).locator(".bl-match-fixture-row");
      await expect(rows.first()).toContainText("Time to be agreed");
      await expect(rows.nth(1)).toContainText(/6:30.*IST.*Northbank Ground/);
      if (width === 390) await shot("fixtures");
      await rows.first().click();
      await expect(page.getByRole("dialog", { name: "Fixture preview" })).toBeVisible();
      await expect(page.locator("[inert] .bl-phone-dock")).toHaveCount(1);
      await page.getByRole("button", { name: "Close dialog" }).click();
      await list(page).getByRole("button", { name: "Calendar", exact: true }).click();
      await expect(page).toHaveURL(/section=calendar/);
      await expect(page.getByRole("group", { name: "Quick calendar dates" })).toBeVisible();
      await page.locator(".ballers-matte-month").click();
      await expect(page.locator(".calendar-grid")).toBeVisible();
    });
  }
}

test("POTM loads on demand, recovers, pages and returns to the filtered match view", async ({ page }) => {
  await appearance(page, 320, "gold");
  await mockMatchday(page);
  const pages = [];
  await page.route(/\/matches\/pending-votes\?scope=community/, route => {
    const number = Number(new URL(route.request().url()).searchParams.get("page"));
    pages.push(number);
    if (pages.length === 1) return route.fulfill({ status: 503, json: { message: "Voting list unavailable." } });
    return route.fulfill({ json: { matches: [matches[number - 1]], hasMore: number === 1 } });
  });
  await page.goto(url("fixtures"));
  const dropdown = list(page).locator("#bl-member-match-votes");
  const toggle = list(page).getByRole("button", { name: "POTM voting", exact: true });
  await expect(toggle).toBeVisible();
  await expect(dropdown).toBeHidden();
  expect(pages).toEqual([]);
  await toggle.tap();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(dropdown.getByRole("alert")).toHaveText("Voting list unavailable.");
  await dropdown.getByRole("button", { name: "Retry voting list" }).tap();
  await dropdown.getByRole("button", { name: "Older matches" }).tap();
  const older = dropdown.getByRole("button", { name: /Open ballot for League round 1/ });
  await older.tap();
  await expect(page).toHaveURL(new RegExp("ballot=" + matches[1]._id));
  await expect(page.getByRole("dialog").getByText("Closed", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(older).toBeFocused();
  await expect(list(page).getByRole("button", { name: "Fixtures", exact: true })).toHaveAttribute("aria-pressed", "true");
  await dropdown.getByRole("button", { name: "Newer matches" }).tap();
  await expect(dropdown.getByRole("button", { name: /Open ballot for Sunday league/ })).toBeVisible();
  await toggle.tap();
  await list(page).getByRole("button", { name: "Calendar", exact: true }).tap();
  await expect(toggle).toBeVisible();
  await expect(dropdown).toBeHidden();
  await expect(dropdown.getByRole("list")).toHaveCount(0);
});

test("assist boots match the recorded stats and open the player's card", async ({ page }) => {
  await appearance(page, 320, "dark");
  const winger = { _id: id(920), name: "Lee Kim" };
  const match = {
    ...base,
    participants: [...base.participants, { player: winger, team: "A", rating: 7 }],
    events: [...base.events, { type: "goal", player: winger },
      { type: "assist", player: sam }, { type: "assist", player: winger }, { type: "assist", player: winger }],
  };
  await mockMatchday(page, { matches: [match] });
  await page.goto(url());
  await list(page).locator(".bl-match-result-row").first().click();
  await page.getByRole("button", { name: "Ratings", exact: true }).tap();
  const pitch = page.getByRole("region", { name: "Recorded lineups" });
  const scorer = pitch.getByRole("button", { name: /Sam Patel, .*2 goals, 1 assist,/ });
  await expect(scorer.getByTitle("1 assist")).toHaveText("");
  await expect(scorer.getByTitle("1 assist").locator("svg")).toBeVisible();
  await expect(scorer.getByTitle("2 goals")).toHaveText("2");
  await expect(pitch.getByRole("button", { name: /Alex Dias/ }).locator(".bl-pitch-assists")).toHaveCount(0);
  const boot = pitch.getByRole("button", { name: /Lee Kim, .*2 assists,/ }).getByTitle("2 assists");
  await expect(boot).toHaveText("2");
  await boot.tap();
  const card = page.getByRole("dialog");
  await expect(card).toContainText("Lee Kim");
  await expect(card.locator("dl div").filter({ hasText: "Assists" }).locator("dd")).toHaveText("2");
  const profile = card.getByRole("button", { name: "More about Lee Kim", exact: true });
  await expect(profile.locator("svg path")).toBeVisible();
  await profile.tap();
  await expect(card).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp("player=" + winger._id));
});

test("Back restores both origins, including the Matches filters, scroll and focused result", async ({ page }) => {
  await appearance(page, 390, "dark");
  await mockMatchday(page);
  await page.goto(url().replace("tab=matches", "tab=home"));
  const view = page.getByRole("button", { name: "View match", exact: true });
  await expect(view).toBeVisible();
  await expect(page.locator("[data-mobile-reveal-target][inert]")).toHaveCount(0);
  await view.focus();
  await expect(view).toBeFocused();
  await view.press("Enter");
  await back(page).click();
  await expect(view).toBeFocused();
  await expect(page).toHaveURL(/tab=home/);

  await dock(page).getByRole("button", { name: "Matches", exact: true }).click();
  await list(page).getByLabel("Season").selectOption("2026");
  await list(page).getByLabel("Club").selectOption(home._id);
  const entry = list(page).getByRole("button", { name: /League round 8/ });
  await entry.scrollIntoViewIfNeeded();
  const top = await page.evaluate(() => scrollY);
  expect(top).toBeGreaterThan(100);
  await entry.focus();
  await entry.press("Enter");
  await expect(page.getByRole("heading", { name: "League round 8", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Match stats", exact: true }).click();
  await back(page).click();
  await expect(list(page).getByLabel("Season")).toHaveValue("2026");
  await expect(list(page).getByLabel("Club")).toHaveValue(home._id);
  await expect(entry).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(top);
  const voteList = list(page).locator("#bl-member-match-votes");
  await list(page).getByRole("button", { name: "POTM voting", exact: true }).click();
  await expect(voteList).toContainText("No pending Player of the Match votes.");
  await expect(list(page).getByLabel("Club")).toHaveValue(home._id);
  await dock(page).getByRole("button", { name: "Home", exact: true }).click();
  await dock(page).getByRole("button", { name: "Matches", exact: true }).click();
  await expect(list(page).getByLabel("Season")).toHaveValue("2026");
  await page.goto(url("votes"));
  await expect(page).toHaveURL(/section=votes/);
  await expect(page.getByRole("heading", { name: "Player of the Match voting" })).toBeVisible();
});

test("organizer controls are available from the list and member controls stay hidden", async ({ page }) => {
  await appearance(page, 390, "gold");
  await mockMatchday(page);
  await page.goto(url("results", "editor"));
  const record = list(page).getByRole("button", { name: "Record match", exact: true });
  const manage = list(page).getByLabel("Manage " + base.name, { exact: true });
  await expect(record).toBeVisible();
  await expect(list(page).locator(".bl-match-votes summary")).toHaveText("POTM voting");
  await expect(list(page).locator(".bl-matches-heading").getByRole("button", { name: "POTM voting", exact: true })).toHaveCount(0);
  const recordBox = await record.boundingBox();
  await manage.click();
  const actions = manage.locator("..");
  await expect(actions.getByRole("button", { name: "Delete", exact: true })).toBeVisible();
  await actions.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("region", { name: "Edit match", exact: true })).toBeVisible();
  await expect(dock(page).getByRole("button", { name: "Matches", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goto(url("results"));
  await expect(record).toHaveCount(0);
  await expect(manage).toHaveCount(0);
  const vote = list(page).locator(".bl-matches-heading").getByRole("button", { name: "POTM voting", exact: true });
  await expect(vote).toBeVisible();
  await expect(list(page).locator(".bl-match-votes summary")).toHaveCount(0);
  const voteBox = await vote.boundingBox();
  expect(voteBox.height).toBe(recordBox.height);
  expect(Math.abs(voteBox.width - recordBox.width)).toBeLessThanOrEqual(2);
  await page.goto(url("results", "admin"));
  await expect(record).toBeVisible();
  await expect(list(page).locator(".bl-match-votes summary")).toHaveText("POTM voting");
});

test("the same mobile dock stays fixed across navigation and yields focus to sheets", async ({ page }) => {
  await appearance(page, 390, "gold");
  await mockMatchday(page);
  await page.goto(url().replace("tab=matches", "tab=home"));
  const navigation = dock(page);
  await expect(navigation).toBeVisible();
  const fixedDock = await navigation.elementHandle();
  const layer = navigation.locator("..");
  await expect(layer).toHaveClass(/bl-phone-dock-layer/);
  const fixedLayer = await layer.elementHandle();
  const initial = await navigation.boundingBox();
  for (const tab of ["Matches", "Rankings", "Clubs", "Home"]) {
    const button = navigation.getByRole("button", { name: tab, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-current", "page");
    // The navigation and Companion now share the persistent fixed parent.
    await expect(layer).toHaveCSS("position", "fixed");
    expect(await layer.evaluate((node, first) => node === first, fixedLayer)).toBe(true);
    expect(await navigation.evaluate((nav, first) => nav === first, fixedDock)).toBe(true);
    expect(await navigation.boundingBox()).toEqual(initial);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await navigation.boundingBox()).toEqual(initial);
  }
  await navigation.getByRole("button", { name: "You", exact: true }).click();
  const account = page.getByRole("dialog", { name: "You", exact: true });
  await expect(account).toBeVisible();
  await expect(account.getByRole("navigation", { name: "Ballers mobile navigation" })).toBeVisible();
  await expect(navigation.getByRole("button", { name: "You", exact: true })).toHaveAttribute("aria-current", "page");
  expect(await navigation.boundingBox()).toEqual(initial);
  await account.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await expect(settings).toBeVisible();
  await expect(page.locator("[inert] .bl-phone-dock")).toHaveCount(1);
  await settings.getByRole("button", { name: "Back to You", exact: true }).click();
  await expect(account.getByRole("button", { name: "Settings", exact: true })).toBeFocused();
  await account.getByRole("button", { name: "Close You", exact: true }).click();
  await expect(navigation).toBeVisible();
  expect(await navigation.boundingBox()).toEqual(initial);
});

test("fixture and result states stay readable and missing scorers are explicit", async ({ page }) => {
  await appearance(page, 320, "dark");
  let finish;
  const wait = new Promise(resolve => { finish = resolve; });
  await mockMatchday(page, { fixtures: async route => { await wait; await route.fulfill({ json: [] }); } });
  await page.goto(url("fixtures"));
  await expect(list(page).getByRole("status")).toHaveText("Loading fixtures…");
  finish();
  await expect(list(page).getByText("No confirmed fixtures yet.")).toBeVisible();
  await list(page).getByRole("button", { name: "See recent results", exact: true }).click();
  await expect(list(page).getByRole("button", { name: "Results", exact: true })).toHaveAttribute("aria-pressed", "true");
  await mockMatchday(page, { results: route => route.fulfill({ status: 503, json: { message: "Results temporarily unavailable" } }) });
  await page.goto(url());
  await expect(list(page).getByRole("alert")).toContainText("Results temporarily unavailable");
  await expect(list(page).getByRole("button", { name: "Retry loading matches" })).toBeVisible();
  await mockMatchday(page, { matches: [] });
  await page.goto(url());
  await expect(list(page).getByRole("status")).toHaveText("No results for these filters.");
  await mockMatchday(page, { matches: [{ ...base, events: [] }] });
  await page.goto(url() + "&match=" + base._id);
  await expect(page.getByText("Scorers not recorded", { exact: true })).toBeVisible();
  const complete = { ...base, participants: base.participants.map(player => ({ ...player, ownGoals: 1 })) };
  await mockMatchday(page, { matches: [complete] });
  await page.goto(url() + "&match=" + base._id);
  await expect(page.getByRole("heading", { name: "Scorers", exact: true })).toBeVisible();
});

test("report jumps keep player ratings and the ballot scoped to this match", async ({ page }) => {
  await appearance(page, 390, "gold");
  const game = {
    ...base,
    participants: base.participants.map(p => ({ ...p, ownGoals: 1 })),
    events: base.events.map((event, i) => ({ ...event, minute: [9, 43, 77][i] })),
  };
  await mockMatchday(page, { matches: [game] });
  await page.goto(url() + "&match=" + game._id);
  await expect(page.getByRole("button", { name: "Sam Patel (2)" })).toContainText("9′, 43′");
  await expect(page.getByRole("button", { name: "Alex Dias (OG 1)" })).toBeVisible();
  const article = page.locator(".mc-match-detail");
  await expect(article.getByRole("button", { name: /^(Overview|Stats|Lineups)$/ })).toHaveCount(0);
  await article.getByRole("button", { name: "Ratings", exact: true }).tap();
  const pitch = page.locator("#bl-report-pitch");
  await expect(pitch).toBeInViewport();
  await pitch.getByRole("button", { name: /Sam Patel, rating 7.80/ }).tap();
  const dialog = page.getByRole("dialog", { name: /Sam Patel/ });
  await expect(dialog).toContainText("3 – 2");
  await expect(dialog).toContainText("7.80");
  await expect(dialog.locator("dd")).toHaveText(["2", "0", "1", "Not recorded"]);
  await dialog.getByRole("button", { name: "Close player stats" }).tap();
  await expect(dialog).toHaveCount(0);
  await article.getByRole("button", { name: "POTM", exact: true }).tap();
  await expect(page.locator("#bl-result-ballot")).toBeInViewport();
  await expect(article.getByRole("button", { name: "Generate AI Commentary" })).toBeVisible();
  await page.goto(url() + "&match=" + game._id + "&detail=lineups");
  await expect(pitch).toBeInViewport();
});

for (const [width, palette] of [[320, "dark"], [390, "gold"]]) {
  test(`the recording wizard keeps a live score and an accessible Review action at ${width}px in ${palette}`, async ({ page }) => {
    await appearance(page, width, palette);
    await mockMatchday(page);
    // The earlier identity workflow intentionally renames Player Two. Read each
    // current roster label by immutable ID, rather than assuming its old name.
    const rosterResponse = page.waitForResponse(response => response.ok() &&
      new URL(response.url()).pathname === "/api/players" && response.request().method() === "GET");
    await page.goto(url("results", "editor"));
    await list(page).getByRole("button", { name: "Record match", exact: true }).click();
    const roster = await (await rosterResponse).json();
    const one = roster.find(player => player._id === editor)?.name;
    const two = roster.find(player => player._id === viewer)?.name;
    expect(one).toBeTruthy();
    expect(two).toBeTruthy();
    const form = page.getByRole("region", { name: "Record match", exact: true });
    await expect(form.getByRole("heading", { name: "Match details", exact: true })).toBeVisible();
    await form.getByLabel("Match name").fill("Mobile running-score fixture");
    const continueButton = form.getByRole("button", { name: "Continue to players", exact: true });
    await expect(continueButton).toBeVisible();
    await continueButton.click();

    const running = form.getByRole("status", { name: "Running match score" });
    const search = form.getByRole("searchbox", { name: "Find a player in the match roster" });
    const review = form.getByRole("button", { name: "Review match", exact: true });
    const controls = form.locator(".ballers-record-controls");
    await expect(running).toContainText("0 participating");
    await expect(running.locator(".bl-record-running-numbers")).toHaveText("0–0");
    expect((await running.boundingBox()).y + (await running.boundingBox()).height)
      .toBeLessThanOrEqual((await search.boundingBox()).y + 1);
    await expect(controls).toHaveCSS("position", "sticky");
    await expect(review).toBeInViewport();

    await form.getByRole("button", { name: `${one} Side 1`, exact: true }).click();
    await form.getByRole("button", { name: `Add goals for ${one}`, exact: true }).click();
    await expect(running).toContainText("1 participating");
    await expect(running.locator(".bl-record-running-numbers")).toHaveText("1–0");
    await form.getByRole("button", { name: `${two} Side 2`, exact: true }).click();
    await form.getByRole("button", { name: `Add own goal for ${two}`, exact: true }).click();
    await expect(running).toContainText("2 participating");
    await expect(running.locator(".bl-record-running-numbers")).toHaveText("2–0");
    await form.getByRole("button", { name: `Remove own goal for ${two}`, exact: true }).click();
    await expect(running.locator(".bl-record-running-numbers")).toHaveText("1–0");

    await search.fill(two);
    await expect(controls).toHaveCSS("position", "static");
    await search.press("Enter");
    await expect(form.getByRole("heading", { name: "Player performances", exact: true })).toBeVisible();
    await expect(running).toContainText("2 participating");
    await search.blur();
    await form.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(controls).toHaveCSS("position", "sticky");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(form.locator(".match-detection")).not.toContainText("Detecting sides");
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    const [scoreBox, searchBox, barBox] = await Promise.all([running.boundingBox(), search.boundingBox(), controls.boundingBox()]);
    expect(scoreBox.y + scoreBox.height).toBeLessThanOrEqual(barBox.y);
    expect(searchBox.y + searchBox.height).toBeLessThanOrEqual(barBox.y);

    // Check Review rather than the whole bar: it must be a reachable action
    // even when the roster is very long and at both ends of the scroll range.
    for (const fraction of [0.3, 0.85]) {
      await page.evaluate(part => window.scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * part, behavior: "instant" }), fraction);
      await expect(review).toBeInViewport();
      if (await dock(page).isVisible()) {
        const action = await review.boundingBox();
        expect(action.y + action.height).toBeLessThan((await dock(page).boundingBox()).y);
      }
    }
    await review.click();
    await expect(form.getByRole("heading", { name: "Review and save", exact: true })).toBeVisible();
    await expect(form.getByText("1–0", { exact: true })).toBeVisible();
    await expect(form.getByText("1 players on Side 1 · 1 players on Side 2", { exact: true })).toBeVisible();
    await form.getByRole("button", { name: "Back", exact: true }).click();
    await expect(running).toContainText("2 participating");
    await expect(running.locator(".bl-record-running-numbers")).toHaveText("1–0");
    // This visual regression never submits a match or mutates the fixture database.
  });
}
