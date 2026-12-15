import { expect, test } from "@playwright/test";
import { clubDateKey } from "../../src/features/clubs/clubPresentation.js";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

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
      return route.fulfill({ json: { match: result, voting } });
    }
    return route.fallback();
  });
}

async function phone(page, width) {
  await page.setViewportSize({ width, height: width === 320 ? 680 : 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
}

async function expectResultContrast(button) {
  const ratio = await button.evaluate(element => {
    const style = getComputedStyle(element);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d");
    function luminance(color) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, value => {
        const s = value / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    const foreground = luminance(style.color);
    const background = luminance(style.backgroundColor);
    return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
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
      await page.goto(pageUrl + "&e2eRole=viewer");
      const title = page.getByRole("heading", { name: "Latest result" });
      await expect(title).toBeVisible();
      await expect(page.getByRole("button", { name: "GG Companion" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Account menu" })).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", palette);
      const field = page.locator(".bl-mobile-home-field");
      await expect(field).toHaveCSS("background-color", palette === "dark" ? "rgb(195, 150, 255)" : "rgb(228, 186, 120)");
      await expect(field).toHaveCSS("background-image", "none");
      await expect(field.getByRole("button", { name: /^Switch community/ })).toBeVisible();
      const kickoff = field.getByRole("button", { name: /^Next kickoff/ });
      await expect(kickoff).toContainText("Time to be agreed");
      expect((await kickoff.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await expect(field.getByRole("button", { name: "Squad", exact: true })).toHaveCount(0);
      const fieldBox = await field.boundingBox();
      expect(fieldBox.x).toBe(0);
      expect(fieldBox.width).toBe(width);
      await expect(title).toHaveCSS("font-family", /Ballers Body/);
      await expect(title).toHaveCSS("font-size", "15px");
      await expect(title).toHaveCSS("text-align", "start");
      expect((await title.boundingBox()).x).toBe(20);
      const score = field.locator(".bl-mobile-home-score");
      await expect(score).toHaveCSS("font-family", /Ballers Display/);
      await expect(score).toHaveCSS("font-variant-numeric", "tabular-nums");
      expect((await score.boundingBox()).x).toBe(20);
      const scoreSize = await score.evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize));
      expect(scoreSize).toBeGreaterThanOrEqual(width === 390 ? 68 : 60);
      expect(scoreSize).toBeLessThanOrEqual(width === 390 ? 76 : 64);
      await expect(field.locator(".bl-mobile-home-team-score")).toHaveText(["3", "2"]);
      await expect.poll(() => page.evaluate(() => [...document.fonts].some(face =>
        face.family === "Ballers Display" && face.weight === "800" && face.status === "loaded"
      ))).toBe(true);
      const resultButton = field.getByRole("button", { name: "View result" });
      expect((await resultButton.boundingBox()).height).toBe(52);
      await expect(resultButton).toHaveCSS("background-color", palette === "dark" ? "rgb(245, 238, 255)" : "rgb(255, 242, 218)");
      await expectResultContrast(resultButton);
      const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
      await expect(dock.getByRole("button")).toHaveText(["Home", "Matches", "Rankings", "Clubs", "You"]);
      await expect(dock.getByRole("button", { name: "Home" })).toHaveAttribute("aria-current", "page");
      const dockBox = await dock.boundingBox();
      expect(dockBox.x).toBeGreaterThanOrEqual(16);
      if (width === 390) {
        const kickoffBox = await kickoff.boundingBox();
        expect(kickoffBox.y + kickoffBox.height).toBeLessThan(dockBox.y);
        expect((await field.locator(".bl-mobile-home-teams").boundingBox()).x).toBeGreaterThan((await score.boundingBox()).x);
      }
      const path = info.outputPath(`ballers-home-${width}-${palette}.png`);
      await page.screenshot({ path, scale: "css", animations: "disabled" });
      await info.attach(`Ballers Home ${width} ${palette}`, { path, contentType: "image/png" });
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const footer = await page.locator("#ballers-app").boundingBox();
      expect(footer.y + footer.height).toBeLessThan((await dock.boundingBox()).y);
      if (width === 390 && palette === "dark") {
        await page.getByRole("button", { name: news[0].headline }).click();
        await expect(page.getByRole("dialog", { name: news[0].headline })).toContainText(news[0].body);
      }
    });
  }
}

test("Home follows the existing Club Gold setting", async ({ page }) => {
  await phone(page, 390);
  await loadMatchday(page);
  await page.goto(pageUrl + "&e2eRole=viewer");
  const field = page.locator(".bl-mobile-home-field");
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await expect(field).toHaveCSS("background-color", "rgb(195, 150, 255)");
  await dock.getByRole("button", { name: "You" }).tap();
  await page.getByRole("button", { name: "Settings", exact: true }).tap();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await settings.getByLabel("Club Gold accent").check();
  await settings.getByRole("combobox", { name: "Theme", exact: true }).selectOption("light");
  await settings.getByRole("button", { name: "Close dialog" }).tap();
  await expect(field).toHaveCSS("background-color", "rgb(228, 186, 120)");
  await expect(dock.getByRole("button", { name: "Home" })).toHaveCSS("color", "rgb(184, 239, 136)");
  await expect(dock.getByRole("button", { name: "Home" })).not.toHaveCSS("background-color", "rgb(184, 239, 136)");
  await page.reload();
  await expect(field).toHaveCSS("background-color", "rgb(228, 186, 120)");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "golden");
  const button = field.getByRole("button", { name: "View result" });
  await expectResultContrast(button);
  await dock.getByRole("button", { name: "You" }).tap();
  await page.getByRole("button", { name: "Settings", exact: true }).tap();
  await settings.getByRole("combobox", { name: "Theme", exact: true }).selectOption("system");
  await settings.getByRole("button", { name: "Close dialog" }).tap();
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme === "light" ? "golden" : "dark");
    await expectResultContrast(button);
  }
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
  }], clubs, fixtures: [linked, { ...next, kickoffAt: next.fixtureDate + "T18:30:00+05:30", venue: "Northbank Ground" }] });
  await page.goto(pageUrl + "&e2eRole=viewer");
  const lead = page.getByRole("region", { name: "Latest result" });
  await expect(lead.getByText(longNames[0], { exact: true })).toBeVisible();
  await expect(lead.getByText(longNames[1], { exact: true })).toBeVisible();
  await expect(lead.locator(".ballers-team-badge img")).toHaveCount(2);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  const view = lead.getByRole("button", { name: "View result" });
  expect((await view.boundingBox()).height).toBe(52);
  const score = await lead.locator(".bl-mobile-home-score").boundingBox();
  await expect(lead.locator(".bl-mobile-home-score")).toHaveCSS("font-size", "54px");
  const teamLabels = await lead.locator(".bl-mobile-home-teams").boundingBox();
  expect(score.y + score.height).toBeLessThan(teamLabels.y);
  expect(teamLabels.width).toBeGreaterThan(250);
  expect(await view.evaluate(button => {
    const durations = getComputedStyle(button).transitionDuration.split(",").map(Number.parseFloat);
    return Math.max(...durations);
  })).toBeLessThan(0.001);
  await page.screenshot({ path: info.outputPath("ballers-home-320-long-names.png"), scale: "css", animations: "disabled" });
  await view.focus();
  await view.press("Enter");
  await expect(page).toHaveURL(url => url.searchParams.get("match") === result._id);
  await expect(page.getByRole("heading", { name: result.name })).toBeVisible();
  await page.getByRole("button", { name: "← Back", exact: true }).tap();
  await expect(view).toBeInViewport();
  await expect(view).toBeFocused();
  const row = page.getByRole("button", { name: /^Next kickoff/ });
  await expect(row).toContainText(/6:30.*IST/);
  await expect(row).toContainText("Northbank Ground");
  await row.tap();
  await expect(page).toHaveURL(url => url.searchParams.get("fixture") === next._id);
  const fixture = page.getByRole("dialog", { name: "Fixture preview" });
  await expect(fixture).toBeVisible();
  await fixture.getByRole("button", { name: "Close dialog" }).click();
  await expect(view).toBeVisible();
  expect(errors).toEqual([]);
});

test("confirmed fixture leads in an unplayed community, and empty Home respects permissions", async ({ page }) => {
  await phone(page, 390);
  await loadMatchday(page, { matches: [], fixtures: [{ ...next, status: "requested" }, {
    ...next, _id: id(88), fixtureDate: clubDateKey(Date.now() - day),
  }, next], stories: [] });
  await page.goto(pageUrl + "&e2eRole=viewer");
  const lead = page.getByRole("region", { name: "Next kickoff" });
  await expect(lead).toContainText("Time to be agreed");
  await expect(page.locator(".bl-mobile-home-kickoff")).toHaveCount(0);
  await lead.getByRole("button", { name: "View fixture" }).tap();
  await expect(page).toHaveURL(url => url.searchParams.get("fixture") === next._id);
  await page.route("**/clubs/matches", route => route.fulfill({ json: [] }));
  await page.goto(pageUrl + "&e2eRole=viewer");
  const empty = page.getByRole("region", { name: "Matchday", exact: true });
  await expect(empty).toContainText("No results or confirmed fixtures yet.");
  await expect(empty.getByRole("button", { name: "Browse fixtures" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Record a match" })).toHaveCount(0);
  await page.goto(pageUrl.replace("000002", "000001") + "&e2eRole=editor");
  await expect(empty.getByRole("button", { name: "Record a match" })).toBeVisible();
  await loadMatchday(page, { fixtures: [], stories: [] });
  await page.goto(pageUrl + "&e2eRole=viewer");
  await expect(page.getByRole("button", { name: "View result" })).toBeVisible();
  const kickoff = page.locator(".bl-mobile-home-field .bl-mobile-home-kickoff");
  await expect(kickoff.getByText("No upcoming fixtures", { exact: true })).toBeVisible();
  await expect(kickoff.getByRole("button")).toHaveCount(0);
});

test("the in-flow Companion opens the Club fixture and voting through their existing routes", async ({ page }) => {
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
  const stage = page.locator(".gg-companion-stage[data-in-flow]");
  const companion = stage.getByRole("button", { name: "GG Companion" });
  await expect(companion).toBeVisible();
  const stageBox = await stage.boundingBox();
  const companionBox = await companion.boundingBox();
  const calendar = await page.getByRole("button", { name: "Calendar", exact: true }).boundingBox();
  expect(companionBox.y).toBeGreaterThanOrEqual(stageBox.y);
  expect(companionBox.y).toBeGreaterThanOrEqual(calendar.y + calendar.height);
  await expect(stage.getByRole("button", { name: "Open vote" })).toBeVisible({ timeout: 20_000 });
  await stage.getByRole("button", { name: "Open vote" }).tap();
  await expect(page).toHaveURL(url => url.searchParams.get("ballot") === result._id);
  const ballot = page.getByRole("dialog", { name: /Player of the Match/ });
  await ballot.getByRole("radio", { name: /Sam Patel/ }).check();
  await ballot.getByRole("button", { name: "Confirm final vote" }).click();
  await expect(ballot).toHaveCount(0);
  await expect(page.locator(".bl-mobile-home").getByRole("status").filter({ hasText: message })).toBeVisible();
  await loadMatchday(page, { home: { currentClub: teams[0], upcomingMatches: [{ ...next, clubBName: teams[1].name }] } });
  await page.goto(pageUrl + "&e2eRole=viewer");
  await expect(stage.getByRole("button", { name: "View fixture" })).toBeVisible({ timeout: 20_000 });
  await stage.getByRole("button", { name: "View fixture" }).tap();
  await expect(page).toHaveURL(url => url.searchParams.get("fixture") === next._id);
});
