import { test, expect } from "@playwright/test";
import { enterSignedInMatchday, clubNavigation, isPhone, openAccount, openCalendar, openClubSection } from "./entry-helpers.js";

const api = "http://127.0.0.1:5000/api";
const captainId = "65a000000000000000000001";
const memberId = "65a000000000000000000002";
const opponentCaptainId = "65a000000000000000000021";
const roleFor = playerId => playerId === memberId ? "viewer" : "editor";
const auth = playerId => ({
  "X-E2E-Test-Token": "gg-matchday-e2e-only-secret",
  "X-E2E-Test-Role": roleFor(playerId),
  "X-E2E-Test-Player-Id": playerId,
});

async function openClubs(page, playerId) {
  await page.goto("/?e2eRole=" + roleFor(playerId) + "&e2ePlayerId=" + playerId);
  await enterSignedInMatchday(page);
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(clubNavigation(page)).toBeVisible();
}

function fixtureDay() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(Date.now() + 3 * 86_400_000)).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

test("Clubs opens the signed-in player's full profile and keeps editing optional", async ({ page }) => {
  await page.route(new RegExp(`/api/players(?:/${memberId})?$`), async route => {
    const response = await route.fetch();
    const addVideo = player => player._id === memberId ? { ...player, backgroundVideoUrl: "/ggmatchdaybg.mp4" } : player;
    const data = await response.json();
    await route.fulfill({ response, json: Array.isArray(data) ? data.map(addVideo) : addVideo(data) });
  });
  await openClubs(page, memberId);
  if (isPhone(page)) {
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "My player profile", exact: true }).click();
  } else await page.locator(".clubs-header-actions").getByRole("button", { name: "Player Profile", exact: true }).click();
  const profileHeading = page.locator(".player-profile").getByRole("heading", { name: "E2E Player Two", level: 2, exact: true });
  await expect(profileHeading).toBeInViewport();
  await expect(profileHeading).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const profile = page.locator(".player-profile");
  const banner = profile.locator(".profile-hero");
  await expect(banner.locator(".player-styles")).toBeVisible();
  if (test.info().project.name === "chromium-desktop") await expect(banner.locator("video")).toBeVisible();
  else await profile.getByRole("button", { name: "About", exact: true }).click();
  await expect(profile.getByRole("tablist")).toHaveCount(0);
  await expect(profile.locator(".profile-info-item > span")).toHaveText([
    "Height", "Weight", "Position", "Preferred Foot", "Jersey", "Date of Birth",
  ]);
  if (test.info().project.name === "chromium-mobile") await profile.getByRole("button", { name: "Stats & history" }).click();
  await expect(profile.locator(".profile-action-row button")).toHaveText("📊 Performance");
  await expect(profile.locator(".gg-profile-rating .eyebrow")).toHaveText("GG RATING · CAREER");
  const history = isPhone(page) ? "Match history" : "Recent matches";
  for (const name of ["Career statistics", history, "Career milestones", "Achievements", "Awards", "Season history"]) {
    await expect(profile.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  await profile.getByRole("button", { name: "📊 Performance" }).click();
  const performance = page.getByRole("dialog", { name: /performance/i });
  await expect(performance).toBeVisible();
  await performance.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Request profile edit", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Request profile edit" });
  await expect(editor.getByRole("button", { name: "Submit for Approval" })).toBeVisible();
  await expect(editor.getByText("Link account to player")).toHaveCount(0);
  await editor.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("button", { name: "Request profile edit", exact: true })).toBeFocused();
});

test("the account avatar and profile edit button open the appropriate profile settings", async ({ page }) => {
  await page.goto(`/?e2eRole=editor&e2ePlayerId=${captainId}`);
  await enterSignedInMatchday(page);
  await openCalendar(page);
  await openAccount(page);
  const account = page.getByRole("dialog", { name: "Account profile settings" });
  await account.getByRole("button", { name: "Linked player profile", exact: true }).click();
  await expect(account.getByRole("heading", { name: "Linked player profile" })).toBeVisible();
  await expect(account).toHaveCSS("animation-name", "signature-dialog-in");
  await account.getByRole("button", { name: "Appearance", exact: true }).click();
  if (isPhone(page)) {
    await account.getByRole("combobox", { name: "Theme", exact: true }).selectOption("dark");
    await account.getByRole("checkbox", { name: "Club Gold accent" }).check();
    await expect(page.locator("html")).toHaveAttribute("data-accent", "gold");
  } else {
    await account.getByRole("button", { name: "Gold", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "golden");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await account.getByRole("button", { name: "Linked player profile", exact: true }).click();
  await account.getByRole("button", { name: "Edit player profile" }).click();

  const editor = page.getByRole("dialog", { name: "Edit player profile" });
  await expect(editor.getByRole("button", { name: "Close dialog" })).toBeFocused();
  await expect(editor).toHaveCSS("animation-name", "none");
  await expect(editor.getByRole("button", { name: "Save Profile" })).toBeVisible();
  await editor.getByRole("button", { name: "Close dialog" }).click();
  const banner = page.locator(".profile-hero");
  const editButton = banner.getByRole("button", { name: "Edit Profile", exact: true });
  await editButton.click();
  const bio = editor.getByRole("textbox", { name: "Bio" });
  await bio.pressSequentially("Profile edited in the test dialog.");
  await expect(bio).toBeFocused();
  await editor.getByRole("button", { name: "Save Profile" }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.locator(".profile-bio")).toContainText("Profile edited in the test dialog.");
  await expect(editButton).toBeFocused();
});

test("captain fixture requests are private and a squad member can track an own-Club bet and refund", async ({ page, browser, request }, testInfo) => {
  test.setTimeout(60_000);
  const { viewport, deviceScaleFactor, isMobile, hasTouch, baseURL } = testInfo.project.use;
  const captain = await browser.newPage({ viewport, deviceScaleFactor, isMobile, hasTouch, baseURL });
  let matchId;
  try {
    await Promise.all([openClubs(page, memberId), openClubs(captain, captainId)]);
    await Promise.all([page, captain].map(actor => openClubSection(actor, "matches")));
    const slate = page.locator("#clubs-match-center");
    await expect(slate.getByRole("heading", { name: "Schedule & fixtures" })).toBeVisible();
    await expect(slate.getByRole("button", { name: "Request fixture" })).toHaveCount(0);
    await expect(captain.getByRole("button", { name: "Request fixture", exact: true })).toBeVisible();

    await openClubSection(page, "market");
    await expect(page.getByRole("heading", { name: "Offers made to you" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Send a signing offer" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Players who chose your club" })).toHaveCount(0);
    await openClubSection(page, "matches");

    const approved = await (await request.get(api + "/clubs")).json();
    const own = approved.find(club => club.name === "E2E My Club Regression FC");
    const opponent = approved.find(club => club.name === "E2E Auction Workflow FC");
    const fixtureDate = fixtureDay();
    const submitted = await request.post(api + "/clubs/matches", {
      headers: auth(opponentCaptainId), data: { clubAId: opponent._id, clubBId: own._id, fixtureDate },
    });
    expect(submitted.status(), await submitted.text()).toBe(201);
    matchId = (await submitted.json())._id;
    const publicPending = await (await request.get(api + "/clubs/matches")).json();
    expect(publicPending.some(match => match._id === matchId)).toBe(false);
    const memberPending = await (await request.get(api + "/clubs/matches/requests/me", { headers: auth(memberId) })).json();
    expect(memberPending).toEqual([]);
    const forbidden = await request.post(api + "/clubs/matches/" + matchId + "/respond", {
      headers: auth(memberId), data: { accept: true },
    });
    expect(forbidden.status()).toBe(403);
    await expect(slate.getByRole("region", { name: "Captain fixture requests" })).toHaveCount(0);
    await captain.getByRole("region", { name: "Captain fixture requests" }).getByRole("button", { name: "Accept" }).click();
    await expect(slate.getByText(opponent.name, { exact: true })).toBeVisible();
    const lineupCard = captain.locator(".clubs-fixture-card").filter({ hasText: opponent.name });
    await lineupCard.getByRole("button", { name: "Set fixture lineup" }).click();
    await lineupCard.getByRole("button", { name: "Confirm lineup" }).click();
    await expect(lineupCard.getByText("Lineup confirmed.", { exact: true })).toBeVisible();
    await expect(slate.getByRole("button", { name: "Cancel fixture" })).toHaveCount(0);
    await expect(slate.getByRole("button", { name: "Place bet" })).toHaveCount(0);

    await openClubSection(page, "betting");
    const betting = page.locator(".clubs-betting-view");
    const card = betting.locator(".clubs-fixture-card").filter({ hasText: opponent.name });
    await card.getByLabel("Back a club").selectOption(own._id);
    await card.getByLabel("Stake (credits)").fill("20");
    await card.getByRole("button", { name: "Place bet", exact: true }).click();
    await expect(betting.getByRole("status").filter({ hasText: "Bet placed" })).toBeVisible();
    await expect(betting.getByRole("button", { name: "Open bets" })).toHaveAttribute("aria-pressed", "true");
    await expect(betting.getByText("20 cr", { exact: true })).toBeVisible();

    await openClubSection(page, "playerDesk");
    await expect(page.locator(".clubs-wallet-main-value")).toHaveText("60");
    await page.getByRole("button", { name: "Rewards", exact: true }).click();
    await expect(page.getByText("Player match reward")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Club rewards" })).toBeVisible();
    const unrelated = await (await request.get(api + "/clubs/bets/me", { headers: auth(captainId) })).json();
    expect(unrelated.bets).toEqual([]);

    await openClubSection(page, "betting");
    await betting.getByRole("button", { name: "Fixed odds", exact: true }).click();
    await betting.getByLabel("Booked fixture").selectOption(matchId);
    await expect(betting.getByText(/1 of 2 lineups confirmed/)).toBeVisible();
    await betting.getByRole("button", { name: /^Draw / }).click();
    await betting.getByLabel("Stake (credits)").fill("10");
    await expect(betting.getByText("Potential return", { exact: true })).toBeVisible();
    await betting.getByRole("button", { name: "Place fixed-odds bet" }).click();
    await expect(betting.getByRole("status").filter({ hasText: "Fixed-odds bet placed." })).toBeVisible();
    await expect(betting.getByRole("heading", { name: "Draw" })).toBeVisible();
    await betting.getByRole("button", { name: "Settled tickets", exact: true }).click();
    const cancelled = await request.post(api + "/clubs/matches/" + matchId + "/cancel", { headers: auth(opponentCaptainId) });
    expect(cancelled.status(), await cancelled.text()).toBe(200);
    matchId = undefined;
    await expect(betting.getByText("Refunded", { exact: true }).first()).toBeVisible();
    await expect(betting.getByText("Returned 10 cr", { exact: true })).toBeVisible();
    await openClubSection(page, "playerDesk");
    await page.getByRole("button", { name: "Wallet", exact: true }).click();
    await expect(page.locator(".clubs-wallet-main-value")).toHaveText("80");

    await openClubSection(page, "betting");
    await page.route("**/api/clubs/wallet/me", route =>
      route.fulfill({ status: 503, json: { message: "Player wallet temporarily unavailable." } }));
    await page.reload();
    await enterSignedInMatchday(page);
    const retry = betting.getByRole("button", { name: "Retry betting data" });
    await expect(retry).toBeVisible();
    await betting.getByRole("button", { name: "Settled", exact: true }).click();
    await expect(retry).toHaveCount(0);
    await expect(betting.getByText("Refunded", { exact: true }).first()).toBeVisible();
  } finally {
    if (matchId) await request.post(api + "/clubs/matches/" + matchId + "/cancel", { headers: auth(opponentCaptainId) });
    await captain.close();
  }
});
