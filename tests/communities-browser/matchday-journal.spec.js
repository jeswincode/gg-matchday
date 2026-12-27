import { test, expect } from "@playwright/test";
import config from "../../playwright.config.js";
import { openFeature } from "../e2e/entry-helpers.js";

const api = "http://127.0.0.1:5000/api";
const headers = {
  "X-E2E-Test-Token": config.webServer[0].env.E2E_TEST_AUTH_SECRET,
  "X-E2E-Test-Role": "editor",
  "X-E2E-Test-Player-Id": "65a000000000000000000001",
};

test("feature navigation scrolls to ordered chapters while preserving the workspace", async ({ page }, info) => {
  test.slow();
  const mobile = info.project.name === "chromium-mobile";
  await page.addInitScript(theme => localStorage.setItem("gg-ballers-theme", theme), mobile ? "gold" : "dark");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const renderedErrors = [];
  page.on("pageerror", error => renderedErrors.push(error.message));
  const clubId = "65a000000000000000000098";
  await page.route(url => url.pathname.endsWith("/clubs"), route => route.fulfill({ json: [{
    _id: clubId, name: "Journal Athletic", description: "Fixture for the grouped club page.", memberIds: [], captainIds: [],
  }] }));
  await page.goto("/?e2eRole=editor&tab=home");
  await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
  const menus = [
    ["Rankings", "rankings", [["Top player", "overall"], ["Best offensive", "offensive"], ["Best defensive", "defensive"], ["POTM voting", "votes"]]],
    ["Squad", "players", mobile ? [["Starting XI", "squad"], ["Compare players", "comparison"], ["Player ratings", "ratings"]] : [["Players archive", "roster"], ["Player ratings", "ratings"], ["Compare players", "comparison"]]],
    ["Club", "clubs", [["My Club", "myClub"], ["Earnings", "playerDesk"], ["Betting", "betting"], ["Club matches", "bookings"], ["Overview", "overview"]]],
  ];
  const openWorkspace = (menu, tab, label, section) => mobile
    ? page.goto("/?e2eRole=editor&tab=" + tab + (section ? "&section=" + section : ""))
    : openFeature(page, menu, label);
  await openWorkspace("Discover", "home", "Matchday news", "journal-matchday-news");
  await expect(page.locator("#journal-matchday-news")).toBeFocused();
  await openWorkspace("Discover", "home");
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "home" && !url.searchParams.has("section"));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator(mobile ? ".bl-mobile-home h1" : "[data-ballers-matchday-hero] h1")).toBeInViewport();
  const shell = page.locator(".bl-matchday-shell");
  const expectSharedBackdrop = async workspace => {
    await expect(shell).toHaveCSS("background-image", /radial-gradient/);
    await expect(workspace.locator(".bl-grouped-intro")).toHaveCSS("background-image", "none");
    await expect(page.locator(".bl-matchday-corners")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  };
  for (const [menu, tab, entries] of menus) {
    const mobileRankings = mobile && tab === "rankings";
    const mobileClubs = mobile && tab === "clubs";
    const workspace = page.locator(mobileRankings ? "#matchday-content[data-mobile-ranking]" : mobileClubs
      ? ".bl-mobile-clubs" : `[data-grouped-page="${tab}"]`);
    const heading = mobileRankings ? ".bl-mobile-rankings h1" : mobileClubs ? ".bl-clubs-heading h1" : ".bl-grouped-intro h1";
    await openWorkspace(menu, tab);
    await expect(page).toHaveURL(url => url.searchParams.get("tab") === tab && !url.searchParams.has("section"));
    await expect(workspace.locator(heading)).toBeInViewport();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    for (const [label, section] of entries) {
      if (mobile && tab === "players") await workspace.getByRole("link", { name: label, exact: true }).tap();
      else await openWorkspace(menu, tab, label, section);
      await expect(page).toHaveURL(url => url.searchParams.get("tab") === tab && url.searchParams.get("section") === section);
      const target = page.locator(`#${tab}-${section}`);
      await expect(target).toBeFocused();
      await expect(target).toBeInViewport();
      if (!mobile && ((tab === "clubs" && ["playerDesk","betting","bookings","overview"].includes(section)) ||
        (tab === "players" && section === "ratings") || (tab === "rankings" && ["offensive","defensive","votes"].includes(section)))) {
        await page.screenshot({path:info.outputPath("desktop-review",tab+"-"+section+".png"),animations:"disabled"});
      }
    }
    await openWorkspace(menu, tab);
    await expect(page).toHaveURL(url => url.searchParams.get("tab") === tab && !url.searchParams.has("section"));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    if (mobileRankings) {
      const categories = workspace.getByRole("group", { name: "Ranking categories" });
      await expect(categories.getByRole("button")).toHaveText(["Overall", "Attack", "Defence"]);
      await expect(categories.getByRole("button", { name: "Overall" })).toHaveAttribute("aria-pressed", "true");
      await expect(workspace.getByRole("button", { name: "POTM voting", exact: true })).toHaveCount(0);
      await expect(workspace.locator(".bl-page-heading").getByRole("button", { name: "Squad" })).toBeVisible();
    } else if (mobileClubs) {
      await expect(workspace.getByRole("heading", { name: /^(Browse clubs|Find a club)$/ })).toBeVisible();
      await expect(workspace.getByRole("button", { name: "Club bookings" })).toBeVisible();
    } else {
      await expect(workspace.locator("[data-chapter]")).toHaveCount(entries.length);
      const chapterOrder = await workspace.locator("[data-chapter]").evaluateAll(sections => sections.map(section => section.dataset.chapter));
      expect(chapterOrder).toEqual(entries.map(([, section]) => section));
    }
    if (mobile && tab === "players") await expect(workspace.locator("#ballers-app")).toHaveCount(0);
    else await expect(workspace.locator("#ballers-app .bl-app-footer-wordmark")).toBeAttached();
    await page.screenshot({ path: info.outputPath("desktop-review", tab + "-workspace.png"), animations: "disabled" });
    await expect.poll(() => workspace.evaluate(element => {
      const overflow = element.scrollWidth - window.innerWidth;
      if (overflow > 1) {
        const visible = [...element.querySelectorAll("*")].filter(node => {
          const box = node.getBoundingClientRect();
          return box.right > window.innerWidth + 1 && box.width > 0 && getComputedStyle(node).position !== "fixed";
        }).slice(0, 8).map(node => [node.tagName, String(node.className).slice(0, 90), Math.round(node.getBoundingClientRect().right)]);
        return {overflow, visible};
      }
      return {overflow:0,visible:[]};
    }), tab + " must not overflow the viewport").toEqual({overflow:0,visible:[]});
    if (!mobile) await expectSharedBackdrop(workspace);
    await page.screenshot({ path: info.outputPath(`${tab}-workspace.png`), animations: "disabled" });
  }
  if (mobile) await page.goto("/?e2eRole=editor&tab=clubs&section=overview");
  else await openFeature(page, "Club", "Overview");
  const clubs = page.locator(mobile ? ".bl-mobile-clubs" : '[data-grouped-page="clubs"]');
  const clubDetails = mobile ? clubs.getByRole("button", { name: /Journal Athletic/ })
    : clubs.getByRole("heading", { name: "Journal Athletic", exact: true }).locator("../..").getByRole("button", { name: "Club details" });
  await clubDetails.click();
  if (mobile) {
    await expect(clubs.getByRole("heading", { name: "Journal Athletic", exact: true })).toBeVisible();
    await clubs.getByRole("button", { name: "Fixtures", exact: true }).click();
    await expect(clubs.getByRole("button", { name: "Club fixtures", exact: true })).toBeVisible();
    await clubs.getByRole("button", { name: "Back to Clubs", exact: true }).click();
  } else {
    await expect(shell.locator(".clubs-app")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const detail = page.getByRole("dialog", { name: "Journal Athletic" });
    await expect(detail.getByRole("button", { name: "Club fixtures" })).toBeVisible();
    await detail.getByRole("button", { name: "Close dialog" }).click();
    await expect(detail).toHaveCount(0);
  }
  await expect(clubDetails).toBeInViewport();
  await expect(page).toHaveURL(url => !url.searchParams.has("club"));
  if (!mobile) {
    await openFeature(page, "Hall of Fame");
    const honours = page.locator('[data-grouped-page="honours"]');
    await expect(honours.getByRole("heading", { level: 1, name: "Hall of Fame" })).toBeVisible();
    await expectSharedBackdrop(honours);
  }
  await page.goto("/?e2eRole=editor&tab=rankings&section=defensive");
  await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator("#rankings-defensive")).toBeFocused();
  await expect(page.locator("#rankings-defensive")).toBeInViewport();
  expect(renderedErrors).toEqual([]);
});

test("the journal centers the score, moves the latest news across, and loops wide result cards", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium-desktop", "The phone has its own Home layout and coverage.");
  const theme = "dark";
  await page.addInitScript(value => localStorage.setItem("gg-ballers-theme", value), theme);
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  const id = number => number.toString(16).padStart(24, "0");
  const alice = { _id: id(10), name: "Alice Forward" };
  const bea = { _id: id(11), name: "Bea Winger" };
  const matches = Array.from({ length: 6 }, (_, index) => ({
    _id: id(20 + index), name: `Journal fixture ${index + 1}`,
    date: new Date(Date.UTC(2026, 11, 10 - index)).toISOString(),
    teamA: { label: "Home side", score: 2 }, teamB: { label: "Away side", score: 1 },
    events: [{ type: "goal", player: alice }, { type: "goal", player: bea }, { type: "assist", player: bea }],
    participants: [{ player: alice, team: "A" }, { player: bea, team: "B" }],
    votingClosed: true, motmWinner: alice._id,
  }));
  const stories = [
    { _id: id(100), match: matches[0], headline: "Forwards share the scoring honours", summary: "Two forwards share top scorer.",
      body: "The home side finished 2–1.\n\nBea added the only recorded assist.", createdAt: matches[0].date, generatedBy: "gemini" },
    ...matches.slice(1).map((match, index) => ({ _id: id(101 + index), match,
      headline: `Earlier from the football desk ${index + 1}`, summary: "An earlier result.", createdAt: match.date })),
  ];
  await page.route(url => url.pathname.endsWith("/matches") && url.searchParams.has("page"), route => route.fulfill({ json: matches }));
  await page.route(url => url.pathname.endsWith("/news"), route => route.fulfill({ json: stories }));
  await page.route(url => url.pathname.endsWith(`/matches/${matches[1]._id}`), route => route.fulfill({
    json: { match: matches[1], voting: { counts: [], total: 0, closed: true, winner: alice._id } },
  }));
  await page.goto("/?e2eRole=editor&tab=home");
  await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
  const moment = page.getByRole("region", { name: "Matchday Moment", exact: true });
  await expect(moment.getByText("Joint top scorer")).toBeVisible();
  const tiedScorers = moment.locator('[data-placement="scorer"]');
  await expect(tiedScorers.locator("strong > span")).toContainText(["Alice Forward", "Bea Winger"]);
  await expect(moment.getByText("1 assist", { exact: true })).toBeVisible();
  await expect(moment.locator('[data-placement="winner"]').getByText("Alice Forward", { exact: true })).toBeVisible();
  await expect(moment.getByText("Gemini match report")).toBeVisible();
  const geometry = await moment.locator(".bl-editorial-formation").evaluate(element => {
    const rect = selector => element.querySelector(selector).getBoundingClientRect();
    const center = box => (box.left + box.right) / 2;
    const score = rect(".bl-editorial-scoreboard");
    return {
      centered: Math.abs(center(element.getBoundingClientRect()) - center(score)) < 2,
      flanked: rect('[data-placement="scorer"]').right <= rect('[data-placement="winner"]').left + 1 &&
        rect('[data-placement="assister"]').left >= rect('[data-placement="winner"]').right - 1,
      performersAlongside: ["scorer", "assister"].every(role => {
        const side = rect('[data-placement="' + role + '"]');
        return side.bottom > score.top && side.top < score.bottom;
      }),
      winnerBelow: rect('[data-placement="winner"]').top >= score.bottom,
    };
  });
  expect(geometry).toEqual({ centered: true, flanked: true, performersAlongside: true, winnerBelow: true });
  await page.locator("#journal-matchday-moment").evaluate(heading => window.scrollTo({ top: window.scrollY + heading.getBoundingClientRect().top - 78, behavior: "instant" }));
  await expect(moment.locator(".bl-editorial-formation")).toBeInViewport();
  await page.screenshot({ path: info.outputPath("desktop-review", "dark-13-matchday-moment.png"), animations: "disabled" });
  const news = page.getByRole("region", { name: "Latest news" });
  await expect(news.getByRole("heading", { level: 3 })).toHaveText(stories.slice(0, 5).map(story => story.headline));
  await news.getByRole("button", { name: "Read article", exact: true }).first().click();
  const article = page.getByRole("dialog", { name: stories[0].headline });
  await expect(article.getByText("Bea added the only recorded assist.")).toBeVisible();
  await article.getByRole("button", { name: "Close dialog" }).click();
  await expect(article).toHaveCount(0);
  const gallery = news.locator(".bl-editorial-news-viewport");
  await expect(news.locator(".bl-editorial-news-pin")).toHaveCSS("position", "sticky");
  await news.locator(".bl-editorial-news-scene").evaluate(element => {
    const pin = element.firstElementChild;
    const top = window.scrollY + element.getBoundingClientRect().top - parseFloat(getComputedStyle(pin).top);
    window.scrollTo({top:Math.max(0,top-2),behavior:"instant"});
  });
  await expect.poll(() => gallery.evaluate(element => element.scrollLeft)).toBeLessThan(5);
  await page.screenshot({ path: info.outputPath("desktop-review", "dark-16-news-initial.png"), animations: "disabled" });
  await news.locator(".bl-editorial-news-scene").evaluate(element => {
    const pin = element.firstElementChild;
    const top = window.scrollY + element.getBoundingClientRect().top - parseFloat(getComputedStyle(pin).top);
    window.scrollTo({ top: top + (element.offsetHeight - pin.offsetHeight) / 2, behavior: "instant" });
  });
  await expect.poll(() => gallery.evaluate(element => element.scrollLeft)).toBeGreaterThan(200);
  const pinTop = await news.locator(".bl-editorial-news-pin").evaluate(element => element.getBoundingClientRect().top);
  expect(pinTop).toBeGreaterThan(0);
  await gallery.screenshot({ path: info.outputPath("desktop-review", "dark-11-latest-news.png"), animations: "disabled" });
  const results = page.getByRole("region", { name: "Recent results" });
  await expect(results.getByRole("button", { name: /Journal fixture/ })).toHaveCount(5);
  await expect(results.getByRole("button", { name: /Journal fixture 6/ })).toHaveCount(0);
  await expect(results.getByRole("button", { name: /^(Next|Previous) result$/ })).toHaveCount(0);
  const rail = results.locator(".bl-editorial-rail-viewport");
  await expect(rail).toHaveCSS("scrollbar-width", "none");
  await rail.scrollIntoViewIfNeeded();
  if (info.project.name === "chromium-desktop") await page.mouse.move(1, 1);
  await expect.poll(() => rail.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  await rail.evaluate(element => {
    const [first, next] = element.querySelectorAll(".bl-editorial-track > ul");
    element.scrollLeft = next.offsetLeft - first.offsetLeft - 2;
  });
  await expect.poll(() => rail.evaluate(element => element.scrollLeft)).toBeLessThan(100);
  await results.getByRole("button", { name: "Pause results" }).click();
  await expect(results.getByRole("button", { name: "Play results" })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(results.getByRole("button", { name: "Play results" })).toHaveCount(0);
  await expect(results.locator(".bl-editorial-track ul")).toHaveCount(1);
  await rail.evaluate(element => { element.scrollLeft = 0; });
  const cardsFitting = await rail.evaluate(element => {
    const viewport = element.getBoundingClientRect();
    return [...element.querySelectorAll("li")].filter(card => card.getBoundingClientRect().right <= viewport.right).length;
  });
  expect(cardsFitting).toBe(4);
  await rail.screenshot({ path: info.outputPath("desktop-review", "dark-12-recent-results.png"), animations: "disabled" });
  await results.getByRole("button", { name: /Journal fixture 2/ }).click();
  await expect(page).toHaveURL(url => url.searchParams.get("match") === matches[1]._id);
  await expect(page.getByText("Journal fixture 2", { exact: true }).last()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "About GG Matchday" })).toBeVisible();
  await expect(page.getByText("Made by Jeswin", { exact: true })).toHaveCount(1);
  await expect(page.locator(".pr-footer")).toHaveCount(0);
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  const footer = page.locator("#ballers-app");
  await expect(footer.getByRole("heading", { name: "About GG Matchday" })).toBeVisible();
  await expect.poll(() => footer.evaluate(element => element.getBoundingClientRect().height - window.innerHeight)).toBeGreaterThanOrEqual(-1);
  await expect(footer.getByRole("link", { name: "Ballers home" }).locator("img")).toHaveAttribute("src", `/ballers-arcade-crest-${theme}.v1.svg`);
  await expect(footer.locator(".bl-app-footer-wordmark")).toBeInViewport();
  await expect.poll(() => footer.evaluate(element => Math.abs(element.getBoundingClientRect().bottom - window.innerHeight))).toBeLessThanOrEqual(2);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await footer.screenshot({ path: info.outputPath("matchday-footer.png"), animations: "disabled" });
  expect(pageErrors).toEqual([]);
});

test("the Matchday chapters open a full-page recorder and return the saved result", async ({ page, request }, info) => {
  test.slow();
  const videoRequests = [];
  page.on("request", request => { if (new URL(request.url()).pathname === "/ggmatchdaybg.mp4") videoRequests.push(request.url()); });
  const profile = await request.patch(api + "/communities/me", { headers, data: { username: "journal_recorder" } });
  expect(profile.ok()).toBe(true);
  await page.goto("/?e2eRole=editor&tab=home");
  const mobile = info.project.name === "chromium-mobile";
  const hero = page.locator(mobile ? ".bl-mobile-home-lead" : "[data-ballers-matchday-hero]");
  await expect(hero.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
  const crestButton = page.getByRole("button", { name: mobile ? /^Switch community/ : "Back to GG Matchday home", exact: true });
  await expect(crestButton).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(crestButton).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
  if (!mobile) await expect(hero.locator("img.bl-matchday-crest"))
    .toHaveAttribute("src", "/ballers-arcade-crest-dark.v1.svg");
  const background = page.locator(".bl-journal-light-field");
  if (!mobile) await expect(background).toHaveCSS("position", "fixed");
  if (info.project.name === "chromium-desktop") {
    const rect = await hero.boundingBox();
    const liquid = hero.locator(".bl-liquid-spotlight");
    await page.mouse.move(rect.x + rect.width * .29, rect.y + rect.height * .44);
    await expect.poll(() => hero.evaluate(element => parseFloat(element.style.getPropertyValue("--hero-light-x")))).toBeCloseTo(29);
    const wake = liquid.locator("defs path");
    await expect(wake).toHaveAttribute("d", /a/);
    const initial = await wake.getAttribute("d");
    await page.mouse.move(rect.x + rect.width * .60, rect.y + rect.height * .51, { steps: 12 });
    await expect(wake).not.toHaveAttribute("d", initial);
    await expect(wake).toHaveAttribute("d", /zM/);
    await expect(liquid).toHaveCSS("opacity", "1");
    await hero.screenshot({ path: info.outputPath("matchday-liquid.png") });
    await expect.poll(() => hero.evaluate(element => parseFloat(element.style.getPropertyValue("--hero-light-x")))).toBeCloseTo(60, 0);
    await expect(wake).toHaveAttribute("d", "");
    await expect(liquid).toHaveCSS("opacity", "0");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(liquid).toBeHidden();
    await expect(background.locator(".bl-journal-light-lines").first()).toHaveCSS("animation-name", "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
  await page.screenshot({ path: info.outputPath("matchday-hero.png") });
  const dock = page.getByRole("navigation", { name: /Matchday tabs|Main navigation|Matchday sections/ });
  await expect(dock).toHaveCount(0);
  await expect(page.locator("#gg-background-video")).toHaveCount(0);
  const features = page.getByRole("navigation", { name: "Matchday features" });
  const discover = features.getByRole("link", { name: "Discover", exact: true });
  const discoverOptions = features.getByRole("button", { name: "Discover options", exact: true });
  if (mobile) {
    await expect(features).toHaveCount(0);
    await expect(page.locator(".bl-matchday-sidebar")).toHaveCount(0);
    await expect(crestButton).toBeVisible();
  } else {
    await expect(features).toBeInViewport();
    await expect(features.getByRole("link", { name: "Hall of Fame" })).toBeVisible();
    await expect(features.getByRole("link", { name: "Career" })).toBeVisible();
    await discover.hover();
    const recent = features.getByRole("link", { name: "Recent matches", exact: true });
    await recent.hover({ timeout: 5000 });
    await expect(discoverOptions).toHaveAttribute("aria-expanded", "true");
    await expect(discover).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(features.getByRole("list", { name: "Discover links" }).getByRole("link")).toHaveText([
      "Matchday news", "Recent matches", "Matchday moment", "About",
    ]);
    await expect(features.locator(".bl-feature-preview")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(discoverOptions).toHaveAttribute("aria-expanded", "false");
    await discover.focus();
    await page.keyboard.press("ArrowDown");
    await expect(features.getByRole("link", { name: "Matchday news" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(discoverOptions).toBeFocused();
  }
  if (mobile) {
    for (const id of ["journal-recent-results", "journal-matchday-moment", "journal-matchday-news", "journal-about"]) {
      const target = page.locator("#" + id);
      await target.scrollIntoViewIfNeeded();
      await expect(target).toBeInViewport();
    }
  } else {
    await openFeature(page, "Discover", "Recent matches");
    await expect(page.locator("#journal-recent-results")).toBeFocused();
    await expect(page.locator("#journal-recent-results")).toBeInViewport();
    await expect(features).toBeInViewport();
    await openFeature(page, "Discover", "Matchday moment");
    await expect(page.locator("#journal-matchday-moment")).toBeFocused();
    await expect(page.locator("#journal-matchday-moment")).toBeInViewport();
    await openFeature(page, "Discover", "Matchday news");
    await expect(page.locator("#journal-matchday-news")).toBeFocused();
    await expect(page.locator("#journal-matchday-news")).toBeInViewport();
    await expect(page.locator('[data-chapter="matchday-news"] [data-arrived]').first()).toBeAttached();
    await openFeature(page, "Discover", "About");
    await expect(page.getByRole("heading", { name: "About GG Matchday" })).toBeFocused();
    await expect(page.getByRole("heading", { name: "About GG Matchday" })).toBeInViewport();
    await expect(background).toBeInViewport();
  }
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "home");
  await expect(page.getByRole("heading", { name: "Get the Ballers app" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rankings & season stats" })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("matchday-scroll.png") });
  const compareOrigin = mobile ? page.getByRole("region", { name: "More from Matchday" }) : page;
  await compareOrigin.getByRole("button", { name: "Compare players", exact: true }).click();
  const compare = page.getByRole("region", { name: "Compare players" });
  await expect(compare.getByRole("heading", { name: "Select players" })).toBeVisible();
  await compare.getByRole("combobox", { name: "Player 1", exact: true }).selectOption({ label: "E2E Player One" });
  await compare.getByRole("combobox", { name: "Player 2", exact: true }).selectOption({ label: "E2E Auction Captain One" });
  await compare.getByRole("button", { name: "Compare 2 players" }).click();
  const outcome = page.getByRole("dialog", { name: "Player Comparison" });
  await expect(outcome.getByText("All-time recorded performance")).toBeVisible();
  await outcome.getByRole("button", { name: "Close dialog" }).click();
  await compare.getByRole("button", { name: "Back to Matchday" }).click();
  await expect(compare).toHaveCount(0);
  const recordLabel = mobile ? "Record a match" : "Record Result";
  await page.getByRole("button", { name: recordLabel, exact: true }).first().click();
  const form = page.getByRole("region", { name: "Record match", exact: true });
  await expect(form.getByRole("heading", { name: "Match details", exact: true })).toBeVisible();
  await expect(dock).toHaveCount(0);
  const name = "Ballers journal workflow " + info.project.name;
  await form.getByLabel("Match name").fill(name);
  await form.getByRole("button", { name: "Continue to players" }).click();
  await form.getByRole("button", { name: "E2E Player One Side 1" }).click();
  await form.getByRole("button", { name: "E2E Auction Captain One Side 2" }).click();
  await form.getByRole("button", { name: "Add goals for E2E Player One" }).click();
  await form.getByRole("button", { name: "Review match" }).click();
  await expect(form.getByText("1–0", { exact: true })).toBeVisible();
  const saved = page.waitForResponse(response => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/matches");
  await form.getByRole("button", { name: "Save Match", exact: true }).click();
  const response = await saved;
  expect(response.ok(), await response.text()).toBe(true);
  const { match } = await response.json();
  try {
    await expect(form).toHaveCount(0);
    await expect(hero).toBeVisible();
    await expect(page.getByText("Match recorded.", { exact: true })).toBeVisible();
    if (mobile) {
      await page.getByRole("button", { name: "Match archive", exact: true }).click();
      await page.getByRole("button", { name: new RegExp(name) }).click();
      await expect(page).toHaveURL(url => url.searchParams.get("match") === match._id);
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
      await page.getByRole("button", { name: "← Back", exact: true }).click();
      await page.getByRole("navigation", { name: "Ballers mobile navigation" }).getByRole("button", { name: "Home", exact: true }).click();
    } else await expect(page.getByRole("region", { name: "Recent results" }).getByRole("button", { name: new RegExp(name) })).toBeVisible();
  } finally {
    if (match._id) await request.delete(api + "/matches/" + match._id, { headers });
  }
  await page.getByRole("button", { name: mobile ? "Calendar" : "Open calendar", exact: true }).click();
  const calendar = info.project.name === "chromium-mobile"
    ? page.getByRole("group", { name: "Quick calendar dates" })
    : page.locator('[data-companion-surface="calendar-panel"]');
  await expect(calendar).toBeVisible();
  await page.goBack();
  if (mobile) await page.goto("/?e2eRole=editor&tab=clubs&section=overview");
  else await openFeature(page, "Club", "Overview");
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "clubs");
  await expect(page.locator(".clubs-app")).toBeVisible();
  const viewer = "/?e2eRole=viewer&e2ePlayerId=65a000000000000000000002";
  await page.goto(viewer + "&tab=home");
  await expect(hero).toBeVisible();
  await expect(page.getByRole("button", { name: recordLabel, exact: true })).toHaveCount(0);
  await page.goto(viewer + "&tab=matches&action=record");
  await expect(form.getByText("Recording a match requires organizer access.")).toBeVisible();
  await expect(form.getByRole("button", { name: "Save Match" })).toHaveCount(0);
  expect(videoRequests).toEqual([]);
});
