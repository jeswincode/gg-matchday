import { test, expect } from "@playwright/test";
import { closeAccountSettings, enterSignedInMatchday, openCalendar, openAccount, clubNavigation, mainNavigation,
  openStartingXI, isPhone, openClubsAdmin } from "./entry-helpers.js";

const actionLabels = { games: "Games", world: "Community World", emote: "Emote", celebration: "Celebration" };

async function standAt(character, target) {
  const tab = await target.boundingBox();
  await target.evaluate(element => window.dispatchEvent(new CustomEvent("gg:companion", {
    detail: { type: "move", target: element, pose: "stand" },
  })));
  await expect.poll(async () => {
    const actor = await character.boundingBox();
    return Math.abs(tab.x + tab.width / 2 - actor.x - actor.width / 2);
  }).toBeLessThan(3);
}

async function keepTouchTargetClear(character) {
  const isReachable = () => character.evaluate(node => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  if (await isReachable()) return;
  // Pip deliberately lets the controls underneath it receive touch input.
  await character.page().evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  await expect.poll(isReachable).toBe(true);
}

async function dropCompanion(companion, target, project) {
  const page = companion.page();
  const box = await companion.boundingBox();
  const start = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  if (project === "chromium-desktop") {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 8 });
    // Stop at the destination long enough to release without throw momentum.
    await page.waitForTimeout(130);
    await page.mouse.up();
    return;
  }
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    for (let step = 1; step <= 8; step += 1) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{
        x: Math.round(start.x + (target.x - start.x) * step / 8),
        y: Math.round(start.y + (target.y - start.y) * step / 8),
      }] });
    }
    await page.waitForTimeout(130);
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}

async function fixturePitch(page) {
  await page.route("**/api/matches/pending-votes", route => route.fulfill({ json: [] }));
  await page.route("**/api/clubs/home", route => route.fulfill({ json: {} }));
  const lineup = ["LW", "ST", "RW", "CM", "CM", "CDM", "LB", "CB", "CB", "RB", "GK"].map((position, index) => ({
    _id: "65a0000000000000000000" + String(index + 1).padStart(2, "0"), name: "E2E Pitch Player " + (index + 1),
    position, preferredPositions: [position],
  }));
  await page.route("**/api/players", route => route.fulfill({ json: lineup }));
}

async function dropOnPitch(pitch, tabs, companion, project) {
  await pitch.scrollIntoViewIfNeeded();
  if (project === "chromium-mobile") await keepTouchTargetClear(companion);
  const turf = await pitch.boundingBox();
  const dock = await tabs.boundingBox();
  await dropCompanion(companion, {
    x: Math.round(turf.x + turf.width * .13),
    y: Math.round((Math.max(turf.y, 0) + Math.min(turf.y + turf.height, dock.y)) / 2),
  }, project);
  await expect(companion).toHaveAttribute("data-pose", "pitch", { timeout: 3_000 });
}

test("Companion links a participant to their pending Player of the Match vote", async ({ page }) => {
  const response = page.waitForResponse(res => new URL(res.url()).pathname === "/api/matches/pending-votes" && res.ok());
  await page.goto("/?e2eRole=viewer");
  await enterSignedInMatchday(page);
  const [pending] = await (await response).json();
  expect(pending?.name).toBeTruthy();
  const shortCut = page.getByRole("button", { name: "Open vote", exact: true });
  await expect(shortCut).toBeVisible({ timeout: 19_000 });
  await expect(shortCut.locator("..")).toContainText(pending.name);
  await shortCut.click();
  if (isPhone(page)) {
    const ballot = page.getByRole("dialog", { name: "Player of the Match" });
    await expect(ballot.getByText(pending.name, { exact: true })).toBeVisible();
  } else {
    await expect(page.getByRole("dialog", { name: pending.name, exact: true })).toContainText("Player of the Match");
  }
});

test("Companion lands on panels and tours Starting XI when idle or dropped onto the pitch", async ({ page }, info) => {
  test.slow();
  await fixturePitch(page);
  await page.goto("/?e2eRole=editor");
  await enterSignedInMatchday(page);
  const companion = page.getByRole("button", { name: "GG Companion", exact: true });
  if (isPhone(page)) {
    await keepTouchTargetClear(companion);
    await companion.tap();
  } else await companion.click();
  const tabs = mainNavigation(page);
  await openCalendar(page);
  const monthToggle = page.locator(".ballers-matte-month");
  if (await monthToggle.isVisible()) await monthToggle.click();
  const calendar = page.locator('[data-companion-surface="calendar-panel"]');
  await expect(calendar).toBeVisible();
  await expect.poll(async () => {
    const body = await companion.boundingBox();
    const panel = await calendar.boundingBox();
    return Math.abs(body.y + body.height - panel.y);
  }, { timeout: 19_000 }).toBeLessThan(3);
  if (!isPhone(page)) {
    const panel = await calendar.boundingBox();
    const beforeDrop = await companion.boundingBox();
    const x = Math.round(panel.x + panel.width * (beforeDrop.x < panel.x + panel.width / 2 ? .74 : .26));
    await dropCompanion(companion, { x, y: Math.round(panel.y - 72) }, info.project.name);
    await expect(companion).toHaveAttribute("data-pose", "stand", { timeout: 3_000 });
    const dropped = await companion.boundingBox();
    expect(Math.abs(dropped.y + dropped.height - panel.y)).toBeLessThan(3);
    expect(Math.abs(dropped.x + dropped.width / 2 - x)).toBeLessThan(12);
  }
  await tabs.getByRole("button", { name: "Players" }).click();
  await openStartingXI(page);
  const pitch = page.locator("[data-companion-pitch]:visible");
  await pitch.scrollIntoViewIfNeeded();
  const speech = page.locator(".gg-companion-speech > span:nth-child(2)");
  await expect(companion).toHaveAttribute("data-pose", "pitch", { timeout: 24_000 });
  await expect(companion.locator(".gg-player-overhead")).toBeVisible();
  await expect(speech).toHaveText(/E2E.*(lines up|recorded|averages|won|leads).*\.$/, { timeout: 12_000 });
  const first = await speech.textContent();
  await expect.poll(async () => {
    const line = await speech.textContent();
    return line !== first && /^E2E.*\.$/.test(line);
  },
    { timeout: 12_000 }).toBeTruthy();
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(companion).not.toHaveAttribute("data-pose", "pitch");
  await expect(companion).toHaveAttribute("data-pose", "stand");
  await page.getByRole("button", { name: "Pitch", exact: true }).click();
  await dropOnPitch(pitch, tabs, companion, info.project.name);
  await expect(speech).toHaveText(/^E2E.*\.$/, { timeout: 7_000 });
});

test("a player profile, another tab and a dialog end a pitch tour with a fall", async ({ page }, info) => {
  test.slow();
  await fixturePitch(page);
  await page.goto("/?tab=players&e2eRole=editor");
  await enterSignedInMatchday(page);
  await openStartingXI(page);
  const companion = page.locator(".gg-companion-token");
  const stage = companion.locator("..");
  const tabs = mainNavigation(page);
  const pitch = page.locator("[data-companion-pitch]:visible");
  const closeProfile = page.getByRole("button", { name: "Back to Players" });

  async function watchFall() {
    await dropOnPitch(pitch, tabs, companion, info.project.name);
    await stage.evaluate(node => {
      const token = node.querySelector(".gg-companion-token");
      delete node.dataset.fallDistance;
      const feet = () => parseFloat(node.style.getPropertyValue("--companion-y"));
      let start;
      const watch = new MutationObserver(() => {
        if (token.dataset.pose === "air") {
          start ??= feet();
          node.dataset.fallDistance = String(feet() - start);
        } else if (start !== undefined) watch.disconnect();
      });
      watch.observe(node, { subtree: true, attributeFilter: ["data-pose", "style"] });
      setTimeout(() => watch.disconnect(), 4000);
    });
  }

  async function expectLanding() {
    await expect.poll(async () => Number(await stage.getAttribute("data-fall-distance"))).toBeGreaterThan(16);
    await expect(companion).toHaveAttribute("data-pose", "stand");
    await expect.poll(async () => {
      const sprite = await companion.boundingBox();
      const dock = await tabs.boundingBox();
      return Math.abs(sprite.y + sprite.height - dock.y);
    }).toBeLessThan(3);
  }

  await watchFall();
  await pitch.getByRole("button", { name: "E2E Pitch Player 6, CDM" }).click({ timeout: 5_000 });
  await expect(closeProfile).toBeVisible();
  await expectLanding();
  await closeProfile.click();

  await watchFall();
  await tabs.getByRole("button", { name: isPhone(page) ? "Matches" : "Record", exact: true }).click();
  await expectLanding();
  await tabs.getByRole("button", { name: "Players" }).click();

  await watchFall();
  await openAccount(page);
  const dialog = page.getByRole("dialog", { name: "Account profile settings", exact: true });
  await expect(dialog).toBeVisible();
  await expect(companion).toBeHidden();
  await closeAccountSettings(page);
  await expectLanding();
});

async function openActions(character, project, gesture) {
  if (project === "chromium-mobile") {
    await keepTouchTargetClear(character);
    const stage = character.page().locator(".gg-companion-stage").filter({ has: character.page().locator(".gg-companion-token") });
    const token = stage.locator(".gg-companion-token");
    const menu = stage.locator(".gg-companion-touch-menu");
    const point = await character.boundingBox();
    const client = await character.page().context().newCDPSession(character.page());
    const finger = { x: Math.round(point.x + point.width / 2), y: Math.round(point.y + point.height / 2) };
    try {
      const start = Date.now();
      await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger] });
      // The menu must appear with the finger still down.
      await expect(character).toHaveAttribute("aria-expanded", "true");
      expect(Date.now() - start).toBeGreaterThanOrEqual(750);
      await expect(menu.locator(".gg-companion-touch-icon")).toHaveCount(4);
      await expect(menu.locator('[data-companion-action="player"]')).toHaveCount(0);
      await expect(stage.getByRole("group", { name: "Companion actions" })).toHaveCount(0);
      const side = await menu.getAttribute("data-arc-side");
      const arc = await menu.boundingBox();
      expect(arc.width).toBeLessThan(150);
      expect(Math.abs(arc.x + arc.width / 2 - finger.x)).toBeLessThan(2);
      if (gesture) {
        const icon = await menu.locator('g[data-companion-action="' + gesture + '"] circle').boundingBox();
        const target = { x: Math.round(icon.x + icon.width / 2), y: Math.round(icon.y + icon.height / 2) };
        await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [target] });
        await expect(stage).toHaveAttribute("data-menu-direction", gesture);
      }
      await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect(token).toHaveAttribute("aria-expanded", "false");
      await expect(menu).toHaveCount(0);
      await expect(stage.locator(".gg-companion-confirmation")).toHaveCount(0);
      return side;
    } finally {
      await client.detach();
    }
  } else {
    await character.click({ button: "right" });
    const menu = character.page().getByRole("group", { name: "Companion actions" });
    await expect(menu.locator("button svg")).toHaveCount(4);
    await expect(menu.getByRole("button", { name: "Player", exact: true })).toHaveCount(0);
    await expect(menu.locator(".gg-companion-touch-track")).toHaveCSS("stroke-linecap", "round");
    const anchor = await character.boundingBox();
    const arc = await menu.boundingBox();
    expect(Math.abs(arc.x + arc.width / 2 - anchor.x - anchor.width / 2)).toBeLessThan(2);
    await expect(menu.getByText("Games", { exact: true })).toBeHidden();
    await menu.getByRole("button", { name: "Games" }).hover();
    await expect(menu.getByText("Games", { exact: true })).toBeVisible();
    if (gesture) {
      await character.page().getByRole("button", { name: actionLabels[gesture], exact: true }).click();
    }
  }
}

test("signed-in Companion perches, guides, saves a kit and performs the chosen celebration", async ({ page, request }, info) => {
  test.slow();
  const look = await request.put("http://127.0.0.1:5000/api/world/appearance", {
    headers: {
      "X-E2E-Test-Token": "gg-matchday-e2e-only-secret",
      "X-E2E-Test-Role": "editor",
      "X-E2E-Test-Player-Id": "65a000000000000000000001",
    },
    data: { kit: "signature", character: "original", style: "striker", complexion: "sand" },
  });
  expect(look.ok(), await look.text()).toBe(true);
  await page.goto("/?e2eRole=editor");
  await enterSignedInMatchday(page);
  const character = page.getByRole("button", { name: "GG Companion", exact: true });
  const avatar = page.locator('[data-companion-surface="companion-seat"]');
  const footballer = character.locator(".gg-footballer");
  const speech = page.locator(".gg-companion-speech > span:nth-child(2)");

  await expect(character).toHaveAttribute("data-pose", isPhone(page) ? "stand" : "sit");
  const darkKit = await footballer.evaluate(node => getComputedStyle(node).getPropertyValue("--player-kit"));
  if (isPhone(page)) {
    await page.getByRole("button", { name: "Appearance", exact: true }).click();
    const settings = page.getByRole("dialog", { name: "Settings", exact: true });
    await settings.getByRole("checkbox", { name: "Club Gold accent" }).check();
    await settings.getByRole("button", { name: "Close dialog" }).click();
  } else await page.getByRole("button", { name: "Gold", exact: true }).click();
  await expect.poll(() => footballer.evaluate(node => getComputedStyle(node).getPropertyValue("--player-kit"))).not.toBe(darkKit);
  if (!isPhone(page)) await page.getByRole("button", { name: "Dark", exact: true }).click();
  const seat = await avatar.boundingBox();
  const perched = await character.boundingBox();
  if (!isPhone(page)) expect(Math.abs(perched.y + perched.height - seat.y)).toBeLessThan(2);
  const stage = character.locator("..");
  if (isPhone(page)) {
    await standAt(character, mainNavigation(page).getByRole("button", { name: "Home", exact: true }));
  }
  await stage.evaluate(node => {
    node.dataset.jumpApex = node.style.getPropertyValue("--companion-y");
    const watch = new MutationObserver(() => {
      node.dataset.jumpApex = String(Math.min(parseFloat(node.dataset.jumpApex),
        parseFloat(node.style.getPropertyValue("--companion-y"))));
    });
    watch.observe(node, { attributeFilter: ["style"] });
    window.setTimeout(() => watch.disconnect(), 2400);
  });
  if (info.project.name === "chromium-desktop") {
    await page.mouse.move(perched.x + perched.width / 2, perched.y + perched.height / 2);
    await page.mouse.down();
    await expect(character).toHaveAttribute("data-pose", "held");
    const held = await character.boundingBox();
    expect(held.x).toBeCloseTo(perched.x, 1);
    expect(held.y).toBeCloseTo(perched.y, 1);
    await page.mouse.up();
    await expect(speech).toHaveText("10 on 10 landing");
  }
  const tabs = mainNavigation(page);
  const dock = await tabs.boundingBox();
  const landing = await character.boundingBox();
  expect(Math.abs(landing.y + landing.height - dock.y)).toBeLessThan(2);
  if (!isPhone(page)) expect(Number(await stage.getAttribute("data-jump-apex"))).toBeLessThan(seat.y - 12);
  await openCalendar(page);
  await expect(character).toHaveAttribute("data-travel", "walk");
  await expect(footballer).toHaveCSS("--travel-direction", "1");
  await expect(footballer).toHaveAttribute("data-facing", "right");
  await expect(footballer.locator(".gg-player-leg--right > .gg-player-shin")).toHaveCSS("animation-name", "gg-walk-shin");
  await expect(footballer.locator(".gg-player-leg > .gg-player-short-leg")).toHaveCount(2);
  await expect(speech).toContainText("Choose a date to see its matches.");
  await tabs.getByRole("button", { name: isPhone(page) ? "Rankings" : "Leaderboard", exact: true }).click();
  await expect(character).toHaveAttribute("data-travel", "walk");
  await expect(footballer).toHaveCSS("--travel-direction", isPhone(page) ? "1" : "-1");
  await expect(footballer).toHaveAttribute("data-facing", isPhone(page) ? "right" : "left");
  await expect(speech).toContainText("Pick a position or period");

  if (info.project.name === "chromium-desktop") {
    const standing = await character.boundingBox();
    const perch = await avatar.boundingBox();
    await page.mouse.move(standing.x + standing.width / 2, standing.y + standing.height / 2);
    await page.mouse.down();
    await page.mouse.move(perch.x + perch.width / 2, perch.y, { steps: 10 });
    await expect(character).toHaveAttribute("data-grab-side", /left|right/);
    await expect(footballer.locator("[data-grab-upper]")).toHaveAttribute("transform", /^translate\(.+\) rotate\(.+\)$/);
    await expect(footballer.locator("[data-grab-lower]")).toHaveAttribute("transform", /^translate\(.+\) rotate\(.+\)$/);
    await page.mouse.up();
    await expect(character).toHaveAttribute("data-pose", "sit");
    await expect.poll(async () => {
      const parked = await character.boundingBox();
      return Math.abs(parked.y + parked.height - (await avatar.boundingBox()).y);
    }).toBeLessThan(2);
  }

  await openAccount(page);
  await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: "Companion", exact: true }).click();
  await page.getByLabel("Matchday kit").selectOption("away");
  await page.getByLabel("Character").selectOption("captain");
  const angles = page.getByRole("group", { name: "Kit preview angle" });
  await angles.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("img", { name: /Companion kit preview, back view/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Messi/ })).toHaveCount(0);
  await expect(page.getByText(/Messi.*Your El Clásico side/)).toBeVisible();
  await page.getByRole("button", { name: "Save companion" }).click();
  await expect(page.getByText("Companion saved.")).toBeVisible();
  await closeAccountSettings(page);
  await expect(footballer).toHaveAttribute("data-kit", "away");
  await expect(footballer).toHaveAttribute("data-character", "captain");
  if (isPhone(page)) {
    const home = tabs.getByRole("button", { name: "Home", exact: true });
    await home.click();
    await standAt(character, home);
  }
  await footballer.evaluate(node => {
    const watch = new MutationObserver(() => {
      if (node.dataset.action === "kiss" &&
        getComputedStyle(node.querySelector(".gg-messi-kiss-hand")).opacity === "1") {
        node.dataset.kissObserved = "true";
      }
      if (node.dataset.action !== "change-back") return;
      node.dataset.returnSwapObserved = "true";
      watch.disconnect();
    });
    watch.observe(node, { attributes: true, attributeFilter: ["data-action"] });
  });
  await openActions(character, info.project.name, "celebration");
  await expect(footballer).toHaveAttribute("data-action", "messi-walk");
  await expect(footballer).toHaveAttribute("data-action", "sky");
  await expect(footballer).toHaveAttribute("data-kiss-observed", "true");
  await expect(footballer).toHaveAttribute("data-temporary-kit", "barcelona");
  await expect(footballer).toHaveAttribute("data-return-swap-observed", "true");
  await expect(footballer).not.toHaveAttribute("data-temporary-kit", "barcelona");

  await page.reload();
  await enterSignedInMatchday(page);
  await expect(footballer).toHaveAttribute("data-kit", "away");
  await expect(footballer).toHaveAttribute("data-character", "captain");
});

test("desktop Clubs Companion hangs from the active navigation tab and climbs to the next", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium-desktop", "Clubs uses a horizontal dock on this mobile viewport.");
  await page.goto("/?e2eRole=editor");
  await enterSignedInMatchday(page);
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  const tabs = clubNavigation(page);
  const hub = tabs.getByRole("button", { name: "Club Hub", exact: true });
  const matches = tabs.getByRole("button", { name: /^Matches/ });
  const companion = page.getByRole("button", { name: "GG Companion", exact: true });
  await expect(hub).toBeVisible();
  await expect(companion).toHaveAttribute("data-pose", "peek");
  await companion.click();
  await expect(companion).toHaveAttribute("data-pose", "hang");
  await expect(companion.locator(".gg-footballer")).toHaveAttribute("data-facing", "left");
  const initial = await companion.boundingBox();
  const hubBox = await hub.boundingBox();
  expect(initial.x + initial.width / 2).toBeGreaterThan(hubBox.x + hubBox.width);
  await matches.click();
  await expect(companion).toHaveAttribute("data-travel", "climb");
  await expect(companion).not.toHaveAttribute("data-travel", "climb");
  const final = await companion.boundingBox();
  expect(final.y).toBeGreaterThan(initial.y);
  await expect(companion).toHaveAttribute("data-pose", "hang");
  await page.clock.install();
  const right = await page.evaluate(() => innerWidth);
  await page.mouse.move(final.x + final.width / 2, final.y + final.height / 2);
  await page.mouse.down();
  await page.mouse.move(right - 160, 175);
  await page.clock.runFor(25);
  await page.mouse.move(right - 31, 175);
  await page.mouse.up();
  await expect(companion).toHaveAttribute("data-pose", "slide");
  await expect(companion).toHaveAttribute("data-pose", "peek");
  await expect(companion).toHaveAttribute("data-peek", "tab");
  const peek = await companion.boundingBox();
  const anchors = await tabs.locator("button[data-primary-tab]")
    .or(page.locator(".clubs-view-filters > button")).all();
  const bounds = await Promise.all(anchors.map(anchor => anchor.boundingBox()));
  expect(bounds.some(box => box && Math.abs(peek.x + peek.width / 2 - (box.x + box.width / 2)) < 2
    && Math.abs(peek.y + peek.height - box.y - 22) < 3)).toBe(true);
});

test("desktop Companion volleys back onto the dock and does skills after inactivity", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium-desktop", "Desktop dock recovery is distinct from mobile edge rebounds.");
  test.slow();
  await page.clock.install();
  await page.goto("/?e2eRole=editor");
  await enterSignedInMatchday(page);
  const companion = page.getByRole("button", { name: "GG Companion", exact: true });
  const tabs = mainNavigation(page);
  await companion.click();
  await expect(companion).toHaveAttribute("data-pose", "stand");
  await openCalendar(page);
  await expect(companion).toHaveAttribute("data-travel", "walk");
  await expect(companion).not.toHaveAttribute("data-travel", "walk");
  const panel = await page.locator('[data-companion-surface="calendar-panel"]').boundingBox();
  const actor = await companion.boundingBox();
  const dock = await tabs.boundingBox();
  await companion.evaluate(token => {
    const observer = new MutationObserver(records => {
      if (token.dataset.pose === "slide" || records.some(record => record.oldValue === "slide")) {
        token.dataset.sawRailSlide = "true";
        observer.disconnect();
      }
    });
    observer.observe(token, { attributes: true, attributeFilter: ["data-pose"], attributeOldValue: true });
  });
  await page.mouse.move(actor.x + actor.width / 2, actor.y + actor.height / 2);
  await page.mouse.down();
  await page.mouse.move(dock.x / 2, panel.y - 30, { steps: 12 });
  await page.mouse.move(12, panel.y - 30, { steps: 8 });
  await page.mouse.up();
  await expect(companion).toHaveAttribute("data-skill", "volley");
  await expect(companion).toHaveAttribute("data-saw-rail-slide", "true");
  await expect(page.locator(".gg-companion-ball")).toBeVisible();
  await expect(page.locator(".gg-companion-ball image")).toHaveAttribute("href", "/ballers-all-stars/ball-carbon-fibre-small.webp");
  await expect(companion).toHaveAttribute("data-pose", "stand");
  await expect.poll(async () => (await companion.boundingBox()).x).toBeGreaterThan(dock.x);
  const recovered = await companion.boundingBox();
  expect(Math.abs(recovered.y + recovered.height - dock.y)).toBeLessThan(3);

  const leaderboard = tabs.getByRole("button", { name: "Leaderboard" });
  await leaderboard.click();
  await expect(companion).toHaveAttribute("data-travel", "walk");
  await expect(companion).not.toHaveAttribute("data-travel", "walk");
  await page.clock.fastForward(34_050);
  await expect(companion).toHaveAttribute("data-skill", "ball-juggle");
  await expect(companion).not.toHaveAttribute("data-skill", "ball-juggle");
  await page.clock.runFor(300);
  await companion.locator("..").evaluate(stage => {
    const watch = new MutationObserver(records => {
      stage.dataset.measuredLayoutWrites = String(Number(stage.dataset.measuredLayoutWrites) + records.length);
    });
    stage.dataset.measuredLayoutWrites = "0";
    watch.observe(stage, { attributeFilter: ["style"] });
    window.setTimeout(() => watch.disconnect(), 1_500);
  });
  await page.mouse.move(120, 210, { steps: 24 });
  await expect(companion.locator("..")).toHaveAttribute("data-measured-layout-writes", "0");
  const stage = companion.locator("..");
  for (const [name, side, direction] of [["Players", "right", 1], ["Home", "left", -1]]) {
    await tabs.getByRole("button", { name }).click();
    await expect(companion).toHaveAttribute("data-travel", "walk");
    await expect(companion).not.toHaveAttribute("data-travel", "walk");
    const pole = await page.locator(".gg-companion-rail--" + side).boundingBox();
    const contact = direction === 1 ? pole.x : pole.x + pole.width;
    await stage.evaluate((node, edge) => {
      node.dataset.closestBallToPole = "Infinity";
      const watch = new MutationObserver(() => {
        if (!node.hasAttribute("data-ball")) return;
        const x = parseFloat(node.style.getPropertyValue("--ball-x"));
        node.dataset.closestBallToPole = String(Math.min(Number(node.dataset.closestBallToPole), Math.abs(edge - x)));
      });
      watch.observe(node, { attributeFilter: ["style"] });
      window.setTimeout(() => watch.disconnect(), 42_000);
    }, contact);
    await page.clock.fastForward(34_050);
    await expect(companion).toHaveAttribute("data-skill", "juggle");
    const position = (name) => stage.evaluate((node, property) => parseFloat(node.style.getPropertyValue(property)), name);
    await expect.poll(() => position("--spark-x")).toBe(contact);
    await expect.poll(async () => Number(await stage.getAttribute("data-closest-ball-to-pole"))).toBeLessThan(28);
    await expect.poll(async () => direction * (contact - await position("--ball-x"))).toBeGreaterThan(65);
    await expect(companion).not.toHaveAttribute("data-skill", "juggle");
  }
});

test("Community World closes the Companion menu without an announcement", async ({ page }, info) => {
  await page.goto("/?e2eRole=editor");
  await enterSignedInMatchday(page);
  await openActions(page.getByRole("button", { name: "GG Companion", exact: true }), info.project.name, "world");
  await expect(page.locator(".gg-companion-speech")).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Community World" })).toHaveCount(0);
});

test("Games closes the Companion menu without an announcement", async ({ page }, info) => {
  await page.goto("/?e2eRole=editor");
  await enterSignedInMatchday(page);
  await openActions(page.getByRole("button", { name: "GG Companion", exact: true }), info.project.name, "games");
  await expect(page.locator(".gg-companion-speech")).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Games" })).toHaveCount(0);
});

test("Ronaldo swaps into the Madrid kit, runs along the dock and lands the SIUUU", async ({ page }, info) => {
  await page.goto("/?e2eRole=viewer&e2ePlayerId=65a000000000000000000002");
  await enterSignedInMatchday(page);
  const character = page.getByRole("button", { name: "GG Companion", exact: true });
  await expect(character).toBeVisible();
  if (!isPhone(page)) await character.click();
  await expect(character).toHaveAttribute("data-pose", "stand");
  const before = await character.boundingBox();
  await openActions(character, info.project.name, "celebration");
  const rig = character.locator(".gg-footballer");
  await expect(rig).toHaveAttribute("data-action", "change");
  expect((await character.boundingBox()).x).toBeCloseTo(before.x, 1);
  await expect(rig).toHaveAttribute("data-action", "run");
  await expect(rig).toHaveAttribute("data-temporary-kit", "madrid");
  await expect(rig.locator(".gg-player-leg--right > .gg-player-shin")).toHaveCSS("animation-name", "gg-run-shin");
  await expect(rig).toHaveAttribute("data-action", "impact");
  await expect(page.locator(".gg-companion-speech")).toBeHidden();
});

test("mobile Companion cancels a bare hold and fans inward at either edge", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium-mobile", "Uses the touch-only menu.");
  await page.goto("/?e2eRole=editor");
  await enterSignedInMatchday(page);
  const companion = page.getByRole("button", { name: "GG Companion", exact: true });
  await expect(companion).toHaveAttribute("data-pose", "stand");
  expect(await openActions(companion, info.project.name)).toBe("right");
  await expect(companion.locator("..").locator(".gg-companion-speech")).toBeHidden();
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const home = nav.getByRole("button", { name: "Home", exact: true });
  await standAt(companion, home);
  expect(await openActions(companion, info.project.name, "world")).toBe("left");
  await expect(page.locator(".gg-companion-speech")).toBeHidden();
});

test("the Companion stays available through scrolling and the transition to Clubs", async ({ page }) => {
  await page.goto("/?e2eRole=editor");
  await enterSignedInMatchday(page);
  const companion = page.getByRole("button", { name: "GG Companion", exact: true });
  await expect(companion).toHaveAttribute("data-pose", isPhone(page) ? "stand" : "sit");
  await page.evaluate(() => scrollTo({ top: 650, behavior: "instant" }));
  await expect(companion).toHaveAttribute("data-pose", "stand");
  await openCalendar(page);
  await expect(companion).toHaveAttribute("data-travel", "walk");
  await expect(companion).not.toHaveAttribute("data-travel", "walk");
  await expect(companion).not.toHaveAttribute("data-pose", "sit");
  const clubs = page.getByRole("button", { name: "Clubs", exact: true });
  await clubs.scrollIntoViewIfNeeded();
  await clubs.click();
  await expect(page.locator(".clubs-app")).toBeVisible();
  await expect(page).toHaveURL(/tab=clubs/);
  await expect(companion).toHaveAttribute("data-pose", /^(stand|peek)$/);
  await expect(companion).toBeInViewport();
});

test("Clubs Admin has a peek instead of a header perch, and Emote plays a football skill", async ({ page }, info) => {
  await page.goto("/?e2eRole=admin&e2ePlayerId=unlinked");
  await enterSignedInMatchday(page);
  await openClubsAdmin(page);
  const companion = page.getByRole("button", { name: "GG Companion", exact: true });
  await expect(page.getByRole("heading", { name: /^Clubs admin$/i })).toBeVisible();
  await expect(companion).toHaveAttribute("data-pose", isPhone(page) ? /^(peek|stand)$/ : "peek");
  if (isPhone(page)) await companion.press("Enter");
  else await companion.click();
  await expect(companion).toHaveAttribute("data-pose", /^(hang|stand)$/);
  await openActions(companion, info.project.name, "emote");
  await expect(companion).toHaveAttribute("data-skill", /^(ball-juggle|rainbow|stepovers)$/);
  await expect(page.locator(".gg-companion-ball")).toBeVisible();
  await expect(page.locator(".gg-companion-ball image")).toHaveAttribute("href", "/ballers-all-stars/ball-carbon-fibre-small.webp");
  await expect(page.locator(".gg-companion-ball image")).toHaveCSS("filter", "brightness(1.18) saturate(1.14)");
  await expect(page.locator(".gg-companion-speech")).toBeHidden();
});

test("mobile Clubs peeks behind fixture tabs and throws rebound onto the dock", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium-mobile", "Exercises the mobile dock and touch throws.");
  test.slow();
  await page.clock.install();
  await page.goto("/?tab=clubs&section=bookings&e2eRole=editor");
  await enterSignedInMatchday(page);
  const companion = page.getByRole("button", { name: "GG Companion", exact: true });
  const dock = mainNavigation(page);
  const fixtureFilters = page.locator('.clubs-view-filters[aria-label="Filter fixtures"]');
  await expect(fixtureFilters).toBeInViewport();
  const filters = await fixtureFilters.boundingBox();
  await expect(companion).toHaveAttribute("data-peek", "tab");
  const firstPeek = await companion.boundingBox();
  expect(firstPeek.y + firstPeek.height / 2).toBeGreaterThan(filters.y - 14);
  expect(firstPeek.y + firstPeek.height / 2).toBeLessThan(filters.y + filters.height);
  await companion.press("Enter");
  await expect(companion).toHaveAttribute("data-pose", "stand");
  await keepTouchTargetClear(companion);

  const actor = await companion.boundingBox();
  const right = await page.evaluate(() => innerWidth);
  const client = await page.context().newCDPSession(page);
  const touch = (type, x, y) => client.send("Input.dispatchTouchEvent",
    { type, touchPoints: type === "touchEnd" ? [] : [{ x: Math.round(x), y: Math.round(y) }] });
  try {
    await touch("touchStart", actor.x + actor.width / 2, actor.y + actor.height / 2);
    await touch("touchMove", right - 155, 160);
    await expect(companion.locator("[data-grab-upper]")).toBeVisible();
    await expect(companion.locator("[data-grab-lower]")).toBeVisible();
    await touch("touchMove", right - 8, 160);
    await touch("touchEnd");
    await expect(companion).toHaveAttribute("data-edge", "right-bounce");
    await expect(companion).toHaveAttribute("data-pose", "stand");
    const standing = await companion.boundingBox();
    expect(Math.abs(standing.y + standing.height - (await dock.boundingBox()).y)).toBeLessThan(2);
  } finally {
    await client.detach();
  }
  await page.clock.fastForward(34_100);
  await expect(companion).toHaveAttribute("data-pose", "peek");
  await expect(companion).toHaveAttribute("data-peek", "tab");
  const nextPeek = await companion.boundingBox();
  expect(Math.hypot(nextPeek.x - firstPeek.x, nextPeek.y - firstPeek.y)).toBeGreaterThan(12);
});

test("admins can switch celebrations and choose the Winger", async ({ page }) => {
  await page.goto("/?e2eRole=admin&e2ePlayerId=unlinked");
  await enterSignedInMatchday(page);
  await openAccount(page);
  await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: "Companion", exact: true }).click();
  await page.getByLabel("Character").selectOption("winger");
  await page.getByRole("radio", { name: /Messi/ }).check();
  await page.getByRole("button", { name: "Save companion" }).click();
  await expect(page.getByText("Companion saved.")).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("dialog", { name: "Account profile settings", exact: true })).toBeHidden();
  await expect(page.locator(".gg-companion-token .gg-footballer")).toHaveAttribute("data-character", "winger");
  await openAccount(page);
  await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: "Companion", exact: true }).click();
  await expect(page.getByRole("radio", { name: /Messi/ })).toBeChecked();
});


test("Wrapped leases the original phone Companion without losing dock geometry or skill access", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium-mobile", "Wrapped entrance is mobile only.");
  await page.goto("/?e2eRole=editor");
  await enterSignedInMatchday(page);
  const companion = page.getByRole("button", { name: "GG Companion", exact: true });
  const stage = page.locator(".gg-companion-stage");
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await expect(companion).toHaveAttribute("data-pose", "stand");
  const kit = await companion.locator(".gg-footballer").getAttribute("data-kit");
  const geometry = await page.evaluate(async () => {
    const { prepareWrappedCompanion } = await import("/src/features/companion/wrappedCompanionBridge.js");
    window.wrappedTestToken = document.querySelector(".gg-companion-token");
    window.wrappedTestSession = prepareWrappedCompanion();
    return window.wrappedTestSession?.getGeometry();
  });
  expect(geometry?.tokenRect.width).toBe(58);
  expect(Math.abs(geometry.y - (await dock.boundingBox()).y)).toBeLessThan(3);
  await expect(stage).toHaveAttribute("data-wrapped", "");
  const kick = await page.evaluate(() => window.wrappedTestSession.kick());
  expect(kick).toEqual({ duration: 2200, contactAt: 1500 });
  await expect(companion.locator(".gg-footballer")).toHaveAttribute("data-action", "wrapped-kick");
  await expect(companion.locator(".gg-footballer")).toHaveAttribute("data-kit", kit);
  await page.evaluate(() => {
    document.getElementById("root").inert = true;
    window.wrappedTestSession.release();
    document.getElementById("root").inert = false;
  });
  await expect(stage).not.toHaveAttribute("data-wrapped", "");
  await expect(companion.locator(".gg-footballer")).not.toHaveAttribute("data-action", "wrapped-kick");
  await expect(companion).toHaveAttribute("data-pose", "stand");
  expect(await page.evaluate(() => window.wrappedTestToken === document.querySelector(".gg-companion-token"))).toBe(true);
  await expect.poll(async () => {
    const actor = await companion.boundingBox();
    const floor = await dock.boundingBox();
    return Math.abs(actor.y + actor.height - floor.y);
  }).toBeLessThan(3);
  await openActions(companion, info.project.name, "emote");
  await expect(page.locator(".gg-companion-ball")).toBeVisible();
});
