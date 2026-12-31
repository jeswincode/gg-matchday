import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import { clubDateKey } from "../../src/features/clubs/clubPresentation.js";

const seededName = "E2E Rating Explanation Match";
const recordUrl = "/?tab=matches&action=record";
const isPhone = info => info.project.name.includes("mobile");
const homeHeading = info => isPhone(info) ? "Matchday" : /^Welcome to/;
const matchDetail = (page, info) => page.getByRole(isPhone(info) ? "article" : "dialog", { name: seededName });
const closeMatch = (detail, info) => detail.getByRole("button", { name: isPhone(info) ? "← Back" : "Close dialog", exact: true });

test("guest opens the first result, sees the recorded lineups and returns to Home", async ({ page }, info) => {
  test.skip(!info.project.name.includes("mobile"), "The new match tabs and recap are phone views.");
  await page.goto("/?tab=home&e2eRole=guest");
  const matchButton = page.getByRole("button", { name: "Match details", exact: true });
  await expect(matchButton).toBeInViewport();
  await expect(page.getByRole("region", { name: "Pending vote" })).toHaveCount(0);
  await matchButton.click();
  await expect(page.getByRole("region", { name: "Final score" })).toBeVisible();
  await page.getByRole("group", { name: "Match detail views" }).getByRole("button", { name: "Lineups" }).click();
  await expect(page).toHaveURL(/detail=lineups/);
  const lineup = page.getByRole("region", { name: "Recorded lineups" });
  await expect(lineup).toBeVisible();
  await lineup.getByRole("button").first().click();
  await expect(page).toHaveURL(/tab=players.*player=/);
  await page.goBack();
  await expect(lineup).toBeVisible();
  await page.getByRole("button", { name: "← Back", exact: true }).click();
  await expect(matchButton).toBeFocused();
  await page.getByRole("button", { name: /Best Matchday E2E/ }).click();
  const sheet = page.getByRole("dialog", { name: "Best Matchday" });
  await sheet.getByRole("button", { name: "Match details" }).click();
  await expect(page.getByRole("heading", { name: "Match recap", exact: true })).toBeVisible();
});

test("a failed Home vote keeps the reminder and a recorded vote clears that reminder", async ({ page }, info) => {
  test.skip(!info.project.name.includes("mobile"), "Touchline workflows apply to the phone layout.");
  const role = "e2eRole=editor&e2ePlayerId=65a000000000000000000002";
  await page.route("**/api/live/**", route => route.abort());
  const second = { _id: "653000000000000000000002", name: "Other pending vote" };
  let staleReminders;
  await page.route("**/api/matches/pending-votes", async route => {
    if (!staleReminders) {
      const response = await route.fetch();
      staleReminders = [...await response.json(), second];
    }
    await route.fulfill({ json: staleReminders });
  });
  await page.goto("/?tab=home&" + role);
  const reminder = page.getByRole("region", { name: "Pending vote" });
  const voteButton = reminder.getByRole("button", { name: "Vote", exact: true });
  const matchName = await reminder.locator("small").textContent();
  await voteButton.click();
  const ballot = page.getByRole("dialog", { name: "Player of the Match" });
  const match = new URL(page.url()).searchParams.get("ballot");
  expect(match).toMatch(/^[a-f0-9]{24}$/);
  const voteRoute = "**/api/matches/" + match + "/votes";
  await page.route(voteRoute, route => route.fulfill({ status: 503, json: { message: "Could not save the vote. Please try again." } }));
  const candidate = ballot.getByRole("radio", { name: /E2E Player One/ });
  await expect(candidate).toBeFocused();
  await expect(candidate).toBeInViewport();
  await candidate.check();
  const submit = ballot.getByRole("button", { name: "Confirm final vote" });
  await submit.click();
  await expect(ballot.getByRole("alert")).toHaveText("Could not save the vote. Please try again.");
  await ballot.getByRole("button", { name: "Close dialog" }).click();
  await expect(reminder.getByText(matchName)).toBeVisible();
  await page.unroute(voteRoute);
  await voteButton.click();
  await candidate.check();
  const saved = page.waitForResponse(response => response.url().endsWith("/matches/" + match + "/votes") &&
    response.request().method() === "POST");
  await submit.click();
  expect((await saved).status()).toBe(201);
  await expect(ballot).toBeHidden();
  await expect(page.getByText("Your final vote has been recorded.", { exact: true })).toBeVisible();
  await expect(reminder.getByText(matchName)).toHaveCount(0);
  await expect(reminder.getByText(second.name)).toBeVisible();
  await page.unroute("**/api/matches/pending-votes");
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith("/matches/pending-votes") && response.ok()),
    page.reload(),
  ]);
  await expect(reminder.getByText(matchName)).toHaveCount(0);
});

test("the same fixture opens from Home, Matches and the public Club Hub", async ({ page }, info) => {
  test.skip(!info.project.name.includes("mobile"), "Touchline workflows apply to the phone layout.");
  const fixture = { _id: "651000000000000000000002", clubAId: "651000000000000000000001",
    clubAName: "Home Club", clubBName: "Away Club", status: "accepted", source: "booked", fixtureDate: "2099-07-01" };
  await page.route("**/api/clubs/matches", route => route.fulfill({ json: [fixture] }));
  await page.goto("/?tab=home&e2eRole=guest");
  await page.getByRole("button", { name: /Home Club vs Away Club/ }).click();
  const preview = page.getByRole("dialog", { name: "Fixture preview" });
  await expect(preview.getByText("Away Club")).toBeVisible();
  const canonical = page.url();
  await preview.getByRole("button", { name: "All fixtures" }).click();
  const group = page.getByRole("group", { name: "Matches views" });
  await expect(group.getByRole("button", { name: "Fixtures" })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".mc-fixtures .ballers-schedule-card").filter({ hasText: "Away Club" }).click();
  await expect(page).toHaveURL(canonical);
  await page.goBack();
  await expect(group.getByRole("button", { name: "Fixtures" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Clubs" }).click();
  await expect(page.getByRole("group", { name: "Club sections" }).getByRole("button", { name: "My Club" })).toHaveCount(0);
  const clubFixture = page.getByRole("button", { name: "View fixture", exact: true });
  await clubFixture.click();
  await expect(page).toHaveURL(canonical);
  await page.goBack();
  await expect(clubFixture).toBeVisible();
});

test("Back restores a filtered and scrolled results list", async ({ page, request }, info) => {
  const response = await request.get("http://127.0.0.1:5000/api/matches");
  const match = (await response.json()).find(item => item.name === seededName);
  const season = match.date.slice(0, 4);
  const archive = Array.from({ length: 15 }, (_, index) => index === 9 ? match : {
    ...match, _id: (index + 1).toString(16).padStart(24, "0"), name: "Archive result " + (index + 1),
  });
  await page.route(url => url.pathname === "/api/matches" && url.searchParams.has("page"),
    route => route.fulfill({ json: archive }));
  await page.goto("/?tab=matches&season=" + season + "&e2eRole=guest");
  const result = page.getByRole("button", { name: new RegExp(seededName) });
  await result.evaluate(button => button.scrollIntoView({ block: "center", behavior: "instant" }));
  const scroll = await page.evaluate(() => window.scrollY);
  expect(scroll).toBeGreaterThan(150);
  await result.click();
  const detail = matchDetail(page, info);
  await expect(detail.getByRole(isPhone(info) ? "region" : "group", { name: "Final score" })).toBeVisible();
  await closeMatch(detail, info).click();
  await expect(page).toHaveURL(new RegExp("season=" + season));
  if (isPhone(info)) await expect(page.getByRole("combobox", { name: "Season" })).toHaveValue(season);
  await expect.poll(() => page.evaluate(top => Math.abs(window.scrollY - top), scroll)).toBeLessThanOrEqual(3);
  await expect(result).toBeFocused();
});

test("attack, defense and both current awards are available on phones", async ({ page }, info) => {
  test.skip(!info.project.name.includes("mobile"), "Touchline workflows apply to the phone layout.");
  await page.goto("/?tab=rankings&e2eRole=guest");
  const views = page.getByRole("group", { name: "Rankings views" });
  await expect(views.getByRole("button")).toHaveText(["Overall", "Attack", "Defense", "Awards"]);
  for (const view of ["Attack", "Defense"]) {
    await views.getByRole("button", { name: view, exact: true }).click();
    await expect(page.getByRole("heading", { name: view + " rankings", exact: true })).toBeVisible();
    await expect(views.getByRole("button", { name: view, exact: true })).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByText("Filters", { exact: true }).click();
  await expect(page.getByLabel("Period")).toBeVisible();
  await expect(page.getByRole("group", { name: "Leaderboard filters" }).getByRole("combobox", { name: "Position" })).toBeVisible();
  const monthly = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === "/api/stats/awards" && url.searchParams.has("month");
  });
  const yearly = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === "/api/stats/awards" && !url.searchParams.has("month");
  });
  await views.getByRole("button", { name: "Awards", exact: true }).click();
  const awardsResponses = await Promise.all([monthly, yearly]);
  expect(awardsResponses.every(response => response.ok())).toBe(true);
  await expect(page.getByRole("heading", { name: "Player of the Month", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Player of the Year", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Past winners" })).toBeVisible();
  await page.getByRole("button", { name: "View all-time records" }).click();
  await expect(page.getByRole("heading", { name: "Historic seasons" })).toBeVisible();
});

test("the real Companion opens voting and returns to Home", async ({ page }, info) => {
  const mobile = info.project.name.includes("mobile");
  await page.goto("/?tab=home&e2eRole=viewer");
  await expect(page.getByRole("button", { name: "GG Companion", exact: true })).toBeVisible();
  const vote = page.getByRole("button", { name: "Open vote", exact: true });
  await expect(vote).toBeVisible({ timeout: 19_000 });
  await vote.click();
  if (mobile) {
    const ballot = page.getByRole("dialog", { name: "Player of the Match" });
    await expect(ballot.getByText(seededName)).toBeVisible();
    await expect(ballot.getByRole("radio", { name: /E2E Player One/ })).toBeEnabled();
    expect(new URL(page.url()).searchParams.get("ballot")).toMatch(/^[a-f0-9]{24}$/);
    await ballot.getByRole("button", { name: "Close dialog" }).click();
    await expect(page.getByRole("heading", { name: "Matchday", exact: true })).toBeVisible();
  } else {
    const match = matchDetail(page, info);
    await expect(match.getByRole("heading", { name: "Player of the Match" })).toBeVisible();
    await closeMatch(match, info).click();
    await expect(page.getByRole("heading", { name: homeHeading(info), exact: true })).toBeVisible();
  }
});

test("the Companion opens the exact confirmed fixture from its reminder", async ({ page }, info) => {
  const club = { _id: "651000000000000000000001", name: "Home Club" };
  const fixture = { _id: "651000000000000000000002", clubAId: club._id, clubAName: club.name,
    clubBName: "Away Club", status: "accepted", source: "booked", fixtureDate: "2099-07-01" };
  await page.route("**/api/matches/pending-votes", route => route.fulfill({ json: [] }));
  await page.route("**/api/clubs/home", route => route.fulfill({ json: { currentClub: club, upcomingMatches: [fixture] } }));
  await page.route("**/api/clubs/matches", route => route.fulfill({ json: [fixture] }));
  await page.goto("/?tab=home&e2eRole=viewer");
  const shortcut = page.getByRole("button", { name: "View fixture", exact: true });
  await expect(shortcut).toBeVisible({ timeout: 19_000 });
  await shortcut.click();
  await expect(page).toHaveURL(new RegExp("section=fixtures&fixture=" + fixture._id));
  const preview = page.getByRole("dialog", { name: "Fixture preview" });
  await expect(preview).toContainText("Away Club");
  await preview.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("heading", { name: homeHeading(info), exact: true })).toBeVisible();
});

test("the account menu retains the existing Companion locker and saves its appearance", async ({ page }, info) => {
  await page.goto("/?tab=home&e2eRole=viewer");
  const openLocker = async () => {
    if (isPhone(info)) {
      await page.getByRole("button", { name: "Account menu" }).click();
      await page.getByRole("button", { name: "My account", exact: true }).click();
    } else {
      await page.getByRole("button", { name: "Account profile settings" }).click();
    }
    await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: "Companion", exact: true }).click();
  };
  await openLocker();
  await page.getByRole("combobox", { name: "Character", exact: true }).selectOption("captain");
  await page.getByRole("button", { name: "Save companion" }).click();
  await expect(page.getByText("Companion saved.")).toBeVisible();
  await page.goto("/?tab=home&e2eRole=viewer");
  await openLocker();
  await expect(page.getByRole("combobox", { name: "Character", exact: true })).toHaveValue("captain");
});

test("an old public share opens cold, retries a failed read, and shares a clean URL", async ({ page, request, context }, info) => {
  const response = await request.get("http://127.0.0.1:5000/api/matches");
  const match = (await response.json()).find(item => item.name === seededName);
  await page.route(`**/api/matches/${match._id}`, route => route.fulfill({ status: 503, json: { message: "Temporarily unavailable" } }));
  await page.goto(`/?community=${foundingCommunityId}&tab=calendar&match=${match._id}&e2eRole=guest`);
  const retry = page.getByRole("button", { name: "Retry loading match" });
  await expect(retry).toBeVisible();
  await page.unroute(`**/api/matches/${match._id}`);
  await retry.click();
  const detail = matchDetail(page, info);
  await expect(detail.getByText("E2E Player One (1)", { exact: true })).toBeVisible();
  await detail.getByText("Share match", { exact: true }).click();
  const shared = new URL(await detail.getByRole("textbox", { name: "Match link" }).inputValue());
  expect(shared.searchParams.toString()).toBe(`tab=matches&match=${match._id}`);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await detail.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(detail.getByText("Match link copied.")).toBeVisible();
});

test("recording is a separate route with guest, viewer and organizer permissions", async ({ page }, info) => {
  await page.goto(recordUrl + "&e2eRole=guest");
  await expect(page.getByText("Sign in so Matchday can check whether you have organizer access.")).toBeVisible();
  // The fixture identity stands in for the provider return, retaining the routing query.
  await page.goto(recordUrl + "&e2eRole=viewer");
  await expect(page.getByText("Recording a match requires organizer access.")).toBeVisible();
  await page.goto(recordUrl + "&e2eRole=editor");
  await expect(page.getByLabel("Match Name", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Back to matches" }).click();
  await expect(page.getByRole("heading", { name: isPhone(info) ? "Results" : "Recent Matches", exact: true })).toBeVisible();
});

test("legacy browse destinations, empty fixtures and saved appearance work at 320, 390 and desktop", async ({ page }, info) => {
  test.slow();
  test.skip(info.project.name.includes("mobile"), "This test sets each viewport explicitly.");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/clubs/matches", route => route.fulfill({ json: [] }));
  await page.goto("/?tab=record&e2eRole=guest");
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();
  await page.goto("/?tab=calendar&e2eRole=guest");
  await expect(page.getByRole("button", { name: "Calendar", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Fixtures", exact: true }).click();
  await expect(page.getByText("Nothing on the fixture board yet.")).toBeVisible();
  await page.getByRole("button", { name: "See recent results" }).click();
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ["dark", "light"]) {
      await page.goto("/?tab=home&e2eRole=guest");
      await page.getByRole("button", { name: "Account menu" }).click();
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.getByRole("combobox", { name: "Theme", exact: true }).selectOption(theme);
      await page.getByLabel("Club Gold accent").check();
      const illustration = page.getByLabel("Show Home illustration", { exact: true });
      await illustration.uncheck();
      await page.reload();
      await expect(page.getByRole("combobox", { name: "Theme", exact: true })).toHaveValue(theme);
      await expect(page.getByLabel("Club Gold accent")).toBeChecked();
      await expect(illustration).not.toBeChecked();
      await page.getByLabel("Club Gold accent").uncheck();
      await illustration.check();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden();
      await expect(page).toHaveURL(/tab=home(?:&e2eRole=guest)?$/);
      const viewMatch = page.getByRole("button", { name: "Match details", exact: true });
      await expect(viewMatch).toBeInViewport();
      const navigation = page.getByRole("navigation", { name: "Main navigation" });
      await expect(navigation.getByRole("button")).toHaveText(["Home", "Matches", "Rankings", "Players", "Clubs"]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 390) await page.screenshot({ path: info.outputPath(`home-${theme}.png`) });
      await viewMatch.click();
      await expect(page.getByRole("heading", { name: seededName })).toBeVisible();
      await expect(page.getByRole("button", { name: "E2E Player One (1)" })).toBeVisible();
      if (width === 390) await page.screenshot({ path: info.outputPath(`match-${theme}.png`) });
    }
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/?tab=home&e2eRole=guest");
  await expect(page.getByRole("heading", { name: /^Welcome to/ })).toBeVisible();
  const desktop = page.getByRole("navigation", { name: "Matchday tabs" });
  await expect(desktop.locator("button small")).toHaveText(["Home", "Record", "Leaderboard", "Calendar", "Players"]);
  await page.getByRole("button", { name: "Gold", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Gold", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "golden");
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
  await desktop.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(desktop.getByRole("button", { name: "Calendar", exact: true })).toHaveAttribute("aria-current", "page");
  await desktop.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recent Matches" })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(seededName) }).click();
  await expect(matchDetail(page, info).getByText("E2E Player One (1)", { exact: true })).toBeVisible();
});

test("organizers can save a result and Results confirms the successful write", async ({ page }, info) => {
  await page.goto(recordUrl + "&e2eRole=editor");
  await page.getByLabel("Match name").fill("E2E Match Centre Organizer Result");
  const mobile = info.project.name === "chromium-mobile";
  if (mobile) await page.getByRole("button", { name: "Continue to players" }).click();
  await page.getByRole("button", { name: "E2E Player One Side 1", exact: true }).click();
  await page.getByRole("button", { name: "E2E Player Two Side 2", exact: true }).click();
  if (mobile) await page.getByRole("button", { name: "Review match" }).click();
  const saving = page.waitForResponse(response => response.request().method() === "POST" &&
    new URL(response.url()).pathname === "/api/matches");
  await page.getByRole("button", { name: "Save Match", exact: true }).click();
  expect((await saving).ok()).toBe(true);
  const confirmation = mobile ? page.getByRole("status") : page.locator(".global-message");
  await expect(confirmation.filter({ hasText: "Match recorded." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "E2E Match Centre Organizer Result", exact: true })).toBeVisible();
});

test("mobile dock preserves the chosen ladder, roster, calendar date and result return path", async ({ page, request }, info) => {
  test.skip(!isPhone(info), "This checks the mobile dock.");
  // Record this calendar result through the real date-only API. The shared
  // pending-vote seed intentionally stores an instant and must remain voteable
  // during the hours when India's new day precedes UTC midnight.
  const api = "http://127.0.0.1:5000/api";
  const playerOne = "65a000000000000000000001";
  const playerTwo = "65a000000000000000000002";
  const headers = {
    "X-E2E-Test-Token": "gg-matchday-e2e-only-secret",
    "X-E2E-Test-Role": "editor",
    "X-E2E-Test-Player-Id": playerOne,
  };
  const calendarName = "E2E Mobile Calendar Result";
  const recordedDate = clubDateKey();
  const saved = await request.post(api + "/matches", { headers, data: {
    date: recordedDate, name: calendarName,
    teamA: { label: "Calendar Home", score: 1 }, teamB: { label: "Calendar Away", score: 0 },
    participants: [{ player: playerOne, team: "A", performanceCodes: [], ownGoals: 0 },
      { player: playerTwo, team: "B", performanceCodes: [], ownGoals: 0 }],
    events: [{ player: playerOne, type: "goal" }],
  } });
  expect(saved.status(), await saved.text()).toBe(201);
  const { match } = await saved.json();
  const day = Number(recordedDate.slice(8, 10));
  try {
    await page.goto("/?tab=players&e2eRole=guest");
    const dock = page.getByRole("navigation", { name: "Main navigation" });
    const search = page.getByRole("searchbox", { name: "Search players" });
    await search.fill("Player One");
    await dock.getByRole("button", { name: "Rankings" }).click();
    await page.getByRole("button", { name: "Defense", exact: true }).click();
    await page.getByText("Filters", { exact: true }).click();
    const filters = page.getByRole("group", { name: "Leaderboard filters" });
    const period = filters.getByRole("combobox", { name: "Period" });
    const periods = await period.locator("option").evaluateAll(options => options.map(option => option.value));
    await period.selectOption(periods[1]);
    await dock.getByRole("button", { name: "Clubs" }).click();
    await expect(page.getByRole("heading", { name: "Club football" })).toBeVisible();
    await dock.getByRole("button", { name: "Rankings" }).click();
    await expect(page.getByRole("button", { name: "Defense", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(period).toHaveValue(periods[1]);
    await dock.getByRole("button", { name: "Players" }).click();
    await expect(search).toHaveValue("Player One");
    await dock.getByRole("button", { name: "Matches" }).click();
    const views = page.getByRole("group", { name: "Matches views" });
    await views.getByRole("button", { name: "Calendar" }).click();
    const date = page.getByRole("group", { name: "Quick calendar dates" }).getByRole("button", { name: new RegExp(" " + day + "$") });
    await date.click();
    const result = page.locator(".ballers-tile-open").filter({ hasText: calendarName });
    await expect(result.locator(".ballers-tile-score")).toBeVisible();
    await result.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const position = await page.evaluate(() => window.scrollY);
    await dock.getByRole("button", { name: "Home" }).click();
    await dock.getByRole("button", { name: "Matches" }).click();
    await expect(views.getByRole("button", { name: "Calendar" })).toHaveAttribute("aria-pressed", "true");
    await expect(date).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => page.evaluate(top => Math.abs(window.scrollY - top), position)).toBeLessThanOrEqual(3);
    await result.click();
    await expect(page.getByRole("region", { name: "Final score" })).toBeInViewport();
    await page.getByRole("button", { name: "Lineups", exact: true }).click();
    const lineup = page.getByRole("region", { name: "Recorded lineups" });
    await lineup.getByRole("button", { name: /E2E Player One/ }).click();
    await expect(page).toHaveURL(/tab=players.*player=/);
    await page.goBack();
    await expect(lineup).toBeVisible();
    await closeMatch(page.getByRole("article", { name: calendarName }), info).click();
    await expect(date).toHaveAttribute("aria-pressed", "true");
    await expect(result).toBeFocused();
    await expect.poll(() => page.evaluate(top => Math.abs(window.scrollY - top), position)).toBeLessThanOrEqual(3);
  } finally {
    await request.delete(api + "/matches/" + match._id, { headers });
  }
});

test("mobile highlights show a published winner and one sheet with Back, Escape, and independent scrolling", async ({ page, request }, info) => {
  test.skip(!isPhone(info), "Quick reading sheets are phone views.");
  const results = await (await request.get("http://127.0.0.1:5000/api/matches")).json();
  const match = results.find(item => item.name === seededName);
  const player = match.participants[0].player;
  const published = { ...match, votingClosed: true, motmWinner: player._id };
  await page.route(url => url.pathname === "/api/matches" && url.searchParams.has("page"),
    route => route.fulfill({ json: [published] }));
  await page.route("**/api/matches/" + match._id, async route => {
    const response = await route.fetch();
    const { voting } = await response.json();
    await route.fulfill({ json: { match: published, voting: { ...voting, closed: true, winner: player._id } } });
  });
  const longStory = "A detailed account of the match and its player performances. ".repeat(44);
  await page.route("**/api/news?limit=6", route => route.fulfill({ json: [{
    _id: "654000000000000000000002", headline: "Matchday report", summary: longStory, match: { _id: match._id },
  }] }));
  await page.goto("/?tab=home&e2eRole=guest");
  const categories = page.getByRole("group", { name: "Highlight categories" });
  await expect(categories.getByRole("button")).toHaveText(["All", "Recent Match", "POTM", "Best Matchday", "News"]);
  await categories.getByRole("button", { name: "POTM", exact: true }).click();
  const spotlight = page.getByRole("button", { name: /Player of the Match E2E Player One/ });
  await spotlight.click();
  const winner = page.getByRole("dialog", { name: "Player of the Match", exact: true });
  await expect(winner.getByText("Finalized winner", { exact: false })).toBeVisible();
  await expect(winner.getByText("Goals", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(winner).toHaveCount(0);
  await expect(spotlight).toBeFocused();
  await categories.getByRole("button", { name: "News", exact: true }).click();
  const card = page.getByRole("button", { name: /News Matchday report/ });
  await card.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
  const position = await page.evaluate(() => window.scrollY);
  await card.click();
  const sheet = page.getByRole("dialog", { name: "News", exact: true });
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(sheet.getByRole("heading", { name: "Matchday report" })).toBeVisible();
  const body = sheet.locator(".mc-sheet-body");
  expect(await body.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
  const peekHeight = (await sheet.boundingBox()).height;
  await sheet.getByRole("button", { name: "Expand sheet" }).click();
  await expect.poll(async () => (await sheet.boundingBox()).height).toBeGreaterThan(peekHeight + 60);
  await body.evaluate(node => { node.scrollTop = 140; });
  expect(await body.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(position);
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(card).toBeFocused();
  await expect.poll(() => page.evaluate(top => Math.abs(window.scrollY - top), position)).toBeLessThanOrEqual(3);
});

test("Pip can dock without changing Companion access and yields to open sheets", async ({ page }, info) => {
  test.skip(!isPhone(info), "The Pip control is in the mobile header.");
  await page.goto("/?tab=home&e2eRole=viewer");
  const actor = page.getByRole("button", { name: "GG Companion", exact: true });
  const dock = page.getByRole("button", { name: "Dock Pip", exact: true });
  await expect(actor).toBeVisible();
  await dock.click();
  await expect(dock).toHaveAttribute("aria-pressed", "true");
  await expect(actor).toHaveCount(0);
  await dock.click();
  await expect(actor).toBeVisible();
  await page.getByRole("button", { name: "Appearance", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await expect(actor).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Appearance", exact: true })).toBeFocused();
});


test("a public club’s results and fixtures open the exact match and retain its club filter on Back", async ({ page, request }, info) => {
  test.skip(!isPhone(info), "This exercises public club browsing on the phone.");
  const api = "http://127.0.0.1:5000/api";
  const [matches, clubs] = await Promise.all(["/matches", "/clubs"].map(async resource =>
    (await request.get(api + resource)).json()));
  const result = matches.find(item => item.name === seededName);
  const club = clubs.find(item => item.name === "E2E My Club Regression FC");
  const fixture = { _id: "655000000000000000000002", clubAId: club._id, clubAName: club.name,
    clubBName: "Fixture Visitors", fixtureDate: "2099-07-01", status: "accepted", source: "booked" };
  await page.route("**/api/clubs/matches", route => route.fulfill({ json: [
    fixture, { ...fixture, _id: "655000000000000000000003", status: "completed", mainMatchId: result._id },
  ] }));
  await page.goto("/?tab=clubs&e2eRole=guest");
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: club.name, exact: true }) });
  await card.getByRole("button", { name: "Club details" }).click();
  await card.getByRole("button", { name: "Club results" }).click();
  const filter = page.getByRole("combobox", { name: "Club", exact: true });
  await expect(filter).toHaveValue(club._id);
  await page.getByRole("button", { name: new RegExp(seededName) }).click();
  const detail = matchDetail(page, info);
  await expect(detail.getByRole("region", { name: "Final score" })).toBeVisible();
  await expect(page).toHaveURL(new RegExp("match=" + result._id));
  await closeMatch(detail, info).click();
  await expect(filter).toHaveValue(club._id);
  await page.goBack();
  await card.getByRole("button", { name: "Club fixtures" }).click();
  await expect(filter).toHaveValue(club._id);
  await page.getByRole("button", { name: /Upcoming fixture.*Fixture Visitors/ }).click();
  await expect(page).toHaveURL(new RegExp("section=fixtures&fixture=" + fixture._id));
  await page.getByRole("dialog", { name: "Fixture preview" }).getByRole("button", { name: "Close dialog" }).click();
  await expect(filter).toHaveValue(club._id);
});
