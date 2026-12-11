import { test, expect } from "@playwright/test";
import { enterSignedInMatchday, mainNavigation, openCalendar, openAdmin, clubNavigation, isPhone,
  rankingsTab, matchesTab, openStartingXI } from "./entry-helpers.js";

async function stubPublicApi(page, leaderboard = []) {
  await page.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    let body = [];
    if (url.pathname.endsWith("/stats/leaderboard")) {
      body = { leaderboard, offensive: [], defensive: [] };
    } else if (url.pathname.endsWith("/stats/awards")) {
      body = { winner: null, awards: [], provisional: true };
    } else if (url.pathname.endsWith("/stats/award-history")) {
      body = { awards: [], years: [] };
    } else if (url.pathname.endsWith("/stats/overview")) {
      body = { players: 0, matches: 0, goals: 0 };
    } else if (url.pathname.endsWith("/calendar")) {
      body = { matches: [] };
    } else if (url.pathname.endsWith("/stats/hall-of-fame")) {
      body = { records: [], awards: [], years: [] };
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}

async function enterGuestMatchday(page) {
  await page.goto("/?e2eRole=guest");
  await enterSignedInMatchday(page);
  await expect(rankingsTab(page)).toBeVisible();
}

test("Calendar marks today separately from the selected date and the footer clears the dock", async ({ page }) => {
  await stubPublicApi(page);
  await enterGuestMatchday(page);
  const dock = mainNavigation(page);
  await openCalendar(page);
  const monthToggle = page.locator(".ballers-matte-month");
  if (await monthToggle.isVisible()) await monthToggle.click();
  const dates = page.locator(".calendar-grid");
  const today = dates.locator('[aria-current="date"]');
  await today.click();
  await expect(today).toHaveAttribute("aria-pressed", "true");
  await dates.locator("button:enabled:not([aria-current])").first().click();
  await expect(today).toHaveAttribute("aria-pressed", "false");
  await expect(today).toHaveCSS("box-shadow", /inset/);
  await page.getByRole("button", { name: "Next month", exact: true }).click();
  await expect(today).toHaveCount(0);
  await page.getByRole("button", { name: "Previous month", exact: true }).click();
  await expect(today).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const credit = page.locator(".pr-footer strong");
  await expect(credit).toBeInViewport();
  const creditBox = await credit.boundingBox();
  if (await dock.evaluate(node => getComputedStyle(node).position === "fixed")) {
    expect(creditBox.y + creditBox.height).toBeLessThan((await dock.boundingBox()).y);
  }
});

test("guest can open Matchday and reach the live leaderboard", async ({ page }) => {
  await stubPublicApi(page);
  await enterGuestMatchday(page);
  await rankingsTab(page).click();
  await expect(page.getByRole("heading", { name: isPhone(page) ? "Player rankings" : "Leaderboard", exact: true })).toBeVisible();
  await expect(page.getByText("How GG Rating works")).toBeVisible();
});

test("leaderboard filters stay visible and keep the old rankings while applying a new filter", async ({ page }) => {
  const roster = Array.from({ length: 36 }, (_, index) => ({
    playerId: String(index), name: `Ranked player ${index + 1}`, rank: index + 1, position: "ST", ggRating: 7.25,
  }));
  await stubPublicApi(page, roster);
  let finishFilter;
  const waitForFilter = new Promise(resolve => { finishFilter = resolve; });
  await page.route(url => url.pathname === "/api/stats/leaderboard" && url.searchParams.has("position"), async route => {
    await waitForFilter;
    const leaderboard = roster.map(player => ({ ...player, position: "CB", name: `Defender ${player.rank}` }));
    await route.fulfill({ json: { leaderboard, offensive: [], defensive: [] } });
  });
  await enterGuestMatchday(page);
  await rankingsTab(page).click();
  const table = test.info().project.name === "chromium-mobile" ? page.getByRole("region", { name: "Player rankings" })
    : page.getByRole("table", { name: "Player ranking statistics" });
  if (isPhone(page)) await page.getByText("Filters", { exact: true }).click();
  const filters = page.getByRole("group", { name: "Leaderboard filters" });
  try {
    await expect(table.getByRole("button", { name: /Ranked player 25/ })).toBeVisible();
    await expect(filters).toBeVisible();
    await filters.getByLabel("Position").selectOption("defenders");
    await expect(page.getByRole("status").filter({ hasText: "Updating rankings…" })).toBeVisible();
    await expect(table.getByRole("button", { name: /Ranked player 25/ })).toBeVisible();
  } finally { finishFilter(); }
  await expect(table.getByRole("button", { name: /Defender 25/ })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Updating rankings…" })).toHaveCount(0);
});

test("Starting XI shares players and formations between a compact pitch and the lineup list", async ({ page }) => {
  const players = ["LW", "ST", "RW", "CM", "CM", "CDM", "LB", "CB", "CB", "RB", "GK"].map((position, index) => ({
    _id: (index + 1).toString(16).padStart(24, "0"), name: `Squad player ${index + 1}`, position, preferredPositions: [position],
  }));
  await stubPublicApi(page, players.map((player, index) => ({
    playerId: player._id, name: player.name, position: player.position, ggRating: 6 + index / 10,
  })));
  await page.route("**/api/players", route => route.fulfill({ json: players }));
  await enterGuestMatchday(page);
  await mainNavigation(page).getByRole("button", { name: "Players" }).click();
  await openStartingXI(page);
  const squad = page.getByRole("region", { name: "Starting XI" });
  const pitch = squad.getByRole("group", { name: "4-3-3 football formation" });
  await expect(pitch.getByRole("button")).toHaveCount(11);
  const pitchBox = await pitch.boundingBox();
  const keeperBox = await pitch.getByRole("button", { name: "Squad player 11, GK, GG rating 7.00" }).boundingBox();
  if (isPhone(page)) expect(pitchBox.height).toBeLessThanOrEqual(480);
  expect(keeperBox.y + keeperBox.height).toBeLessThan(pitchBox.y + pitchBox.height);
  await squad.getByRole("button", { name: "List", exact: true }).click();
  const list = squad.getByRole("list", { name: "4-3-3 player lineup" });
  await expect(list.getByRole("listitem")).toHaveCount(11);
  await list.getByRole("button", { name: /^Squad player 11,/ }).click();
  await page.getByRole("button", { name: /Back to Players/ }).click();
  await expect(list.getByRole("button", { name: /^Squad player 11,/ })).toBeInViewport();
  await squad.getByRole("button", { name: "4-4-2", exact: true }).click();
  await expect(squad.getByLabel("Formation", { exact: true })).toHaveValue("4-4-2");
  await expect(squad.getByRole("list", { name: "4-4-2 player lineup" })).toContainText("Open");
  await squad.getByLabel("Formation", { exact: true }).selectOption("3-5-2");
  await squad.getByRole("button", { name: "Pitch", exact: true }).click();
  await expect(squad.getByRole("group", { name: "3-5-2 football formation" })).toBeVisible();
});

test("substitutes use pitch cards on a vertical bench or a scrollable mobile row", async ({ page }, info) => {
  const starters = ["LW", "ST", "RW", "CM", "CM", "CDM", "LB", "CB", "CB", "RB", "GK"].map((position, i) => ({
    _id: (i + 1).toString(16).padStart(24, "0"), name: "Starter " + (i + 1), position, preferredPositions: [position],
  }));
  const reserves = Array.from({ length: 6 }, (_, i) => ({
    _id: (i + 100).toString(16).padStart(24, "0"), name: "Reserve " + (i + 1), position: "CM", preferredPositions: [],
  }));
  const players = [...starters, ...reserves];
  await stubPublicApi(page, players.map(player => ({ playerId: player._id, name: player.name, position: player.position, ggRating: 5.5 })));
  await page.route("**/api/players", route => route.fulfill({ json: players }));
  await enterGuestMatchday(page);
  await mainNavigation(page).getByRole("button", { name: "Players" }).click();
  await openStartingXI(page);

  const pitch = page.getByRole("group", { name: "4-3-3 football formation" });
  const bench = page.getByRole("list", { name: "Substitute seats" });
  const benchCards = bench.getByRole("button");
  await expect(pitch.getByRole("button")).toHaveCount(11);
  await expect(benchCards).toHaveCount(6);
  await expect(benchCards.nth(0)).toHaveClass("gg-lineup-player");
  await expect(benchCards.nth(0)).toHaveAccessibleName("Reserve 1, CM, GG rating 5.50");
  await bench.scrollIntoViewIfNeeded();
  const pitchBox = await pitch.boundingBox();
  const benchBox = await bench.boundingBox();
  const first = await benchCards.nth(0).boundingBox();
  const second = await benchCards.nth(1).boundingBox();
  if (info.project.name === "chromium-mobile") {
    expect(benchBox.y).toBeGreaterThanOrEqual(pitchBox.y + pitchBox.height);
    expect(first.y).toBeCloseTo(second.y, 0);
    expect(second.x).toBeGreaterThan(first.x);
    const touch = await nativeTouch(page);
    const y = Math.round(benchBox.y + benchBox.height / 2);
    await touch("touchStart", 305, y);
    await touch("touchMove", 250, y);
    await touch("touchMove", 140, y);
    await touch("touchEnd");
    await expect.poll(() => bench.evaluate(node => node.scrollLeft)).toBeGreaterThan(15);
    await expect(page.locator('#matchday-pager > [data-pane="current"]')).toHaveAttribute("data-tab", "players");
  } else {
    expect(benchBox.x).toBeGreaterThan(pitchBox.x + pitchBox.width);
    expect(first.x).toBeCloseTo(second.x, 0);
    expect(second.y).toBeGreaterThan(first.y);
  }
  await benchCards.last().click();
  await expect(page.getByRole("heading", { name: "Reserve 6", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Back to Players/ }).click();
  await expect(benchCards.last()).toBeInViewport();
});

test("shared dialog motion restores focus and respects reduced motion", async ({ page }) => {
  await stubPublicApi(page);
  const phone = isPhone(page);
  if (phone) await enterGuestMatchday(page);
  else {
    await page.route("**/api/auth/me", route => route.fulfill({ json: {
      user: { id: "e2e-editor", name: "E2E Player One", role: "editor", playerProfile: "65a000000000000000000001" },
    } }));
    await page.goto("/?e2eRole=editor");
  }
  const opener = page.getByRole("button", { name: phone ? "Account menu" : "Account profile settings", exact: true });
  const dialog = page.getByRole("dialog", { name: phone ? "Account" : "Account profile settings", exact: true });
  await opener.click();
  await expect(dialog).toHaveCSS("animation-name", "signature-dialog-in");
  const close = dialog.getByRole("button", { name: "Close dialog" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();

  await page.emulateMedia({ reducedMotion: "reduce" });
  await opener.click();
  await expect(dialog).toHaveCSS("animation-name", "none");
  await close.click();
  await expect(dialog).toHaveCount(0);
});

test("mobile opens the five destinations without a fullscreen prompt", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const nav = mainNavigation(page);
  await expect(nav.getByRole("button")).toHaveText(["Home", "Matches", "Rankings", "Players", "Clubs"]);
  await expect(page.locator(".gg-startup, .gg-matchday-intro")).toHaveCount(0);
  await nav.getByRole("button", { name: "Rankings" }).click();
  await expect(page.getByRole("heading", { name: "Player rankings", exact: true })).toBeVisible();
  expect(await page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
});

test("mobile can reach Rankings while the account request is still pending", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let finishAccount;
  const account = new Promise(resolve => { finishAccount = resolve; });
  await stubPublicApi(page);
  await page.route("**/api/auth/me", async route => {
    await account;
    await route.fulfill({ json: { user: { id: "slow-account", name: "Returning player", role: "viewer" } } });
  });
  try {
    await page.goto("/?tab=matches&action=record", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("status").filter({ hasText: "Checking organizer access…" })).toBeVisible();
    await mainNavigation(page).getByRole("button", { name: "Rankings" }).click();
    await expect(page.getByRole("heading", { name: "Player rankings", exact: true })).toBeVisible();
  } finally { finishAccount(); }
  await expect(page).toHaveURL(/tab=rankings/);
});

test("desktop organizer controls appear only after account verification", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium-desktop", "Desktop verification.");
  let finishAccount;
  const account = new Promise(resolve => { finishAccount = resolve; });
  await stubPublicApi(page);
  await page.route("**/api/auth/me", async route => {
    await account;
    await route.fulfill({ json: { user: { id: "slow-desktop-account", name: "Returning admin", role: "admin" } } });
  });
  try {
    await page.goto("/?tab=matches");
    await enterSignedInMatchday(page);
    await expect(page.getByRole("button", { name: "Record match", exact: true })).toHaveCount(0);
  } finally { finishAccount(); }
  await expect(page.getByRole("button", { name: "Record match", exact: true })).toBeVisible();
});

test("mobile recovers account and archive data in place while the API wakes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubPublicApi(page);
  let ready = false;
  let attempts = 0;
  let wake;
  const serverReady = new Promise(resolve => { wake = resolve; });
  await page.route("**/api/auth/me", async route => {
    attempts++;
    if (attempts === 1) return route.fulfill({ status: 200, contentType: "text/html", body: "Service is starting" });
    if (attempts === 2) return route.fulfill({ status: 503, json: { message: "Server is starting" } });
    await serverReady;
    return route.fulfill({ json: { user: { id: "returning-admin", name: "Returning admin", role: "admin" } } });
  });
  await page.route(url => url.pathname === "/api/matches" && url.searchParams.has("page"), route => {
    if (!ready) return route.fulfill({ status: 503, json: { message: "Server is starting" } });
    return route.fulfill({ json: [{ _id: "test-match", name: "Recovered fixture", date: "2026-11-01", teamA: { label: "Home", score: 1 }, teamB: { label: "Away", score: 0 } }] });
  });
  try {
    await page.goto("/");
    await enterSignedInMatchday(page);
    await expect(page.getByRole("button", { name: "Request editor access" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Retry loading matches" })).toBeVisible();
  } finally {
    ready = true;
    wake();
  }
  await page.getByRole("button", { name: "Retry loading matches" }).click();
  await expect(page.getByRole("button", { name: "Match details", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Account menu" }).click();
  await expect(page.getByRole("button", { name: "Admin", exact: true })).toBeVisible();
  await expect(page.locator(".gg-entry-screen")).toHaveCount(0);
  expect(attempts).toBeGreaterThan(2);
});

test("mobile lets a signed-in account retry a failed verification without leaving Matchday", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let finishAccount;
  const account = new Promise(resolve => { finishAccount = resolve; });
  let denied = true;
  await stubPublicApi(page);
  await page.route("**/api/auth/me", async route => {
    await account;
    if (denied) return route.fulfill({ status: 403, json: { message: "Account verification unavailable." } });
    return route.fulfill({ json: { user: { id: "returning-editor", name: "Returning editor", role: "editor" } } });
  });
  try {
    await page.goto("/");
    await enterSignedInMatchday(page);
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
  } finally { finishAccount(); }
  await expect(page.getByRole("alert")).toContainText("couldn't verify your Matchday account");
  await expect(page.locator(".gg-entry-screen")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Request editor access" })).toHaveCount(0);
  denied = false;
  await page.getByRole("button", { name: "Retry account sync" }).click();
  await mainNavigation(page).getByRole("button", { name: "Matches", exact: true }).click();
  await expect(page.getByRole("button", { name: "Record match", exact: true })).toBeVisible();
});

test("theme and Gold accent use their own favicons and persist across reload", async ({ page }) => {
  await stubPublicApi(page);
  await enterGuestMatchday(page);
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Theme", { exact: true }).selectOption("dark");
  const icon = page.locator("link#gg-favicon");
  await expect(icon).toHaveAttribute("href", "/favicon-dark.svg");
  const gold = page.getByLabel("Club Gold accent");
  await gold.check();
  await expect(icon).toHaveAttribute("href", "/favicon.svg?v=gold");
  await page.reload();
  await expect(icon).toHaveAttribute("href", "/favicon.svg?v=gold");
  await expect(gold).toBeChecked();
  await gold.uncheck();
  await expect(icon).toHaveAttribute("href", "/favicon-dark.svg");
});

test("mobile guest browsing works when fullscreen is unavailable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error("Fullscreen blocked"));
  });
  await enterGuestMatchday(page);
  await expect(page.getByRole("heading", { name: "Matchday", exact: true })).toBeVisible();
  await mainNavigation(page).getByRole("button", { name: "Matches", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();
});

test("desktop Home is reachable on load and supports keyboard navigation", async ({ page }, info) => {
  test.skip(info.project.name === "chromium-mobile", "Desktop keyboard navigation.");
  await page.setViewportSize({ width: 1366, height: 768 });
  await enterGuestMatchday(page);
  const nav = mainNavigation(page);
  await expect(nav).toBeVisible();
  await expect(page.locator(".gg-matchday-intro")).toHaveCount(0);
  const matches = matchesTab(page);
  await matches.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Recent Matches", exact: true })).toBeVisible();
  await page.reload();
  await expect(matches).toHaveAttribute("aria-current", "page");
});

test("first visits to all five Matchday tabs keep the shell visible and never show a full-screen loader", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubPublicApi(page);
  await enterGuestMatchday(page);

  const navigation = page.locator(".mc-nav");
  const shell = page.locator("main");
  const topbar = page.locator(".mc-header");
  for (const label of ["Matches", "Rankings", "Clubs", "Players", "Home"]) {
    await navigation.getByRole("button", { name: new RegExp(label + "$") }).click();
    await expect(shell.filter({ visible: true })).toBeVisible();
    await expect(topbar).toBeVisible();
    await expect(navigation).toBeVisible();
    await expect(page.getByText("Opening Matchday…")).toHaveCount(0);
    await expect(page.locator(".loading-panel").filter({ hasText: "Opening Matchday" })).toHaveCount(0);
  }
});

test("mobile viewport keeps primary navigation usable across key tabs", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await stubPublicApi(page, ["Striker", "Midfielder", "Goalkeeper"].map((name, index) => ({
    playerId: String(index + 1), rank: index + 1, name, position: "ST", ggRating: 7.25 - index / 10,
  })));
  await enterGuestMatchday(page);
  const navigation = page.locator(".mc-nav");
  await expect(navigation).toBeVisible();
  await expect(navigation.getByRole("button")).toHaveCount(5);
  await page.getByText("Season at a glance", { exact: true }).click();
  await expect(page.getByRole("region", { name: "Matchday overview" }).getByRole("button")).toHaveCount(4);
  await navigation.getByRole("button", { name: "Rankings" }).click();
  await expect(page.getByRole("region", { name: "Player rankings" }).getByRole("listitem")).toHaveCount(3);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await navigation.getByRole("button", { name: /Players/ }).click();
  await expect(navigation.getByRole("button", { name: /Players/ })).toBeVisible();
  await openCalendar(page);
  await expect(page.locator(".mc-nav")).toBeVisible();
});


test("editor can authenticate and record a match through the real browser and API", async ({ page }) => {
  await page.goto("/?e2eRole=editor&e2ePlayerId=65a000000000000000000001");
  await enterSignedInMatchday(page);

  const mobile = isPhone(page);
  await matchesTab(page).click();
  if (mobile) await page.getByRole("button", { name: "Record match", exact: true }).click();
  await page.getByLabel("Match name").fill("E2E Browser Regression Match");
  if (mobile) await page.getByRole("button", { name: "Continue to players" }).click();
  await page.getByRole("button", { name: "E2E Player One Side 1" }).click();
  const rosterSearch = page.getByRole("searchbox", { name: "Find a player in the match roster" });
  await rosterSearch.fill("player two");
  await rosterSearch.press("Enter");
  await expect(page.getByRole("button", { name: "E2E Player One Side 1" })).toHaveCount(0);
  await expect(page.getByText("1 participating", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "E2E Player Two Side 2" }).click();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByRole("button", { name: "E2E Player One Side 1" })).toHaveAttribute("aria-pressed", "true");
  if (mobile) await page.getByRole("button", { name: "Review match" }).click();
  await page.getByRole("button", { name: "Save Match" }).click();

  await expect(page.getByText("Match recorded.")).toBeVisible();
  await expect(page.getByText("E2E Browser Regression Match", { exact: true }).first()).toBeVisible();
});

test("My Club keeps stats and history available when wallet loading fails, then recovers on retry", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let walletFailures = 0;
  let walletUnavailable = true;
  await page.route(url => new RegExp("^/api/clubs/[a-f0-9]{24}/wallet$").test(new URL(url).pathname), async route => {
    walletFailures += 1;
    if (walletUnavailable) {
      await route.fulfill({
        status: 503,
        headers: { "content-type": "application/json", "x-request-id": "e2e-wallet-first-failure" },
        body: JSON.stringify({ message: "The request could not be completed.", requestId: "e2e-wallet-first-failure" }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/?e2eRole=editor&e2ePlayerId=65a000000000000000000001");
  await enterSignedInMatchday(page);
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(page.locator(".clubs-app")).toBeVisible();
  const nav = clubNavigation(page);
  await nav.getByRole("button", { name: "My Club" }).click();

  await expect(page.getByRole("button", { name: "My Player & Wallet" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /E2E My Club Regression FC/ })).toBeVisible();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText(/Couldn’t load club wallet/i);
  await expect(alert).toContainText("e2e-wallet-first-failure");
  await expect(page.getByRole("heading", { name: "Club timeline" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry Club data" })).toBeVisible();

  walletUnavailable = false;
  await page.getByRole("button", { name: "Retry Club data" }).click();
  await expect.poll(() => walletFailures).toBeGreaterThanOrEqual(2);
  await expect(alert).toHaveCount(0);
  await expect(page.getByRole("button", { name: "My Player & Wallet" })).toBeVisible();
});

test("Clubs opens on first click without replacing the page with a loading screen", async ({ page }) => {
  await stubPublicApi(page);
  await enterGuestMatchday(page);

  // Track even short-lived fallbacks, not just what remains after the click.
  await page.evaluate(() => {
    window.__clubsEntryFallbackSeen = false;
    window.__workspacePhases = [];
    window.__clubsEntryObserver = new MutationObserver(() => {
      if (document.body.textContent?.includes("Opening Clubs…")) {
        window.__clubsEntryFallbackSeen = true;
      }
      const stage = document.querySelector(".gg-workspace-transition");
      if (!stage) return;
      const rendered = document.querySelector(".clubs-app") ? "clubs" : "matchday";
      const state = [stage.dataset.phase, rendered, stage.dataset.workspace].join(":");
      if (window.__workspacePhases.at(-1) !== state) window.__workspacePhases.push(state);
    });
    window.__clubsEntryObserver.observe(document.body, { childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ["data-phase"] });
  });

  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(page.locator(".clubs-app")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Club Hub" })).toBeVisible();
  await expect(page.locator(".gg-workspace-transition")).toHaveCount(0);

  await page.getByRole("button", { name: /Matchday/i }).first().click();
  await expect(page.locator("main.app")).toBeVisible();
  await expect(page.locator(".mc-nav")).toBeVisible();
  await expect(page.locator(".gg-workspace-transition")).toHaveCount(0);
  const transition = await page.evaluate(() => {
    window.__clubsEntryObserver.disconnect();
    return { fallback: window.__clubsEntryFallbackSeen, phases: window.__workspacePhases };
  });
  expect(transition.fallback).toBe(false);
  expect(transition.phases).toEqual([
    "covering:matchday:clubs", "covered:clubs:clubs", "revealing:clubs:clubs",
    "covering:clubs:matchday", "covered:matchday:matchday", "revealing:matchday:matchday",
  ]);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Club Hub" })).toBeVisible();
  await expect(page.locator(".gg-workspace-transition")).toHaveCount(0);
});

test("admin control center keeps distinct workspaces and returns to Matchday", async ({ page }) => {
  await page.goto("/?e2eRole=admin&e2ePlayerId=unlinked");
  await enterSignedInMatchday(page);
  await openAdmin(page);

  const admin = page.getByRole("region", { name: "GG Matchday admin control center" });
  await expect(admin).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Overview" })).toBeVisible();
  const nav = admin.getByRole("navigation", { name: "Administration sections" });
  const narrow = test.info().project.name === "chromium-mobile";
  for (const [name, title] of [
    ["Editor requests", "Editor requests"],
    ["Active editors", "Active editors"],
    ["OVR attributes", "OVR attributes"],
    ["Profile videos", "Profile videos"],
    ["Match audit", "Match audit"],
    ["Rating disputes", "Rating disputes"],
    ["System health", "System health"],
    ["Role permissions", "Role permissions"],
  ]) {
    if (narrow) await admin.getByRole("button", { name: "Open admin sections" }).click();
    await nav.getByRole("button", { name, exact: true }).click();
    await expect(admin.getByRole("heading", { name: title, exact: true }).first()).toBeVisible();
    await expect(page.locator("main.app")).toBeVisible();
  }
  const topBack = page.locator(".account-bar").getByRole("button", { name: /Back to Matchday/ });
  await expect(topBack).toBeVisible();
  await topBack.click();
  await expect(page.locator(".account-bar").getByRole("button", { name: /Admin/ })).toBeVisible();
  await expect(page.locator(".mc-nav")).toBeVisible();
  await expect(page.locator(".topbar")).toBeVisible();
});

test("desktop Admin layout aligns with Matchday and the sidebar stays put while content scrolls", async ({ page }) => {
  test.skip(test.info().project.name === "chromium-mobile", "Desktop two-pane layout is replaced with a mobile drawer.");
  await page.goto("/?e2eRole=admin&e2ePlayerId=unlinked");
  await enterSignedInMatchday(page);
  await openAdmin(page);
  const sidebar = page.locator(".admin-sidebar");
  const content = page.locator(".admin-main-content");
  await expect(sidebar).toBeVisible();
  await expect(content).toBeVisible();
  const geometry = await page.evaluate(() => {
    const header = document.querySelector(".topbar").getBoundingClientRect();
    const account = document.querySelector(".account-bar").getBoundingClientRect();
    const workspace = document.querySelector(".admin-workspace").getBoundingClientRect();
    const sidebar = document.querySelector(".admin-sidebar").getBoundingClientRect();
    return { headerLeft: header.left, headerRight: header.right,
      accountLeft: account.left, accountRight: account.right,
      workspaceLeft: workspace.left, workspaceRight: workspace.right,
      sidebarTop: sidebar.top };
  });
  expect(Math.abs(geometry.headerLeft - geometry.workspaceLeft)).toBeLessThan(3);
  expect(Math.abs(geometry.headerRight - geometry.workspaceRight)).toBeLessThan(3);
  expect(Math.abs(geometry.accountLeft - geometry.workspaceLeft)).toBeLessThan(3);
  expect(Math.abs(geometry.accountRight - geometry.workspaceRight)).toBeLessThan(3);
  await content.evaluate(node => { node.scrollTop = node.scrollHeight; });
  await expect.poll(() => content.evaluate(node => node.scrollTop)).toBeGreaterThan(100);
  const sidebarTopAfter = await sidebar.evaluate(node => node.getBoundingClientRect().top);
  expect(Math.abs(sidebarTopAfter - geometry.sidebarTop)).toBeLessThan(3);
  await expect(content.getByText("Made by Jeswin")).toBeVisible();
  await sidebar.getByRole("button", { name: "System health" }).click();
  await expect(content.getByRole("heading", { name: "System health", exact: true })).toBeVisible();
  await expect.poll(() => content.evaluate(node => node.scrollTop)).toBe(0);
});

test("mobile admin navigation opens as a drawer and can return to Matchday", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?e2eRole=admin&e2ePlayerId=unlinked");
  await enterSignedInMatchday(page);
  await openAdmin(page);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  const open = page.getByRole("button", { name: "Open admin sections" });
  await open.click();
  await expect(open).toHaveAttribute("aria-expanded", "true");
  const sidebar = page.getByRole("navigation", { name: "Administration sections" });
  await sidebar.getByRole("button", { name: "Active editors" }).click();
  await expect(page.getByRole("heading", { name: "Active editors", exact: true }).first()).toBeVisible();
  await expect(open).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "Matchday", exact: true }).first().click();
  await expect(page.locator(".mc-nav")).toBeVisible();
});

test("Clubs keeps guest destinations reachable in the mobile dock and supports swipe navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubPublicApi(page);
  await enterGuestMatchday(page);

  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  const clubsApp = page.locator(".clubs-app");
  await expect(clubsApp).toBeVisible();
  await expect(page.getByRole("heading", { name: "Club Hub" })).toBeVisible();

  // Verify natural vertical scrolling while the longer Hub overview is active.
  const nav = clubNavigation(page);
  await expect(page.locator("#gg-background-video")).toHaveJSProperty("autoplay", false);
  const footer = clubsApp.locator(".clubs-footer");
  const distanceToDock = () => footer.evaluate((element) =>
    document.querySelector(".clubs-destination-nav").getBoundingClientRect().top - element.getBoundingClientRect().bottom,
  );
  await expect(page.locator(".clubs-hub-discovery-grid")).toBeVisible();
  const pageHeights = await page.evaluate(() => ({
    content: document.documentElement.scrollHeight,
    viewport: window.innerHeight,
  }));
  expect(pageHeights.content).toBeGreaterThan(pageHeights.viewport + 50);
  await page.mouse.move(180, 650);
  await page.mouse.wheel(0, 650);
  await expect.poll(() => page.evaluate(() => window.scrollY || document.scrollingElement.scrollTop)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  await expect(footer).toBeInViewport();
  await expect.poll(distanceToDock).toBeGreaterThanOrEqual(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const label of ["Club Hub", "Matches", "Players"]) {
    await expect(nav.getByRole("button", { name: label, exact: true })).toBeVisible();
  }
  for (const label of ["My Club", "My Player", "Betting", "Market", "Reviews"]) {
    await expect(nav.getByRole("button", { name: label, exact: true })).toHaveCount(0);
  }
  expect(await nav.evaluate(element => getComputedStyle(element).position)).toBe("fixed");
  await page.evaluate(() => window.scrollTo({ top: 140, behavior: "instant" }));
  const hubScroll = await page.evaluate(() => window.scrollY);
  expect(hubScroll).toBeGreaterThan(0);
  await nav.getByRole("button", { name: "Matches" }).click();
  await nav.getByRole("button", { name: "Club Hub" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(hubScroll);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));

  // Check the visible preview during a native drag, before releasing it.
  const pager = clubsApp.locator(".swipe-pager");
  const touch = await nativeTouch(page);
  await touch("touchStart", 325, 370);
  await touch("touchMove", 265, 371);
  await touch("touchMove", 185, 372);
  await expect(pager.locator('[data-pane="next"]')).toBeVisible();
  await touch("touchEnd");
  await expect(page.getByRole("heading", { name: "Schedule & fixtures" })).toBeVisible();
  await expect(footer).toBeInViewport();
  await expect.poll(distanceToDock).toBeGreaterThanOrEqual(0);
  await expect.poll(distanceToDock).toBeLessThan(28);
  await expect(nav.locator('[data-primary-tab="matches"]')).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/view=clubs&tab=matches/);
  await page.goBack();
  await expect(nav.locator('[data-primary-tab="overview"]')).toHaveAttribute("aria-current", "page");
  await page.goForward();
  await expect(nav.locator('[data-primary-tab="matches"]')).toHaveAttribute("aria-current", "page");

  await nav.getByRole("button", { name: "Club Hub" }).click();
  await nav.getByRole("button", { name: "Players" }).click();
  const playersSection = page.locator(".clubs-players-section");
  await expect(playersSection).toBeVisible();
  await expect(playersSection.getByRole("searchbox", { name: "Find a player" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Player History" })).toHaveCount(0);
  await page.reload();
  await enterSignedInMatchday(page);
  await expect(clubNavigation(page)
    .getByRole("button", { name: "Players", exact: true })).toHaveAttribute("aria-current", "page");
});

async function nativeTouch(page) {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
  return (type, x, y) => session.send("Input.dispatchTouchEvent", {
    type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
  });
}

async function companionAction(page, action) {
  await page.evaluate(detail => window.dispatchEvent(new CustomEvent("gg:companion", { detail })), action);
}

test("desktop companion uses Matchday tabs, Clubs edges and themed rails", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium-desktop");
  await stubPublicApi(page);
  await page.goto("/?e2eRole=guest&companion=preview");
  const companion = page.getByRole("button", { name: "GG Companion preview" });
  const rail = page.locator(".gg-companion-rail--left");
  await expect(rail).toBeVisible();
  await expect(rail).toHaveCSS("left", "5px");
  const darkColor = await rail.evaluate(element => getComputedStyle(element).backgroundImage);
  await page.getByRole("button", { name: "Gold", exact: true }).click();
  await expect(rail).not.toHaveCSS("background-image", darkColor);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  for (const tab of ["Home", "Record", "Leaderboard", "Calendar", "Players"]) {
    const button = nav.getByRole("button", { name: tab });
    await button.click();
    const activePane = page.locator('#matchday-pager > [data-pane="current"]');
    await expect(activePane).toHaveAttribute("data-tab", tab.toLowerCase());
    await companionAction(page, { type: "move", target: tab.toLowerCase(), pose: "sit" });
    await expect(companion).toHaveAttribute("data-pose", "sit");
    const dock = await nav.boundingBox();
    const tabBounds = await button.boundingBox();
    await expect.poll(async () => {
      const token = await companion.boundingBox();
      return Math.hypot(token.y + token.height - dock.y,
        token.x + token.width / 2 - tabBounds.x - tabBounds.width / 2);
    }).toBeLessThanOrEqual(1.5);
  }
  await companionAction(page, { type: "say", text: "Welcome to the lineup." });
  await expect(page.locator(".gg-companion-speech > span:nth-child(2)")).toHaveText("Welcome to the lineup.");
  await companion.click();
  await expect(companion).toHaveAttribute("data-pose", "stand");
  await companion.click();
  await expect(companion).toHaveAttribute("data-pose", "sit");
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(page.locator(".clubs-app")).toBeVisible();
  await companionAction(page, { type: "move", target: "overview", pose: "sit" });
  await expect(companion).toHaveAttribute("data-pose", "hang");
});

test("mobile companion rebounds at the screen edge without visible rails", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubPublicApi(page);
  await page.goto("/?e2eRole=guest&companion=preview");
  await enterSignedInMatchday(page);
  const companion = page.getByRole("button", { name: "GG Companion preview" });
  await expect(page.locator(".gg-companion-rail--left")).toBeHidden();
  await expect(page.locator(".gg-companion-rail--right")).toBeHidden();
  await companionAction(page, { type: "move", target: "home", pose: "sit" });
  await expect(companion).toHaveAttribute("data-pose", "sit");
  const touch = await nativeTouch(page);
  const box = await companion.boundingBox();
  await touch("touchStart", Math.round(box.x + 16), Math.round(box.y + 16));
  await touch("touchMove", 80, 102);
  await touch("touchMove", 8, 102);
  await touch("touchEnd");
  await expect(companion).toHaveAttribute("data-edge", "left-bounce");
  await expect.poll(async () => (await companion.boundingBox()).x).toBeGreaterThan(10);
  await expect(page.locator("#matchday-pager > [data-pane=current]")).toHaveAttribute("data-tab", "home");
});

test("mobile dock highlights follow the finger and navigate only on release", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubPublicApi(page);
  await enterGuestMatchday(page);
  const touch = await nativeTouch(page);

  async function dragBetween(dock, from, to) {
    const source = dock.getByRole("button", { name: from });
    const destination = dock.getByRole("button", { name: to });
    const start = await source.boundingBox();
    const end = await destination.boundingBox();
    const x = Math.round(start.x + start.width / 2);
    const y = Math.round(start.y + start.height / 2);
    const target = Math.round(end.x + end.width / 2);
    await touch("touchStart", x, y);
    await touch("touchMove", Math.round((x + target) / 2), y);
    const halfway = await dock.evaluate(element => element.style.getPropertyValue("--dock-x"));
    await touch("touchMove", target, y);
    await expect(destination).toHaveAttribute("data-drag-target", "");
    expect(await dock.evaluate(element => element.style.getPropertyValue("--dock-x"))).not.toBe(halfway);
    await expect(source).toHaveAttribute("aria-current", "page");
    await expect(source).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const highlight = await dock.evaluate(element => {
      const styles = getComputedStyle(element, "::before");
      const transitions = [];
      element.addEventListener("transitionrun", event => {
        if (event.target.parentElement === element) transitions.push(event.propertyName);
      });
      element.dragReleaseTransitions = transitions;
      return { background: styles.backgroundColor, radius: styles.borderRadius };
    });
    await touch("touchEnd");
    await expect(destination).toHaveAttribute("aria-current", "page");
    await expect(dock).not.toHaveAttribute("data-dragging", "");
    await expect(dock).not.toHaveAttribute("data-drag-released", "");
    await expect(destination).toHaveCSS("background-color", highlight.background);
    await expect(destination).toHaveCSS("border-radius", highlight.radius);
    await expect(destination).toHaveCSS("transform", "none");
    expect(await dock.evaluate(element => element.dragReleaseTransitions)).toEqual([]);
  }

  await dragBetween(page.locator(".mc-nav"), /Home$/, /Players$/);
  await expect(page).toHaveURL(/tab=players/);
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(page.locator(".clubs-app")).toBeVisible();
  await expect(page.locator(".gg-workspace-transition")).toHaveCount(0);
  await dragBetween(page.locator(".clubs-nav-main"), "Club Hub", "Players");
  await expect(page).toHaveURL(url => url.searchParams.get("view") === "clubs" && url.searchParams.get("tab") === "players");
});

test("Matchday keeps the next panel ready during a deep page swipe and resets the scroll on arrival", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubPublicApi(page);
  await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === "/api/stats/calendar" && response.ok()),
    enterGuestMatchday(page),
  ]);
  const pager = page.locator("#matchday-pager");
  const nextPane = pager.locator('[data-pane="next"]');
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  const background = page.locator("#gg-background-video");
  await expect(nextPane).toBeHidden();
  await expect(nextPane).toHaveCSS("display", "flow-root");
  await expect(background).toHaveJSProperty("autoplay", true);
  await pager.evaluate(element => window.scrollBy({ top: element.getBoundingClientRect().top + 320, behavior: "instant" }));
  await expect.poll(() => pager.evaluate(element => element.getBoundingClientRect().top)).toBeLessThan(0);
  const homeScroll = await page.evaluate(() => window.scrollY);
  const touch = await nativeTouch(page);
  await touch("touchStart", 320, 470);
  await touch("touchMove", 250, 476);
  await touch("touchMove", 135, 482);
  await expect(pager).toHaveAttribute("data-swiping", "next");
  await expect(nextPane.getByRole("heading", { name: "Results", includeHidden: true })).toBeVisible();
  await expect(navigation).toBeInViewport();
  await expect(navigation).toHaveCSS("bottom", "0px");
  await expect(background).toHaveJSProperty("paused", true);
  await expect(background).toHaveJSProperty("autoplay", false);
  await touch("touchEnd");
  await expect(pager.locator('[data-pane="current"]').getByRole("heading", { name: "Results" })).toBeVisible();
  await expect(navigation.getByRole("button", { name: "Matches", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(background).toHaveJSProperty("autoplay", true);
  await expect.poll(() => pager.evaluate(element => element.getBoundingClientRect().top)).toBeGreaterThanOrEqual(-2);
  await expect(page).toHaveURL(/tab=matches/);
  await page.goBack();
  await expect(navigation.getByRole("button", { name: /Home$/ })).toHaveAttribute("aria-current", "page");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(homeScroll);
  await page.goForward();
  await expect(navigation.getByRole("button", { name: "Matches", exact: true })).toHaveAttribute("aria-current", "page");
  await touch("touchStart", 60, 465);
  await touch("touchMove", 130, 465);
  await touch("touchMove", 250, 466);
  await expect(pager).toHaveAttribute("data-swiping", "previous");
  const homePane = pager.locator('[data-tab="home"]');
  const previewTop = (await homePane.boundingBox()).y;
  await touch("touchEnd");
  await expect(homePane).toHaveAttribute("data-pane", "current");
  await expect(homePane).not.toHaveAttribute("data-signature-page-enter", "");
  expect(Math.abs((await homePane.boundingBox()).y - previewTop)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => window.scrollY)).toBe(homeScroll);
  await navigation.getByRole("button", { name: "Matches", exact: true }).click();
  await page.reload();
  await enterSignedInMatchday(page);
  await expect(navigation.getByRole("button", { name: "Matches", exact: true })).toHaveAttribute("aria-current", "page");
});

test("a short swipe can start on a leaderboard player or a calendar button without activating it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubPublicApi(page, [{ playerId: "first", name: "Swipe Test Player", position: "ST", ggRating: 7.29 }]);
  await enterGuestMatchday(page);
  const touch = await nativeTouch(page);
  const header = await page.locator(".topbar h1").boundingBox();
  const headerY = Math.round(header.y + header.height / 2);
  for (let i = 0; i < 2; i++) {
    await touch("touchStart", 315, headerY);
    await touch("touchMove", 270, headerY + 4);
    await touch("touchMove", 218, headerY + 9);
    await touch("touchEnd");
  }
  const rank = page.locator(".gg-leaderboard-table").getByRole("button", { name: "Swipe Test Player" });
  await rank.evaluate(button => button.scrollIntoView({ block: "center", behavior: "instant" }));
  await rank.click({ trial: true });
  const player = await rank.boundingBox();
  await rank.evaluate(button => button.addEventListener("click", () => { document.body.dataset.rankTapped = "true"; }));
  const x = Math.round(player.x + player.width * .6);
  const y = Math.round(player.y + player.height / 2);
  await touch("touchStart", x, y);
  await touch("touchMove", x - 30, y + 4);
  await touch("touchMove", x - 62, y + 8);
  await expect(page.locator("#matchday-pager")).toHaveAttribute("data-swiping", "next");
  await touch("touchEnd");
  await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
  await expect(page.locator("body")).not.toHaveAttribute("data-rank-tapped", "true");

  const dayNumber = (await page.locator(".calendar-day:enabled:not(.selected-day)").nth(10).innerText()).trim();
  const day = page.locator(".calendar-grid").getByRole("button", { name: dayNumber, exact: true });
  await day.scrollIntoViewIfNeeded();
  const date = await day.boundingBox();
  const dayX = Math.round(date.x + date.width / 2);
  const dayY = Math.round(date.y + date.height / 2);
  await touch("touchStart", dayX, dayY);
  await touch("touchMove", dayX - 35, dayY + 7);
  await touch("touchMove", dayX - 72, dayY + 13);
  await touch("touchEnd");
  await expect(page.locator("#matchday-pager > [data-pane=current]")).toHaveAttribute("data-tab", "players");
  await openCalendar(page);
  await expect(day).not.toHaveClass(/selected-day/);
  await day.click();
  await expect(day).toHaveClass(/selected-day/);
});

test("a short horizontal drag commits while vertical touch still scrolls Matchday", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubPublicApi(page);
  await enterGuestMatchday(page);
  const pager = page.locator("#matchday-pager");
  const touch = await nativeTouch(page);
  await touch("touchStart", 290, 540);
  await touch("touchMove", 286, 484);
  await touch("touchMove", 285, 360);
  await touch("touchEnd");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(20);
  await expect(pager.locator('[data-pane="current"]')).toHaveAttribute("data-tab", "home");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await touch("touchStart", 290, 380);
  await touch("touchMove", 266, 382);
  await touch("touchMove", 251, 383);
  await expect(pager).toHaveAttribute("data-swiping", "next");
  // Hold past the velocity window to verify the distance threshold on its own.
  await page.waitForTimeout(105);
  await touch("touchEnd");
  // Start the second swipe without waiting for the first transition to settle.
  await touch("touchStart", 290, 380);
  await touch("touchMove", 263, 382);
  await touch("touchMove", 250, 383);
  await touch("touchEnd");
  await expect(pager.locator('[data-pane="current"]')).toHaveAttribute("data-tab", "leaderboard");
});

test("mobile Dark and Gold palettes stay aligned across Matchday and Clubs transitions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubPublicApi(page);
  await enterGuestMatchday(page);

  const html = page.locator("html");
  const themeSwitch = page.locator(".gg-theme");
  const clubsApp = page.locator(".clubs-app");

  // Dark mode should preserve the Matchday-aligned navy background and controls.
  await themeSwitch.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(clubsApp).toBeVisible();
  await expect(html).toHaveAttribute("data-product-mode", "clubs");
  await expect.poll(() =>
    clubsApp.evaluate(element => getComputedStyle(element).getPropertyValue("--clubs-bg").trim())
  ).toBe("#0b111b");

  const darkClubHub = clubNavigation(page)
    .getByRole("button", { name: "Club Hub", exact: true });
  await expect(darkClubHub).toHaveCSS("background-image", "none");
  await expect(darkClubHub).toHaveCSS("background-color", "rgb(60, 51, 76)");
  await expect(darkClubHub).toHaveCSS("color", "rgb(240, 234, 252)");
  const darkPageFitsViewport = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1
  );
  expect(darkPageFitsViewport).toBeTruthy();

  // Compare the selected theme after the mode transition has settled.
  await expect(page.locator(".gg-workspace-transition")).toHaveCount(0);

  // Returning to Matchday must preserve the ability to choose Gold independently.
  await page.getByRole("button", { name: /Matchday/ }).click();
  await expect(html).toHaveAttribute("data-product-mode", "matchday");
  await expect(page.locator(".gg-workspace-transition")).toHaveCount(0);
  await themeSwitch.getByRole("button", { name: "Gold", exact: true }).click();
  await expect(html).toHaveAttribute("data-theme", "golden");
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(clubsApp).toBeVisible();
  await expect(html).toHaveAttribute("data-product-mode", "clubs");
  await expect.poll(() =>
    clubsApp.evaluate(element => getComputedStyle(element).getPropertyValue("--clubs-bg").trim())
  ).toBe("#0e0b09");

  const goldClubHub = clubNavigation(page)
    .getByRole("button", { name: "Club Hub", exact: true });
  await expect(goldClubHub).toHaveCSS("background-image", "none");
  await expect(goldClubHub).toHaveCSS("background-color", "rgb(181, 138, 77)");
  await expect(goldClubHub).toHaveCSS("color", "rgb(36, 23, 9)");
  const goldPageFitsViewport = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1
  );
  expect(goldPageFitsViewport).toBeTruthy();
});

