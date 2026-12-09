import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const seededName = "E2E Rating Explanation Match";
const recordUrl = "/?tab=matches&action=record";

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
  await page.getByRole("button", { name: /Matchday recap/ }).click();
  await expect(page.getByRole("heading", { name: "Match recap", exact: true })).toBeVisible();
});

test("a failed Home vote keeps the reminder and a recorded vote clears that reminder", async ({ page }, info) => {
  test.skip(!info.project.name.includes("mobile"), "Touchline workflows apply to the phone layout.");
  const role = "e2eRole=editor&e2ePlayerId=65a000000000000000000002";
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

test("Back restores a filtered and scrolled results list", async ({ page, request }) => {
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
  await expect(page.getByRole("region", { name: "Final score" })).toBeVisible();
  await page.getByRole("button", { name: "← Back", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Season" })).toHaveValue(season);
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
    const match = page.getByRole("article", { name: seededName });
    await expect(match.getByRole("heading", { name: "Player of the Match" })).toBeVisible();
    await match.getByRole("button", { name: "← Back" }).click();
    await expect(page.getByRole("heading", { name: "Match centre", exact: true })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: info.project.name.includes("mobile") ? "Matchday" : "Match centre", exact: true })).toBeVisible();
});

test("the account menu retains the existing Companion locker and saves its appearance", async ({ page }) => {
  await page.goto("/?tab=home&e2eRole=viewer");
  const openLocker = async () => {
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "My account", exact: true }).click();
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

test("an old public share opens cold, retries a failed read, and shares a clean URL", async ({ page, request, context }) => {
  const response = await request.get("http://127.0.0.1:5000/api/matches");
  const match = (await response.json()).find(item => item.name === seededName);
  await page.route(`**/api/matches/${match._id}`, route => route.fulfill({ status: 503, json: { message: "Temporarily unavailable" } }));
  await page.goto(`/?community=${foundingCommunityId}&tab=calendar&match=${match._id}&e2eRole=guest`);
  const retry = page.getByRole("button", { name: "Retry loading match" });
  await expect(retry).toBeVisible();
  await page.unroute(`**/api/matches/${match._id}`);
  await retry.click();
  const detail = page.getByRole("article", { name: seededName });
  await expect(detail.getByRole("button", { name: "E2E Player One (1)" })).toBeVisible();
  await detail.getByText("Share match", { exact: true }).click();
  const shared = new URL(await detail.getByRole("textbox", { name: "Match link" }).inputValue());
  expect(shared.searchParams.toString()).toBe(`tab=matches&match=${match._id}`);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await detail.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(detail.getByText("Match link copied.")).toBeVisible();
});

test("recording is a separate route with guest, viewer and organizer permissions", async ({ page }) => {
  await page.goto(recordUrl + "&e2eRole=guest");
  await expect(page.getByText("Sign in so Matchday can check whether you have organizer access.")).toBeVisible();
  // The fixture identity stands in for the provider return, retaining the routing query.
  await page.goto(recordUrl + "&e2eRole=viewer");
  await expect(page.getByText("Recording a match requires organizer access.")).toBeVisible();
  await page.goto(recordUrl + "&e2eRole=editor");
  await expect(page.getByLabel("Match Name", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Back to matches" }).click();
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();
});

test("legacy browse destinations, empty fixtures and saved appearance work at 320, 390 and desktop", async ({ page }, info) => {
  test.slow();
  test.skip(info.project.name.includes("mobile"), "This test sets each viewport explicitly.");
  await page.route("**/api/clubs/matches", route => route.fulfill({ json: [] }));
  await page.goto("/?tab=record&e2eRole=guest");
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();
  await page.goto("/?tab=calendar&e2eRole=guest");
  await expect(page.getByRole("button", { name: "Calendar", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Fixtures", exact: true }).click();
  await expect(page.getByText("Nothing on the fixture board yet.")).toBeVisible();
  await page.getByRole("button", { name: "See recent results" }).click();
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();

  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 844 });
    for (const theme of ["dark", "light"]) {
      await page.goto("/?tab=home&e2eRole=guest");
      await page.getByRole("button", { name: "Account menu" }).click();
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.getByRole("combobox", { name: "Theme", exact: true }).selectOption(theme);
      await page.getByLabel("Club Gold accent").check();
      const illustration = page.getByLabel(width < 768 ? "Show Home illustration" : "Show Gaffer", { exact: true });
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
      const viewMatch = page.getByRole("button", { name: width < 768 ? "Match details" : "View match", exact: true });
      await expect(viewMatch).toBeInViewport();
      const navigation = page.getByRole("navigation", { name: "Main navigation" });
      await expect(navigation.getByRole("button")).toHaveCount(5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 390) await page.screenshot({ path: info.outputPath(`home-${theme}.png`) });
      await viewMatch.click();
      await expect(page.getByRole("heading", { name: seededName })).toBeVisible();
      await expect(page.getByRole("button", { name: "E2E Player One (1)" })).toBeVisible();
      if (width === 390) await page.screenshot({ path: info.outputPath(`match-${theme}.png`) });
    }
  }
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
  const confirmation = mobile ? page.getByRole("status") : page.locator(".mc-gaffer");
  await expect(confirmation.filter({ hasText: "Match recorded." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "E2E Match Centre Organizer Result", exact: true })).toBeVisible();
});
