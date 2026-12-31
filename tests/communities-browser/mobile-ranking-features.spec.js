import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import { clubDateKey } from "../../src/features/clubs/clubPresentation.js";

const viewer = "65a000000000000000000002";
const id = value => value.toString(16).padStart(24, "0");
const year = Number(clubDateKey().slice(0, 4));
const past = year - 1;
const members = ["Sam Patel", "Alex Dias", "Taylor Fernandes", "Jordan Lee", "Cameron Reed",
  "Amelia Costa", "Devon Carter", "Leah Shah", "Maya Thomas", "Rafael Santiago", "Noah Campbell",
  "Ira Danielle de los Santos Fernandes"].map((name, index) => ({
  _id: index === 0 ? viewer : id(850 + index),
  name, position: ["Forward", "Midfielder", "Defender", "Goalkeeper"][index % 4],
}));
const match = {
  _id: id(910), name: "Sunday league", date: `${year}-06-17T23:55:00Z`,
  teamA: { label: "Northbank Athletic", score: 12 },
  teamB: { label: "Kingsway United", score: 2 },
  participants: [], events: [],
};
const awards = [
  { _id: id(920), type: "golden-boot", year: past, player: viewer, playerName: members[0].name, value: 9, metric: "goals" },
  { _id: id(921), type: "golden-boot", year: past, player: members[1]._id, playerName: members[1].name, value: 9, metric: "goals" },
  { _id: id(922), type: "motm", year, month: 6, player: viewer, playerName: members[0].name, value: 3, metric: "votes" },
];
const destination = (params = {}) => "/?" + new URLSearchParams({
  community: foundingCommunityId, e2eRole: "viewer", e2ePlayerId: viewer, tab: "rankings", ...params,
});
const dock = page => page.getByRole("navigation", { name: "Ballers mobile navigation" });
const main = page => page.locator("#matchday-content");
const ballot = page => page.getByRole("dialog", { name: "Player of the Match", exact: true });

async function fixture(page, width, theme, { empty = false, closed = false } = {}) {
  let submitted = "";
  let attempts = 0;
  await page.setViewportSize({ width, height: width === 390 ? 844 : 690 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(palette => {
    localStorage.setItem("gg-ballers-theme", palette);
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: palette === "gold", companion: false }));
  }, theme);
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?(?:players(?:\/[^/?]+)?|stats\/(?:hall-of-fame|awards|award-history)|matches\/(?:pending-votes|[a-f0-9]{24}(?:\/votes)?))(?:\?.*)?$/, async route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith("/players")) return route.fulfill({ json: empty ? [] : members });
    const player = members.find(item => path.endsWith("/players/" + item._id));
    if (player) return route.fulfill({ json: player });
    if (path.endsWith("/stats/awards")) return route.fulfill({ json: {
      winner: empty ? null : { player: viewer, name: members[0].name, value: 8.61 }, provisional: true,
    } });
    if (path.endsWith("/stats/award-history")) return route.fulfill({ json: {
      years: empty ? [] : [year, past], awards: empty ? [] : awards.filter(award => award.year === Number(url.searchParams.get("year"))),
    } });
    if (path.endsWith("/stats/hall-of-fame")) return route.fulfill({ json: {
      years: empty ? [] : [year, past], awards: empty ? [] : awards,
      records: [
        ["goals", 21], ["assists", 14], ["wins", 10], ["cleanSheets", 5], ["ggRating", 8],
      ].map(([key, value]) => ({ key, player: empty ? null : { playerId: viewer, name: members[0].name, [key]: value } })),
      mostMotm: empty ? null : { player: members[0], count: 3 },
    } });
    if (path.endsWith("/pending-votes")) {
      const matches = empty || closed || submitted ? [] : [match];
      return route.fulfill({ json: url.searchParams.get("scope") === "community" ? { matches, hasMore: false } : matches });
    }
    if (path.endsWith("/matches/" + match._id)) return route.fulfill({ json: {
      match, voting: { closed, myVote: submitted, winner: closed ? viewer : null, counts: empty ? [] : [
        { playerId: viewer, name: members[0].name, count: 2 },
        { playerId: members.at(-1)._id, name: members.at(-1).name, count: 1 },
      ] },
    } });
    if (path.endsWith("/matches/" + match._id + "/votes")) {
      if (++attempts === 1) return route.fulfill({ status: 503, json: { message: "Could not save the vote. Please try again." } });
      submitted = route.request().postDataJSON().playerId;
      return route.fulfill({ status: 201, json: { message: "Your final vote has been recorded." } });
    }
    return route.fallback();
  });
  return () => ({ submitted, attempts });
}

async function openShortcut(page, name) {
  await main(page).getByRole("button", { name, exact: true }).click();
}

async function checkScreen(page, title, width) {
  const heading = main(page).getByRole("heading", { name: title, exact: true, level: 1 });
  await expect(heading).toHaveCSS("font-family", /Ballers Display/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await expect(dock(page).getByRole("button", { name: "Rankings" })).toHaveAttribute("aria-current", "page");
}

async function capture(page, info, file, width, theme) {
  if (width !== 390) return;
  await expect.poll(() => page.evaluate(() => [...document.fonts].some(face =>
    face.family === "Ballers Display" && face.weight === "800" && face.status === "loaded"))).toBe(true);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.screenshot({ path: info.outputPath(`${file}-${theme}.png`), scale: "css", animations: "disabled" });
}

test.skip(({ isMobile }) => !isMobile, "The Rankings destinations are polished on signed-in mobile only.");

for (const width of [320, 390]) {
  for (const theme of ["dark", "gold"]) {
    test(`Squad, Awards, Hall of Fame and voting at ${width}px in ${theme}`, async ({ page }, info) => {
      test.slow();
      const vote = await fixture(page, width, theme);
      await page.route("**/api/communities/me", async route => {
        const response = await route.fetch();
        const data = await response.json();
        await route.fulfill({ response, json: { ...data, profile: { ...data.profile, username: "sam_pat" } } });
      });
      await page.goto(destination());
      await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", theme);
      const shortcuts = main(page).getByRole("group", { name: "More rankings" });
      await expect(shortcuts).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const center = await shortcuts.getByRole("button", { name: "Awards", exact: true }).boundingBox();
      const rail = await shortcuts.boundingBox();
      expect(center.x + center.width / 2).toBeCloseTo(rail.x + rail.width / 2, 0);
      await openShortcut(page, "Squad");
      await checkScreen(page, "Squad", width);
      const index = main(page).getByRole("navigation", { name: "Squad section links" });
      const links = index.getByRole("link");
      await expect(links).toHaveText(["Starting XI", "Compare players", "Player ratings"]);
      await expect(index).toBeVisible();
      const indexBounds = await index.boundingBox();
      const boxes = await links.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
      expect(boxes[1].x - boxes[0].right).toBeCloseTo(boxes[2].x - boxes[1].right, 0);
      expect(boxes[0].left).toBeCloseTo(indexBounds.x, 0);
      expect(boxes[2].right).toBeCloseTo(indexBounds.x + indexBounds.width, 0);
      expect(boxes.every(box => box.y === boxes[0].y && box.height >= 44)).toBe(true);
      const chapter = main(page).getByRole("region", { name: "Starting XI", exact: true });
      const count = chapter.locator(".bl-squad-filled-count");
      const title = chapter.getByRole("heading", { name: "Starting XI", exact: true });
      const identity = chapter.locator(".ballers-lineup-person");
      await expect(count).toHaveText(/^[0-9]+\/11 positions filled$/);
      await expect(identity.locator("small")).toHaveText("@sam_pat");
      await expect(count).toHaveCSS("font-size", await identity.locator("small").evaluate(node => getComputedStyle(node).fontSize));
      const titleBounds = await title.boundingBox(), countBounds = await count.boundingBox(), identityBounds = await identity.boundingBox();
      expect(countBounds.y - titleBounds.y - titleBounds.height).toBeGreaterThanOrEqual(0);
      expect(countBounds.y - titleBounds.y - titleBounds.height).toBeLessThan(12);
      expect(identityBounds.y).toBeGreaterThan(countBounds.y + countBounds.height);
      const roster = main(page).getByRole("list", { name: "Community players" });
      await expect(roster.getByRole("button")).toHaveCount(members.length);
      await capture(page, info, "squad", width, theme);

      const search = main(page).getByRole("searchbox", { name: "Search players" });
      await search.fill("a");
      const player = roster.getByRole("button", { name: new RegExp(members.at(-1).name) });
      await player.scrollIntoViewIfNeeded();
      expect((await player.boundingBox()).height).toBeGreaterThanOrEqual(44);
      const top = await page.evaluate(() => scrollY);
      expect(top).toBeGreaterThan(100);
      await player.press("Enter");
      await expect(page.getByRole("heading", { name: members.at(-1).name, exact: true })).toBeVisible();
      await page.getByRole("button", { name: /Back to Squad$/ }).click();
      await expect(search).toHaveValue("a");
      await expect(player).toBeFocused();
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(top);
      await main(page).getByRole("button", { name: "Back to Rankings", exact: true }).click();

      await openShortcut(page, "Awards");
      await checkScreen(page, "Awards", width);
      await expect(main(page).getByText(/Current leader · Winner not announced/)).toHaveCount(2);
      await capture(page, info, "awards", width, theme);
      const season = main(page).getByLabel("Season", { exact: true });
      await season.selectOption(String(past));
      const winners = main(page).getByRole("region", { name: "Recorded awards" }).getByRole("button", { name: /Golden Boot/ });
      await expect(winners).toHaveCount(2);
      await expect(main(page).getByRole("region", { name: "Current honours" })).toHaveCount(0);
      await expect(main(page).getByRole("button", { name: "View all-time records" })).toHaveCount(0);
      for (const winner of await winners.all()) {
        await expect(winner.locator(".bl-honour-value")).toHaveText("9");
        const badge = await winner.locator(".bl-honour-icon").boundingBox();
        expect(badge.width).toBeCloseTo(badge.height, 0);
        expect(badge.width).toBeLessThanOrEqual(44);
      }
      await winners.last().click();
      await page.getByRole("button", { name: /Back to Awards$/ }).click();
      await expect(season).toHaveValue(String(past));
      await main(page).getByRole("button", { name: "Back to Rankings", exact: true }).click();

      await openShortcut(page, "Hall of Fame");
      await checkScreen(page, "Hall of Fame", width);
      const career = main(page).getByRole("region", { name: "Career records" });
      const trophies = career.locator("[data-career-trophy]");
      await expect(trophies).toHaveCount(6);
      const artworks = await trophies.evaluateAll(items => items.map(item => ({
        shape: item.querySelector("path").getAttribute("d"),
        size: item.getBoundingClientRect().width,
        badge: item.closest(".bl-honour-icon").getBoundingClientRect().toJSON(),
      })));
      expect(new Set(artworks.map(art => art.shape)).size).toBe(6);
      expect(artworks.every(art => art.size > 0 && Math.abs(art.badge.width - art.badge.height) < 1)).toBe(true);
      await expect(career.getByRole("button", { name: /Highest/ }).locator(".bl-honour-value")).toHaveText("8.00");
      const archive = main(page).getByRole("region", { name: "Historic seasons" });
      await expect(archive.getByRole("heading", { name: String(past), exact: true })).toBeVisible();
      await expect(archive.getByRole("button", { name: /Golden Boot/ })).toHaveCount(2);
      await capture(page, info, "hall-of-fame", width, theme);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const seasonAwards = main(page).locator("summary", { hasText: "Season awards" });
      expect(await seasonAwards.evaluate(summary => summary.getBoundingClientRect().bottom))
        .toBeLessThan((await dock(page).boundingBox()).y);
      const record = archive.getByRole("button", { name: /Golden Boot/ }).last();
      await record.scrollIntoViewIfNeeded();
      await record.click();
      await page.getByRole("button", { name: /Back to Hall of Fame$/ }).click();
      await expect(record).toBeFocused();
      await main(page).getByRole("button", { name: "Back to Rankings", exact: true }).click();

      await dock(page).getByRole("button", { name: "Matches", exact: true }).click();
      const dropdown = main(page).locator("#bl-member-match-votes");
      const voting = main(page).getByRole("button", { name: "POTM voting", exact: true });
      await voting.tap();
      const open = main(page).getByRole("button", { name: "Open ballot for Sunday league" });
      await expect(open).toBeVisible();
      await expect(open).toContainText("Northbank Athletic 12–2 Kingsway United");
      await capture(page, info, "matches-votes", width, theme);
      const swipe = await page.context().newCDPSession(page);
      const box = await open.boundingBox();
      const press = { x: Math.floor(width * .75), y: Math.floor(box.y + box.height / 2) };
      await swipe.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [press] });
      await swipe.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...press, x: press.x - 135 }] });
      await swipe.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect(page).toHaveURL(/tab=matches/);
      await expect(ballot(page)).toHaveCount(0);
      await open.click();
      const sheet = ballot(page);
      await expect(sheet.getByText("Open", { exact: true })).toBeVisible();
      await expect(sheet.getByText("12–2", { exact: true })).toBeVisible();
      await expect(open).toContainText(await sheet.locator("time").innerText());
      await expect(voting).toHaveAttribute("aria-expanded", "true");
      const candidate = sheet.getByRole("radio", { name: new RegExp(members.at(-1).name) });
      await candidate.check();
      const submit = sheet.getByRole("button", { name: "Confirm final vote" });
      const radius = await submit.evaluate(button => getComputedStyle(button).borderRadius);
      expect(Number.parseFloat(radius)).toBeGreaterThan(0);
      await submit.focus();
      await expect(candidate.locator("..")).toHaveCSS("border-radius", radius);
      await candidate.focus();
      await capture(page, info, "voting", width, theme);
      expect((await submit.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await submit.click();
      await expect(sheet.getByRole("alert")).toHaveText("Could not save the vote. Please try again.");
      await expect(candidate).toBeChecked();
      await submit.click();
      await expect(sheet.getByText("Your final vote has been recorded.", { exact: true })).toBeVisible();
      await expect(sheet.getByText("Already voted", { exact: true })).toBeVisible();
      expect(vote()).toEqual({ submitted: members.at(-1)._id, attempts: 2 });
      await sheet.getByRole("button", { name: "Close dialog", exact: true }).click();
      await expect(page).toHaveURL(url => url.searchParams.get("tab") === "matches" && !url.searchParams.has("ballot"));
      await expect(dropdown).toContainText("No pending Player of the Match votes.");
      await expect(open).toHaveCount(0);
    });
  }
}

test("direct links retain closed and unavailable voting, and honours distinguish empty states", async ({ page }) => {
  await fixture(page, 320, "gold", { empty: true });
  await page.goto(destination({ section: "votes" }));
  await checkScreen(page, "Player of the Match voting", 320);
  await page.goto(destination({ tab: "players", section: "roster" }));
  await expect(main(page).getByText("No players yet")).toBeVisible();
  await page.goto(destination({ section: "awards" }));
  await expect(main(page).getByText(/Winner not announced/)).toHaveCount(2);
  await expect(main(page).getByText("No recorded awards for this season.")).toBeVisible();
  await page.goto(destination({ section: "honours" }));
  await expect(main(page).getByText("No historic seasons yet.")).toBeVisible();

  await page.goto(destination({ tab: "matches", section: "votes", ballot: match._id }));
  await expect(ballot(page).getByText("Not eligible", { exact: true })).toBeVisible();
  await expect(ballot(page).getByRole("button", { name: "Confirm final vote" })).toHaveCount(0);
  await page.unrouteAll({ behavior: "wait" });
  await fixture(page, 320, "gold", { closed: true });
  await page.reload();
  await expect(ballot(page).getByText("Closed", { exact: true })).toBeVisible();
  await expect(ballot(page).getByText("Official winner: Sam Patel", { exact: true })).toBeVisible();
  await expect(ballot(page).getByRole("radio").first()).toBeDisabled();
});

test("Awards opens eligible voting and a reversible showcase for recorded winners only", async ({ page }) => {
  const vote = await fixture(page, 390, "gold");
  await page.goto(destination({ section: "awards" }));
  const open = page.getByRole("button", { name: /Vote for Player of the Match/ });
  await open.click();
  await expect(ballot(page)).toBeVisible();
  await ballot(page).getByRole("button", { name: "Close dialog" }).click();
  await expect(open).toBeFocused();
  await main(page).getByLabel("Season", { exact: true }).selectOption(String(past));
  await expect(open).toHaveCount(0);
  const ticket = page.getByRole("button", { name: /trophy showcase/ });
  await expect(ticket).toContainText("2 honours · 2 players");
  await ticket.click();
  const room = page.getByRole("dialog", { name: past + " trophy showcase" });
  await expect(room).toBeVisible();
  await expect(room.locator("article[aria-hidden=false]")).toContainText(members[0].name);
  await room.getByRole("button", { name: "Next honour" }).click();
  await expect(room.locator("article[aria-hidden=false]")).toContainText(members[1].name);
  await page.keyboard.press("ArrowLeft");
  await expect(room.locator("article[aria-hidden=false]")).toContainText(members[0].name);
  await page.keyboard.press("Escape");
  await expect(ticket).toBeFocused();
  expect(vote().attempts).toBe(0);
  await main(page).getByLabel("Season", { exact: true }).selectOption(String(year));
  await open.click();
  const sheet = ballot(page);
  await sheet.getByRole("radio", { name: new RegExp(members.at(-1).name) }).check();
  const submit = sheet.getByRole("button", { name: "Confirm final vote" });
  await submit.click();
  await expect(sheet.getByRole("alert")).toContainText("Could not save");
  await submit.click();
  await expect(sheet.getByText("Already voted", { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "Close dialog" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(open).toHaveCount(0);
  expect(vote()).toEqual({ submitted: members.at(-1)._id, attempts: 2 });
});

test("underplayed month is shown as information, never a trophy", async ({ page }) => {
  await fixture(page, 390, "dark", { empty: true });
  await page.route(/\/stats\/awards\?.*$/, route => route.fulfill({ json: {
    winner: null, awards: [], provisional: true, insufficientMatches: new URL(route.request().url()).searchParams.has("month"),
  } }));
  await page.route(/\/stats\/award-history\?.*$/, route => {
    const selected = Number(new URL(route.request().url()).searchParams.get("year"));
    return route.fulfill({ json: { years: [year, past], awards: [], unawardedMonths: selected === past ? [12] : [] } });
  });
  await page.goto(destination());
  await openShortcut(page, "Awards");
  await expect(main(page).getByText("Not enough matches played this month", { exact: false })).toBeVisible();
  await main(page).getByLabel("Season", { exact: true }).selectOption(String(past));
  await expect(main(page).getByRole("region", { name: "Recorded awards" }).getByText("December " + past)).toBeVisible();
  await expect(main(page).getByRole("region", { name: "Recorded awards" }).getByText("Not enough matches played this month")).toBeVisible();
  await expect(main(page).getByRole("button", { name: /trophy showcase/i })).toHaveCount(0);
});

test("Home More from Matchday opens the existing rankings destinations and restores the originating shortcut", async ({ page }) => {
  await fixture(page, 390, "dark");
  await page.goto(destination({ tab: "home" }));
  const more = page.getByRole("region", { name: "More from Matchday" });
  for (const [label, heading, back] of [
    ["Hall of Fame", "Hall of Fame", "Back to Home"],
    ["Awards", "Awards", "Back to Home"],
    ["Compare players", "Select players", "Back to Matchday"],
  ]) {
    const shortcut = more.getByRole("button", { name: label, exact: true });
    await shortcut.scrollIntoViewIfNeeded();
    await shortcut.click();
    await expect(main(page).getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await main(page).getByRole("button", { name: back, exact: true }).click();
    await expect(page).toHaveURL(url => url.searchParams.get("tab") === "home");
    await expect(shortcut).toBeFocused();
  }
});


test("Season archive formats football counts as integers, ratings as decimals, and excludes the current honours", async ({ page }) => {
  await fixture(page, 390, "dark");
  const examples = [
    { type: "golden-boot", metric: "goals", value: 15 },
    { type: "assist-leader", metric: "assists", value: 8 },
    { type: "motm", metric: "votes", value: 3 },
    { type: "player", metric: "ggRating", value: 8 },
  ].map((award, i) => ({ ...award, _id: id(950 + i), year: past, player: viewer, playerName: members[0].name }));
  await page.route(/\/stats\/award-history\?.*$/, route => route.fulfill({ json: {
    years: [year, past],
    awards: Number(new URL(route.request().url()).searchParams.get("year")) === past ? examples : [],
  } }));
  await page.goto(destination({ section: "awards" }));
  const selector = main(page).getByLabel("Season", { exact: true });
  await expect(main(page).getByRole("region", { name: "Current honours" })).toBeVisible();
  await selector.selectOption(String(past));
  const history = main(page).getByRole("region", { name: "Recorded awards" });
  await expect(history.locator(".bl-honour-value")).toHaveText(["15", "8", "3", "8.00"]);
  await expect(main(page).getByRole("region", { name: "Current honours" })).toHaveCount(0);
  await expect(main(page).getByRole("button", { name: /Vote for Player of the Match/ })).toHaveCount(0);
  await page.getByRole("button", { name: /trophy showcase/ }).click();
  const room = page.getByRole("dialog", { name: past + " trophy showcase" });
  await expect(room.locator("article").nth(0)).toContainText("15 goals");
  await expect(room.locator("article").nth(1)).toContainText("8 assists");
  await expect(room.locator("article").nth(2)).toContainText("3 votes");
  await expect(room.locator("article").nth(3)).toContainText("8.00 ggRating");
  await page.keyboard.press("Escape");
  await selector.selectOption(String(year));
  await expect(main(page).getByRole("region", { name: "Current honours" })).toBeVisible();
});
