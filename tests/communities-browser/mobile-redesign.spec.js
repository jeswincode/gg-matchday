import { test, expect } from "@playwright/test";
import localTestConfig from "../../playwright.config.js";

const localTestToken = localTestConfig.webServer[0].env.E2E_TEST_AUTH_SECRET;

test("Ballers mobile connects the feed, match views, player tools, recorder and permanent Clubs tab", async ({ page, request }, info) => {
  test.skip(info.project.name !== "chromium-mobile");
  test.setTimeout(90_000);
  const identity = await request.patch("http://127.0.0.1:5000/api/communities/me", {
    headers: { "X-E2E-Test-Token": localTestToken, "X-E2E-Test-Role": "editor",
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
  const highlights = page.getByRole("region", { name: "Matchday highlights" });
  const highlightsDialog = page.getByRole("dialog", { name: "GG Matchday highlights" });
  await expect(highlightsDialog).toHaveCount(0);
  await page.getByRole("button", { name: /^Matchday Recap/ }).click();
  await expect(highlightsDialog).toBeVisible();
  await expect.poll(() => highlightsDialog.evaluate(node => [node.offsetWidth, node.offsetHeight])).toEqual([320, 700]);
  await expect(highlights.getByText("Latest News", { exact: true })).toHaveCount(0);
  await highlights.getByRole("button", { name: "Featured match", exact: true }).click();
  await expect(highlights.getByRole("heading", { name: "The Best Football Match" })).toBeVisible();
  await page.getByRole("button", { name: "Close highlights" }).click();
  await expect(highlightsDialog).toHaveCount(0);
  await expect(dock.getByRole("button")).toHaveText(["Home", "Matches", "Squad", "Clubs"]);
  const box = await dock.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  await expect(page.getByRole("region", { name: "Matchday overview" })).toBeVisible();
  await expect(page.locator(".ballers-home-journal").getByRole("heading", { name: "GG Matchday", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Latest result" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Latest News" })).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(dock).not.toHaveAttribute("data-scroll-hidden", "");
  await page.evaluate(() => window.scrollTo({ top: 440, behavior: "instant" }));
  await expect(dock).toHaveAttribute("data-scroll-hidden", "");
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(scrolled).toBeGreaterThan(160);
  await page.evaluate(y => window.scrollTo({ top: y - 15, behavior: "instant" }), scrolled);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrolled - 15);
  await expect(dock).toHaveAttribute("data-scroll-hidden", "");
  await page.evaluate(y => window.scrollTo({ top: y - 115, behavior: "instant" }), scrolled);
  await expect(dock).not.toHaveAttribute("data-scroll-hidden", "");
  await page.getByRole("button", { name: /^Matchday Recap/ }).click();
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
  await expect(highlightsDialog).toBeVisible();
  await page.getByRole("button", { name: "Close highlights" }).click();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(dock.getByRole("button", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  await page.evaluate(() => {
    window.observedFades = [];
    const observer = new MutationObserver(() => {
      const fade = document.querySelector(".ballers-page-fade");
      if (!fade || window.observedFades.at(-1)?.phase === fade.dataset.phase) return;
      window.observedFades.push({ phase: fade.dataset.phase, tab: document.querySelector("[data-ballers-tab]")?.dataset.ballersTab,
        opacity: getComputedStyle(fade).opacity });
      if (fade.dataset.phase === "in") observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-phase"] });
  });
  await dock.getByRole("button", { name: "Matches", exact: true }).click();
  await expect(page.getByRole("group", { name: "Quick calendar dates" })).toBeVisible();
  await expect(page.locator(".calendar-grid")).toBeHidden();
  await page.locator(".ballers-matte-month").click();
  await expect(page.locator(".calendar-grid")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.observedFades)).toEqual([
    expect.objectContaining({ phase: "out", tab: "home" }),
    { phase: "blank", tab: "home", opacity: "1" },
    expect.objectContaining({ phase: "in", tab: "calendar" }),
  ]);
  await expect(page.getByRole("group", { name: "Matches views" })).toBeVisible();
  const fixtureDay = new Date(Date.now() + 864e5);
  if (fixtureDay.getUTCMonth() !== new Date().getUTCMonth()) await page.getByRole("button", { name: "Next month" }).click();
  await page.locator('.calendar-day[data-upcoming]').click();
  await page.locator(".calendar-card").evaluate(card => window.scrollTo({ top: card.getBoundingClientRect().bottom + window.scrollY, behavior: "instant" }));
  await expect(page.getByRole("group", { name: "Quick calendar dates" })).toBeVisible();
  await expect(page.locator(".ballers-calendar-quick")).toHaveCSS("position", "sticky");
  await page.getByRole("button", { name: /Upcoming fixture Test Home Test Away/ }).click();
  const preview = page.getByRole("dialog", { name: "Fixture preview" });
  await expect(preview.getByText("Draw", { exact: true })).toBeVisible();
  await expect(preview.locator('img[src="/ballers-mark.png"]')).toBeVisible();
  await preview.getByRole("button", { name: "Open fixed odds" }).click();
  await expect(page.getByLabel("Booked fixture")).toHaveValue("fixture-test");
  await page.getByRole("button", { name: "← Matchday" }).click();
  await expect(dock).toBeVisible();
  await page.unrouteAll({ behavior: "wait" });
  await dock.getByRole("button", { name: "Squad", exact: true }).click();
  await page.getByRole("button", { name: "Starting XI", exact: true }).click();
  await expect(page.getByRole("region", { name: "Starting XI" })).toBeVisible();
  const pitch = page.getByRole("group", { name: "4-3-3 football formation" });
  await expect(pitch.getByRole("button").first().locator(".ballers-player-avatar")).toHaveText(/\S/);
  await expect(pitch.locator(".gg-lineup-empty .gg-lineup-position").first()).toHaveCSS("border-radius", "50%");
  await expect(page.getByText("How it works", { exact: false })).toBeVisible();
  await expect(page.getByText("Add Player", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Roster", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search players" }).fill("E2E Player One");
  await page.locator(".player-profile-row").filter({ hasText: "E2E Player One" }).click();
  await expect(page.getByRole("heading", { name: "How good is E2E Player One?" })).toBeVisible();
  await page.getByRole("button", { name: "Career", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recent match activity" })).toBeVisible();
  await page.getByRole("button", { name: "About", exact: true }).click();
  await expect(page.getByText("Preferred Foot", { exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.getByRole("button", { name: /Back to Squad/ }).click();
  const squad = page.getByRole("group", { name: "Squad views" });
  await squad.getByRole("button", { name: "Rankings", exact: true }).click();
  const categories = page.getByRole("group", { name: "Ranking categories" });
  for (const [label, heading] of [["Attack", "Best Offensive"], ["Defense", "Best Defensive"], ["Overall", "Rankings"]]) {
    await categories.getByRole("button", { name: label, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  }
  await squad.getByRole("button", { name: "Awards", exact: true }).click();
  const honours = page.locator("#squad-awards");
  await expect(honours.getByText(/^Current leader/)).toHaveCount(2);
  await expect(honours.getByRole("heading", { name: "Player of the Month", exact: true }).first()).toBeVisible();
  await expect(honours.getByRole("heading", { name: "Player of the Year", exact: true }).first()).toBeVisible();
  await expect(honours.getByRole("heading", { name: "Past winners" })).toBeVisible();
  await honours.getByRole("button", { name: "View all-time records" }).click();
  await expect(honours.getByRole("heading", { name: "Historic seasons" })).toBeVisible();
  await squad.getByRole("button", { name: "Rankings", exact: true }).click();
  const accountShortcut = page.locator(".ballers-player-directory").getByRole("button", {name:"Account shortcuts"});
  const accountState = await page.evaluate(() => {
    const directory = document.querySelector(".ballers-player-directory");
    return {
      tab: document.querySelector("[data-ballers-tab]")?.dataset.ballersTab,
      directoryVisible: Boolean(directory?.getClientRects().length),
      shortcutsInDirectory: directory?.querySelectorAll(".ballers-account-trigger").length,
      signedInControlPresent: Boolean(document.querySelector(".gg-account-avatar")),
    };
  });
  await expect(accountShortcut, JSON.stringify(accountState)).toBeVisible();
  await accountShortcut.click();
  await page.getByRole("button", { name: "Account settings", exact: true }).click();
  const profile = page.getByRole("dialog", { name: "Account profile settings" });
  await expect.poll(() => profile.evaluate(node => [node.offsetWidth, node.offsetHeight])).toEqual([320, 700]);
  await profile.getByRole("button", { name: "Appearance", exact: true }).click();
  await profile.getByRole("button", { name: "Light", exact: true }).click();
  await expect(page.locator("html")).toHaveCSS("--signature-base", "#e4dcc1");
  await profile.getByRole("button", { name: "Close dialog" }).click();
  const rankings = page.getByRole("region", { name: "Player rankings" });
  await expect(rankings).toBeVisible();
  await expect(rankings.getByRole("button", { name: /E2E Player One/ }).locator(".ballers-player-avatar")).toHaveText("E");
  await expect(page.getByRole("table", { name: "Player ranking statistics" })).toHaveCount(0);
  await rankings.getByRole("button", { name: /E2E Player One/ }).click();
  await expect(page.getByRole("heading", { name: "How good is E2E Player One?" })).toBeVisible();
  await page.getByRole("button", { name: /Back to Rankings/ }).click();
  await expect(rankings).toBeVisible();
  await dock.getByRole("button", { name: "Matches", exact: true }).click();
  await page.getByRole("button", { name: "+ Record", exact: true }).click();
  await expect(page.locator("[data-ballers-tab]")).toHaveAttribute("data-ballers-tab", "record");
  await expect(page.locator(".ballers-page-fade")).toHaveCount(0);
  const recordedMatchName = "Mobile recorder test " + Date.now();
  await page.getByRole("textbox", { name: "Match name" }).fill(recordedMatchName);
  await page.getByRole("button", { name: "Continue to players" }).click();
  await page.getByRole("button", { name: "E2E Player One Side 1", exact: true }).click();
  await page.getByRole("button", { name: /^(E2E|Updated) Player Two Side 2$/ }).click();
  const addGoal = page.getByRole("button", { name: "Add goals for E2E Player One", exact: true });
  await addGoal.evaluate(button => button.scrollIntoView({ block: "center", behavior: "instant" }));
  await addGoal.click();
  await page.getByRole("button", { name: "Review match" }).click();
  await expect(page.locator(".ballers-record-review")).toContainText(recordedMatchName);
  await page.getByRole("button", { name: "Save Match", exact: true }).click();
  await expect(page.getByText("Match recorded.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to players" })).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(page.locator(".gg-companion-stage")).not.toHaveCSS("clip-path", "none");
  await dock.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: /^Matchday Recap/ }).click();
  const tiles = highlights.locator(".ballers-highlight-page").first().locator(".ballers-match-tile");
  await expect(tiles.nth(0)).toHaveCSS("background-color", "rgb(17, 20, 22)");
  await expect(tiles.nth(1)).toHaveCSS("background-color", "rgb(17, 20, 22)");
  await expect(tiles.nth(1)).toHaveCSS("color", "rgb(241, 243, 244)");
  await highlights.getByRole("list").getByRole("button", { name: new RegExp(recordedMatchName) }).click();
  await expect(match.locator(".gg-match-score > b")).toContainText("1");
  await match.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Close highlights" }).click();
  await expect(highlightsDialog).toHaveCount(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const reveal = page.locator(".ballers-page-fade");
  const clubs = dock.getByRole("button", { name: "Clubs", exact: true });
  await expect.poll(() => clubs.evaluate(button => {
    const rect = button.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return button.contains(hit);
  })).toBe(true);
  await clubs.click();
  await expect(page.getByRole("heading", { name: "Club Hub", exact: true })).toBeVisible();
  await expect(page.locator(".clubs-app")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const clubDock = page.getByRole("navigation", { name: "Clubs navigation" });
  await expect(page.getByRole("navigation", { name: "Ballers tabs" }).getByRole("button")).toHaveText(["Home", "Matches", "Squad", "Clubs"]);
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
