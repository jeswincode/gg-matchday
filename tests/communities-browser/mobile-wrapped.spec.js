import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import { WRAPPED_RELEASE_AT, WRAPPED_YEAR, wrappedReleaseStatus } from "../../shared/wrappedRelease.js";
import { dragRotation, faceRotation, nearestWrappedSlide } from "../../src/features/wrapped/wrappedGlobe.js";

test.skip(({ isMobile }) => !isMobile, "Ballers Wrapped is a signed-in mobile Home experience.");

const viewer = "65a000000000000000000002";
const route = /\/api\/(?:workspaces\/[^/]+\/)?wrapped(?:\?.*)?$/;
const home = "/?" + new URLSearchParams({ community: foundingCommunityId, tab: "home", e2eRole: "viewer", e2ePlayerId: viewer });
const payload = {
  ...wrappedReleaseStatus(WRAPPED_RELEASE_AT),
  community: { matches: 34, goals: 244, players: 16 },
  personal: { name: "Wrapped fixture player", goals: 7 },
  slides: [
    { id: "season", scope: "community", eyebrow: "2026 · YOUR COMMUNITY", title: "A year under the lights", value: "34", detail: "Recorded matches in 2026." },
    { id: "goals", scope: "community", eyebrow: "THE SEASON IN NUMBERS", title: "Goals on the record", value: "244", detail: "Across all recorded matches." },
    { id: "personal", scope: "personal", eyebrow: "YOUR SEASON", title: "Goals scored", value: "7", detail: "Your scoring contribution." },
  ],
};
const setup = async page => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("gg-ballers-theme", "dark");
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: false, companion: true }));
  });
};
const readDialog = page => page.getByRole("dialog", { name: "Ballers Wrapped " + WRAPPED_YEAR });
const activeStory = dialog => dialog.locator(".bl-wrapped-face[data-active]");
const activeValue = dialog => activeStory(dialog).locator(".bl-wrapped-value");

test("Wrapped fails closed, then opens the server's season and supports swipe, keyboard and Back", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  let response = { ...wrappedReleaseStatus(WRAPPED_RELEASE_AT - 1000), revealed: true, slides: payload.slides };
  let requests = 0;
  await page.route(route, intercepted => { requests++; return intercepted.fulfill({ json: response }); });
  await page.goto(home);
  await expect.poll(() => requests).toBeGreaterThan(0);
  const opener = page.getByRole("button", { name: "Open Ballers Wrapped " + WRAPPED_YEAR });
  const dialog = readDialog(page);
  await expect(opener).toHaveCount(0);
  await page.evaluate(() => {
    window.wrappedRealDateNow = Date.now;
    Date.now = () => 1890000000000;
    history.pushState({ ...history.state, directory: "home-wrapped-2026" }, "");
    dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
  });
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => history.state?.directory)).not.toBe("home-wrapped-2026");
  await page.evaluate(() => { Date.now = window.wrappedRealDateNow; delete window.wrappedRealDateNow; });
  response = payload;
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await expect(opener).toBeVisible();
  // The compact foil ticket is a voxel honours display, not the kickoff
  // football. The latter stays decoded separately for the real intro.
  await expect(opener.locator("img")).toHaveCount(0);
  await expect(opener.locator(".bl-wrapped-ticket-scene")).toBeVisible();
  await expect(opener.locator(".bl-wrapped-ticket-scene i")).toHaveCSS("animation-name", "none");
  const field = page.locator(".bl-mobile-home-field");
  const shortcuts = page.getByRole("region", { name: "Matchday shortcuts" });
  if (await field.isVisible()) expect((await opener.boundingBox()).y).toBeGreaterThanOrEqual((await field.boundingBox()).y + (await field.boundingBox()).height - 1);
  expect((await opener.boundingBox()).y).toBeLessThan((await shortcuts.boundingBox()).y);
  await opener.tap();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".bl-wrapped-intro-canvas")).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: "A year under the lights" })).toBeVisible();
  await expect(activeValue(dialog)).toHaveText("34");
  await expect(dialog.locator(".bl-wrapped-segments i")).toHaveCount(payload.slides.length);
  await expect(dialog.locator(".bl-wrapped-segments i").first()).toHaveAttribute("data-current", "true");
  expect(await page.locator("#root").evaluate(node => node.inert)).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(activeValue(dialog)).toHaveText("244");
  await expect(dialog.locator(".bl-wrapped-segments i").nth(1)).toHaveAttribute("data-current", "true");
  await expect(dialog.locator(".bl-wrapped-segments i").first()).toHaveAttribute("data-passed", "true");
  const stage = dialog.locator(".bl-wrapped-globe-stage");
  const box = await stage.boundingBox();
  await page.mouse.move(box.x + box.width * .73, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .25, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  const destination = nearestWrappedSlide(dragRotation(faceRotation(1), -box.width * .48, 0, box.width), payload.slides.length, 1);
  expect(destination).toBe(2);
  await expect(activeValue(dialog)).toHaveText(payload.slides[destination].value);
  // The story now advances on either side of the screen, without a visible
  // Next/Previous control row. A tap left returns to the previous face.
  await page.touchscreen.tap(box.x + box.width * .2, box.y + box.height * .42);
  await expect(activeValue(dialog)).toHaveText("244");
  await page.touchscreen.tap(box.x + box.width * .8, box.y + box.height * .42);
  await expect(activeValue(dialog)).toHaveText("7");
  await page.touchscreen.tap(box.x + box.width * .8, box.y + box.height * .42);
  await expect(activeValue(dialog)).toHaveText("34");
  await expect(dialog.getByText(/Spin in any direction/)).toBeVisible();
  await expect(dialog.locator(".bl-wrapped-controls-row")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Replay reveal" })).toHaveCount(0);
  await expect(dialog.locator(".bl-wrapped-floating-progress")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const close = await dialog.getByRole("button", { name: "Close Ballers Wrapped" }).boundingBox();
  expect(close.x).toBeLessThan(box.width / 2);
  await expect(dialog.getByRole("button", { name: "Share card", exact: true })).toHaveCount(0);
  const header = dialog.locator(".bl-wrapped-dialog-head");
  await expect(header).toHaveCSS("background-image", "none");
  await expect(header).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(header).toHaveCSS("box-shadow", "none");
  await expect(header).toHaveCSS("border-top-width", "0px");
  await expect(dialog.locator(".bl-wrapped-close")).toHaveCSS("background-image", "none");
  await expect(dialog.locator(".bl-wrapped-recap-caption")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const brand = await header.locator("strong").boundingBox();
  expect(Math.abs(brand.x + brand.width / 2 - box.width / 2)).toBeLessThan(2);
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  expect(await page.locator("#root").evaluate(node => node.inert)).toBe(false);
  await page.goForward();
  await expect(dialog.getByRole("heading", { name: "A year under the lights" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Replay reveal" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await opener.tap();
  await expect(activeValue(dialog)).toHaveText("34");
  await expect(dialog.locator(".bl-wrapped-intro-canvas")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("Wrapped uses the existing Pip, runs the articulated slow-motion kick, then restores the live dock", async ({ page }) => {
  test.slow();
  await setup(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route(route, intercepted => intercepted.fulfill({ json: payload }));
  await page.goto(home);
  const opener = page.getByRole("button", { name: "Open Ballers Wrapped " + WRAPPED_YEAR });
  const actor = page.locator(".gg-companion-token");
  await expect(actor).toBeVisible();
  await expect(opener).toBeVisible();
  await expect(opener).toHaveAttribute("data-wrap-lit", "true");
  await expect.poll(() => opener.evaluate(node => getComputedStyle(node, "::after").animationIterationCount)).toContain("infinite");
  // Preserve an identity marker on the real DOM element across the reveal.
  await actor.evaluate(node => { node.dataset.wrappedTestIdentity = "original"; });
  await page.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.drawImage;
    window.wrappedGroundSamples = [];
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      if (this.canvas.classList.contains("bl-wrapped-intro-canvas") && args.length === 5 && args[3] === 17 && this.globalAlpha > .98) {
        const transform = this.getTransform();
        const density = this.canvas.width / this.canvas.clientWidth;
        const pip = document.querySelector(".gg-companion-token")?.getBoundingClientRect();
        if (pip) window.wrappedGroundSamples.push({
          y: transform.f / density, floor: pip.bottom, radius: args[3] / 2,
          kicked: document.querySelector(".gg-footballer")?.dataset.action === "wrapped-kick",
        });
      }
      return original.apply(this, args);
    };
  });
  await opener.tap();
  const dialog = readDialog(page);
  const stage = page.locator(".gg-companion-stage[data-wrapped]");
  await expect(dialog.locator(".bl-wrapped-intro-canvas")).toBeVisible();
  await expect(dialog.locator(".bl-wrapped-dialog-head")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Skip reveal" })).toHaveCSS("clip-path", "inset(50%)");
  await expect(stage).toHaveCount(1);
  await expect(stage.locator(".gg-footballer")).toHaveAttribute("data-action", "wrapped-kick", { timeout: 8_000 });
  await expect.poll(() => page.evaluate(() => window.wrappedGroundSamples.filter(s => s.kicked).length)).toBeGreaterThan(3);
  const grounded = await page.evaluate(() => window.wrappedGroundSamples);
  expect(grounded.some(s => s.kicked)).toBe(true);
  expect(grounded.every(s => Math.abs(s.y + s.radius * .92 - s.floor) < 2)).toBe(true);
  await expect(dialog.getByRole("heading", { name: "A year under the lights" })).toBeVisible({ timeout: 12_000 });
  await expect(stage).toHaveCount(0);
  await expect(actor).toHaveCount(1);
  await expect(actor).toHaveAttribute("data-wrapped-test-identity", "original");
  await expect(dialog.getByRole("button", { name: "Replay reveal" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close Ballers Wrapped" }).click();
  await expect(dialog).toHaveCount(0);
  await opener.tap();
  await expect(dialog.locator(".bl-wrapped-intro-canvas")).toBeVisible();
  await expect(dialog.locator(".bl-wrapped-dialog-head")).toHaveCount(0);
  const skip = dialog.getByRole("button", { name: "Skip reveal" });
  await expect(skip).toHaveCSS("clip-path", "inset(50%)");
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS("clip-path", "none");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("heading", { name: "A year under the lights" })).toBeVisible();
  await dialog.getByRole("button", { name: "Close Ballers Wrapped" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(stage).toHaveCount(0);
  await expect(actor).toBeVisible();
  await page.getByRole("navigation", { name: "Ballers mobile navigation" }).getByRole("button", { name: "Matches" }).tap();
  await expect(page.getByRole("navigation", { name: "Ballers mobile navigation" }).getByRole("button", { name: "Matches" })).toHaveAttribute("aria-current", "page");
});

test("Unavailable or unauthenticated Wrapped never exposes a cached season or personal card", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  let requests = 0;
  await page.route(route, intercepted => {
    requests++;
    return intercepted.fulfill({ status: 503, json: {} });
  });
  await page.goto(home);
  await expect.poll(() => requests).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "Open Ballers Wrapped " + WRAPPED_YEAR })).toHaveCount(0);
  await expect(readDialog(page)).toHaveCount(0);
  const before = requests;
  await page.goto("/?e2eRole=guest");
  await expect(page.getByRole("heading", { name: "Your football. On the record." })).toBeVisible();
  await expect(readDialog(page)).toHaveCount(0);
  expect(requests).toBe(before);
});

test("Wrapped has distinct story graphics, exact supplied record and a readable compact Gold view", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    localStorage.setItem("gg-ballers-theme", "gold");
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: true, companion: true }));
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const card = (id, scope, eyebrow, title, value, detail) => ({ id, scope, eyebrow, title, value, detail });
  const stories = [
    payload.slides[0],
    payload.slides[1],
    card("players", "community", "THE SEASON IN NUMBERS", "The players", "16", "16 players appeared on the pitch."),
    card("highest-scoring", "community", "MATCHDAY MOMENTS", "Highest-scoring match", "13–8", "Team A vs Team B · 21 Oct"),
    card("busiest-month", "community", "MATCHDAY MOMENTS", "Busiest month", "November", "11 matches recorded."),
    card("your-season", "personal", "YOUR SEASON", "Your appearances", "12", "Fixture player · 7 wins"),
    card("your-contributions", "personal", "YOUR SEASON", "Your goals & assists", "7 + 4", "7 goals and 4 assists."),
    card("your-rating", "personal", "YOUR SEASON", "Your GG Rating", "7.21", "Your final season GG Rating."),
    card("honour-clasico", "community", "SEASON HONOURS", "El Clásico Player of the Season", "Fixture Player With A Long Name", "9.3"),
    card("closing", "community", "BALLERS · 2026", "See you on the pitch", "2027", "A new season begins."),
  ];
  await page.route(route, intercepted => intercepted.fulfill({ json: {
    ...payload,
    community: { ...payload.community, highestScoringMatch: { teamA: "Team A", teamB: "Team B", scoreA: 13, scoreB: 8 },
      busiestMonth: { month: 11, matches: 11, name: "November" } },
    personal: { ...payload.personal, matches: 12, wins: 7, draws: 2, losses: 3, assists: 4 },
    slides: stories,
  } }));
  await page.goto(home);
  await page.getByRole("button", { name: "Open Ballers Wrapped " + WRAPPED_YEAR }).tap();
  const dialog = readDialog(page);
  const stage = dialog.locator(".bl-wrapped-globe-stage");
  const bounds = await stage.boundingBox();
  const kinds = ["season","goals","players","score","calendar","appearances","contributions","rating","honour","closing"];
  for (let i = 0; i < stories.length; i++) {
    if (i) await page.touchscreen.tap(bounds.x + bounds.width * .84, bounds.y + bounds.height * .43);
    const article = activeStory(dialog).locator(".bl-wrapped-editorial");
    await expect(article).toHaveAttribute("data-kind", kinds[i]);
    await expect(article.locator(".bl-wrapped-value")).toHaveText(stories[i].value);
    expect(await article.evaluate(node => node.scrollHeight <= node.clientHeight + 3 && node.scrollWidth <= node.clientWidth + 2)).toBe(true);
    if (kinds[i] === "players") await expect(article.locator(".bl-story-crowd i")).toHaveCount(16);
    if (kinds[i] === "score") await expect(article.getByText("21 TOTAL GOALS")).toBeVisible();
    if (kinds[i] === "calendar") await expect(article.locator(".bl-story-months [data-picked]")).toHaveText("NOV");
    if (kinds[i] === "appearances") await expect(article.locator(".bl-story-record-grid b")).toHaveText(["7", "2", "3"]);
  }
  await page.touchscreen.tap(bounds.x + bounds.width * .84, bounds.y + bounds.height * .43);
  await expect(activeValue(dialog)).toHaveText(stories[0].value);
  await expect(dialog.getByText(/Spin in any direction/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});


test("server-authorized private preview is labelled, has no export action and returns to locked state when withdrawn", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  let response = { ...wrappedReleaseStatus(WRAPPED_RELEASE_AT - 60000), preview: true,
    community: payload.community, personal: payload.personal, slides: payload.slides };
  await page.route(route, intercepted => intercepted.fulfill({ json: response }));
  await page.goto(home);
  const opener = page.getByRole("button", { name: "Open Ballers Wrapped " + WRAPPED_YEAR });
  await expect(opener).toBeVisible();
  await expect(opener).toContainText("ADMIN PREVIEW");
  await opener.tap();
  const dialog = readDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".bl-wrapped-dialog-head")).toContainText("PREVIEW");
  await expect(dialog.getByRole("button", { name: "Share card", exact: true })).toHaveCount(0);
  response = wrappedReleaseStatus(WRAPPED_RELEASE_AT - 59000);
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await expect(dialog).toHaveCount(0);
  await expect(opener).toHaveCount(0);
  await page.goForward();
  await expect(dialog).toHaveCount(0);
  response = payload;
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await expect(opener).toBeVisible();
  await expect(opener).not.toContainText("ADMIN PREVIEW");
});

test("every populated hex keeps its own highlight, rotates in all directions and snaps to the nearest one", async ({ page }) => {
  test.slow();
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const stories = Array.from({ length: 20 }, (_, index) => ({
    id: "mapped-" + index, scope: "community", eyebrow: "PHYSICAL FACE", title: "Highlight " + index,
    value: String(index), detail: "Fixture face " + index,
  }));
  await page.route(route, intercepted => intercepted.fulfill({ json: { ...payload, slides: stories } }));
  await page.goto(home);
  await page.getByRole("button", { name: "Open Ballers Wrapped " + WRAPPED_YEAR }).tap();
  const dialog = readDialog(page);
  const stage = dialog.locator(".bl-wrapped-physical-stage");
  const faceNodes = dialog.locator(".bl-wrapped-face");
  await expect(faceNodes).toHaveCount(20);
  await faceNodes.evaluateAll(nodes => nodes.forEach((node, index) => { node.dataset.testIdentity = "printed-" + index; }));
  await expect(activeValue(dialog)).toHaveText("0");
  // Open with reduced motion, then switch to ordinary motion to observe
  // the actual quaternion drag without spending time replaying the intro.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(stage).not.toHaveAttribute("data-rotating", "");
  const box = await stage.boundingBox();
  async function spin(index, dx, dy) {
    const from = { x: box.x + box.width * .5, y: box.y + box.height * .48 };
    const restMatrix = await faceNodes.nth(index).locator(".bl-wrapped-face-content").evaluate(node => node.style.transform);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + dx, from.y + dy, { steps: 12 });
    await expect(stage).toHaveAttribute("data-dragging", "true");
    const visible = dialog.locator(".bl-wrapped-face[data-visible]");
    expect(await visible.count()).toBeGreaterThan(1);
    await expect(activeStory(dialog)).toHaveAttribute("data-face-index", String(index));
    await expect(activeStory(dialog).locator(".bl-wrapped-editorial")).toHaveCSS("opacity", "1");
    expect(await faceNodes.nth(index).locator(".bl-wrapped-face-content").evaluate(node => node.style.transform)).not.toBe(restMatrix);
    expect(await faceNodes.evaluateAll(nodes => nodes.every((node, i) => node.dataset.testIdentity === "printed-" + i))).toBe(true);
    const expected = nearestWrappedSlide(dragRotation(faceRotation(index), dx, dy, box.width), stories.length, index);
    await page.mouse.up();
    await expect(activeStory(dialog)).toHaveAttribute("data-face-index", String(expected));
    await expect(stage).not.toHaveAttribute("data-rotating", "");
    await expect(activeValue(dialog)).toHaveText(String(expected));
    expect(await activeStory(dialog).locator(".bl-wrapped-face-content").evaluate(node => {
      const matrix = new DOMMatrix(getComputedStyle(node).transform);
      return Math.abs(matrix.a - 1) < .0001 && Math.abs(matrix.d - 1) < .0001 && Math.abs(matrix.e) < .01 && Math.abs(matrix.f) < .01;
    })).toBe(true);
    return expected;
  }
  const vertical = await spin(0, 0, -Math.round(box.width * .27));
  expect(vertical).not.toBe(0);
  const diagonal = await spin(vertical, -Math.round(box.width * .24), Math.round(box.width * .23));
  expect(diagonal).not.toBe(vertical);
  await page.touchscreen.tap(box.x + box.width * .84, box.y + box.height * .43);
  await expect(activeValue(dialog)).toHaveText(String((diagonal + 1) % 20));
  await expect(stage).not.toHaveAttribute("data-rotating", "");
  await page.touchscreen.tap(box.x + box.width * .16, box.y + box.height * .43);
  await expect(activeValue(dialog)).toHaveText(String(diagonal));
  await expect(stage).not.toHaveAttribute("data-rotating", "");
  expect(await faceNodes.evaluateAll(nodes => nodes.every((node, i) => node.dataset.testIdentity === "printed-" + i))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

const cinemaChapter = (id, title, scope, kind, beats) => ({id,title,scope,kind,beats});
const cinemaFace = (faceIndex,chapterId,title,value,scope="community") => ({
  faceIndex,chapterId,title,value,scope,detail:"Recorded in the fixture season.",eyebrow:"2026",
});
const cinematicPayload = {
  ...payload,
  chapters:[
    cinemaChapter("community","Under the floodlights","community","stat",[
      {headline:"A season under the floodlights",style:"tease"},
      {headline:"Matches",value:"34",detail:"Every match decided.",style:"stat"},
    ]),
    cinemaChapter("sweeps","All five goals","community","tokens",[
      {headline:"Imagine scoring all five",style:"tease"},
      {headline:"Five-goal clean sweeps",value:"3",detail:"Fixture scorer · 5–2",style:"tokens"},
    ]),
    cinemaChapter("duo","Better together","personal","duo",[
      {headline:"Your best teammate",value:"Fixture Duet",style:"duo"},
      {headline:"Wins together",value:"14/16",detail:"87.5% win rate",style:"stat",tone:"mint"},
    ]),
    cinemaChapter("identity","The player you became","personal","identity",[
      {headline:"Your footballer type",style:"tease"},
      {headline:"THE GAME BREAKER",value:"2027",detail:"Fixture player · 7 goals",style:"identity"},
    ]),
  ],
  keepsake:[
    cinemaFace(0,"opening","Our season","2026"),
    cinemaFace(1,"community","Matches","34"),
    cinemaFace(12,"duo","Best teammate","Fixture Duet","personal"),
    {...cinemaFace(18,"sweeps","Clean sweeps","3"),beatIndex:1},
    cinemaFace(19,"identity","The Game Breaker","2027","personal"),
  ],
};
test("cinematic Wrapped lands on 2026, plays real beat reveals, finishes at antipodal 2027 and reopens physical panels", async ({ page }) => {
  test.slow();
  await setup(page);
  await page.emulateMedia({ reducedMotion:"no-preference" });
  await page.route(route, intercepted=>intercepted.fulfill({json:cinematicPayload}));
  await page.goto(home);
  const opener=page.getByRole("button",{name:"Open Ballers Wrapped "+WRAPPED_YEAR});
  const actor=page.locator(".gg-companion-token");
  await expect(actor).toBeVisible();
  await actor.evaluate(node=>{node.dataset.cinematicIdentity="original";});
  await opener.tap();
  const dialog=readDialog(page);
  await expect(dialog).toHaveAttribute("data-phase","intro");
  await expect(page.locator(".gg-companion-stage[data-wrapped] .gg-footballer"))
    .toHaveAttribute("data-action","wrapped-kick",{timeout:9_000});
  await expect(dialog).toHaveAttribute("data-phase","opening",{timeout:12_000});
  await expect(dialog.locator(".bl-keepsake-face[data-active] h2")).toHaveText("2026");
  await expect(page.locator(".gg-companion-stage[data-wrapped]")).toHaveCount(0);
  await expect(actor).toHaveAttribute("data-cinematic-identity","original");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(dialog).toHaveAttribute("data-phase","story",{timeout:7_000});
  const cinema=dialog.locator(".bl-wrapped-cinematic");
  await expect(cinema).toHaveAttribute("data-chapter-id","community");
  await expect(cinema).toHaveAttribute("data-beat-index","0");
  await expect(cinema).toHaveAttribute("data-beat-index","1",{timeout:8_000});
  await expect(cinema.getByText("34",{exact:true})).toBeVisible();
  // No auto-advance to another chapter after the payoff.
  await expect(cinema).toHaveAttribute("data-complete","true",{timeout:8_000});
  await expect(cinema).toHaveAttribute("data-chapter-id","community");
  const stageBox=await cinema.boundingBox();
  const tapRight=()=>page.touchscreen.tap(stageBox.x+stageBox.width*.86,stageBox.y+stageBox.height*.50);
  await tapRight();
  await expect(cinema).toHaveAttribute("data-chapter-id","sweeps");
  await tapRight();
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  await expect(cinema.getByText("3",{exact:true})).toBeVisible();
  await tapRight();
  await expect(cinema).toHaveAttribute("data-chapter-id","duo");
  await page.keyboard.press("ArrowLeft");
  await expect(cinema).toHaveAttribute("data-chapter-id","sweeps");
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  await page.keyboard.press("ArrowLeft");
  await expect(cinema).toHaveAttribute("data-beat-index","0");
  await expect(cinema).toHaveAttribute("data-chapter-id","sweeps");
  await expect(cinema.locator(".bl-cinema-chapters button")).toHaveCount(cinematicPayload.chapters.length);
  await cinema.locator(".bl-cinema-chapters button").last().tap();
  await expect(cinema).toHaveAttribute("data-chapter-id","identity");
  await tapRight();
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  await tapRight();
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await expect(dialog.locator(".bl-keepsake-face")).toHaveCount(5);
  await expect(dialog.locator(".bl-keepsake-face[data-active]")).toHaveAttribute("data-face-index","19");
  await expect(dialog.locator(".bl-keepsake-face[data-face-index='0'] h2")).toHaveText("2026");
  await expect(dialog.locator(".bl-keepsake-face[data-face-index='19'] h2")).toHaveText("2027");
  const globe=dialog.locator(".bl-keepsake-stage");
  const b=await globe.boundingBox();
  // Face 18 is directly north of the final face at this orientation.
  // Tap its actual projected centre, not a separate slide-navigation click.
  await page.touchscreen.tap(b.x+b.width/2,b.y+b.height*.48-b.width*.46*2/3);
  await expect(dialog).toHaveAttribute("data-phase","story");
  await expect(cinema).toHaveAttribute("data-chapter-id","sweeps");
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  await dialog.getByRole("button",{name:"Return to ball"}).click();
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await expect(dialog.locator(".bl-keepsake-face[data-active]")).toHaveAttribute("data-face-index","18");
  // Real globe rotation: drag vertically and settle on a populated face.
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.mouse.move(b.x+b.width*.5,b.y+b.height*.48);
  await page.mouse.down();
  await page.mouse.move(b.x+b.width*.5,b.y+b.height*.48+b.width*.29,{steps:12});
  await expect(globe).toHaveAttribute("data-dragging","true");
  await page.mouse.up();
  await expect(globe).not.toHaveAttribute("data-rotating","");
  const selected=await dialog.locator(".bl-keepsake-face[data-active]").getAttribute("data-face-index");
  expect([0,1,12,18,19].map(String)).toContain(selected);
  // There is no header backing or download reintroduced by the new flow.
  await expect(dialog.locator(".bl-wrapped-dialog-head")).toHaveCSS("background-image","none");
  await expect(dialog.getByRole("button",{name:"Share card",exact:true})).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(await page.locator("#root").evaluate(node=>node.inert)).toBe(false);
});

test("cinematic compact Gold preview remains truthful and allows keyboard reveal and close", async ({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.addInitScript(()=>{
    localStorage.setItem("gg-ballers-theme","gold");
    localStorage.setItem("gg-appearance",JSON.stringify({mode:"dark",gold:true,companion:true}));
  });
  await page.emulateMedia({reducedMotion:"reduce"});
  let response={...cinematicPayload,...wrappedReleaseStatus(WRAPPED_RELEASE_AT-60_000),preview:true};
  await page.route(route,intercepted=>intercepted.fulfill({json:response}));
  await page.goto(home);
  const opener=page.getByRole("button",{name:"Open Ballers Wrapped "+WRAPPED_YEAR});
  await expect(opener).toContainText("ADMIN PREVIEW");
  await opener.tap();
  const dialog=readDialog(page);
  await expect(dialog).toHaveAttribute("data-phase","opening");
  const openingStage=await dialog.locator(".bl-keepsake-stage").boundingBox();
  await page.touchscreen.tap(openingStage.x+openingStage.width/2,openingStage.y+openingStage.height/2);
  await expect(dialog).toHaveAttribute("data-phase","story");
  const cinema=dialog.locator(".bl-wrapped-cinematic");
  await expect(cinema).toContainText("ADMIN PREVIEW");
  await page.keyboard.press("ArrowRight");
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  const viewport=await cinema.boundingBox();
  expect(viewport.width).toBeLessThanOrEqual(320);
  expect(await cinema.evaluate(node=>node.scrollWidth<=node.clientWidth+1)).toBe(true);
  response=wrappedReleaseStatus(WRAPPED_RELEASE_AT-59000);
  await page.evaluate(()=>dispatchEvent(new Event("online")));
  await expect(dialog).toHaveCount(0);
  await expect(opener).toHaveCount(0);
});

test("physical keepsake pinches into readable surface, rotates at zoom, replays and restores zoom", async ({page, browserName})=>{
  test.skip(browserName !== "chromium", "CDP two-contact touch input requires Chromium");
  await setup(page);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.route(route, intercepted=>intercepted.fulfill({json:cinematicPayload}));
  await page.goto(home);
  await page.getByRole("button",{name:"Open Ballers Wrapped "+WRAPPED_YEAR}).tap();
  const dialog=readDialog(page);
  const opening=dialog.locator(".bl-keepsake-stage");
  await expect(opening).toBeVisible();
  const initial=await opening.boundingBox();
  await page.touchscreen.tap(initial.x+initial.width/2,initial.y+initial.height/2);
  const cinema=dialog.locator(".bl-wrapped-cinematic");
  await expect(cinema).toHaveAttribute("data-chapter-id","community");
  await cinema.locator(".bl-cinema-chapters button").last().tap();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  const globe=dialog.locator(".bl-keepsake-stage");
  const box=await globe.boundingBox();
  const cdp=await page.context().newCDPSession(page);
  const center={x:box.x+box.width/2,y:box.y+box.height*.49};
  const pinch=async(from,to)=>{
    const points=distance=>[{x:center.x-distance/2,y:center.y,id:1},{x:center.x+distance/2,y:center.y,id:2}];
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:points(from)});
    for(let i=1;i<=8;i++) await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:points(from+(to-from)*i/8)});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  };
  await expect(globe).toHaveAttribute("data-zoom","0.000");
  await pinch(85,330);
  await expect(globe).toHaveAttribute("data-zoom","1.000");
  await expect(dialog.locator(".bl-wrapped-keepsake")).toHaveAttribute("data-surface","");
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  const face=dialog.locator(".bl-keepsake-face[data-active]");
  const previous=await face.getAttribute("data-face-index");
  await page.keyboard.press("ArrowLeft");
  await expect(face).not.toHaveAttribute("data-face-index",previous);
  await expect(globe).toHaveAttribute("data-zoom","1.000");
  // One-finger drag over the zoomed print rotates the actual globe, not the page.
  await page.mouse.move(center.x,center.y+box.height*.28);
  await page.mouse.down();
  await page.mouse.move(center.x,center.y-box.height*.28,{steps:12});
  await page.mouse.up();
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await expect(globe).toHaveAttribute("data-zoom","1.000");
  // Select a known non-opening panel and replay it from the zoomed surface.
  await page.keyboard.press("ArrowRight");
  await page.touchscreen.tap(box.x+box.width*.5,box.y+box.height*.5);
  await expect(dialog).not.toHaveAttribute("data-phase","keepsake");
  if(await dialog.getAttribute("data-phase")==="opening"){
    await dialog.getByRole("button",{name:"Back to keepsake"}).click();
  }else{
    await expect(dialog).toHaveAttribute("data-phase","story");
    await dialog.getByRole("button",{name:"Return to ball"}).click();
  }
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await expect(globe).toHaveAttribute("data-zoom","1.000");
  await pinch(330,85);
  await expect(globe).toHaveAttribute("data-zoom","0.000");
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await cdp.detach();
});

test("honours tease categories without spoiling the winner; taps go one beat each way", async ({page})=>{
  await setup(page);
  await page.emulateMedia({reducedMotion:"reduce"});
  const honours=cinemaChapter("honours","The honours board","community","honours",[
    {headline:"Golden Boot",detail:"Who finished on top?",eyebrow:"SEASON HONOURS",style:"tease",tone:"gold"},
    {headline:"Golden Boot",value:"Fixture scorer",detail:"53 goals",eyebrow:"SEASON HONOURS",style:"stat",tone:"gold"},
    {headline:"Best Defensive",detail:"Who's our defensive standout?",eyebrow:"SEASON HONOURS",style:"tease",tone:"gold"},
    {headline:"Best Defensive",value:"Fixture defender",detail:"8.2 GG Rating",eyebrow:"SEASON HONOURS",style:"stat",tone:"gold"},
  ]);
  const story={...cinematicPayload,chapters:[...cinematicPayload.chapters.slice(0,-1),honours,cinematicPayload.chapters.at(-1)],
    keepsake:[...cinematicPayload.keepsake.slice(0,-1),{...cinemaFace(16,"honours","Golden Boot","Fixture scorer"),beatIndex:1},cinematicPayload.keepsake.at(-1)]};
  await page.route(route, intercepted=>intercepted.fulfill({json:story}));
  await page.goto(home);
  await page.getByRole("button",{name:"Open Ballers Wrapped "+WRAPPED_YEAR}).tap();
  const dialog=readDialog(page);
  const cinema=dialog.locator(".bl-wrapped-cinematic");
  await expect(cinema).toBeVisible();
  await cinema.getByRole("button",{name:/Highlight 4: The honours board/}).tap();
  await expect(cinema.locator(".bl-cinema-beat")).toHaveAttribute("data-honour","suspense");
  await expect(cinema.getByText("Fixture scorer",{exact:true})).toHaveCount(0);
  await expect(cinema.locator(".bl-cinema-kicker")).toHaveCount(0);
  const box=await cinema.boundingBox();
  const tap=side=>page.touchscreen.tap(box.x+box.width*side,box.y+box.height*.45);
  await tap(.85);
  await expect(cinema.locator(".bl-cinema-beat")).toHaveAttribute("data-honour","winner");
  await expect(cinema.getByText("Fixture scorer",{exact:true})).toBeVisible();
  await tap(.85);
  await expect(cinema).toHaveAttribute("data-beat-index","2");
  await expect(cinema.getByText("Fixture defender",{exact:true})).toHaveCount(0);
  await tap(.15);
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  await expect(cinema.getByText("Fixture scorer",{exact:true})).toBeVisible();
  await expect(cinema.locator(".bl-cinema-chapters button[aria-current='step']")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("personal contributions, paired bars, full end lists and globe replay stay usable at small widths", async ({page})=>{
  await setup(page);
  await page.setViewportSize({width:320,height:700});
  await page.emulateMedia({reducedMotion:"reduce"});
  const rows=Array.from({length:25},(_,i)=>({label:i===12?"Fixture player with longer name":"Fixture player "+(i+1),value:String(30-i),rank:i+1,mine:i===12}));
  const user={value:"18",label:"YOUR 3+ GOAL MATCHES",detail:"Rank 13 of 25 players"};
  const months=cinemaChapter("months","The season had a pulse","community","months",[
    {headline:"October",style:"months",value:"17",personal:{value:"15/17",label:"YOUR APPEARANCES"},items:[
      {label:"SEP",detail:"September",value:"13",personal:"11"},
      {label:"OCT",detail:"October",value:"17",personal:"15"},
      {label:"NOV",detail:"November",value:"3",personal:"0"},
      {label:"DEC",detail:"December",value:"1",personal:"1"},
    ]},
  ]);
  const streak=cinemaChapter("streaks","Streaks","community","tokens",[
    {headline:"The three-goal club",style:"stat",value:"30",personal:user},
    {headline:"The streaks leaderboard",style:"list",personal:user,groups:[
      {label:"3+ goals in a match",rows},
      {label:"Longest winning streak",rows:[{label:"Fixture player with longer name",value:"2",rank:1,mine:true}]},
    ]},
  ]);
  const story={...cinematicPayload,chapters:[months,streak,cinematicPayload.chapters.at(-1)],keepsake:[
    cinemaFace(0,"opening","Our season","2026"),
    cinemaFace(1,"months","Busiest month","15/17","personal"),
    {...cinemaFace(3,"streaks","Your 3+ goal matches","18","personal"),beatIndex:1},
    cinematicPayload.keepsake.at(-1),
  ]};
  await page.route(route,intercepted=>intercepted.fulfill({json:story}));
  await page.goto(home);
  await page.getByRole("button",{name:"Open Ballers Wrapped "+WRAPPED_YEAR}).tap();
  const dialog=readDialog(page), cinema=dialog.locator(".bl-wrapped-cinematic");
  await expect(cinema).toHaveAttribute("data-chapter-id","months");
  await expect(cinema.locator(".bl-cinema-pair-fill")).toHaveCount(8);
  await expect(cinema.locator(".bl-cinema-personal strong")).toHaveText("15/17");
  await expect(cinema.getByLabel("October: 17 community matches, 15 your appearances")).toBeVisible();
  await cinema.getByRole("button",{name:"Highlight 2: Streaks"}).tap();
  await expect(cinema.locator(".bl-cinema-personal strong")).toHaveText("18");
  await page.keyboard.press("ArrowRight");
  await expect(cinema).toHaveAttribute("data-evidence","true");
  await expect(cinema.locator(".bl-cinema-evidence-row")).toHaveCount(26);
  await expect(cinema.locator(".bl-cinema-evidence-row[data-mine]").first()).toContainText("Fixture player with longer name");
  const viewport=cinema.locator(".bl-cinema-viewport");
  const box=await viewport.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.wheel(0,600);
  await expect.poll(()=>viewport.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  await page.waitForTimeout(3100);
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  await viewport.evaluate(e=>e.scrollTop=0);
  await cinema.getByRole("button",{name:"Longest winning streak"}).tap();
  await expect.poll(()=>viewport.evaluate(e=>e.scrollTop)).toBeGreaterThan(700);
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  expect(await cinema.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(cinema).toHaveAttribute("data-chapter-id","identity");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await page.keyboard.press("ArrowLeft");
  await expect(dialog.locator(".bl-keepsake-face[data-active] h2")).toHaveText("18");
  // Reopen by tapping the actual face. Enter on a focused close button
  // correctly closes the modal rather than opening a globe panel.
  const globe=dialog.locator(".bl-keepsake-stage");
  await expect(dialog.locator(".bl-wrapped-keepsake")).not.toHaveAttribute("data-busy","true");
  const globeBox=await globe.boundingBox();
  await page.touchscreen.tap(globeBox.x+globeBox.width/2,globeBox.y+globeBox.height*.48);
  await expect(dialog).toHaveAttribute("data-phase","story");
  await expect(cinema).toHaveAttribute("data-evidence","true");
  await expect(cinema.locator(".bl-cinema-personal strong")).toHaveText("18");
  await expect.poll(()=>cinema.locator(".bl-cinema-viewport").evaluate(e=>e.scrollTop)).toBe(0);
  await cinema.getByRole("button",{name:"Return to ball"}).tap();
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("inline record reveal keeps headline, personal stat, scroll and replay together", async ({page})=>{
  await setup(page);
  await page.setViewportSize({width:320,height:700});
  await page.emulateMedia({reducedMotion:"reduce"});
  const rows=Array.from({length:25},(_,i)=>({label:i===14?"Fixture player with longer name":"Fixture player "+(i+1),value:String(i<2?10:Math.max(1,10-Math.floor(i/3))),rank:i<2?1:i+1,mine:i===14}));
  const own={value:"6",label:"YOUR WINNING STREAK",detail:"Rank 15 of 25"};
  const streak=cinemaChapter("streaks","Winning runs","community","tokens",[
    {headline:"Who kept winning, game after game?",style:"tease",detail:"From one win to the next."},
    {headline:"Longest winning streak",style:"stat",value:"10",tone:"mint",detail:"Wins in consecutive matches.",personal:own,inline:true,groups:[{label:"Winning streak ranking",rows}]},
  ]);
  const story={...cinematicPayload,chapters:[streak,cinematicPayload.chapters.at(-1)],keepsake:[
    cinemaFace(0,"opening","Our season","2026"),
    {...cinemaFace(3,"streaks","Your win streak","6","personal"),beatIndex:1},
    cinematicPayload.keepsake.at(-1),
  ]};
  await page.route(route,intercepted=>intercepted.fulfill({json:story}));
  await page.goto(home);
  await page.getByRole("button",{name:"Open Ballers Wrapped "+WRAPPED_YEAR}).tap();
  const dialog=readDialog(page),cinema=dialog.locator(".bl-wrapped-cinematic");
  await expect(cinema.getByText("Who kept winning, game after game?",{exact:true})).toBeVisible();
  await expect(cinema.locator(".bl-cinema-record-leaders")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(cinema.locator(".bl-cinema-record-leaders strong")).toHaveText("Fixture player 1 · Fixture player 2");
  await expect(cinema.locator(".bl-cinema-personal strong")).toHaveText("6");
  await expect(cinema.locator(".bl-inline-visual-line[data-mine] [data-active]")).toHaveCount(6);
  const toggle=cinema.getByRole("button",{name:/Winning streak ranking/});
  await toggle.tap();
  await expect(cinema.locator(".bl-cinema-evidence-row")).toHaveCount(25);
  await cinema.getByRole("button",{name:/Find your position/}).tap();
  const list=cinema.locator(".bl-inline-evidence-scroll");
  await expect.poll(()=>list.evaluate(e=>e.scrollTop)).toBeGreaterThan(200);
  await expect(cinema.locator(".bl-cinema-headline")).toHaveText("Longest winning streak");
  await expect(cinema.locator(".bl-cinema-personal strong")).toHaveText("6");
  await page.waitForTimeout(3200);
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  expect(await cinema.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await cinema.getByRole("button",{name:/Hide details/}).tap();
  await expect(list).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(cinema).toHaveAttribute("data-chapter-id","identity");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await page.keyboard.press("ArrowLeft");
  await expect(dialog.locator(".bl-keepsake-face[data-active] h2")).toHaveText("6");
  const globe=dialog.locator(".bl-keepsake-stage");
  await expect(dialog.locator(".bl-wrapped-keepsake")).not.toHaveAttribute("data-busy","true");
  const box=await globe.boundingBox();
  await page.touchscreen.tap(box.x+box.width/2,box.y+box.height*.48);
  await expect(dialog).toHaveAttribute("data-phase","story");
  await expect(cinema.locator(".bl-cinema-headline")).toHaveText("Longest winning streak");
  await expect(cinema.getByRole("button",{name:/Winning streak ranking/})).toHaveAttribute("aria-expanded","false");
  await cinema.getByRole("button",{name:/Winning streak ranking/}).tap();
  await expect.poll(()=>cinema.locator(".bl-inline-evidence-scroll").evaluate(e=>e.scrollTop)).toBe(0);
  await cinema.getByRole("button",{name:"Return to ball"}).tap();
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
});

test("editorial Wrapped preserves original titles and honours while making community records and podiums primary", async ({page})=>{
  await setup(page);
  await page.setViewportSize({width:320,height:700});
  await page.emulateMedia({reducedMotion:"reduce"});
  const {buildWrappedRecap}=await import("../../server/services/wrappedRecap.js");
  const {selectAwards}=await import("../../server/services/statistics.js");
  const players=[{_id:"ada",name:"Ada"},{_id:"ben",name:"Ben"},{_id:"cam",name:"Cam"},{_id:viewer,name:"Viewer"}];
  const ev=(player,type,count)=>Array.from({length:count},()=>({player,type}));
  const matches=Array.from({length:6},(_,i)=>({_id:"editorial-"+i,name:"Football Match",date:new Date(Date.UTC(2026,8,Math.max(1,i),12)),teamA:{label:"North",score:5},teamB:{label:"South",score:0},
    participants:[{player:"ada",team:"A",rating:10,ratingSystem:"gg-v3",defensivePerformance:7},{player:"ben",team:"A",rating:8,defensivePerformance:7},{player:"cam",team:"B",rating:7,defensivePerformance:7},{player:viewer,team:"B",rating:7,defensivePerformance:7}],
    events:[...ev("ada","goal",5),...ev("ben","assist",5)],classification:{clasico:i!==2,clubMatch:i===1||i===2},motmWinner:"ada",votingClosed:true}));
  const recap=buildWrappedRecap({players,matches,awards:selectAwards(players,matches,{year:2026}),playerId:viewer});
  const data={...wrappedReleaseStatus(WRAPPED_RELEASE_AT),...recap};
  await page.route(route,intercepted=>intercepted.fulfill({json:data}));
  await page.goto(home);
  await page.getByRole("button",{name:"Open Ballers Wrapped "+WRAPPED_YEAR}).tap();
  const dialog=readDialog(page),cinema=dialog.locator(".bl-wrapped-cinematic");
  await expect(cinema).toHaveAttribute("data-chapter-id","community");
  await expect(cinema.getByRole("heading",{name:"How much football did we play?"})).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"A year under the lights"})).toBeVisible();
  await expect(cinema.locator(".ss-mega>strong")).toHaveText("6");
  await expect(cinema.locator(".ss-comparison")).toContainText("6 out of 6");
  await expect(cinema.locator(".bl-cinema-personal")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"Days on the pitch"})).toBeVisible();
  await expect(cinema.locator(".ss-comparison")).toContainText("5 out of 5");
  const impactChapter=recap.editorial.chapters.findIndex(c=>c.beats.some(b=>b.editorial?.key==="impact"));
  await cinema.locator(".bl-cinema-chapters button").nth(impactChapter).tap();
  const impactBeat=recap.editorial.chapters[impactChapter].beats.findIndex(b=>b.editorial?.key==="impact"&&b.editorial.phase==="answer");
  for(let i=0;i<impactBeat;i++)await page.keyboard.press("ArrowRight");
  const impact=cinema.locator(".ss-split");
  await expect(impact).toBeVisible();
  const goalIcon=impact.locator("div").nth(0).locator("svg");
  const assistIcon=impact.locator("div").nth(1).locator("svg");
  await expect(goalIcon.locator("path")).toHaveAttribute("d","M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19ZM12 8l4 3-1.5 4.5h-5L8 11zM12 8V2.5M16 11l5-2.5M14.5 15.5l3.3 4M9.5 15.5l-3.3 4M8 11 3 8.5");
  await expect(assistIcon.locator("path")).toHaveAttribute("d","M6 5h5l1.5 6.5 6.5 3Q21 15.4 21 18H3v-4l3-3zM3 18h18M5 18v2m4-2v2m9-2v2M13 12l-2 2m5-1-2 2");
  await expect(goalIcon).toHaveAttribute("fill","none");
  await expect(assistIcon).toHaveAttribute("fill","none");
  await expect(goalIcon).toHaveCSS("width","43px");
  await expect(assistIcon).toHaveCSS("width","43px");
  await expect(impact.locator("img")).toHaveCount(0);
  const thriller=recap.editorial.chapters.findIndex(c=>c.id==="thrillers");
  expect(recap.editorial.model.matchSets.highest.some(m=>recap.editorial.model.matchSets.peak.some(p=>p.id===m.id))).toBe(true);
  await cinema.locator(".bl-cinema-chapters button").nth(thriller).tap();
  await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"Most goals in one match"})).toBeVisible();
  const reel=cinema.locator(".ss-reel");
  await expect(reel.locator(".ss-film")).toHaveCount(6);
  await expect(reel).not.toContainText("shown in an earlier matchday reel");
  expect(await reel.evaluate(el=>el.getBoundingClientRect().right-Math.max(...[...el.querySelectorAll(".ss-film>b")].map(row=>row.getBoundingClientRect().right)))).toBeGreaterThanOrEqual(11);
  await expect(cinema.locator(".ss-reel-personal")).toContainText("6 out of 6 played");
  await expect(cinema.locator(".ss-reel-personal")).toContainText("0 goals · 0 assists");
  const sweep=recap.editorial.chapters.findIndex(c=>c.id==="sweeps");
  await cinema.locator(".bl-cinema-chapters button").nth(sweep).tap();
  await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"Clean sweeps"})).toBeVisible();
  await expect(cinema.locator(".ss-sweep-name")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(cinema.locator(".ss-sweep-name")).toHaveText("Ada");
  await expect(cinema.locator(".ss-film")).toHaveCount(6);
  await expect(cinema.locator(".ss-reel-personal")).toContainText("0 goals · 0 assists");
  const streak=recap.editorial.chapters.findIndex(c=>c.id==="streaks");
  await cinema.locator(".bl-cinema-chapters button").nth(streak).tap();
  const winBeat=recap.editorial.chapters[streak].beats.findIndex(b=>b.editorial?.key==="winning-streak"&&b.editorial.phase==="answer");
  for(let i=0;i<winBeat;i++)await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"Longest winning streak"})).toBeVisible();
  await expect(cinema.locator(".ss-mega>strong")).toHaveText("6");
  await expect(cinema.locator(".ss-recordholder")).toContainText("Ada");
  await expect(cinema.locator(".ss-comparison")).toContainText("0 out of 6");
  await expect(cinema.locator(".bl-inline-evidence-toggle")).toHaveCount(0);
  await expect(cinema.locator(".ss-rank-list")).toBeVisible();
  expect(await cinema.locator(".ss-rank-list").evaluate(el=>el.getBoundingClientRect().right-Math.max(...[...el.querySelectorAll("div>strong")].map(row=>row.getBoundingClientRect().right)))).toBeGreaterThanOrEqual(11);
  await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"The winning run in dates"})).toBeVisible();
  await expect(cinema.locator(".ss-streak-date-row")).toHaveCount(2);
  await expect(cinema.locator(".ss-streak-date-row").first()).toContainText("1 Sept – 5 Sept");
  await expect(cinema.locator(".ss-streak-dates .ss-reel-personal")).toContainText("No winning run");
  const scoringBeat=recap.editorial.chapters[streak].beats.findIndex(b=>b.editorial?.key==="scoring-dates");
  await cinema.locator(".bl-cinema-chapters button").nth(streak).tap();
  for(let i=0;i<scoringBeat;i++)await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"The run that made history"})).toBeVisible();
  await expect(cinema.locator(".ss-streak-date-row")).toHaveCount(1);
  await expect(cinema.locator(".ss-streak-date-row")).toContainText("Unbroken at season end");
  const rivalry=recap.editorial.chapters.findIndex(c=>c.id==="rivalries");
  await cinema.locator(".bl-cinema-chapters button").nth(rivalry).tap();
  await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"Rivalries and club nights"})).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"The rivalry matchday reel"})).toBeVisible();
  await expect(cinema.locator(".ss-rivalry-group")).toHaveCount(3);
  await expect(cinema.locator(".ss-film")).toHaveCount(6);
  await expect(cinema.locator(".ss-reel-personal")).toContainText("6 out of 6 played");
  await expect(cinema.locator(".ss-reel-personal")).toContainText("0 goals · 0 assists");
  expect(await cinema.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  const fingerprintChapter=recap.editorial.chapters.findIndex(c=>c.beats.some(b=>b.editorial?.key==="fingerprint"));
  await cinema.locator(".bl-cinema-chapters button").nth(fingerprintChapter).tap();
  const fingerprintBeat=recap.editorial.chapters[fingerprintChapter].beats.findIndex(b=>b.editorial?.key==="fingerprint"&&b.editorial.phase==="answer");
  for(let i=0;i<fingerprintBeat;i++)await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"The shape of your game"})).toBeVisible();
  await expect(cinema.locator(".ss-radar-axis")).toHaveCount(6);
  await expect(cinema.locator(".ss-radar-mean polygon")).toHaveCount(1);
  await expect(cinema.locator(".ss-radar-value polygon")).toHaveCount(1);
  expect(await cinema.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  const old=recap.chapters.find(c=>c.id==="honours").beats;
  const hc=recap.editorial.chapters.findIndex(c=>c.id==="honours");
  await cinema.locator(".bl-cinema-chapters button").nth(hc).tap();
  await page.keyboard.press("ArrowRight");await page.keyboard.press("ArrowRight");
  await expect(cinema.locator(".bl-cinema-honour-trophy")).toHaveCount(1);
  await expect(cinema.locator(".bl-cinema-personal")).toHaveCount(0);
  await expect(cinema).not.toHaveAttribute("data-editorial","true");
  for(let n=2;n<old.length-1;n++)await page.keyboard.press("ArrowRight");
  await expect(cinema.locator(".ss-awards-wall")).toBeVisible();
  await cinema.locator(".ss-awards-wall button").filter({hasText:"Player of the Year"}).tap();
  await expect(cinema.locator(".ss-podium")).toContainText("Viewer · YOU");
  expect(await cinema.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"What did we leave on the pitch?"})).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(cinema.getByRole("heading",{name:"A season of impact"})).toBeVisible();
  await expect(cinema.locator(".ss-impact-total")).toHaveText(["6","30","30","6"]);
  await expect(cinema.locator(".ss-impact-own")).toHaveText(["6 you played","0 you scored","0 you created","0 you helped keep"]);
  expect(await cinema.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(cinema.locator(".ss-finale-reveal .ss-headline")).toHaveText("The Ever-Present");
  await expect(cinema.locator(".ss-finale-reveal")).toContainText("You played every one of your community's 6 matches.");
  expect(await cinema.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await expect(dialog.locator(".bl-keepsake-face")).toHaveCount(recap.editorial.keepsake.length);
  // Reopen a clean-sweep face on the real summary ball.
  const faceIndex=recap.editorial.keepsake.find(f=>f.chapterId==="sweeps").faceIndex;
  const active=dialog.locator(".bl-keepsake-face[data-active]");
  for(let i=0;i<recap.editorial.keepsake.length&&Number(await active.getAttribute("data-face-index"))!==faceIndex;i++)await page.keyboard.press("ArrowLeft");
  await expect(active).toHaveAttribute("data-face-index",String(faceIndex));
  await expect(dialog.locator(".bl-wrapped-keepsake")).not.toHaveAttribute("data-busy","true");
  const globeBox=await dialog.locator(".bl-keepsake-stage").boundingBox();
  await page.touchscreen.tap(globeBox.x+globeBox.width/2,globeBox.y+globeBox.height*.48);
  await expect(dialog).toHaveAttribute("data-phase","story");
  const centre=async()=>Math.abs(await cinema.locator(".bl-cinema-back-ball").evaluate(el=>{
    const b=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return (b.left+b.width/2)-(p.left+p.width/2);
  }));
  await expect.poll(centre).toBeLessThanOrEqual(1);
  await page.keyboard.press("ArrowLeft");
  await expect(cinema.getByRole("heading",{name:"Could one Baller score all five?"})).toBeVisible();
  await expect.poll(centre).toBeLessThanOrEqual(1);
  await page.keyboard.press("ArrowRight");await page.keyboard.press("ArrowRight");
  await expect(cinema.locator(".ss-sweep-name")).toHaveText("Ada");
  await expect.poll(centre).toBeLessThanOrEqual(1);
  await cinema.getByRole("button",{name:"Return to ball"}).tap();
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await page.keyboard.press("Escape");await expect(dialog).toHaveCount(0);
});

test("match reel footer distinguishes a missed matchday from zero scoring in played matches", async ({page})=>{
  await setup(page);
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:"reduce"});
  const {buildWrappedRecap}=await import("../../server/services/wrappedRecap.js");
  const players=[{_id:"a",name:"Ada"},{_id:"b",name:"Ben"},{_id:viewer,name:"Viewer"}];
  const make=(i,day,own,goals)=>({_id:"missed-"+i,name:"Football Match",date:new Date(Date.UTC(2026,8,day,12)),
    teamA:{label:"A",score:goals},teamB:{label:"B",score:0},
    participants:[{player:"a",team:"A"},{player:"b",team:"B"},...(own?[{player:viewer,team:"A"}]:[])],
    events:Array.from({length:goals},()=>({player:"a",type:"goal"}))});
  const recap=buildWrappedRecap({players,matches:[make(1,1,false,5),make(2,1,false,5),make(3,2,true,5)],playerId:viewer});
  await page.route(route,r=>r.fulfill({json:{...wrappedReleaseStatus(WRAPPED_RELEASE_AT),...recap}}));
  await page.goto(home);
  await page.getByRole("button",{name:"Open Ballers Wrapped "+WRAPPED_YEAR}).tap();
  const dialog=readDialog(page),cinema=dialog.locator(".bl-wrapped-cinematic");
  await expect(cinema).toHaveAttribute("data-chapter-id","community");
  const jump=async key=>{
    const ch=recap.editorial.chapters.findIndex(c=>c.beats.some(b=>b.editorial?.key===key));
    await cinema.locator(".bl-cinema-chapters button").nth(ch).tap();
    const beat=recap.editorial.chapters[ch].beats.findIndex(b=>b.editorial?.key===key&&b.editorial.phase==="answer");
    for(let i=0;i<beat;i++)await page.keyboard.press("ArrowRight");
  };
  await jump("matchday");
  await expect(cinema.locator(".ss-reel-personal")).toHaveText("YOU · You missed out that day.");
  await expect(cinema.locator(".ss-film")).toHaveCount(2);
  await jump("thriller");
  await expect(cinema.locator(".ss-reel-personal")).toContainText("1 out of 3 played");
  await expect(cinema.locator(".ss-reel-personal")).toContainText("0 goals · 0 assists");
});

test("Home keeps only the latest ticket; You opens the swipeable season collection", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const time = Date.parse("2027-12-31T18:30:00.000Z");
  const latest = { ...payload, ...wrappedReleaseStatus(time), availableYears: [2027, 2026],
    slides: payload.slides.map(s => ({ ...s, eyebrow: s.eyebrow.replace("2026", "2027"), value: s.id === "season" ? "42" : s.value })) };
  let archived = { ...payload, ...wrappedReleaseStatus(time, 2026), availableYears: [2027, 2026] };
  const storyReads = [];
  const respond = (r, edition) => {
    if (new URL(r.request().url()).searchParams.has("availability")) {
      return r.fulfill({ json: { ...wrappedReleaseStatus(time, edition.year), availableYears: edition.availableYears, availability: true } });
    }
    storyReads.push(edition.year);
    return r.fulfill({ json: edition });
  };
  await page.route(route, r => respond(r, latest));
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?wrapped\/archive\/2027(?:\?.*)?$/, r => respond(r, latest));
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?wrapped\/archive\/2026(?:\?.*)?$/, r => respond(r, archived));
  await page.goto(home);
  const current = page.getByRole("button", { name: "Open Ballers Wrapped 2027" });
  await expect(current).toBeVisible();
  await expect(page.locator(".bl-mobile-home .bl-wrapped-ticket")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Open Ballers Wrapped 2026" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Wrapped season" })).toHaveCount(0);
  expect(storyReads).toEqual([]);
  await current.tap();
  const currentDialog = page.getByRole("dialog", { name: "Ballers Wrapped 2027" });
  await expect(activeValue(currentDialog)).toHaveText("42");
  await page.keyboard.press("Escape");
  await expect(currentDialog).toHaveCount(0);
  await page.getByRole("navigation", {name:"Ballers mobile navigation"}).getByRole("button",{name:"You",exact:true}).tap();
  const you = page.getByRole("dialog",{name:"You",exact:true});
  const entry = you.getByRole("button",{name:/Wrapped collection/});
  await expect(entry).toBeVisible();
  await entry.tap();
  const collection = page.getByRole("dialog",{name:"Wrapped collection",exact:true});
  const rail = collection.getByRole("list",{name:"Wrapped season collection"});
  await expect(rail.getByRole("button")).toHaveCount(2);
  await expect(collection.getByRole("combobox")).toHaveCount(0);
  const old = rail.getByRole("button", { name: "Open Ballers Wrapped 2026" });
  const newCard = rail.getByRole("button", { name: "Open Ballers Wrapped 2027" });
  await expect(newCard).toBeVisible();
  await newCard.focus();
  await page.keyboard.press("ArrowRight");
  await expect(old).toBeFocused();
  expect(storyReads).toEqual([2027]);
  await old.tap();
  await expect(activeValue(readDialog(page))).toHaveText("34");
  // Playwright's role locator can still match inert DOM. Verify the native
  // interactivity and focus boundary directly, then that it is lifted.
  const covered = page.locator('.gg-backdrop:has(.bl-mobile-you--wrapped)');
  await expect(covered).toHaveJSProperty('inert', true);
  await page.keyboard.press("Escape");
  await expect(readDialog(page)).toHaveCount(0);
  await expect(collection).toBeVisible();
  await expect(covered).toHaveJSProperty('inert', false);
  await expect(old).toBeFocused();
  archived = { ...archived, slides: archived.slides.map(s => s.id === "season" ? {...s, value: "35"} : s) };
  await old.tap();
  await expect(activeValue(readDialog(page))).toHaveText("35");
  await page.goBack();
  await expect(readDialog(page)).toHaveCount(0);
  await expect(collection).toBeVisible();
  await page.goForward();
  await expect(activeValue(readDialog(page))).toHaveText("35");
  await page.keyboard.press("Escape");
  await expect(readDialog(page)).toHaveCount(0);
  expect(storyReads).toEqual([2027,2026,2026,2026]);
  await collection.getByRole("button",{name:"Back to You"}).tap();
  await expect(you).toBeVisible();
  await expect(entry).toBeFocused();
  await you.getByRole("button",{name:"Close You"}).tap();
  await expect(current).toBeVisible();
  await expect(page.locator(".bl-mobile-home .bl-wrapped-ticket")).toHaveCount(1);
});
 
test("Wrapped opens the year shown on the ticket across an annual cutoff", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const cutoff = Date.parse("2027-12-31T18:30:00.000Z");
  let now = cutoff - 60_000;
  const edition = year => ({ ...payload, ...wrappedReleaseStatus(now, year),
    availableYears: now < cutoff ? [2026] : [2027, 2026],
    slides: payload.slides.map(s => s.id === "season" ? {...s, value: year === 2026 ? "34" : "42"} : s) });
  const reads = [];
  await page.route(route, r => {
    if (new URL(r.request().url()).searchParams.has("availability")) {
      return r.fulfill({ json: { ...wrappedReleaseStatus(now), availableYears: edition(2026).availableYears, availability: true } });
    }
    reads.push("moving");
    return r.fulfill({ json: edition(now < cutoff ? 2026 : 2027) });
  });
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?wrapped\/archive\/(2026|2027)(?:\?.*)?$/, r => {
    const year = Number(new URL(r.request().url()).pathname.split("/").pop());
    reads.push(year);
    return r.fulfill({ json: edition(year) });
  });
  await page.goto(home);
  const old = page.getByRole("button", { name: "Open Ballers Wrapped 2026" });
  await expect(old).toBeVisible();
  expect(reads).toEqual([]);
  // Release the next edition server-side without refreshing the Home ticket.
  now = cutoff;
  await old.tap();
  await expect(activeValue(readDialog(page))).toHaveText("34");
  expect(reads).toEqual([2026]);
  await page.keyboard.press("Escape");
  await expect(readDialog(page)).toHaveCount(0);
  await page.evaluate(() => dispatchEvent(new Event("online")));
  const current = page.getByRole("button", { name: "Open Ballers Wrapped 2027" });
  await expect(current).toBeVisible();
  await current.tap();
  await expect(activeValue(page.getByRole("dialog", { name: "Ballers Wrapped 2027" }))).toHaveText("42");
  expect(reads).toEqual([2026, 2027]);
});

test("Club Gold recolors the original Companion ball, fusion, zoomed globe and story balls", async ({ page }) => {
  test.slow();
  await setup(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // Verify the real image draws that bake the fusion and flight textures.
  await page.addInitScript(() => {
    window.__allStarsDraws = [];
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      if (image instanceof HTMLImageElement && image.src.includes("/ballers-all-stars/")) {
        window.__allStarsDraws.push({ src: image.src, filter: this.filter });
      }
      return draw.call(this, image, ...args);
    };
  });
  await page.route(route, intercepted => intercepted.fulfill({json:cinematicPayload}));
  await page.goto(home);
  const ordinary = page.locator(".gg-companion-ball image");
  await expect(ordinary).toHaveCSS("filter", /brightness\(1\.18\) saturate\(1\.14\)/);
  const original = await ordinary.getAttribute("href");
  const dock = page.getByRole("navigation", {name:"Ballers mobile navigation"});
  await dock.getByRole("button", {name:"You",exact:true}).tap();
  await page.getByRole("button", {name:"Settings",exact:true}).tap();
  await page.getByRole("dialog",{name:"Settings",exact:true}).getByRole("button",{name:"Club Gold",exact:true}).click();
  await page.goBack();
  await page.getByRole("button",{name:"Close You"}).tap();
  await expect(page.locator("html")).toHaveAttribute("data-ballers-entry-theme","gold");
  await expect(ordinary).toHaveCSS("filter", /hue-rotate\(135deg\)/);
  await expect(ordinary).toHaveAttribute("href", original);
  await expect(page.locator(".gg-companion-token")).toBeVisible();
  await page.getByRole("button",{name:"Open Ballers Wrapped "+WRAPPED_YEAR}).tap();
  const dialog = readDialog(page);
  await expect(dialog).toHaveAttribute("data-phase","intro");
  await expect.poll(() => page.evaluate(() => window.__allStarsDraws.filter(d => d.filter.includes("hue-rotate(135deg)")).map(d => d.src.split("/").pop())),{timeout:8000}).toEqual(expect.arrayContaining([
    "ball-carbon-fibre-small.webp","ball-carbon-fibre.webp",
  ]));
  await expect(dialog).toHaveAttribute("data-phase","opening",{timeout:12_000});
  // Read pixels, not merely the CSS or a data attribute: the physical globe
  // has its own independently textured canvas and must be truly gold.
  const canvas = dialog.locator(".bl-keepsake-canvas");
  const colors = () => canvas.evaluate(node => {
    const { data } = node.getContext("2d").getImageData(0,0,node.width,node.height);
    let gold=0,violet=0;
    for(let i=0;i<data.length;i+=16){
      const [r,g,b,a]=data.subarray(i,i+4);
      if(a<240) continue;
      if(r-g>15 && g-b>15) gold++;
      if(b-r>15 && r-g>15) violet++;
    }
    return gold>Math.max(violet*5,100) ? "gold" : violet>Math.max(gold*5,100) ? "violet" : "unknown";
  });
  await expect.poll(colors).toBe("gold");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(dialog).toHaveAttribute("data-phase","story",{timeout:7_000});
  const cinema=dialog.locator(".bl-wrapped-cinematic");
  await cinema.locator(".bl-cinema-chapters button").nth(1).tap();
  await page.keyboard.press("ArrowRight");
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  const marks=cinema.locator(".bl-cinema-balls img");
  await expect(marks).toHaveCount(5);
  for(const mark of await marks.all()) await expect(mark).toHaveCSS("filter",/hue-rotate\(135deg\)/);
  await page.evaluate(() => {document.documentElement.dataset.ballersEntryTheme="dark";});
  for(const mark of await marks.all()) await expect(mark).not.toHaveCSS("filter",/hue-rotate/);
  await page.evaluate(() => {document.documentElement.dataset.ballersEntryTheme="gold";});
  for(const mark of await marks.all()) await expect(mark).toHaveCSS("filter",/hue-rotate\(135deg\)/);
  await cinema.locator(".bl-cinema-chapters button").last().tap();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await expect.poll(colors).toBe("gold");
  await page.evaluate(() => {document.documentElement.dataset.ballersEntryTheme="dark";});
  await expect.poll(colors).toBe("violet");
  await page.evaluate(() => {document.documentElement.dataset.ballersEntryTheme="gold";});
  await expect.poll(colors).toBe("gold");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(ordinary).toHaveCSS("filter",/hue-rotate\(135deg\)/);
});

test("first viewing remains intact, finishing unlocks the direct ball and season-card export", async ({ page }) => {
  test.slow();
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const recap={...cinematicPayload,community:{...cinematicPayload.community,recordedAssists:123},
    personal:{...cinematicPayload.personal,matches:9,wins:6,draws:0,losses:3,assists:4,potm:1,cleanSheets:2,ggRating:7.36,
      archetype:{title:"The Game Breaker"},awards:[{title:"Golden Boot"}]}};
  await page.route(route, intercepted=>intercepted.fulfill({json:recap}));
  await page.goto(home);
  const opener=page.getByRole("button",{name:"Open Ballers Wrapped "+WRAPPED_YEAR});
  const dialog=readDialog(page);
  const cinema=dialog.locator(".bl-wrapped-cinematic");
  await opener.tap();
  await expect(dialog).toHaveAttribute("data-phase","opening");
  await page.keyboard.press("ArrowRight");
  await expect(cinema).toHaveAttribute("data-chapter-id","community");
  await expect(dialog.getByRole("button",{name:"Share card",exact:true})).toHaveCount(0);
  await page.keyboard.press("Escape");
  // An interrupted first view remains uncompleted, even after refresh.
  await page.reload();
  await opener.tap();
  await expect(dialog).toHaveAttribute("data-phase","opening");
  await page.keyboard.press("ArrowRight");
  await expect(cinema).toHaveAttribute("data-chapter-id","community");
  await cinema.locator(".bl-cinema-chapters button").last().click();
  await page.keyboard.press("ArrowRight");
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  const shareCTA=cinema.getByRole("button",{name:"Share card",exact:true});
  await expect(shareCTA).toHaveText("Share card");
  await expect(shareCTA).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
  await expect(shareCTA).toHaveCSS("background-image","none");
  await expect(shareCTA).toHaveCSS("box-shadow","none");
  expect((await shareCTA.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await shareCTA.click();
  await expect(dialog).toHaveAttribute("data-phase","share");
  await expect(dialog.locator(".bl-wrapped-share-art img")).toBeVisible();
  await expect(dialog.locator(".bl-wrapped-share-art img")).toHaveAttribute("alt",/Goals 7/);
  expect(await dialog.locator(".bl-wrapped-share-art img").evaluate(img=>[img.naturalWidth,img.naturalHeight])).toEqual([1080,1350]);
  const downloadPromise=page.waitForEvent("download");
  await dialog.getByRole("button",{name:"Save PNG"}).click();
  const downloaded=await downloadPromise;
  expect(downloaded.suggestedFilename()).toBe("ballers-wrapped-2026.png");
  // Exercise native share with the exported file, not a URL/share link.
  await page.evaluate(()=>{
    Object.defineProperty(navigator,"canShare",{configurable:true,value:()=>true});
    Object.defineProperty(navigator,"share",{configurable:true,value:async ({files})=>{
      window.sharedCard={name:files[0].name,type:files[0].type,size:files[0].size};
    }});
  });
  await dialog.getByRole("button",{name:"Share card",exact:false}).click();
  expect(await page.evaluate(()=>window.sharedCard)).toMatchObject({name:"ballers-wrapped-2026.png",type:"image/png"});
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveAttribute("data-phase","story");
  await expect(cinema).toHaveAttribute("data-chapter-id","identity");
  await expect(cinema).toHaveAttribute("data-beat-index","1");
  // Reopening from the very same ticket after completing the final beat.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await opener.tap();
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
  await expect(dialog.locator(".bl-keepsake-stage")).toHaveAttribute("data-zoom","1.000");
  await expect(dialog.locator(".bl-keepsake-face[data-active]")).toHaveAttribute("data-face-index","0");
  await page.keyboard.press("ArrowRight");
  await expect(dialog.locator(".bl-keepsake-face[data-active]")).toHaveAttribute("data-face-index","1");
  const ballBox=await dialog.locator(".bl-keepsake-stage").boundingBox();
  await page.touchscreen.tap(ballBox.x+ballBox.width/2,ballBox.y+ballBox.height/2);
  await expect(cinema).toHaveAttribute("data-chapter-id","community");
  await dialog.getByRole("button",{name:"Return to ball"}).click();
  await expect(dialog.locator(".bl-keepsake-stage")).toHaveAttribute("data-zoom","1.000");
  await dialog.getByRole("button",{name:/Replay full highlights/}).click();
  await expect(dialog).toHaveAttribute("data-phase","opening");
  await page.keyboard.press("ArrowRight");
  await expect(cinema).toHaveAttribute("data-chapter-id","community");
  await page.keyboard.press("Escape");
  await opener.tap();
  await expect(dialog).toHaveAttribute("data-phase","keepsake");
});
