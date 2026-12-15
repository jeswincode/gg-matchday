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
      await expect(screen(page).getByRole("button", { name: "My club tools" })).toBeVisible();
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
      await expect(selectedTab).toHaveCSS("border-bottom-style", "solid");
      await expect(selectedTab).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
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
    await expect(screen(page).getByRole("heading", { name: "Browse clubs" })).toBeVisible();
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
    await expect(screen(page).getByRole("button", { name: "My club tools" })).toBeVisible();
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
