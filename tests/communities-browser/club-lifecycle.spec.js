import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { clubDateKey } from "../../src/features/clubs/clubPresentation.js";

const origin = "http://127.0.0.1:5000";
const api = origin + "/api";

function account() {
  const id = randomUUID().replaceAll("-", "").slice(0, 24);
  return {
    "X-E2E-Test-Token": "gg-matchday-e2e-only-secret",
    "X-E2E-Test-Role": "viewer",
    "X-E2E-Test-Player-Id": id,
  };
}

test("clubs form, book and settle an official Matchday result inside their community", async ({ page, request }, info) => {
  test.setTimeout(180_000);
  const [owner, ...players] = Array.from({ length: 9 }, account);
  const prefix = randomUUID().slice(0, 8);
  async function call(method, path, headers, data, expected = 200, key) {
    const response = await request.fetch(path, {
      method, headers: { ...headers, ...(key ? { "Idempotency-Key": key } : {}) }, data,
    });
    expect(response.status(), method + " " + path + " returned " + await response.text()).toBe(expected);
    return expected === 204 ? undefined : response.json();
  }

  const roster = [["Owner", owner], ...players.map((headers, index) => ["Player " + index, headers])];
  for (const [name, headers] of roster) {
    await call("PATCH", api + "/communities/me", headers, {
      username: "test_" + headers["X-E2E-Test-Player-Id"],
      displayName: prefix + " " + name,
    });
  }
  const { id } = await call("POST", api + "/communities/", owner, { name: "Fixture " + prefix }, 201, randomUUID());
  const workspace = api + "/workspaces/" + id;
  const clubs = workspace + "/clubs";
  const playerId = new Map();
  for (const player of players) {
    const memberRoute = api + "/communities/" + id;
    const invite = await call("POST", memberRoute + "/invitation", owner, {}, 201);
    await call("POST", memberRoute + "/redeem", player, { token: invite.token });
    const { user } = await call("GET", workspace + "/auth/me", player);
    playerId.set(player, user.playerProfile);
  }

  async function formClub(name, squad) {
    const [founder, ...invitees] = squad;
    const application = await call("POST", clubs + "/formation", founder, { playerIds: invitees.map(player => playerId.get(player)) }, 201);
    const formation = clubs + "/formation/" + application._id;
    for (const player of invitees) await call("POST", formation + "/respond", player, { accept: true });
    await call("POST", formation + "/name", founder, { name });
    const vote = await call("POST", formation + "/captain/setup", founder, {});
    const candidatePlayerId = vote.captainCandidates[0];
    const captain = squad.find(player => playerId.get(player) === candidatePlayerId);
    for (const player of squad) await call("POST", formation + "/captain/vote", player, { candidatePlayerId });
    await call("POST", formation + "/details", captain, { details: "Established for the community fixture." });
    const club = await call("POST", clubs + "/admin/applications/" + application._id + "/approve", owner, {}, 201);
    expect(club).toMatchObject({ name, balance: 3000 });
    return { club, captain };
  }

  const home = await formClub(prefix + " Athletic", players.slice(0, 4));
  const away = await formClub(prefix + " Rovers", players.slice(4));
  const renewalPath = clubs + "/" + home.club._id + "/renewal";
  const contracts = await call("GET", renewalPath, home.captain);
  expect(contracts.contracts).toHaveLength(4);
  expect(contracts.isCaptain).toBe(true);
  expect(contracts.due).toBe(false);
  await call("GET", renewalPath, away.captain, undefined, 403);
  await call("POST", renewalPath, home.captain, {
    boundaryAt: contracts.boundaryAt, rosterVersion: contracts.rosterVersion,
    proposalVersion: contracts.proposalVersion, retainedPlayerIds: contracts.club.memberIds,
  }, 409);
  expect(await call("GET", renewalPath, home.captain)).toEqual(contracts);
  const day = offset => clubDateKey(Date.now() + offset * 86_400_000);
  const fixture = await call("POST", clubs + "/matches", home.captain, {
    clubAId: home.club._id, clubBId: away.club._id, fixtureDate: day(2),
  }, 201);
  const mobile = info.project.name === "chromium-mobile";
  if (mobile) {
    const live = page.waitForResponse(response =>
      new URL(response.url()).pathname === `/api/workspaces/${id}/live/profile-updates` && response.ok());
    await page.goto("/?" + new URLSearchParams({ community: id, tab: "calendar",
      e2eRole: owner["X-E2E-Test-Role"], e2ePlayerId: owner["X-E2E-Test-Player-Id"] }));
    const fixtureDay = new Date(day(2) + "T12:00:00Z");
    if (day(2).slice(0, 7) !== day(0).slice(0, 7)) await page.getByRole("button", { name: "Next month" }).click();
    const matchDates = page.getByRole("group", { name: "Quick calendar dates" });
    await matchDates.getByRole("button", { name: new RegExp(" " + fixtureDay.getUTCDate() + "$") }).click();
    await expect(page.getByText("No Club fixtures on this date.")).toBeVisible();
    await live;
  }
  const accepted = await call("POST", clubs + "/matches/" + fixture._id + "/respond", away.captain, { accept: true });
  expect(accepted.status).toBe("accepted");
  if (mobile) {
    const card = page.locator(".bl-match-fixture-row").filter({ hasText: home.club.name }).filter({ hasText: away.club.name });
    await expect(card).toBeVisible();
  }

  const date = day(-1);
  await call("POST", origin + "/__fixtures/communities/" + id + "/played-fixture", owner, { fixtureId: fixture._id, date }, 204);
  if (mobile) {
    await page.goto("/?" + new URLSearchParams({ community: id, tab: "clubs", section: "bookings",
      e2eRole: owner["X-E2E-Test-Role"], e2ePlayerId: owner["X-E2E-Test-Player-Id"] }));
    await page.getByText("Record a booked fixture", { exact: true }).click();
    await page.getByRole("button", { name: `${home.club.name} v ${away.club.name} · ${date}`, exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Match name" })).toHaveValue(`Clubs · ${home.club.name} vs ${away.club.name}`);
    await expect(page.getByRole("textbox", { name: "Side 1 name" })).toHaveValue(home.club.name);
  }
  const result = await call("POST", workspace + "/matches", owner, {
    clubFixtureId: fixture._id, date, name: prefix + " Clubs",
    teamA: { label: home.club.name, score: 1 }, teamB: { label: away.club.name, score: 0 },
    participants: [players[0], players[1], players[4], players[5]].map((player, index) => ({
      player: playerId.get(player), team: index < 2 ? "A" : "B", performanceCodes: index === 0 ? ["finisher"] : [],
    })),
    events: [{ player: playerId.get(players[0]), type: "goal" }],
  }, 201);
  expect(result.clubsSyncPending).toBe(false);
  const fixtures = await call("GET", clubs + "/matches", players[0]);
  expect(fixtures).toContainEqual(expect.objectContaining({
    _id: fixture._id, mainMatchId: result.match._id, status: "completed",
  }));
  const ownWallet = await call("GET", clubs + "/wallet/me", players[0]);
  expect(ownWallet.wallet.balance).toBeGreaterThan(0);
  const foundingFixtures = await call("GET", api + "/clubs/matches");
  expect(foundingFixtures.some(match => match._id === fixture._id)).toBe(false);
  expect((await request.get(clubs + "/matches")).status()).toBe(401);
});
