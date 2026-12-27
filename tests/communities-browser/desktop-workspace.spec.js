import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop workspace starts at 768px");
  await page.emulateMedia({ reducedMotion: "reduce" });
});

for (const theme of ["dark", "gold"]) {
  test(`desktop ${theme} • navigate from Calendar to a report and return to search`, async ({ page }, info) => {
    test.slow();
    await page.setViewportSize({ width: 1440, height: 900 });
    const capture = async name => {
      if (name !== "02-transparent-navigation") {
        await page.mouse.move(15, 140);
        if (await page.locator(".bl-feature-shade").count()) await page.keyboard.press("Escape");
        await expect(page.locator(".bl-feature-shade")).toHaveCount(0);
      }
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: info.outputPath("desktop-review", theme + "-" + name + ".png"), animations: "disabled" });
    };
    await page.addInitScript(value => localStorage.setItem("gg-ballers-theme", value), theme);
    await page.goto("/?e2eRole=editor&tab=home");
    await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
    const nav = page.getByRole("navigation", { name: "Matchday features" });
    const link = name => nav.getByRole("link", { name, exact: true });
    await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme", theme);
    await expect(link("Matchday")).toBeVisible();
    await capture("01-discover");
    await link("Discover").press("ArrowDown");
    await expect(link("Matchday news")).toBeFocused();
    await capture("02-transparent-navigation");
    await page.keyboard.press("Escape");
    await page.getByRole("navigation", { name: "Matchday shortcuts" }).getByRole("button", { name: "Calendar" }).press("Enter");
    await expect(link("Matchday")).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".calendar-grid")).toBeVisible();
    await capture("03-calendar");
    await page.getByRole("button", { name: "Next month" }).click();
    await page.getByRole("button", { name: "Previous month" }).click();
    await page.locator(".mc-tabs").getByText("Results", { exact: true }).click();
    const results = page.getByRole("searchbox", { name: "Search loaded results" });
    await results.fill("no such fixture");
    await expect(page.getByText("No results for these filters.")).toBeVisible();
    await results.fill("Rating Side");
    const dates = page.getByRole("combobox", { name: "Match date" });
    await dates.selectOption({ index: 1 });
    const selectedDay = await dates.inputValue();
    const day = page.getByRole("button", { name: "Results on " + selectedDay });
    await expect(day).toHaveAttribute("aria-pressed", "true");
    await day.click();
    await expect(dates).toHaveValue("");
    await day.click();
    await expect(dates).toHaveValue(selectedDay);
    const match = page.locator(".mc-result-list .gg-match-open").first();
    await match.click();
    const report = page.locator(".bl-report");
    await expect(report).toBeVisible();
    await capture("04-match-report");
    const side = report.locator(".bl-report-sides button").last();
    await side.click();
    await expect(side).toHaveAttribute("aria-pressed", "true");
    await report.getByRole("button", { name: "View lineups", exact: false }).click();
    await expect(report.getByText("Recorded lineups")).toBeVisible();
    await report.getByRole("button", { name: "Stats", exact: true }).click();
    await expect(report.getByText("Player performances")).toBeVisible();
    await report.getByRole("button", { name: "Lineups", exact: true }).click();
    await expect(report.getByText("Recorded lineups")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(report).toHaveCount(0);
    await expect(match).toBeFocused();
    await expect(dates).toHaveValue(selectedDay);
    await expect(results).toHaveValue("Rating Side");

    await link("Rankings").click();
    const search = page.getByRole("searchbox", { name: "Find player" });
    await expect(page.locator(".bl-desktop-ranking").first()).toBeVisible();
    await expect(search).toBeInViewport();
    await expect(page.locator(".gg-leaderboard-table .gg-player-link").first()).toBeVisible();
    await capture("05-rankings");
    await search.fill("No player by this name");
    await expect(page.getByText("No matching players.", { exact: true }).first()).toBeVisible();
    await search.fill("Player One");
    await page.getByRole("button", { name: "Full stats", exact: true }).click();
    const goals = page.getByRole("button", { name: "Sort by Goals", exact: true });
    await goals.click();
    await expect(goals.locator("..")).toHaveAttribute("aria-sort", "descending");
    await page.locator(".gg-leaderboard-table .gg-player-link").first().click();
    await expect(page.locator(".player-profile")).toBeVisible();
    await capture("06-career");
    await page.locator(".player-profile .back-button").click();
    await expect(search).toHaveValue("Player One");
    await expect(goals.locator("..")).toHaveAttribute("aria-sort", "descending");
    await expect(page.locator(".gg-leaderboard-table .gg-player-link").first()).toBeFocused();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(nav).toBeInViewport();
    await link("Squad").click();
    const formation = page.locator(".gg-lineup-select select");
    await expect(page.locator(".gg-squad[data-desktop-board]")).toBeVisible();
    await expect(page.locator(".bl-desktop-bench-preview")).toBeVisible();
    expect(await page.locator(".bl-desktop-bench-preview").evaluate(bench => [...bench.querySelectorAll("button")].every(button => button.getBoundingClientRect().right <= bench.getBoundingClientRect().right + 1))).toBe(true);
    expect(await page.locator(".gg-squad[data-desktop-board] .gg-pitch").evaluate(pitch => {
      const boxes = [...pitch.querySelectorAll(".gg-pitch-spot > :is(.gg-lineup-player,.gg-lineup-empty)")].map(marker => marker.getBoundingClientRect());
      return boxes.every((box, i) => boxes.slice(i+1).every(other => box.right <= other.left + 1 || other.right <= box.left + 1 || box.bottom <= other.top + 1 || other.bottom <= box.top + 1));
    })).toBe(true);
    await capture("07-squad");
    await formation.selectOption("4-4-2");
    await expect(formation).toHaveValue("4-4-2");
    const sort = page.locator(".bl-roster-order").getByRole("button", { name: /Rating/ });
    await sort.click();
    await expect(sort).toHaveAttribute("aria-pressed", "true");
    await link("Hall of Fame").click();
    await expect(page.getByRole("region", { name: "Career records" })).toBeVisible();
    await capture("08-hall-of-fame");
    await link("Club").click();
    await expect(page.locator(".bl-grouped-intro h1")).toBeInViewport();
    await expect(page.locator(".bl-locker-title")).toBeVisible();
    await capture("09-my-club");
  });
}

test("a viewer can browse the archive at 768px without editor actions", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 680 });
  await page.goto("/?e2eRole=viewer&e2ePlayerId=65a000000000000000000002&tab=matches");
  await expect(page.locator(".mc-result-list .gg-match-open").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Record match" })).toHaveCount(0);
  await expect(page.locator(".mc-result-list").getByRole("button", { name: /Edit|Delete/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
});

test("desktop navigation floats over the journal and supports keyboard and dismissal", async ({ page }) => {
  await page.goto("/?e2eRole=editor&tab=home");
  const nav = page.getByRole("navigation", { name: "Matchday features" });
  const rankings = nav.getByRole("link", { name: "Rankings", exact: true });
  await rankings.hover();
  const links = nav.getByRole("list", { name: "Rankings links" });
  await expect(links).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(links).toHaveCSS("border-top-width", "0px");
  await expect(links).toHaveCSS("box-shadow", "none");
  await expect(page.locator(".bl-feature-shade")).toBeVisible();
  await expect(page.locator(".bl-feature-shade")).toHaveCSS("backdrop-filter", "blur(4px)");
  await rankings.press("ArrowDown");
  await expect(links.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(links.getByRole("link").last()).toBeFocused();
  await page.keyboard.press("Home");
  await expect(links.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(links).toHaveCount(0);
  await expect(nav.getByRole("button", { name: "Rankings options" })).toBeFocused();
});

test("selected career trophy survives a profile visit and restores its control", async ({ page }) => {
  await page.goto("/?e2eRole=editor&tab=rankings&section=honours");
  await expect(page.getByText("Ballers Hall of Honours", { exact: true })).toBeVisible();
  const records = page.getByRole("region", { name: "Career records" });
  const wins = records.getByRole("button", { name: /Most wins/ });
  await wins.click();
  const featured = page.getByRole("region", { name: "Featured career record" });
  await expect(featured.locator(".bl-trophy-display svg[data-career-trophy]")).toHaveAttribute("data-career-trophy", "wins");
  await featured.getByRole("button").click();
  await page.locator(".player-profile .back-button").click();
  await expect(wins).toHaveAttribute("aria-pressed", "true");
  await expect(featured.getByRole("button")).toBeFocused();
});

test("locker room links to the field and the comparison supports swapping and adding players", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  test.slow();
  await page.goto("/?e2eRole=editor&tab=clubs");
  await page.locator(".bl-locker-links").getByRole("button", { name: /View squad/ }).click();
  await expect(page.locator(".clubs-squad-panel")).toBeFocused();
  await page.getByRole("group", { name: "Club sections" }).getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page.locator(".calendar-grid")).toBeVisible();
  await page.goto("/?e2eRole=editor&tab=players&action=compare");
  const slots = page.locator(".compare-selector-grid select");
  await slots.nth(0).selectOption({ index: 1 });
  await slots.nth(1).selectOption({ index: 2 });
  const first = await slots.first().inputValue();
  const second = await slots.nth(1).inputValue();
  await page.getByRole("button", { name: "Compare 2 players" }).click();
  const dialog = page.getByRole("dialog", { name: "Player Comparison" });
  await dialog.getByRole("button", { name: "Swap players" }).press("Enter");
  await expect(dialog.getByRole("combobox").first()).toHaveValue(second);
  await expect(dialog.getByRole("combobox").nth(1)).toHaveValue(first);
  await expect(dialog.locator(".bl-duel")).toBeVisible();
  await page.screenshot({ path: info.outputPath("desktop-review", "dark-10-two-player-compare.png"), animations: "disabled" });
  await dialog.getByRole("combobox").nth(2).selectOption({ index: 3 });
  await dialog.getByRole("button", { name: "Update comparison" }).click();
  await expect(dialog.locator(".compare-player-strip .compare-player-card")).toHaveCount(3);
  await page.screenshot({ path: info.outputPath("desktop-review", "dark-10-compare.png"), animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("the grouped honours subtitle follows the desktop breakpoint even without sign-in", async ({ page }) => {
  await page.setViewportSize({ width: 767, height: 800 });
  await page.goto("/tests/communities-browser/fixtures/grouped-honours.html");
  const caption = page.getByText("Ballers Hall of Honours", { exact: true });
  await expect(page.getByRole("heading", { level: 1, name: "Hall of Fame" })).toBeVisible();
  await expect(caption).toHaveCount(0);
  await page.setViewportSize({ width: 768, height: 800 });
  await expect(caption).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(caption).toHaveCount(0);
});

for (const theme of ["dark", "gold"]) {
  test(`populated desktop podium aligns real ranking controls in ${theme}`, async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(value => localStorage.setItem("gg-ballers-theme", value), theme);
    const rows = Array.from({ length: 12 }, (_, index) => ({
      playerId: (790 + index).toString(16).padStart(24, "0"),
      rank: index + 1, name: ["Alex Dias", "Sam Patel", "Taylor Fernandes", "Jordan Lee", "Cameron Reed"][index] ?? "Player " + (index + 1),
      position: ["ST", "CM", "CB", "GK"][index % 4], ggRating: 8.71 - index * .13,
      profileImage: "/ballers-mark.png",
      offensiveRating: 8.4, defensiveRating: 7.8, matches: 12, wins: 7, draws: 2, losses: 3, goals: 8, assists: 4, cleanSheets: 1,
    }));
    await page.route(/\/api\/(?:workspaces\/[^/]+\/)?stats\/leaderboard(?:\?.*)?$/, route => route.fulfill({ json: { leaderboard: rows, offensive: rows, defensive: rows, hasMatches: true } }));
    await page.goto("/?e2eRole=editor&tab=rankings");
    await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
    const ranking = page.locator(".bl-desktop-ranking").first();
    const podium = ranking.getByRole("list", { name: "Leading players" });
    await expect(podium.getByRole("button")).toHaveCount(3);
    await expect(podium.locator(".ballers-player-avatar img[data-loaded]")).toHaveCount(3);
    await expect(ranking.locator(".gg-leaderboard-table tbody tr").first().locator("td:nth-child(2) img")).toHaveCount(1);
    expect(await podium.locator(".ballers-player-avatar").evaluateAll(avatars => avatars.every(avatar => {
      const frame=avatar.getBoundingClientRect(), image=avatar.querySelector("img").getBoundingClientRect();
      return image.left >= frame.left - 1 && image.top >= frame.top - 1 && image.right <= frame.right + 1 && image.bottom <= frame.bottom + 1;
    }))).toBe(true);
    await expect(ranking.getByRole("searchbox", { name: "Find player" })).toBeInViewport();
    const boxes = await ranking.evaluate(section => {
      const bounds = selector => section.querySelector(selector).getBoundingClientRect();
      return { stage:bounds(".bl-desktop-ranking-stage").right, table:bounds(".bl-desktop-ranking-list").left };
    });
    expect(boxes.stage).toBeLessThan(boxes.table);
    const geometry = await ranking.evaluate(section => {
      const box = selector => section.querySelector(selector).getBoundingClientRect();
      const title = document.getElementById("rankings-group-top").getBoundingClientRect();
      const stage = box(".bl-desktop-ranking-stage");
      const table = box(".bl-desktop-ranking-list");
      const filters = box(".gg-ranking-filters");
      return {titleRight: title.left > stage.left + stage.width * .8,
        filtersLeft: filters.right <= table.left + 1,
        visibleCols: [...section.querySelectorAll(".gg-leaderboard-table thead th")].filter(th => getComputedStyle(th).display !== "none").length};
    });
    expect(geometry).toEqual({titleRight:true, filtersLeft:true, visibleCols:3});
    // Capture the actual composition even if a visual geometry check fails.
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path:info.outputPath("desktop-review", theme + "-14-populated-rankings.png"), animations:"disabled" });
    // Each podium label must be vertically visible, including two-word names.
    const labelGeometry = await podium.locator("li button").evaluateAll(buttons => buttons.map(button => {
      const name = button.querySelector("span:not(.ballers-player-avatar)");
      const b = button.getBoundingClientRect(), n = name.getBoundingClientRect();
      const score = button.querySelector("strong").getBoundingClientRect();
      return { name:name.textContent, fits:n.height >= parseFloat(getComputedStyle(name).lineHeight) - 1 &&
        n.top >= b.top - 1 && n.bottom <= score.top + 1 && score.bottom <= b.bottom + 1,
        nameHeight:n.height, lineHeight:parseFloat(getComputedStyle(name).lineHeight), top:n.top-b.top, gap:score.top-n.bottom, scoreBottom:score.bottom-b.bottom };
    }));
    expect(labelGeometry.filter(label => !label.fits), "podium label bounds").toEqual([]);
  });
}

for (const theme of ["dark", "gold"]) {
  test(`desktop ${theme} formation anchors stay inside a populated pitch`, async ({ page }, info) => {
    await page.setViewportSize({width:1440,height:900});
    await page.addInitScript(value => localStorage.setItem("gg-ballers-theme",value),theme);
    const names=["P. Ortega","M. Ito","R. Keller","D. Varga","F. Mendonça","E. Ruiz","J. Bianchi","K. Sato","A. Díaz","M. Gómez","L. Park","L. Romero","N. Silva","W. Salas","R. Costa","A. Wright","D. Marin","K. Okafor"];
    const positions=["GK","RB","CB","CB","LB","CM","CDM","CM","LW","ST","RW","GK","CB","LB","CM","RM","ST","LW"];
    const players=names.map((name,index)=>({_id:(910+index).toString(16).padStart(24,"0"),name,position:positions[index],preferredPositions:[positions[index]],rosterMember:true}));
    const rows=players.map((player,index)=>({playerId:player._id,name:player.name,position:player.position,rank:index+1,ggRating:8.2-index*.07,matches:10,goals:3,assists:2,offensiveRating:7.8,defensiveRating:7.4}));
    await page.route(/\/api\/(?:workspaces\/[^/]+\/)?players(?:\?.*)?$/, route=>route.request().method()==="GET" ? route.fulfill({json:players}) : route.continue());
    await page.route(/\/api\/(?:workspaces\/[^/]+\/)?stats\/leaderboard(?:\?.*)?$/, route=>route.fulfill({json:{leaderboard:rows,offensive:rows,defensive:rows,hasMatches:true}}));
    await page.goto("/?e2eRole=editor&tab=players");
    await expect(page.locator(".bl-launch")).toHaveCount(0,{timeout:20_000});
    const pitch=page.locator(".gg-squad[data-desktop-board] .gg-pitch");
    await expect(pitch.locator(".gg-pitch-spot > button")).toHaveCount(11);
    await expect(pitch.locator(".bl-desktop-bench-preview")).toBeVisible();
    const selected = page.locator(".gg-squad[data-desktop-board] .gg-lineup-view button[aria-pressed=true]");
    const activePalette = await selected.evaluate(button => {
      const computed = getComputedStyle(button);
      const probe = document.createElement("span");
      probe.style.backgroundColor = "var(--bl-accent)";
      button.append(probe);
      const accent = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return {actual:computed.backgroundColor,accent};
    });
    expect(activePalette.actual).toBe(activePalette.accent);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:info.outputPath("desktop-review",theme+"-15-populated-squad.png"),animations:"disabled"});
    for(const width of [1440,1280,1024,768]){
      await page.setViewportSize({width,height:800});
      const bounds=await pitch.evaluate(node=>{
        const p=node.getBoundingClientRect();
        const cards=[...node.querySelectorAll(".gg-pitch-spot > button")].map(button=>button.getBoundingClientRect());
        return {contained:cards.every(card=>card.left>=p.left-1&&card.right<=p.right+1&&card.top>=p.top-1&&card.bottom<=p.bottom+1),
          workspace:document.querySelector(".bl-grouped-journal").scrollWidth-innerWidth};
      });
      expect(bounds.contained,`pitch markers inside board at ${width}px`).toBe(true);
      expect(bounds.workspace,`no workspace overflow at ${width}px`).toBeLessThanOrEqual(1);
    }
  });
}
