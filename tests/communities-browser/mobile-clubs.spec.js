import { expect, test } from "@playwright/test";
import { clubDateKey } from "../../src/features/clubs/clubPresentation";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const id = value => value.toString(16).padStart(24, "0");
const editor = "65a000000000000000000001";
const member = "65a000000000000000000002";
const applicant = "65a000000000000000000003";
const visitor = "65a000000000000000000004";
const kickoffDate = () => clubDateKey(Date.now() + 4 * 86_400_000);
const screen = page => page.locator(".bl-mobile-clubs:visible");
const dock = page => page.getByRole("navigation", { name: "Ballers mobile navigation" });
const route = (player = member, club) => "/?" + new URLSearchParams({
  community: foundingCommunityId, tab: "clubs", e2eRole: player === editor ? "editor" : "viewer", e2ePlayerId: player,
  ...(club ? { club } : {}),
});
const profiles = [
  { _id: member, name: "Sam Patel", position: "Midfielder" },
  { _id: editor, name: "Alex Dias", position: "Forward" },
  { _id: applicant, name: "Taylor Fernandes", position: "Defender" },
  { _id: visitor, name: "Cameron Reed", position: "Goalkeeper" },
  { _id: id(962), name: "Jordan Lee", position: "Defender" },
  { _id: id(963), name: "Avery Ray", position: "Forward" },
];

async function seedClubs(page, width, theme) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(palette => {
    localStorage.setItem("gg-ballers-theme", palette);
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: palette === "gold", companion: false }));
  }, theme);

  const home = { _id: id(970), name: width === 320 ? "Northbank International Association Football and Social Club" : "Northbank Athletic",
    logoUrl: "/ballers-mark-dark.svg", description: "Community football at Northbank Ground.", memberIds: [editor, member, id(962), id(963)], captainIds: [editor] };
  const away = { _id: id(971), name: "Kingsway United", memberIds: [], captainIds: [] };
  const moreNames = ["Harbour Town", "Westfield Rovers", "Lakeside FC", "Eastbrook Athletic", "Oakfield United",
    "Hillside Wanderers", "Seaview FC", "Parkside Town", "Riverside Athletic", "Southbank Rovers"];
  const directory = [home, away, ...moreNames.map((name, index) => ({
    _id: id(980 + index), name, memberIds: index === 9 ? [] : Array.from({ length: 4 + index % 2 }, (_, player) => id(1200 + index * 5 + player)),
    captainIds: [],
  }))];
  const fixture = { _id: id(1000), clubAId: home._id, clubBId: away._id, status: "accepted", source: "booked",
    fixtureDate: kickoffDate(), venue: "Northbank Ground" };
  const match = { _id: id(1001), name: "Sunday league", date: "2026-11-22",
    teamA: { label: home.name, score: 3 }, teamB: { label: away.name, score: 2 }, participants: [], events: [], votingClosed: true };
  const finished = { ...fixture, _id: id(1002), status: "completed", fixtureDate: match.date, mainMatchId: match._id, clubAScore: 3, clubBScore: 2 };
  const pending = { _id: id(1003), clubId: home._id, playerId: applicant, status: "pending" };
  const pendingFixture = { ...fixture, _id: id(1004), status: "requested", clubAId: away._id, clubBId: home._id, requestedByClubId: away._id };
  const writes = [];

  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?(?:clubs(?:\/matches(?:\/requests\/me)?|\/join-requests(?:\/me)?)?|players(?:\/[^/?]+)?|matches\/[^/?]+)(?:\?.*)?$/, async request => {
    const path = new URL(request.request().url()).pathname;
    const player = await request.request().headerValue("x-e2e-test-player-id");
    if (request.request().method() !== "GET") {
      writes.push(path);
      return request.fulfill({ status: 405, json: { message: "This fixture test is read-only." } });
    }
    if (path.endsWith("/clubs")) return request.fulfill({ json: directory });
    if (path.endsWith("/clubs/matches")) return request.fulfill({ json: [fixture, finished] });
    if (path.endsWith("/requests/me")) return request.fulfill({ json: player === editor ? [pendingFixture] : [] });
    if (path.endsWith("/join-requests/me")) return request.fulfill({ json: [applicant, editor].includes(player) ? [pending] : [] });
    if (path.endsWith("/players")) return request.fulfill({ json: profiles });
    if (path.endsWith("/matches/" + match._id)) return request.fulfill({ json: { match, voting: { counts: [], total: 0, closed: true } } });
    const profile = profiles.find(item => path.endsWith("/players/" + item._id));
    return profile ? request.fulfill({ json: profile }) : request.fallback();
  });
  return { away, home, fixture, match, writes };
}

test.skip(({ isMobile }) => !isMobile, "The signed-in Clubs polish is mobile only.");

test("a club-only shared link opens the detail and survives reload", async ({ page }) => {
  const { home, writes } = await seedClubs(page, 390, "dark");
  const url = route(member, home._id).replace("&tab=clubs", "");
  await page.goto(url);
  await expect(screen(page).getByRole("heading", { name: home.name, exact: true })).toBeVisible();
  await page.reload();
  await expect(screen(page).getByRole("heading", { name: home.name, exact: true })).toBeVisible();
  await screen(page).getByRole("button", { name: "Back to Clubs", exact: true }).click();
  await expect(screen(page).getByRole("heading", { name: "Clubs", exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});


for (const width of [320, 390]) {
  for (const theme of ["dark", "gold"]) {
    test(`member Clubs and detail at ${width}px in ${theme}`, async ({ page }, info) => {
      const { home, fixture, match, writes } = await seedClubs(page, width, theme);
      await page.goto(route());
      await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", theme);
      const title = screen(page).getByRole("heading", { name: "Clubs", exact: true });
      await expect(title).toHaveCSS("font-family", /Ballers Display/);
      expect((await title.boundingBox()).x).toBe(18);
      await expect(screen(page).getByText("GG Matchday community", { exact: true })).toBeVisible();
      const myClub = screen(page).getByRole("region", { name: "My club", exact: true });
      await expect(myClub.locator(".bl-club-identity").getByText(home.name, { exact: true })).toBeVisible();
      await expect(myClub.getByText("Squad member", { exact: true })).toBeVisible();
      await expect(myClub.getByText("Time to be agreed", { exact: true })).toBeVisible();
      await expect(screen(page).getByRole("button", { name: "Form a club" })).toHaveCount(0);
      await expect(screen(page).getByRole("button", { name: "Club bookings", exact: true })).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      if (width === 390) await page.screenshot({ path: info.outputPath("clubs-" + theme + ".png"), animations: "disabled", scale: "css" });

      const lastClub = screen(page).getByRole("button", { name: /Southbank Rovers/ });
      await lastClub.evaluate(row => row.scrollIntoView({ block: "center", behavior: "instant" }));
      const last = await lastClub.boundingBox();
      const dockBox = await dock(page).boundingBox();
      expect(last.y).toBeGreaterThan(0);
      expect(last.y + last.height).toBeLessThan(dockBox.y);

      await myClub.getByRole("button", { name: "Open club", exact: true }).click();
      await expect(page).toHaveURL(new RegExp("club=" + home._id));
      await expect(screen(page).getByRole("heading", { name: home.name, exact: true })).toBeVisible();
      await expect(screen(page).getByRole("button", { name: "Club actions" })).toBeVisible();
      await expect(screen(page).getByText("Manage club", { exact: true })).toHaveCount(0);
      await expect(screen(page).getByRole("button", { name: "Request to join" })).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      if (width === 390) await page.screenshot({ path: info.outputPath("club-detail-" + theme + ".png"), animations: "disabled", scale: "css" });

      const squadRow = screen(page).getByRole("button", { name: /Sam Patel/ });
      await squadRow.focus();
      await squadRow.press("Enter");
      await expect(page).toHaveURL(new RegExp("player=" + member));
      const player = page.locator("[data-mobile-profile-polished]");
      await expect(player.getByRole("heading", { name: "Sam Patel", exact: true, level: 2 })).toBeVisible();
      const selectedTab = player.getByRole("button", { name: "Overview", exact: true });
      await expect(selectedTab).toHaveAttribute("aria-pressed", "true");
      await expect(selectedTab).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await player.getByRole("button", { name: /Back to club/ }).click();
      await expect(squadRow).toBeFocused();

      await screen(page).getByRole("button", { name: "Fixtures", exact: true }).click();
      await expect(screen(page).getByText("Time to be agreed", { exact: true })).toBeVisible();
      await screen(page).locator(".bl-match-fixture-row").click();
      await expect(page).toHaveURL(new RegExp("fixture=" + fixture._id));
      await page.getByRole("dialog", { name: "Fixture preview" }).getByRole("button", { name: "Close dialog" }).click();
      await expect(screen(page).getByRole("button", { name: "Fixtures", exact: true })).toHaveAttribute("aria-pressed", "true");
      await screen(page).getByRole("button", { name: /Full time/ }).click();
      await expect(page).toHaveURL(new RegExp("match=" + match._id));
      await expect(page.getByRole("region", { name: "Final score" })).toBeVisible();
      await page.getByRole("button", { name: "← Back", exact: true }).click();
      await expect(screen(page).getByRole("button", { name: "Fixtures", exact: true })).toHaveAttribute("aria-pressed", "true");
      await screen(page).getByRole("button", { name: "Back to Clubs", exact: true }).click();
      await expect(myClub.getByRole("button", { name: "Open club", exact: true })).toBeVisible();
      expect(writes).toEqual([]);
    });
  }
}

for (const [width, theme] of [[320, "dark"], [320, "gold"], [390, "dark"], [390, "gold"]]) {
  test(`non-member, pending applicant, captain and organizer at ${width}px in ${theme}`, async ({ page }) => {
    const { home, away, writes } = await seedClubs(page, width, theme);
    await page.goto(route(visitor));
    await expect(screen(page).getByRole("heading", { name: "Find a club" })).toBeVisible();
    await expect(screen(page).getByRole("heading", { name: "My club", exact: true })).toHaveCount(0);
    await screen(page).getByRole("button", { name: "Form a club" }).click();
    await expect(screen(page).getByRole("heading", { name: "Form a 4–6 player Club" })).toBeVisible();
    await screen(page).getByRole("button", { name: "Close form", exact: true }).click();
    await screen(page).getByRole("button", { name: /Kingsway United/ }).click();
    await expect(screen(page).getByRole("button", { name: "Request to join" })).toBeVisible();
    await expect(screen(page).getByText("No squad members listed.")).toBeVisible();
    await screen(page).getByRole("button", { name: "Fixtures", exact: true }).click();
    await expect(screen(page).getByText("Time to be agreed", { exact: true })).toBeVisible();
    await page.goto(route(visitor, id(989)));
    await expect(screen(page).getByText("No squad members listed.")).toBeVisible();
    await screen(page).getByRole("button", { name: "Fixtures", exact: true }).click();
    await expect(screen(page).getByText("No confirmed fixtures yet.")).toBeVisible();
    await expect(screen(page).getByText("No club results yet.")).toBeVisible();

    await page.goto(route(applicant));
    const pendingRow = screen(page).getByRole("button", { name: /Request pending/ });
    await expect(pendingRow).toContainText(home.name);
    await pendingRow.click();
    await expect(screen(page).getByRole("status").getByText("Request pending")).toBeVisible();
    await expect(screen(page).getByRole("button", { name: "Request to join" })).toHaveCount(0);

    await page.goto(route(editor, home._id));
    await expect(screen(page).getByRole("heading", { name: home.name, exact: true })).toBeVisible();
    await expect(screen(page).getByRole("button", { name: "Club actions" })).toBeVisible();
    await screen(page).getByText(/Manage club/).click();
    await expect(screen(page).getByText("1 pending request", { exact: true })).toBeVisible();
    await expect(screen(page).getByRole("button", { name: "Join requests" })).toBeVisible();
    await screen(page).getByRole("button", { name: "Fixture actions" }).click();
    await expect(page.getByRole("region", { name: "Captain fixture requests" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Decline", exact: true })).toBeVisible();
    await page.goBack();
    await expect(screen(page).getByRole("heading", { name: home.name, exact: true })).toBeVisible();

    await page.goto(route(editor, away._id));
    await expect(screen(page).getByRole("heading", { name: away.name, exact: true })).toBeVisible();
    await screen(page).getByText("Manage club", { exact: true }).click();
    await expect(screen(page).getByRole("button", { name: "Club bookings", exact: true })).toBeVisible();
    await expect(screen(page).getByRole("button", { name: "Join requests", exact: true })).toHaveCount(0);
    expect(writes).toEqual([]);
  });
}

async function seedContracts(page, width, theme, two = false) {
  const { home } = await seedClubs(page, width, theme);
  home.name = "Northbank Athletic";
  home.memberIds.push(visitor);
  if (two) home.captainIds.push(member);
  const writes = [];
  const boundaryAt = "2026-11-30T18:30:00.000Z";
  const state = {
    club: home, boundaryAt, nextEndAt: "2027-01-31T18:30:00.000Z", due: true,
    rosterVersion: "squad-1", proposalVersion: "draft", proposal: null,
    contracts: home.memberIds.map(playerId => ({ playerId, status: "active", startAt: "2026-10-10T10:00:00Z", endAt: boundaryAt })),
  };
  await page.route("**/clubs/" + home._id + "/renewal", async interception => {
    const request = interception.request();
    const player = await request.headerValue("x-e2e-test-player-id");
    const isCaptain = home.captainIds.includes(player);
    if (request.method() === "GET") return interception.fulfill({ json: {
      ...state, isCaptain, contracts: state.contracts.filter(c => isCaptain || c.playerId === player),
    } });
    const body = request.postDataJSON();
    writes.push(body);
    if (state.proposalVersion !== body.proposalVersion) return interception.fulfill({ status: 409, json: { message: "Proposal changed. Reload contracts." } });
    if (two && !state.proposal) {
      state.proposal = { retainedPlayerIds: body.retainedPlayerIds, captainApprovalIds: [player] };
      state.proposalVersion = "proposal-1";
      return interception.fulfill({ json: { status: "pendingCaptainApproval" } });
    }
    state.due = false;
    state.proposal = null;
    return interception.fulfill({ json: { status: "applied", retainedPlayerIds: body.retainedPlayerIds } });
  });
  await page.goto(route(editor));
  await screen(page).getByRole("button", { name: "Open club", exact: true }).click();
  const contracts = screen(page).getByRole("button", { name: "Contracts", exact: true });
  await expect(screen(page).getByRole("heading", { name: home.name, exact: true })).toBeVisible();
  await contracts.click();
  const dialog = page.locator("dialog.club-contracts[open]");
  await expect(dialog.getByText("Squad contracts")).toBeVisible();
  return { state, writes, home, dialog };
}

for (const width of [320, 390]) {
  for (const theme of ["dark", "gold"]) {
    test(`contract renewal keeps five at ${width}px in ${theme}`, async ({ page }, info) => {
      const { home, writes, dialog } = await seedContracts(page, width, theme);
      const button = name => dialog.getByRole("button", { name, exact: true });
      async function capture(step) {
        await page.evaluate(() => document.fonts.ready.then(() => true));
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await page.screenshot({ path: info.outputPath(`contracts-${step}-${width}-${theme}.png`), animations: "disabled", scale: "css" });
      }
      await capture("overview");
      await button("Select players").click();
      const all = dialog.getByRole("checkbox");
      await expect(all).toHaveCount(5);
      await expect(dialog.getByText("Keeping", { exact: true })).toHaveCount(5);
      await expect(dialog.getByRole("checkbox", { name: "Keep Alex Dias" })).toBeDisabled();
      await expect(dialog.getByRole("checkbox", { name: "Keep Alex Dias" })).toBeChecked();
      await button("Keep all eligible players").click();
      await all.nth(1).uncheck();
      await all.nth(2).uncheck();
      await expect(button("Review renewal")).toBeDisabled();
      await expect(dialog.getByRole("alert")).toContainText("Keep at least 4");
      await capture("blocked");
      for (const checkbox of await all.all()) if (await checkbox.isEnabled()) await checkbox.uncheck();
      await expect(dialog.getByRole("button", { name: "I understand we must recruit" })).toBeVisible();
      await expect(button("Review renewal")).toBeDisabled();
      await button("Keep all eligible players").click();
      await button("Review renewal").click();
      await expect(dialog.getByText("5 staying · 0 leaving")).toBeVisible();
      await button("Back").click();
      await expect(dialog.locator("input:checked")).toHaveCount(5);
      await button("Review renewal").click();
      await expect(button("Confirm renewal")).toBeVisible();
      await capture("review");
      expect(writes).toEqual([]);
      await button("Confirm renewal").click();
      await expect(dialog.getByText(/Renewal completed/)).toBeVisible();
      expect(writes).toEqual([{ boundaryAt: "2026-11-30T18:30:00.000Z", retainedPlayerIds: home.memberIds,
        rosterVersion: "squad-1", proposalVersion: "draft", replaceProposal: false }]);
    });
  }
}

test("contract renewal needs a matching second captain and preserves the proposed release", async ({ page }, info) => {
  const { dialog, home, writes } = await seedContracts(page, 390, "gold", true);
  const button = name => dialog.getByRole("button", { name, exact: true });
  await button("Select players").click();
  await dialog.getByRole("checkbox", { name: "Keep Cameron Reed" }).uncheck();
  await button("Review renewal").click();
  await expect(dialog.getByText("4 staying · 1 leaving")).toBeVisible();
  const departing = dialog.locator(".cc-summary [data-leaving=true]");
  await expect(departing.locator("dt")).toHaveText("Leaving · 1");
  await expect(departing.locator("dd")).toHaveText(/^Cameron Reed · (On confirmation|.+ IST)$/);
  expect(writes).toHaveLength(0);
  await page.screenshot({ path: info.outputPath("contracts-named-review-390-gold.png"), animations: "disabled", scale: "css" });
  await button("Submit renewal for approval").click();
  await expect(dialog.getByText("Pending captain approval")).toBeVisible();
  await expect(button("Confirm renewal")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("contracts-pending-390-gold.png"), animations: "disabled", scale: "css" });
  await page.goto("about:blank");
  await page.goto(route(member, home._id));
  await screen(page).getByRole("button", { name: "Contracts", exact: true }).click();
  await button("Review proposal").click();
  await expect(dialog.getByRole("checkbox", { name: "Keep Cameron Reed" })).not.toBeChecked();
  await button("Review renewal").click();
  await button("Confirm renewal").click();
  await expect(dialog.getByText(/Renewal completed/)).toBeVisible();
  expect(writes[1].retainedPlayerIds).toEqual(writes[0].retainedPlayerIds);
});

test("contract renewal rejects stale review, member sees own dates and outsider has no entry", async ({ page }) => {
  const { state, dialog, writes, home } = await seedContracts(page, 320, "dark");
  const button = name => dialog.getByRole("button", { name, exact: true });
  await button("Select players").click();
  state.rosterVersion = "new";
  await button("Review renewal").click();
  await expect(button("Reload contracts")).toBeVisible();
  expect(writes).toHaveLength(0);
  await button("Reload contracts").click();
  await button("Select players").click();
  await button("Review renewal").click();
  state.proposalVersion = "changed";
  await button("Confirm renewal").click();
  await expect(dialog.getByRole("alert")).toContainText("Proposal changed");
  await expect(dialog.getByText(/Renewal completed/)).toHaveCount(0);
  await page.goto(route(member, home._id));
  await screen(page).getByRole("button", { name: "Contracts", exact: true }).click();
  await expect(dialog.getByText("Sam Patel", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/10 Oct 2026/)).toBeVisible();
  await expect(button("Select players")).toHaveCount(0);
  await page.goto(route(applicant, home._id));
  await expect(screen(page).getByRole("heading", { name: home.name })).toBeVisible();
  await expect(screen(page).getByRole("button", { name: "Contracts", exact: true })).toHaveCount(0);
});

test("captain opens contracts from grouped Club actions", async ({ page }, info) => {
  const { dialog } = await seedContracts(page, 390, "dark");
  await dialog.getByRole("button", { name: "Close" }).click();
  await screen(page).getByRole("button", { name: "Club actions", exact: true }).click();
  const panel = page.getByRole("region", { name: "Club actions", exact: true });
  await expect(panel.getByText("Squad and contracts")).toBeVisible();
  await expect(panel.getByText("Requests and invitations")).toBeVisible();
  await expect(panel.getByText("Club settings")).toBeVisible();
  await page.screenshot({ path: info.outputPath("contracts-actions-390-dark.png"), animations: "disabled", scale: "css" });
  await panel.getByText("Requests and invitations").click();
  await expect(panel.getByRole("button", { name: "Approve", exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Contracts", exact: true }).click();
  await expect(dialog.getByText("Squad contracts")).toBeVisible();
});

for (const [width, theme] of [[320, "dark"], [390, "gold"]]) {
  test(`Club actions and Earnings use phone styling on first open at ${width}px in ${theme}`, async ({ page }) => {
    const { home, writes } = await seedClubs(page, width, theme);
    await page.route("**/clubs/" + home._id + "/wallet", r => r.fulfill({ json: { wallet: { balance: 3000 }, transactions: [] } }));
    await page.route("**/clubs/wallet/me?rewards=true", r => r.fulfill({ json: { wallet: { balance: 24 }, transactions: [], rewards: [] } }));
    await page.goto(route(editor, home._id));
    await screen(page).getByRole("button", { name: "Club actions", exact: true }).click();
    const operations = page.locator("[data-mobile-club-operations]:visible");
    const panel = operations.getByRole("region", { name: "Club actions", exact: true });
    const contracts = panel.getByRole("button", { name: "Contracts", exact: true });
    await expect(contracts).toBeVisible();
    // Do not open the contract dialog first: the action panel must not rely on its lazy stylesheet.
    await expect(contracts).toHaveCSS("min-height", "44px");
    await expect(contracts).toHaveCSS("border-radius", "9px");
    await expect(panel).toHaveCSS("background-color", theme === "gold" ? "rgb(25, 25, 23)" : "rgb(20, 21, 25)");
    const settings = panel.locator("summary").filter({ hasText: "Club settings" });
    await expect(settings).toHaveCSS("display", "flex");
    await settings.click();
    await expect(panel.locator(".cc-formations button[aria-pressed=true]")).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await operations.getByRole("button", { name: "My Player & Wallet", exact: true }).click();
    const wallet = operations.locator(".clubs-player-desk");
    await expect(wallet.getByText("24", { exact: true })).toBeVisible();
    await expect(wallet.getByRole("button", { name: "Wallet", exact: true })).toHaveAttribute("aria-pressed", "true");
    await wallet.getByRole("button", { name: "Rewards", exact: true }).click();
    await expect(wallet.getByRole("heading", { name: "Personal rewards" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(writes).toEqual([]);
  });
}

test("directory search uses visible clubs and restores its trigger on dismiss", async ({ page }) => {
  const { away, writes } = await seedClubs(page, 320, "dark");
  await page.goto(route(visitor));
  const search = screen(page).getByRole("button", { name: "Search clubs" });
  await search.click();
  const sheet = page.getByRole("dialog", { name: "Search clubs" });
  await expect(sheet.getByRole("button", { name: /Northbank International/ })).toBeVisible();
  await sheet.getByRole("button", { name: "Close dialog" }).click();
  await expect(search).toBeFocused();
  await search.click();
  await sheet.getByRole("searchbox").fill("kings");
  await sheet.getByRole("button", { name: away.name }).click();
  await expect(screen(page).getByRole("heading", { name: away.name })).toBeVisible();
  expect(writes).toEqual([]);
});

test("club player analytics keeps a large themed dialog and mobile tabs remain usable", async ({ page }) => {
  await seedClubs(page, 320, "gold");
  const player = profiles[1];
  await page.route("**/clubs/players/discovery", r => r.fulfill({json: profiles}));
  await page.route("**/stats/player/" + player._id + "/performance", r => r.fulfill({json:{
    player, stats:{ggRating:8.5, defensiveRating:7.5},
    analytics:{totals:{matches:12,goals:6,assists:3,wins:8,draws:2,losses:2,performanceRating:8.2,winRate:.66,form:80},timeline:[],last10Ratings:[]},
  }}));
  await page.route("**/players/" + player._id + "/attributes", r => r.fulfill({json:{currentOvr:82,confidence:80,attributes:{pace:82,shooting:83,passing:80,dribbling:80,defending:73,physical:81}}}));
  await page.route("**/clubs/player/" + player._id + "/analytics", r => r.fulfill({json:{career:{matches:4},tenures:[]}}));
  await page.goto(route());
  await screen(page).getByRole("button", {name:"Players",exact:true}).click();
  await page.getByRole("button",{name:"Open player OVR card for "+player.name}).click();
  const dialog=page.getByRole("dialog", {name: /Player Card & Analytics/});
  await expect(dialog).toHaveClass(/bl-analytics-club/);
  await expect(dialog).not.toHaveClass(/mc-bottom-sheet/);
  await expect(dialog).toHaveCSS("background-color","rgb(25, 25, 23)");
  await expect(dialog.locator(".club-analytics-card-rating strong")).toHaveText("82");
  const tabs=dialog.getByRole("navigation",{name:"Player analytics sections"});
  await expect(tabs).toBeInViewport();
  await tabs.getByRole("button",{name:"Performance",exact:true}).click();
  await expect(dialog.locator(".club-analytics-hero-detail")).toBeHidden();
  await tabs.getByRole("button",{name:"Match History",exact:true}).click();
  await expect(dialog.locator("[data-analytics-section]")).toHaveAttribute("data-analytics-section","history");
  await tabs.getByRole("button",{name:"Overview",exact:true}).click();
  await expect(dialog.locator(".club-analytics-hero-detail")).toBeVisible();
  expect(await dialog.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await dialog.getByRole("button",{name:"Close dialog"}).click();
  await expect(dialog).toHaveCount(0);
});
