import { test, expect } from "@playwright/test";

test("Ballers mobile connects the feed, match views, player tools, recorder and permanent Clubs tab", async ({ page, request }, info) => {
  test.skip(info.project.name !== "chromium-mobile");
  test.setTimeout(90_000);
  const identity = await request.patch("http://127.0.0.1:5000/api/communities/me", {
    headers: { "X-E2E-Test-Token": "gg-matchday-e2e-only-secret", "X-E2E-Test-Role": "editor",
      "X-E2E-Test-Player-Id": "65a000000000000000000001" },
    data: { username: "mobile_recorder_test" },
  });
  expect(identity.ok()).toBe(true);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const videoRequests = [];
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("request", request => {
    if (request.resourceType() === "media" || new URL(request.url()).pathname === "/ggmatchdaybg.mp4") {
      videoRequests.push(request.url());
    }
  });
  await page.route(url => url.pathname.endsWith("/clubs/matches"), route => route.fulfill({ json: [{
    _id: "fixture-test", clubAId: "home-test", clubBId: "away-test", status: "accepted",
    fixtureDate: new Date(Date.now() + 864e5).toISOString().slice(0, 10),
    scheduledAt: new Date(Date.now() + 864e5).toISOString(),
    prediction: { clubAPercent: 55, clubBPercent: 45 },
  }] }));
  await page.route(url => url.pathname.endsWith("/clubs"), route => route.fulfill({ json: [
    { _id: "home-test", name: "Test Home", logoUrl: "/ballers-mark.png" }, { _id: "away-test", name: "Test Away" },
  ] }));
  await page.route(url => url.pathname.endsWith("/clubs/fixed-odds/fixture-test"), route => route.fulfill({ json: {
    confirmedLineups: 0, history: [0, 0], playerGroups: [],
    selections: [
      { key: "home", name: "Test Home", market: "result", probability: .5, odds: 1.8 },
      { key: "draw", name: "Draw", market: "result", probability: .2, odds: 4.5 },
      { key: "away", name: "Test Away", market: "result", probability: .3, odds: 3 },
    ],
  } }));
  const identityLoad = Promise.withResolvers();
  await page.route(url => url.pathname.endsWith("/communities/me"), async route => {
    await identityLoad.promise;
    await route.continue();
  }, { times: 1 });
  try {
    await page.goto("/?e2eRole=editor&tab=home", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("status", { name: "Loading Ballers" }).locator("img"))
      .toHaveAttribute("src", "/ballers-mark.png");
  } finally {
    identityLoad.resolve();
  }
  const dock = page.getByRole("navigation", { name: "Matchday tabs" });
  await expect(dock.getByRole("button")).toHaveText(["Home", "Record", "Leaderboard", "Calendar", "Players", "Clubs"]);
  const box = await dock.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  const highlights = page.getByRole("region", { name: "Matchday highlights" });
  await expect(page.getByRole("region", { name: "Matchday overview" })).toBeVisible();
  await highlights.getByRole("button", { name: "Featured match", exact: true }).click();
  await expect(highlights.getByRole("heading", { name: "The Best Football Match" })).toBeVisible();
  await highlights.getByRole("button", { name: "Recent matches", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome to GG Matchday" })).toBeVisible();
  await expect(page.getByText("MATCHDAY MOMENT")).toBeVisible();
  await highlights.getByRole("heading", { name: "GG Matchday", exact: true }).waitFor();
  await highlights.locator(".ballers-highlight-page").first().locator(".ballers-tile-open").first().click();
  const match = page.getByRole("dialog");
  await expect(match.locator(".gg-match-score > b")).toBeVisible();
  await expect.poll(async () => Math.round((await match.boundingBox()).width)).toBe(320);
  await expect.poll(async () => Math.round((await match.boundingBox()).height)).toBe(700);
  await expect(match.getByRole("button", { name: "Timeline", exact: true })).toHaveCount(0);
  await match.getByRole("button", { name: "Stats", exact: true }).click();
  await expect(match.getByRole("heading", { name: "Player performances" })).toBeVisible();
  await match.getByRole("button", { name: "Lineups", exact: true }).click();
  await expect(match.getByRole("region", { name: "Recorded lineups" })).toBeVisible();
  await match.getByRole("button", { name: "Close dialog" }).click();
  await expect(dock.getByRole("button", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  await dock.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page.locator(".calendar-grid")).toBeVisible();
  await expect(page.getByRole("group", { name: "Quick calendar dates" })).toBeVisible();
  await expect(page.locator(".ballers-calendar-quick")).toHaveCSS("position", "sticky");
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await page.getByRole("button", { name: /Confirmed fixture Test Home Test Away/ }).click();
  const preview = page.getByRole("dialog", { name: "Fixture preview" });
  await expect(preview.getByText("Draw", { exact: true })).toBeVisible();
  await expect(preview.locator('img[src="/ballers-mark.png"]')).toBeVisible();
  await preview.getByRole("button", { name: "Open fixed odds" }).click();
  await expect(page.getByLabel("Booked fixture")).toHaveValue("fixture-test");
  await page.getByRole("button", { name: "← Matchday" }).click();
  await expect(dock).toBeVisible();
  await page.unrouteAll({ behavior: "wait" });
  await dock.getByRole("button", { name: "Players", exact: true }).click();
  await expect(page.getByRole("region", { name: "Starting XI" })).toBeVisible();
  const pitch = page.getByRole("group", { name: "4-3-3 football formation" });
  await expect(pitch.locator(".gg-lineup-empty .gg-lineup-position").first()).toHaveCSS("border-radius", "50%");
  await page.getByRole("button", { name: "Directory", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search players" }).fill("E2E Player One");
  await page.locator(".player-profile-row").filter({ hasText: "E2E Player One" }).click();
  await expect(page.getByRole("heading", { name: "How good is E2E Player One?" })).toBeVisible();
  await page.getByRole("button", { name: "Career", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recent match activity" })).toBeVisible();
  await page.getByRole("button", { name: "About", exact: true }).click();
  await expect(page.getByText("Preferred Foot", { exact: true })).toBeVisible();
  await dock.getByRole("button", { name: "Leaderboard", exact: true }).click();
  const rankings = page.getByRole("region", { name: "Player rankings" });
  await expect(rankings).toBeVisible();
  await expect(page.getByRole("table", { name: "Player ranking statistics" })).toHaveCount(0);
  await rankings.getByRole("button", { name: /E2E Player One/ }).click();
  await expect(page.getByRole("heading", { name: "How good is E2E Player One?" })).toBeVisible();
  await dock.getByRole("button", { name: "Record", exact: true }).click();
  await page.getByRole("textbox", { name: "Match name" }).fill("Mobile recorder test");
  await page.getByRole("button", { name: "Continue to players" }).click();
  await page.getByRole("button", { name: "E2E Player One Side 1", exact: true }).click();
  await page.getByRole("button", { name: /^(E2E|Updated) Player Two Side 2$/ }).click();
  const addGoal = page.getByRole("button", { name: "Add goals for E2E Player One", exact: true });
  await addGoal.evaluate(button => button.scrollIntoView({ block: "center", behavior: "instant" }));
  await addGoal.click();
  await page.getByRole("button", { name: "Review match" }).click();
  await expect(page.getByText("Mobile recorder test", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Save Match", exact: true }).click();
  await expect(page.getByText("Match recorded.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to players" })).toBeVisible();
  await dock.getByRole("button", { name: "Home", exact: true }).click();
  await highlights.getByRole("list").getByRole("button", { name: /Mobile recorder test/ }).click();
  await expect(match.locator(".gg-match-score > b")).toContainText("1");
  await match.getByRole("button", { name: "Close dialog" }).click();
  const reveal = page.locator(".ballers-workspace-reveal");
  await Promise.all([
    reveal.waitFor({ state: "visible" }),
    dock.getByRole("button", { name: "Clubs", exact: true }).click(),
  ]);
  await expect(page.getByRole("heading", { name: "Club Hub", exact: true })).toBeVisible();
  const clubDock = page.getByRole("navigation", { name: "Clubs navigation" });
  await expect(clubDock.getByRole("button", { name: "Market", exact: true })).toBeVisible();
  await clubDock.getByRole("button", { name: "More" }).click();
  await expect(clubDock.getByRole("button", { name: "Betting", exact: true })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "← Matchday" }).click();
  await expect(dock.getByRole("button", { name: "Clubs", exact: true })).toBeVisible();
  await expect(reveal).toHaveCount(0);
  expect(videoRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
