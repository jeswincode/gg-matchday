import { test, expect } from "@playwright/test";
import localTestConfig from "../../playwright.config.js";
import { clubDateKey } from "../../src/features/clubs/clubPresentation.js";

const localTestToken = localTestConfig.webServer[0].env.E2E_TEST_AUTH_SECRET;
const fixtureId = "651000000000000000000002";
const homeId = "651000000000000000000003";
const awayId = "651000000000000000000004";

test("the mobile match centre keeps calendar dates, fixed odds, rankings and honours reachable", async ({ page, request }, info) => {
  test.skip(info.project.name !== "chromium-mobile");
  test.slow();
  const identity = await request.patch("http://127.0.0.1:5000/api/communities/me", {
    headers: { "X-E2E-Test-Token": localTestToken, "X-E2E-Test-Role": "editor",
      "X-E2E-Test-Player-Id": "65a000000000000000000001" },
    data: { username: "mobile_recorder_test" },
  });
  expect(identity.ok()).toBe(true);
  await page.setViewportSize({ width: 320, height: 700 });
  // This test verifies navigation, not showcase motion (covered separately).
  await page.emulateMedia({ reducedMotion: "reduce" });
  const videoRequests = [];
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("request", request => {
    if (request.resourceType() === "media" || new URL(request.url()).pathname === "/ggmatchdaybg.mp4") videoRequests.push(request.url());
  });
  const now = Date.now();
  const todayKey = clubDateKey(now);
  const fixtureDay = new Date(now + 864e5);
  const fixtureKey = clubDateKey(fixtureDay);
  const fixtureDateNumber = Number(fixtureKey.slice(-2));
  await page.route(url => url.pathname.endsWith("/clubs/matches"), route => route.fulfill({ json: [{
    _id: fixtureId, clubAId: homeId, clubBId: awayId, status: "accepted",
    fixtureDate: fixtureKey, scheduledAt: fixtureDay.toISOString(),
    prediction: { clubAPercent: 55, clubBPercent: 45 },
  }] }));
  await page.route(url => url.pathname.endsWith("/clubs"), route => route.fulfill({ json: [
    { _id: homeId, name: "Test Home", logoUrl: "/ballers-mark.png" },
    { _id: awayId, name: "Test Away" },
  ] }));
  await page.route(url => url.pathname.endsWith("/clubs/fixed-odds/" + fixtureId), route => route.fulfill({ json: {
    confirmedLineups: 0, history: [0, 0], playerGroups: [],
    selections: [
      { key: "home", name: "Test Home", market: "result", probability: .5, odds: 1.8 },
      { key: "draw", name: "Draw", market: "result", probability: .2, odds: 4.5 },
      { key: "away", name: "Test Away", market: "result", probability: .3, odds: 3 },
    ],
  } }));

  await page.goto("/?e2eRole=editor&tab=home");
  const dock = page.getByRole("navigation", { name: "Main navigation" });
  await expect(dock).toHaveCount(0);
  const details = page.getByRole("button", { name: "View match", exact: true });
  await details.scrollIntoViewIfNeeded();
  await expect(details).toBeInViewport();
  await details.click();
  await expect(page.getByRole("region", { name: "Final score" })).toBeVisible();
  await page.getByRole("button", { name: "Match stats", exact: true }).click();
  await expect(page.locator("#bl-report-recap")).toBeInViewport();
  await page.getByRole("button", { name: "Ratings", exact: true }).click();
  await expect(page.getByRole("region", { name: "Recorded lineups" })).toBeInViewport();
  await page.getByRole("button", { name: "← Back", exact: true }).click();
  await expect(page.getByRole("region", { name: "Matchday moments" })).toBeVisible();

  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  const quickDates = page.getByRole("group", { name: "Quick calendar dates" });
  await expect(quickDates).toBeVisible();
  await expect(page.locator(".calendar-grid")).toBeHidden();
  await page.locator(".ballers-matte-month").click();
  await expect(page.locator(".calendar-grid")).toBeVisible();
  if (fixtureKey.slice(0, 7) !== todayKey.slice(0, 7)) await page.getByRole("button", { name: "Next month" }).click();
  await quickDates.getByRole("button", { name: new RegExp(" " + fixtureDateNumber + "$") }).click();
  const kickoff = page.locator(".bl-match-fixture-row").filter({ hasText: "Test Home" }).filter({ hasText: "Test Away" });
  await kickoff.click();
  const preview = page.getByRole("dialog", { name: "Fixture preview" });
  await expect(preview.getByText("Draw", { exact: true })).toBeVisible();
  await expect(preview.locator('img[src="/ballers-mark.png"]')).toBeVisible();
  await preview.getByRole("button", { name: "Close dialog" }).click();
  await expect(quickDates.getByRole("button", { name: new RegExp(" " + fixtureDateNumber + "$") })).toHaveAttribute("aria-pressed", "true");
  await kickoff.click();
  await preview.getByRole("button", { name: "Open fixed odds" }).click();
  await expect(page.getByLabel("Booked fixture")).toHaveValue(fixtureId);
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "clubs");

  const tabs = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  const openTab = name => tabs.getByRole("button", { name, exact: true }).tap();
  const deepLink = query => page.goto("/?e2eRole=editor&" + query);
  await openTab("Rankings");
  await page.getByRole("button", { name: "Squad", exact: true }).tap();
  await expect(page.getByRole("group", { name: "Players views" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Starting XI" })).toBeVisible();
  await page.getByRole("link", { name: "Player ratings", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search players" }).fill("E2E Player One");
  await page.getByRole("list", { name: "Community players" }).getByRole("button", { name: /E2E Player One/ }).click();
  await expect(page.getByRole("heading", { name: "E2E Player One", level: 2, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Stats & history", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recent match activity" })).toBeVisible();
  await page.getByRole("button", { name: /Back to Squad$/ }).click();
  await expect(page.getByRole("searchbox", { name: "Search players" })).toHaveValue("E2E Player One");

  await openTab("Rankings");
  for (const [label, heading] of [["Attack", "Attack rankings"], ["Defence", "Defense rankings"], ["Overall", "Player rankings"]]) {
    await page.getByRole("group", { name: "Ranking categories" }).getByRole("button", { name: label }).tap();
    await expect(page.getByRole("heading", { name: heading, level: 2, exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Hall of Fame", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Historic seasons" })).toBeVisible();
  await expect(page.getByText("Ballers Hall of Honours", { exact: true })).toHaveCount(0);
  await page.getByText("Season awards", { exact: true }).click();
  const currentHonours = page.getByRole("region", { name: "Current honours" });
  await expect(currentHonours.getByText("Player of the Month", { exact: true })).toBeVisible();
  await expect(currentHonours.getByText("Player of the Year", { exact: true })).toBeVisible();
  await deepLink("tab=players&section=ratings");
  await expect(page.getByRole("heading", { name: "Player ratings", exact: true })).toBeVisible();
  await deepLink("tab=rankings&section=votes");
  await expect(page.getByRole("heading", { name: "Player of the Match voting" })).toBeVisible();
  await deepLink("tab=clubs&section=playerDesk");
  await expect(page.getByRole("heading", { name: "My Player", exact: true })).toBeVisible();
  await deepLink("tab=clubs&section=betting");
  await page.getByRole("button", { name: "Settled", exact: true }).click();
  await expect(page.getByRole("button", { name: "Settled", exact: true })).toHaveAttribute("aria-pressed", "true");
  await deepLink("tab=clubs&section=bookings");
  await expect(page.locator("#clubs-match-center")).toBeVisible();
  await deepLink("tab=clubs&section=myClub");
  await expect(page).toHaveURL(url => url.searchParams.get("section") === "myClub");
  await deepLink("tab=clubs&section=overview");
  const clubTools = page.getByRole("group", { name: "Club sections" });
  await expect(clubTools.getByRole("button", { name: "Market", exact: true })).toBeVisible();
  await expect(clubTools.getByRole("button", { name: "Calendar", exact: true })).toHaveCount(0);
  await deepLink("tab=players&player=65a000000000000000000001");
  await expect(page.getByRole("heading", { name: "E2E Player One", level: 2, exact: true })).toBeVisible();
  await expect(dock).toHaveCount(0);
  expect(videoRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
