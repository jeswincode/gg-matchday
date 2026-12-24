import { expect, test } from "@playwright/test";
import { clubDateKey } from "../../src/features/clubs/clubPresentation.js";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import { COMMUNITY_WORLD_RELEASE_AT, communityWorldReleaseStatus } from "../../shared/communityWorldRelease.js";

const pageUrl = "/?community=" + foundingCommunityId + "&e2ePlayerId=65a000000000000000000002";
const id = n => n.toString(16).padStart(24, "0");
const teams = [
  { _id: id(81), name: "Northbank Athletic" },
  { _id: id(82), name: "Kingsway United" },
];
const result = {
  _id: id(84), name: "Sunday league", date: "2026-12-13",
  teamA: { label: teams[0].name, score: 3 }, teamB: { label: teams[1].name, score: 2 },
  participants: [], events: [], votingClosed: true,
};
const day = 24 * 60 * 60 * 1000;
const next = {
  _id: id(85), clubAId: teams[0]._id, clubBId: teams[1]._id, status: "accepted", source: "booked",
  fixtureDate: clubDateKey(Date.now() + day * 5),
};
const linked = { ...next, _id: id(86), status: "completed", mainMatchId: result._id };
const news = [{
  _id: id(87), headline: "Northbank edge a five-goal thriller", summary: "A one-goal win for Northbank Athletic.",
  body: "Northbank Athletic won 3–2 in the Sunday league.", match: result, createdAt: result.date,
}];

async function loadMatchday(page, { matches = [result], fixtures = [linked, next], clubs = teams, pending = [], home = {},
  stories = news, voting = { counts: [], total: 0, closed: true } } = {}) {
  await page.route(/\/api\/(?:communities\/[^/]+\/)?(?:matches(?:\/[^/?]+)?|clubs(?:\/matches|\/home)?|news)(?:\?.*)?$/, route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/clubs")) return route.fulfill({ json: clubs });
    if (path.endsWith("/clubs/matches")) return route.fulfill({ json: fixtures });
    if (path.endsWith("/clubs/home")) return route.fulfill({ json: home });
    if (path.endsWith("/pending-votes")) return route.fulfill({ json: pending });
    if (path.endsWith("/news")) return route.fulfill({ json: stories });
    if (path.endsWith("/matches")) return route.fulfill({ json: matches });
    if (path.endsWith("/matches/" + result._id)) {
      return route.fulfill({ json: { match: matches[0] || result, voting } });
    }
    return route.fallback();
  });
}

async function releaseWorld(page) {
  await page.route("**/api/community-world/status", route => route.fulfill({
    json: communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT),
  }));
}

async function phone(page, width) {
  await page.setViewportSize({ width, height: width === 320 ? 680 : 867 });
  await page.emulateMedia({ reducedMotion: "reduce" });
}

test.skip(({ isMobile }) => !isMobile, "This redesign covers the mobile Home.");

for (const width of [320, 390]) {
  for (const palette of ["dark", "gold"]) {
    test(`captures the signed-in Home at ${width}px in ${palette}`, async ({ page }, info) => {
      await phone(page, width);
      await page.addInitScript(value => {
        localStorage.setItem("gg-ballers-theme", value);
        localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: value === "gold", companion: true }));
      }, palette);
      await loadMatchday(page);
      await releaseWorld(page);
      await page.goto(pageUrl + "&e2eRole=viewer");
      const title = page.getByRole("heading", { name: "Latest result" });
      await expect(title).toBeVisible();
      const shortcuts = page.getByRole("region", { name: "Matchday shortcuts" });
      await expect(shortcuts.getByRole("button")).toHaveText(["Next match", "Squad", "Rankings", "Calendar", "Compare players"]);
      const more = page.getByRole("region", { name: "More from Matchday" });
      await expect(more.locator(".bl-mobile-home-row")).toHaveText(
        ["Match archive", "Hall of Fame", "Awards", "Compare players", "Season and player stats"]);
      await expect(shortcuts.getByRole("button", { name: "Next match" })).toHaveAccessibleDescription(/Time to be agreed/);
      const fixtureCard = shortcuts.locator(".bl-next-match");
      await expect(fixtureCard).toContainText("vs");
      await expect(fixtureCard).toContainText("Time to be agreed");
      await expect(page.getByRole("button", { name: /Vote for POTM/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "GG Companion" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Account menu" })).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", palette);
      const field = page.locator(".bl-mobile-home-field");
      await expect(field).toHaveCSS("background-color", palette === "dark" ? "rgb(9, 10, 12)" : "rgb(12, 12, 11)");
      await expect.poll(() => field.locator(".bl-showcase-panel:not([inert]) .bl-showcase-face").evaluate(node => getComputedStyle(node, "::before").backgroundImage)).toContain("floodlit-pitch-" + palette);
      await expect(page.getByRole("button", { name: /^Switch community/ })).toBeVisible();
      const fieldBox = await field.boundingBox();
      expect(fieldBox.x).toBe(0);
      expect(fieldBox.width).toBe(width);
      await expect(title).toHaveCSS("font-family", /Ballers Display/);
      await expect(title).toHaveCSS("text-align", "center");
      const titleBox = await title.boundingBox();
      expect(titleBox.x + titleBox.width / 2).toBeCloseTo(width / 2, 0);
      await expect(page.locator(".bl-showcase-panel:not([inert]) .bl-mobile-home-score")).toHaveCSS("font-family", /Ballers Score/);
      await expect.poll(() => page.evaluate(() => [...document.fonts].some(face =>
        face.family === "Ballers Display" && face.weight === "800" && face.status === "loaded"
      ))).toBe(true);
      const resultButton = field.getByRole("button", { name: "View match" });
      const resultLabel = resultButton.locator(".bl-mobile-home-result-label");
      expect((await resultLabel.boundingBox()).height).toBe(32);
      expect((await resultButton.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await expect(resultLabel).toHaveText("View match");
      await expect(resultLabel).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(resultLabel).toHaveCSS("border-top-width", "0px");
      await expect(resultLabel.locator("svg")).toHaveCount(0);
      const face = field.locator(".bl-showcase-panel:not([inert]) .bl-showcase-face");
      expect((await face.boundingBox()).height).toBeCloseTo(Math.max(216, Math.min(250, width * .58 - 20)), 0);
      // Neither the panel itself nor a decorative overlay may draw an edge.
      for (const edge of ["top", "right", "bottom", "left"]) {
        await expect(face).toHaveCSS(`border-${edge}-width`, "0px");
      }
      await expect(face).toHaveCSS("box-shadow", "none");
      await expect.poll(() => face.evaluate(node => getComputedStyle(node, "::after").content)).toBe("none");
      // Only the stadium artwork receives perspective, not the panel, links
      // or moving carousel. Its oversized art is clipped by the borderless face.
      const artDepth = await face.evaluate(node => {
        const style = getComputedStyle(node, "::before");
        return { transform: style.transform, shadow: style.boxShadow, border: style.borderTopWidth,
          animation: style.animationName, pointerEvents: style.pointerEvents };
      });
      expect(artDepth.transform).toMatch(/^matrix3d/);
      expect(artDepth).toMatchObject({ shadow: "none", border: "0px", animation: "none", pointerEvents: "none" });
      await expect(face).toHaveCSS("transform", "none");
      await expect(face.locator("..")).toHaveCSS("padding-inline-end", "8px");
      const header = page.locator(".bl-matchday-corners[data-night-bar]");
      await expect(header).toHaveCSS("border-bottom-width", "1px");
      await expect(header).toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)");
      const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
      await expect(dock.getByRole("button")).toHaveText(["Home", "Matches", "Rankings", "Clubs", "You"]);
      await expect(dock.getByRole("button", { name: "Home" })).toHaveAttribute("aria-current", "page");
      const frame = await dock.boundingBox();
      expect(frame.width).toBe(Math.min(width - 16, 350));
      expect(frame.x).toBeCloseTo((width - frame.width) / 2);
      const boxes = await dock.getByRole("button").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
      for (const [i, box] of boxes.entries()) {
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        if (i) expect(box.x - boxes[i - 1].right).toBeGreaterThanOrEqual(4);
      }
      const tile = await dock.getByRole("button", { name: "You" }).boundingBox();
      expect(tile.x + tile.width).toBeCloseTo(frame.x + frame.width, 0);
      expect(tile.height).toBeGreaterThanOrEqual(44);
      const arcade = page.getByRole("button", { name: "Open Community World" });
      await expect(arcade).toHaveAttribute("aria-haspopup", "dialog");
      await expect(arcade).toHaveText("");
      await arcade.scrollIntoViewIfNeeded();
      const artwork = arcade.locator("img");
      await expect.poll(() => artwork.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
      await expect(artwork).toHaveAttribute("src", "/floodlights/arcade-world-" + palette + ".webp");
      const tray = await arcade.boundingBox();
      const art = await artwork.boundingBox();
      const moments = await page.getByRole("region", { name: "Matchday moments" }).boundingBox();
      const moreBox = await more.boundingBox();
      await expect(arcade.locator(".bl-world-tray")).toHaveCount(0);
      await expect(arcade).toHaveCSS("border-top-width", "0px");
      await expect(arcade).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      expect(tray.width).toBeCloseTo(moments.width, 0);
      expect(art.width).toBeCloseTo(Math.min(tray.width * 1.1, tray.width + 32), 0);
      expect(art.height).toBeCloseTo(art.width / 2, 0);
      expect(tray.height).toBeCloseTo(art.height, 0);
      expect(tray.height).toBeGreaterThan(142);
      expect(art.y).toBeGreaterThanOrEqual(moments.y + moments.height);
      expect(art.y + art.height).toBeLessThan(moreBox.y);
      expect(art.x).toBeGreaterThanOrEqual(0);
      expect(art.x + art.width).toBeLessThanOrEqual(width);
      await arcade.tap();
      const preview = page.getByRole("dialog", { name: "Community World" });
      await expect(preview).toBeVisible();
      await expect(preview.getByRole("heading", { name: "Coming soon" })).toBeVisible();
      await expect(preview.locator(".bl-world-flight img")).toHaveCSS("animation-name", "none");
      await preview.getByRole("button", { name: "Close Community World" }).click();
      await expect(preview).toHaveCount(0);
      await expect(arcade).toBeFocused();
      await arcade.tap();
      await expect(preview).toBeVisible();
      await page.goBack();
      await expect(preview).toHaveCount(0);
      await expect(arcade).toBeFocused();
      await page.goForward();
      await expect(preview).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(preview).toHaveCount(0);
      await expect(arcade).toHaveAttribute("aria-expanded", "false");
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      const path = info.outputPath(`ballers-home-${width}-${palette}.png`);
      await page.screenshot({ path, scale: "css", animations: "disabled" });
      await info.attach(`Ballers Home ${width} ${palette}`, { path, contentType: "image/png" });
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const footer = await page.locator("#ballers-app").boundingBox();
      expect(footer.y + footer.height).toBeLessThan((await dock.boundingBox()).y);
      const ticket = page.getByRole("button", { name: news[0].headline });
      await ticket.click();
      const story = page.getByRole("dialog", { name: news[0].headline });
      await expect(story).toContainText(news[0].body);
      await expect(story).toHaveClass(/mc-bottom-sheet/);
      await expect(story.locator(".mc-sheet-body")).toBeVisible();
      const bounds = await story.boundingBox();
      expect(bounds.y).toBeGreaterThan(0);
      expect(bounds.height).toBeLessThanOrEqual((await page.evaluate(() => window.innerHeight)) * .56);
      expect(bounds.y + bounds.height).toBeCloseTo(await page.evaluate(() => window.innerHeight), 0);
      await story.getByRole("button", { name: "Close highlights" }).click();
      await expect(story).toHaveCount(0);
      await expect(ticket).toBeFocused();
    });
  }
}

test("Home follows the existing Club Gold setting", async ({ page }) => {
  await phone(page, 390);
  await loadMatchday(page);
  await page.goto(pageUrl + "&e2eRole=viewer");
  const field = page.locator(".bl-mobile-home-field");
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await expect(field).toHaveCSS("background-color", "rgb(9, 10, 12)");
  await dock.getByRole("button", { name: "You" }).tap();
  await page.getByRole("button", { name: "Settings", exact: true }).tap();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await settings.getByRole("button", { name: "Club Gold" }).click();
  await settings.getByRole("combobox", { name: "Theme", exact: true }).selectOption("light");
  await page.goBack();
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Close You" }).tap();
  await expect(field).toHaveCSS("background-color", "rgb(12, 12, 11)");
  await expect(dock.getByRole("button", { name: "Home" })).toHaveCSS("color", "rgb(197, 248, 106)");
  await expect(dock.getByRole("button", { name: "Home" })).not.toHaveCSS("background-color", "rgb(197, 248, 106)");
  await page.reload();
  await expect(field).toHaveCSS("background-color", "rgb(12, 12, 11)");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "golden");
});

test("long team names fit and the real result and fixture routes return to Home", async ({ page }, info) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await phone(page, 320);
  const longNames = [
    "International Northbank Association Football & Social Club",
    "Lower Kingsway West End Rovers Football Club",
  ];
  const clubs = teams.map((club, index) => ({ ...club, name: longNames[index], logoUrl: "/ballers-mark-dark.svg" }));
  await loadMatchday(page, { matches: [{
    ...result, teamA: { label: longNames[0], score: 12 }, teamB: { label: longNames[1], score: 10 },
  }], clubs });
  await page.goto(pageUrl + "&e2eRole=viewer");
  const lead = page.getByRole("region", { name: "Latest result" });
  await expect(lead.getByText(longNames[0], { exact: true })).toBeVisible();
  await expect(lead.getByText(longNames[1], { exact: true })).toBeVisible();
  await expect(lead.locator(".bl-showcase-panel:not([inert]) .ballers-team-badge img")).toHaveCount(2);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  const view = lead.getByRole("button", { name: "View match" });
  expect((await view.locator(".bl-mobile-home-result-label").boundingBox()).height).toBe(32);
  expect((await view.boundingBox()).height).toBeGreaterThanOrEqual(44);
  const score = await lead.locator(".bl-showcase-panel:not([inert]) .bl-mobile-home-score").boundingBox();
  const sides = lead.locator(".bl-showcase-panel:not([inert]) .bl-broadcast-side");
  const left = await sides.first().boundingBox();
  const right = await sides.last().boundingBox();
  expect(left.x + left.width).toBeLessThanOrEqual(score.x);
  expect(score.x + score.width).toBeLessThanOrEqual(right.x);
  expect(await view.evaluate(button => {
    const durations = getComputedStyle(button).transitionDuration.split(",").map(Number.parseFloat);
    return Math.max(...durations);
  })).toBeLessThan(0.001);
  await page.screenshot({ path: info.outputPath("ballers-home-320-long-names.png"), scale: "css", animations: "disabled" });
  await view.focus();
  await view.press("Enter");
  await expect(page).toHaveURL(url => url.searchParams.get("match") === result._id);
  await expect(page.getByRole("heading", { name: result.name })).toBeVisible();
  await expect(page.locator(".mc-match-detail")).toHaveCSS("animation-name", "none");
  await page.getByRole("button", { name: "← Back", exact: true }).tap();
  await expect(view).toBeInViewport();
  await expect(view).toBeFocused();
  const row = page.getByRole("button", { name: "Next match" });
  await row.tap();
  await expect(page).toHaveURL(url => url.searchParams.get("fixture") === next._id);
  const fixture = page.getByRole("dialog", { name: "Fixture preview" });
  await expect(fixture).toBeVisible();
  await fixture.getByRole("button", { name: "Close dialog" }).click();
  await expect(view).toBeVisible();
  await expect(row).toBeFocused();
  for (const [name, tab] of [["Squad", "players"], ["Rankings", "rankings"]]) {
    await page.getByRole("region", { name: "Matchday shortcuts" }).getByRole("button", { name }).tap();
    await expect(page).toHaveURL(url => url.searchParams.get("community") === foundingCommunityId &&
      url.searchParams.get("tab") === tab);
    await page.goBack();
    await expect(view).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("confirmed fixture leads in an unplayed community, and empty Home respects permissions", async ({ page }) => {
  await phone(page, 390);
  await loadMatchday(page, { matches: [], fixtures: [{ ...next, status: "requested" }, {
    ...next, _id: id(88), fixtureDate: clubDateKey(Date.now() - day),
  }, next], stories: [] });
  await page.goto(pageUrl + "&e2eRole=viewer");
  const lead = page.getByRole("region", { name: "Matchday shortcuts" });
  await expect(lead).toContainText("Time to be agreed");
  await lead.getByRole("button", { name: "Next match" }).tap();
  await expect(page).toHaveURL(url => url.searchParams.get("fixture") === next._id);
  await page.route("**/clubs/matches", route => route.fulfill({ json: [] }));
  await page.goto(pageUrl + "&e2eRole=viewer");
  const empty = page.getByRole("region", { name: "Matchday", exact: true });
  await expect(empty).toContainText("No results or confirmed fixtures yet.");
  await expect(empty.getByRole("button", { name: "Browse fixtures" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Record a match" })).toHaveCount(0);
  await page.goto(pageUrl.replace("000002", "000001") + "&e2eRole=editor");
  await expect(page.getByRole("button", { name: "Record a match", exact: true })).toBeVisible();
  await loadMatchday(page, { fixtures: [], stories: [] });
  await page.goto(pageUrl + "&e2eRole=viewer");
  await expect(page.getByRole("button", { name: "View match" })).toBeVisible();
  await expect(page.getByText("No confirmed fixture", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Next match" })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Ballers mobile navigation" }).getByRole("button", { name: "Matches" }).tap();
  await page.getByRole("button", { name: "Fixtures", exact: true }).tap();
  await expect(page).toHaveURL(url => url.searchParams.get("section") === "fixtures" && !url.searchParams.has("fixture"));
  await expect(page.getByText("No confirmed fixtures yet.", { exact: true })).toBeVisible();
});

test("the floating Companion opens the Club fixture and voting through their existing routes", async ({ page }) => {
  test.slow();
  await phone(page, 390);
  const playerId = id(89);
  const message = "Your vote was recorded.";
  await loadMatchday(page, { pending: [result], voting: {
    counts: [{ playerId, name: "Sam Patel", count: 0 }], total: 0, closed: false,
  } });
  await page.route(`**/matches/${result._id}/votes`, async route => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ playerId });
    await route.fulfill({ json: { message } });
  });
  await page.goto(pageUrl + "&e2eRole=viewer");
  const stage = page.locator(".gg-companion-stage:not([data-in-flow])");
  const companion = stage.getByRole("button", { name: "GG Companion" });
  await expect(companion).toBeVisible();
  await expect(companion).toBeInViewport();
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await expect.poll(async () => {
    const actor = await companion.boundingBox();
    const tabs = await dock.boundingBox();
    return Math.abs(actor.y + actor.height - tabs.y);
  }).toBeLessThan(3);
  await expect(page.locator(".bl-phone-dock-layer")).toHaveCSS("position", "fixed");
  await expect(stage).toHaveAttribute("data-dock-attached", "");
  const homeVote = page.getByRole("button", { name: /Vote for POTM/ });
  await expect(homeVote).toBeVisible();
  await homeVote.tap();
  await expect(page).toHaveURL(url => url.searchParams.get("ballot") === result._id);
  await page.getByRole("dialog", { name: /Player of the Match/ }).getByRole("button", { name: "Close dialog" }).tap();
  await expect(homeVote).toBeFocused();
  await expect(stage.getByRole("button", { name: "Open vote" })).toBeVisible({ timeout: 20_000 });
  await stage.getByRole("button", { name: "Open vote" }).tap();
  await expect(page).toHaveURL(url => url.searchParams.get("ballot") === result._id);
  const ballot = page.getByRole("dialog", { name: /Player of the Match/ });
  await ballot.getByRole("radio", { name: /Sam Patel/ }).check();
  await ballot.getByRole("button", { name: "Confirm final vote" }).click();
  await expect(ballot).toHaveCount(0);
  await expect(homeVote).toHaveCount(0);
  await expect(page.locator(".bl-mobile-home").getByRole("status").filter({ hasText: message })).toBeVisible();
  await loadMatchday(page, { home: { currentClub: teams[0], upcomingMatches: [{ ...next, clubBName: teams[1].name }] } });
  await page.goto(pageUrl + "&e2eRole=viewer");
  await expect(stage.getByRole("button", { name: "View fixture" })).toBeVisible({ timeout: 20_000 });
  await stage.getByRole("button", { name: "View fixture" }).tap();
  await expect(page).toHaveURL(url => url.searchParams.get("fixture") === next._id);
});

test("tapping the score opens detail with the dock fixed and restores Home", async ({ page }, info) => {
  await phone(page, 390);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await loadMatchday(page, { pending: [result], voting: {
    counts: [{ playerId: id(89), name: "Sam Patel", count: 0 }], total: 0, closed: false,
  } });
  await page.goto(pageUrl + "&e2eRole=viewer");
  const score = page.locator(".bl-showcase-panel:not([inert]) .bl-mobile-home-score");
  const opener = page.getByRole("button", { name: "View match" });
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await expect(opener).toBeVisible();
  await expect.poll(() => opener.evaluate(button => !button.closest("[inert]"))).toBe(true);
  const dockBox = await dock.boundingBox();
  await page.evaluate(() => window.scrollTo({ top: 82, behavior: "instant" }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(82);
  const scoreBox = await score.boundingBox();
  await page.touchscreen.tap(scoreBox.x + scoreBox.width / 2, scoreBox.y + scoreBox.height / 2);
  const detail = page.locator(".mc-match-detail[data-match-enter]");
  await expect(detail.getByRole("heading", { name: result.name, exact: true })).toBeVisible();
  await expect(detail).toHaveCSS("animation-duration", "0.14s");
  await expect(detail.getByRole("button", { name: "Match stats", exact: true })).toBeEnabled();
  expect(await dock.boundingBox()).toEqual(dockBox);
  await expect(detail.getByRole("heading", { name: "Player of the Match" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("mobile-match-detail.png"), scale: "css", animations: "disabled" });
  await detail.getByRole("button", { name: "← Back" }).tap();
  await expect(opener).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(82);
  expect(await dock.boundingBox()).toEqual(dockBox);
  await page.getByRole("button", { name: /Vote for POTM/ }).tap();
  const ballot = page.getByRole("dialog", { name: /Player of the Match/ });
  await expect(ballot.getByRole("radio", { name: /Sam Patel/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath("mobile-open-potm.png"), scale: "css", animations: "disabled" });
});

test("Home panels follow a held finger, stay in Home and distinguish today's ratings from all-time leaders", async ({ page }) => {
  await phone(page, 390);
  const leaderboard = ["Robin", "Taylor", "Alex", "Sam"].map((name, i) => ({
    name, playerId: id(200 + i), rank: i + 1, ggRating: 8 - i / 10, goals: [2, 7, 4, 3][i], assists: [4, 5, 6, 3][i],
  }));
  await loadMatchday(page, { matches: [
    result,
    { ...result, _id: id(2010), participants: [{ player: id(203), rating: 9.25 }] },
    { ...result, _id: id(2011), date: "2026-12-12", participants: [{ player: id(202), rating: 10 }] },
  ] });
  await page.route("**/stats/leaderboard*", route => route.fulfill({ json: { leaderboard } }));
  await page.goto(pageUrl + "&e2eRole=editor");
  const hero = page.locator(".bl-showcase");
  const current = hero.locator(".bl-showcase-panel:not([inert])");
  const heading = hero.locator("#journal-matchday-moment");
  await expect(heading).toHaveText("Latest result");
  const progress = hero.locator(".bl-showcase-progress");
  const activeMark = progress.locator("[data-active]");
  await expect(progress).toHaveAttribute("aria-label", "Panel 1 of 5: Latest result");
  await expect(progress.locator("span")).toHaveCount(5);
  await expect(activeMark).toHaveCount(1);
  await expect(activeMark).toHaveCSS("transition-property", "none");
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  const recordBar = page.locator("#mobile-home-record");
  await expect(recordBar).toBeVisible();
  await expect.poll(() => recordBar.evaluate(node => getComputedStyle(node, "::before").animationName)).toBe("none");
  await expect(recordBar).toHaveCSS("transform", "none");
  const tops = await page.locator(".bl-mobile-home-body").evaluate(el =>
    [".bl-showcase", ".bl-next-match", ".bl-quick-actions", "#mobile-home-record", "#journal-matchday-news"]
      .map(selector => el.querySelector(selector).getBoundingClientRect().top));
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  await expect(hero.getByRole("button")).toHaveCount(1);
  const session = await page.context().newCDPSession(page);
  const y = (await hero.boundingBox()).y + 90;
  const touch = (type, x) => session.send("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x, y }] : [] });
  const left = (await current.boundingBox()).x;
  await touch("touchStart", 294);
  for (let step = 1; step <= 16; step++) await touch("touchMove", 294 - step * 8);
  await expect.poll(async () => (await current.boundingBox()).x).toBeCloseTo(left - 128, 0);
  await touch("touchEnd");
  await expect(heading).toHaveText("Day’s standout");
  await expect(progress).toHaveAttribute("aria-label", "Panel 2 of 5: Day’s standout");
  await expect(progress.locator("span").nth(1)).toHaveAttribute("data-active", "true");
  await expect(current).toContainText("Sam");
  await expect(current).toContainText("9.25");
  const playerLabel = current.locator(".bl-mobile-home-result-label");
  await expect(playerLabel).toHaveText("View player");
  await expect(playerLabel).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(playerLabel).toHaveCSS("border-top-width", "0px");
  await expect(playerLabel.locator("svg")).toHaveCount(0);
  await hero.press("ArrowRight");
  await expect(heading).toHaveText("Highest rated");
  await expect(progress).toHaveAttribute("aria-label", "Panel 3 of 5: Highest rated");
  await expect(current).toContainText("Robin");
  await hero.press("ArrowRight");
  await expect(current.locator("strong")).toHaveText(["Alex", "Taylor", "Robin"]);
  await expect(progress).toHaveAttribute("aria-label", "Panel 4 of 5: Top assisters");
  await hero.press("ArrowRight");
  await expect(current.locator("strong")).toHaveText(["Taylor", "Alex", "Sam"]);
  await expect(progress).toHaveAttribute("aria-label", "Panel 5 of 5: Top scorers");
  await hero.press("ArrowRight");
  await expect(heading).toHaveText("Latest result");
  await expect(progress).toHaveAttribute("aria-label", "Panel 1 of 5: Latest result");
  await expect(page.getByRole("button", { name: "View match", exact: true })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(() => recordBar.evaluate(node => getComputedStyle(node, "::before").animationName)).toBe("bl-record-light-rock");
  await expect(recordBar).toHaveCSS("transform", "none");
  await touch("touchStart", 294);
  for (let step = 1; step <= 16; step++) await touch("touchMove", 294 - step * 14);
  await touch("touchEnd");
  await expect(heading).toHaveText("Day’s standout");
  await page.getByRole("button", { name: "Squad", exact: true }).tap();
  await expect(page.locator("#players-squad")).toBeVisible();
  await expect(page.locator("#ballers-app")).toHaveCount(0);
});

test("a match day spanning archive pages includes the last performance exactly once", async ({ page }) => {
  await phone(page, 320);
  await loadMatchday(page, { fixtures: [] });
  const first = Array.from({ length: 50 }, (_, index) => ({ ...result, _id: id(800 + index) }));
  const last = { ...result, _id: id(850), participants: [{ player: { _id: id(9), name: "River" }, rating: 8.8 }] };
  const pages = [];
  await page.route(/\/matches\?page=/, route => {
    const cursor = Number(new URL(route.request().url()).searchParams.get("page"));
    pages.push(cursor);
    return route.fulfill({ json: cursor === 1 ? first : [last, { ...result, date: "2026-12-12" }] });
  });
  await page.route("**/stats/leaderboard*", route => route.fulfill({ json: { leaderboard: [] } }));
  await page.goto(pageUrl + "&e2eRole=viewer");
  await expect(page.locator(".bl-showcase")).toContainText("River");
  expect(pages).toEqual([1, 2]);
  await expect(page.getByRole("button", { name: "Next match" })).toHaveCount(0);
  await page.locator(".bl-showcase").press("ArrowLeft");
  await expect(page.locator("#journal-matchday-moment")).toHaveText("Day’s standout");
  await page.locator(".bl-showcase").press("ArrowLeft");
  await expect(page.locator("#journal-matchday-moment")).toHaveText("Latest result");
});

test("showcase starts when statistics resolve and drifts uniformly without loading resets", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await loadMatchday(page, { matches: [result, { ...result, _id: id(2110), participants: [{ player: id(211), rating: 9 }] }] });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route("**/stats/leaderboard*", async route => {
    await gate;
    await route.fulfill({ json: { leaderboard: [
      { name: "River", playerId: id(211), rank: 1, ggRating: 8, goals: 2, assists: 3 },
    ] } });
  });
  try {
    await page.goto(pageUrl + "&e2eRole=viewer");
    const hero = page.locator(".bl-showcase");
    const track = hero.locator(".bl-showcase-track");
    const face = hero.locator(".bl-showcase-panel:not([inert]) .bl-showcase-face");
    await expect(hero.getByRole("heading", { name: "Latest result" })).toBeVisible();
    const progress = hero.locator(".bl-showcase-progress");
    await expect(progress).toHaveCount(0);
    await expect(face).toHaveCSS("border-radius", "0px");
    const first = await face.boundingBox();
    expect(first.x).toBe(0);
    expect(first.width).toBe(390);
    expect((await track.boundingBox()).width - first.width).toBe(8);
    release();
    await expect(hero.getByRole("button", { name: "Pause showcase" })).toBeVisible();
    await expect(progress).toHaveAttribute("aria-label", "Panel 1 of 5: Latest result");
    const offset = () => track.evaluate(node => {
      const transform = getComputedStyle(node).transform;
      return transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m41;
    });
    await expect.poll(offset).toBeLessThan(-6);
    const before = await offset();
    await page.waitForTimeout(350);
    const after = await offset();
    expect(after).toBeLessThan(before - 8);
    await hero.getByRole("button", { name: "Pause showcase" }).tap();
    const paused = await offset();
    await page.waitForTimeout(250);
    expect(await offset()).toBeCloseTo(paused, 0);
    await hero.getByRole("button", { name: "Resume showcase" }).tap();
    await expect.poll(offset).toBeLessThan(paused - 6);
    await expect(hero.getByText("Match result", { exact: true })).toHaveCount(0);
    await expect(progress).toHaveAttribute("aria-label", "Panel 2 of 5: Day’s standout", { timeout: 12_000 });
    await expect(progress.locator("span").nth(1)).toHaveAttribute("data-active", "true");
  } finally { release(); }
});


test("the arcade animates and keeps page swipes separate from its tap action", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await loadMatchday(page);
  await releaseWorld(page);
  await page.goto(pageUrl + "&e2eRole=viewer");
  const arcade = page.getByRole("button", { name: "Open Community World" });
  await arcade.scrollIntoViewIfNeeded();
  await expect(arcade.locator("img")).toHaveCSS("animation-name", "bl-world-console-idle");
  await expect(arcade.locator("img")).toHaveCSS("transform", /^matrix3d/);
  // The richer motion affects only the artwork, never the button hit target.
  await expect(arcade).toHaveCSS("transform", "none");
  await arcade.tap();
  const preview = page.getByRole("dialog", { name: "Community World" });
  await expect(preview.locator(".bl-world-flight img")).toHaveCSS("animation-name", "bl-world-camera-flight");
  await expect(preview.getByRole("heading", { name: "Coming soon" })).toBeVisible();
  await preview.getByRole("button", { name: "Close Community World" }).tap();
  await expect(preview).toHaveCount(0);
  await expect(arcade).toBeFocused();
  await arcade.scrollIntoViewIfNeeded();
  const arcadeBox = await arcade.boundingBox();
  const y = Math.round(arcadeBox.y + arcadeBox.height / 2);
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 294, y }] });
    for (let step = 1; step <= 16; step++) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 294 - step * 10, y }] });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally { await session.detach(); }
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "matches");
  await expect(preview).toHaveCount(0);
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await dock.getByRole("button", { name: "Home", exact: true }).tap();
  await expect(arcade).toHaveAttribute("aria-expanded", "false");
});

test("long Matchday Moments story uses an expandable bottom sheet and preserves its match link", async ({ page }) => {
  await phone(page, 390);
  const long = { ...news[0], body: "A detailed account of the match and its performances. ".repeat(55) };
  await loadMatchday(page, { stories: [long] });
  await page.goto(pageUrl + "&e2eRole=viewer");
  const ticket = page.getByRole("button", { name: long.headline });
  await ticket.click();
  const sheet = page.getByRole("dialog", { name: long.headline });
  await expect(sheet).toHaveClass(/mc-bottom-sheet/);
  const body = sheet.locator(".mc-sheet-body");
  await expect.poll(() => body.evaluate(node => node.scrollHeight - node.clientHeight)).toBeGreaterThan(0);
  const initial = (await sheet.boundingBox()).height;
  await sheet.getByRole("button", { name: "Expand sheet" }).click();
  await expect.poll(async () => (await sheet.boundingBox()).height).toBeGreaterThan(initial + 60);
  await sheet.getByRole("button", { name: "Show less" }).click();
  await expect.poll(async () => (await sheet.boundingBox()).height).toBeLessThan(initial + 10);
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(ticket).toBeFocused();
  await ticket.click();
  await sheet.getByRole("button", { name: "View match result" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(url => url.searchParams.get("match") === result._id);
  await expect(page.getByRole("heading", { name: result.name })).toBeVisible();
});
