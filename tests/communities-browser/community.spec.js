import { test, expect } from "@playwright/test";
import localTestConfig from "../../playwright.config.js";
import { isPhone, mainNavigation } from "../e2e/entry-helpers.js";

const localTestToken = localTestConfig.webServer[0].env.E2E_TEST_AUTH_SECRET;

const apiUrl = "http://127.0.0.1:5000/api";
const playerOne = "65a000000000000000000001";
const playerTwo = "65a000000000000000000002";
const identity = (role, player) => ({
  "X-E2E-Test-Token": localTestToken,
  "X-E2E-Test-Role": role,
  "X-E2E-Test-Player-Id": player,
});
const editor = identity("editor", playerOne);
const linked = identity("viewer", playerTwo);
const unlinked = identity("viewer", "unlinked");
const admin = identity("admin", "unlinked");

async function signIn(page, headers, extra = {}, hash = "") {
  await page.goto("/?" + new URLSearchParams({
    e2eRole: headers["X-E2E-Test-Role"],
    e2ePlayerId: headers["X-E2E-Test-Player-Id"],
    ...extra,
  }) + hash);
}

async function setupPlayer(page, expectedName, id) {
  const setup = page.getByRole("dialog", { name: "Set up your player profile" });
  await expect(setup.getByLabel("Player name")).toHaveValue(expectedName);
  await setup.getByLabel("Ballers ID").fill(id);
  await setup.getByRole("button", { name: "Continue to communities" }).click();
  await expect(setup).toHaveCount(0);
}

async function mobileHome(page) {
  await expect(page.locator(".bl-mobile-home").or(page.locator("[data-ballers-matchday-hero]"))
    .getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Close highlights" })).toHaveCount(0);
}

async function openAccountAction(page, action) {
  const account = page.getByRole("dialog", { name: isPhone(page) ? "You" : "Account", exact: true });
  const you = page.locator(".bl-phone-dock").getByRole("button", { name: "You", exact: true });
  const menu = page.getByRole("button", { name: "Account menu", exact: true });
  await you.or(menu).filter({ visible: true }).first().click();
  await account.getByRole("button", { name: action, exact: true }).click();
}

async function switchCommunity(page) {
  const switcher = page.getByRole("button", { name: /^Switch community, current community/ });
  if (await switcher.isVisible()) await switcher.click();
  else await openAccountAction(page, "Communities");
}

function rivalsBrand(page) {
  const hero = page.locator("[data-ballers-matchday-hero]").getByRole("heading", { name: "Rivals United", exact: true });
  const clubs = page.locator('[data-companion-workspace="clubs"]')
    .getByRole("button", { name: isPhone(page) ? "Open Rivals United navigation" : "Back to Rivals United home", exact: true });
  const switcher = page.getByRole("button", { name: "Switch community, current community Rivals United", exact: true });
  return hero.or(clubs).or(switcher).filter({ visible: true });
}

test("the entry and founding workspace preserve correct linked profiles", async ({ page, request }, info) => {
  test.slow();
  const mobile = info.project.name === "chromium-mobile";
  const dock = mainNavigation(page);
  await page.route(/\/ballers-mark-(?:dark|gold)\.svg$/, route => route.abort());
  await expect.poll(async () => (await request.get(apiUrl + "/matches")).status()).toBe(200);
  expect((await request.get(apiUrl + "/clubs/admin/overview")).status()).toBe(401);
  await page.goto("/?e2eRole=guest");
  await expect(page).toHaveTitle("Ballers · Football communities");
  const favicon = page.locator('#gg-favicon');
  await expect(favicon).toHaveAttribute("href", "/ballers-arcade-crest-dark.v1.svg");
  await expect(page.getByRole("dialog", { name: "Sign in to Ballers" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Your football. On the record." })).toBeVisible();
  await expect(dock).toHaveCount(0);
  expect(await page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  await page.getByRole("banner").getByRole("button", { name: "Open Ballers" }).click();
  await expect(page.getByRole("dialog", { name: "Sign in to Ballers" })).toBeVisible();

  await signIn(page, unlinked, { communities: "1" });
  await setupPlayer(page, "Playwright viewer", "friendly_viewer");
  await expect(page.getByRole("heading", { name: "Start with your community" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open GG Matchday" })).toHaveCount(0);
  expect((await request.get(apiUrl + "/matches", { headers: unlinked })).status()).toBe(403);

  await signIn(page, linked, { communities: "1" });
  const before = await (await request.get(apiUrl + "/communities/me", { headers: linked })).json();
  await setupPlayer(page, "E2E Player Two", "player_two");
  await signIn(page, linked);
  await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open GG Matchday" })).toBeFocused();
  const picker = page.getByRole("group", { name: "Your communities" });
  const cards = picker.getByRole("button");
  await expect(cards).toHaveCount(mobile ? 2 : 5);
  const navigation = page.getByRole("group", { name: "Community navigation" });
  await expect(navigation.getByRole("button")).toHaveCount(mobile ? 0 : 2);
  if (!mobile) await expect(navigation).toHaveText("");
  const stats = await (await request.get(apiUrl + "/stats/overview", { headers: linked })).json();
  const highlight = page.locator(".bl-picker-highlight");
  const crest = picker.getByRole("button", { name: "Open GG Matchday" });
  const mark = page.locator(".bl-picker-toolbar").getByRole("link", { name: "Ballers home" });
  const avatar = page.getByRole("button", { name: "Ballers account" });
  await expect(crest).toHaveCSS("outline-style", "none");
  await expect(crest).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const shield = crest.locator(".bl-card-face > .bl-card-surface");
  await expect(shield).toHaveCSS("clip-path", /^polygon/);
  const crestFit = await shield.evaluate(element => {
    const title = element.querySelector("strong");
    const original = title.textContent;
    try {
      title.textContent = "North London Sunday Football League";
      const crest = element.querySelector(".bl-plate-crest");
      return { height: crest.offsetHeight, gap: title.getBoundingClientRect().top - crest.getBoundingClientRect().bottom };
    } finally {
      title.textContent = original;
    }
  });
  expect(crestFit.height).toBeGreaterThan(16);
  expect(crestFit.gap).toBeGreaterThanOrEqual(0);
  if (!mobile) {
    const track = await picker.boundingBox();
    const feature = await highlight.boundingBox();
    expect(track.width / page.viewportSize().width).toBeLessThan(.86);
    expect(feature.width / page.viewportSize().width).toBeLessThan(.52);
  }
  const headerCrestUrl = () => page.locator(".bl-header .bl-wordmark")
    .evaluate(element => getComputedStyle(element, "::before").backgroundImage);
  if (!mobile) {
    await expect(mark).toHaveAttribute("href", "/");
    await expect(mark.locator("img")).toHaveAttribute("src", "/ballers-arcade-crest-dark.v1.svg");
    await expect.poll(() => mark.locator("img").evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await expect.poll(headerCrestUrl).toContain("/ballers-arcade-crest-dark.v1.svg");
  }
  await expect(mobile ? shield.locator(".bl-plate-totals b") : highlight.locator("dd"))
    .toHaveText([stats.matches, stats.goals, stats.players].map(value => new Intl.NumberFormat().format(value)));
  if (mobile) {
    await expect(highlight).toHaveCount(0);
    await expect(crest).toBeInViewport({ ratio: .9 });
    const box = await crest.boundingBox();
    expect(box.width / page.viewportSize().width).toBeGreaterThan(.55);
    const room = await page.locator("#ballers-community-arena").boundingBox();
    const center = (box.y + box.height / 2 - room.y) / room.height;
    expect(center).toBeGreaterThan(.43);
    expect(center).toBeLessThan(.53);
    const touch = await page.context().newCDPSession(page);
    const y = Math.round(box.y + box.height / 2);
    const x = Math.round(page.viewportSize().width * .80);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let step = 1; step <= 12; step++) {
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - step * 19, y }] });
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const join = picker.getByRole("button", { name: "Create or join a community", exact: true });
    await expect(join).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await join.press("ArrowLeft");
    await expect(crest).toBeFocused();
  } else await expect(shield.locator(".bl-plate-meta")).toContainText(String(stats.players));
  const themes = page.getByRole("group", { name: "Ballers theme" });
  if (mobile) await avatar.tap();
  await themes.getByRole("button", { name: "Gold" }).click();
  await expect(favicon).toHaveAttribute("href", "/ballers-arcade-crest-gold.v1.svg");
  if (mobile) await expect(themes.getByRole("button", { name: "Gold" })).toHaveAttribute("aria-pressed", "true");
  else {
    await expect(mark.locator("img")).toHaveAttribute("src", "/ballers-arcade-crest-gold.v1.svg");
    await expect.poll(() => mark.locator("img").evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await expect.poll(headerCrestUrl).toContain("/ballers-arcade-crest-gold.v1.svg");
    await expect(themes.getByRole("button", { name: "Gold" })).toHaveCSS("border-top-color", "rgb(228, 186, 120)");
    await expect(navigation).toBeInViewport({ ratio: 1 });
  }
  await page.screenshot({ path: info.outputPath("picker-gold.png") });
  if (!mobile) await expect(crest).toHaveCSS("cursor", /gold-ball\.svg/);
  await themes.getByRole("button", { name: "Dark" }).click();
  await expect(favicon).toHaveAttribute("href", "/ballers-arcade-crest-dark.v1.svg");
  if (mobile) await page.keyboard.press("Escape");
  if (!mobile) {
    await expect(crest).toHaveCSS("cursor", /dark-ball\.svg.*2 2, pointer/);
    const empty = picker.getByRole("button", { name: "Create or join a community, panel 2" });
    const mirror = empty.locator(".bl-card-reflection");
    const beforeHover = await mirror.boundingBox();
    await empty.hover();
    await expect(highlight.getByRole("heading", { name: "GG Matchday" })).toBeVisible();
    await expect.poll(async () => Math.abs((await mirror.boundingBox()).y - beforeHover.y)).toBeGreaterThan(2);
    await expect(crest).toHaveAttribute("aria-current", "true");
    await expect(empty).toHaveAttribute("data-preview", "true");
    await expect(empty.locator(".bl-card-sweep")).toHaveCSS("opacity", "0");
    await page.getByRole("heading", { name: "Choose your community" }).hover();
  }
  const downloadPanel = page.getByRole("heading", { name: "Get the Ballers app" });
  const download = page.getByRole("button", { name: "Download Ballers" });
  await crest.focus();
  await page.keyboard.press("ArrowDown");
  await expect(downloadPanel).toBeInViewport();
  await expect(themes).not.toBeInViewport();
  await expect(download).toBeDisabled();
  await expect(download).toHaveAccessibleDescription("Coming soon");
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(crest).toBeFocused();
  await expect(mobile ? avatar : themes).toBeInViewport();
  await page.getByRole("button", { name: "View Ballers app download" }).click();
  await expect(downloadPanel).toBeInViewport();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY)).toBeLessThan(3);
  await page.screenshot({ path: info.outputPath("picker-app-footer.png") });
  if (mobile) await page.getByRole("button", { name: "Back to community picker" }).tap();
  else {
    const box = await downloadPanel.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -1400);
  }
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  if (mobile) {
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(avatar).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "View Ballers app download" })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath("picker-320.png") });
    await page.setViewportSize(viewport);
  }
  const bounds = await Promise.all((await cards.all()).map(card => card.boundingBox()));
  if (!mobile) expect(bounds.every((box, index) => !index || box.x >= bounds[index - 1].x + bounds[index - 1].width)).toBe(true);
  const add = picker.getByRole("button", { name: mobile ? "Create or join a community" : "Create or join a community, panel 2", exact: true });
  if (mobile) {
    await crest.press("ArrowRight");
    await expect(add).toBeFocused();
    await add.tap();
  } else {
    const box = await add.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * .6, { steps: 8 });
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * .6);
  }
  const membership = page.getByRole("dialog", { name: "Create or join a community" });
  await expect(membership.getByLabel("Community name")).toBeVisible();
  await expect(membership.getByLabel("Invitation code")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
  await page.keyboard.press("Home");
  if (mobile) {
    await expect(crest).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(crest).toBeFocused();
    await page.keyboard.press("End");
    await expect(add).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(add).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(crest).toBeFocused();
  } else {
    await expect(page.getByRole("button", { name: "Previous community" })).toBeDisabled();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("button", { name: "Create or join a community, panel 1" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("button", { name: "Next community" })).toBeDisabled();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("button", { name: "Create or join a community, panel 5" })).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
  }
  const founding = page.getByRole("button", { name: "Open GG Matchday" });
  let releaseWorkspace;
  const workspaceAuth = new Promise(resolve => { releaseWorkspace = resolve; });
  await page.route("**/api/auth/me", async route => { await workspaceAuth; await route.continue(); });
  if (mobile) await founding.tap();
  else {
    const box = await founding.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * .7);
  }
  const entrance = page.locator(".bl-arrival");
  try {
    if (mobile) {
      await expect(entrance).toHaveAttribute("data-mobile-handoff", "");
      await expect(entrance.getByRole("status")).toHaveText("Opening GG Matchday…");
      await expect(entrance.getByRole("button", { name: "Back to communities" })).toBeVisible();
      await expect(entrance.locator(".bl-arrival-mosaic")).toHaveCount(0);
    } else {
      await expect(entrance).toHaveAttribute("data-phase", "approach");
      await expect(page.locator("[data-lifted] .bl-card-face")).toHaveCSS("visibility", "hidden");
      await expect(page.locator("[data-lifted] .bl-card-reflection")).toHaveCSS("animation-name", "bl-reflection-depart");
      await expect(entrance.locator(".bl-arrival-card")).toHaveCSS("animation-name", "bl-arrival-rise");
      await expect(entrance).toHaveAttribute("data-phase", "cover");
      await expect(entrance.locator(".bl-arrival-mosaic")).toHaveCSS("filter", /^url/);
      await expect(entrance).toHaveAttribute("data-phase", "waiting");
      await expect(entrance.locator(".bl-arrival-hero .bl-matchday-title")).toHaveText("GG Matchday");
    }
    await expect(entrance).toHaveAttribute("data-phase", "waiting");
    await expect(page.locator(".community-app-brand")).toHaveAttribute("inert", "");
  } finally { releaseWorkspace(); }
  await expect(entrance).toHaveCount(0);
  await page.unroute("**/api/auth/me");
  if (mobile) await mobileHome(page);
  await expect(page).toHaveTitle("GG Matchday · Match centre");
  await page.goBack();
  await expect(founding).toBeVisible();
  await page.goForward();
  await expect(dock).toHaveCount(0);
  await expect(entrance).toHaveCount(0);
  if (mobile) await expect(page.getByRole("button", { name: "Open GG Matchday navigation" })).toBeVisible();
  else await expect(page.getByRole("navigation", { name: "Matchday features" })).toBeVisible();
  await openAccountAction(page, "Messages");
  await expect(page.getByRole("dialog", { name: "Community chat" })).toBeVisible();
  await expect(page).toHaveTitle("GG Matchday · Messages");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: mobile ? "You" : "Account", exact: true })).toBeVisible();
  if (mobile) {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Account information", exact: true }).click();
  } else await page.getByRole("button", { name: "My account", exact: true }).click();
  const profile = page.getByRole("dialog", { name: mobile ? "Account information" : "Account profile settings", exact: true });
  await expect(profile.getByText("@player_two", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await profile.getByRole("button", { name: "Show email" }).click();
  await expect(profile.getByRole("button", { name: "Hide email" })).toBeVisible();
  await profile.getByRole("button", { name: "Edit profile" }).click();
  const editorView = mobile ? page.getByRole("dialog", { name: "Football profile", exact: true }) : profile;
  const id = before.profile._id;
  expect(id).toMatch(/^[\da-f-]{36}$/);
  await expect(editorView.getByLabel("Player name")).toHaveValue("E2E Player Two");
  await editorView.getByLabel("Player name").fill("Updated Player Two");
  await editorView.getByLabel("Ballers ID").fill("updated_player_two");
  if (!mobile) {
    await profile.getByRole("button", { name: "Appearance", exact: true }).click();
    await expect(profile.getByRole("button", { name: "Gold", exact: true })).toBeVisible();
    await profile.getByRole("button", { name: "Football profile", exact: true }).click();
    await expect(profile.getByLabel("Ballers ID")).toHaveValue("updated_player_two");
  }
  await editorView.getByRole("button", { name: "Save profile" }).click();
  await expect(editorView.getByText("Profile saved.")).toBeVisible();

  const player = await (await request.get(apiUrl + "/players", { headers: linked })).json();
  expect(player.find(entry => entry._id === playerTwo).name).toBe("Updated Player Two");
  const account = await (await request.get(apiUrl + "/communities/me", { headers: linked })).json();
  expect(account.profile).toMatchObject({ _id: id, username: "updated_player_two", displayName: "Updated Player Two" });
  const adminAccount = await (await request.get(apiUrl + "/communities/me", { headers: admin })).json();
  expect(adminAccount.foundingAccess).toBe(true);
  expect(adminAccount.profile._id).not.toBe(id);
});

test("private communities use shared football workflows and isolate access and data", async ({ browser, page, request }, info) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const mobile = info.project.name === "chromium-mobile";
  const name = "Rivals United";
  for (const [headers, username] of [[linked, "reserved_player_id"], [unlinked, "friendly_viewer"]]) {
    expect((await request.patch(apiUrl + "/communities/me", { headers, data: { username } })).status()).toBe(200);
  }
  await signIn(page, editor, { communities: "1" });
  const setup = page.getByRole("dialog", { name: "Set up your player profile" });
  await setup.getByLabel("Ballers ID").fill("reserved_player_id");
  await setup.getByRole("button", { name: "Continue to communities" }).click();
  await expect(setup.getByText("That Ballers ID is already taken. Choose another one.")).toBeVisible();
  await setupPlayer(page, "E2E Player One", "rivals_owner");
  const addCommunity = page.getByRole("group", { name: "Your communities" })
    .getByRole("button", { name: mobile ? "Create or join a community" : "Create or join a community, panel 2", exact: true });
  if (mobile) {
    await page.locator(".bl-community-plate[aria-current='true']").press("End");
    await expect(addCommunity).toHaveAttribute("aria-current", "true");
    await expect(addCommunity).toBeFocused();
    await addCommunity.press("Enter");
  } else await addCommunity.click();
  const communityName = page.getByLabel("Community name", { exact: true });
  await communityName.click();
  await expect(communityName).toBeFocused();
  await communityName.pressSequentially(name);
  await expect(communityName).toHaveValue(name);
  const creation = page.waitForResponse(response => response.url() === apiUrl + "/communities/" && response.request().method() === "POST");
  await page.getByRole("button", { name: "Create community", exact: true }).click();
  expect((await creation).status()).toBe(201);
  await expect(rivalsBrand(page)).toBeVisible();
  await expect(mainNavigation(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Companion", exact: true })).toBeVisible();
  await openAccountAction(page, "Community settings");
  await page.getByLabel("Recipient’s Ballers ID (optional)").fill("friendly_viewer");
  await page.getByRole("button", { name: "Generate invitation code" }).click();
  const codeField = page.getByLabel("Invitation code", { exact: true });
  await expect(codeField).toHaveValue(/^[a-f0-9]{64}\.[\w-]{43}$/);
  const code = await codeField.inputValue();
  const [communityId, token] = code.split(".");
  const path = apiUrl + "/communities/" + communityId;
  const workspace = apiUrl + "/workspaces/" + communityId;
  expect((await request.post(workspace + "/players", { headers: editor, data: { name: "Manual player" } })).status()).toBe(403);
  expect((await request.post(path + "/guests", { headers: editor, data: { name: "Manual guest" } })).status()).toBe(403);
  expect((await request.post(apiUrl + "/players", { headers: admin, data: { name: "Manual founding player" } })).status()).toBe(403);
  expect((await request.post(workspace + "/profile-requests/admin/link", {
    headers: editor, data: { userId: playerOne, playerId: playerTwo },
  })).status()).toBe(403);
  const beforeInvite = await (await request.get(path + "/players", { headers: editor })).json();
  expect(beforeInvite.items).toHaveLength(1);
  expect((await request.post(path + "/redeem", { headers: linked, data: { token } })).status()).toBe(404);
  expect((await request.get(workspace + "/matches", { headers: unlinked })).status()).toBe(404);
  expect((await request.get(workspace + "/stats/overview", { headers: unlinked })).status()).toBe(404);
  expect((await request.get(workspace + "/clubs", { headers: admin })).status()).toBe(404);

  const member = await browser.newPage({ viewport: page.viewportSize(), reducedMotion: "reduce" });
  expect(code).toBeTruthy();
  await signIn(member, unlinked, {}, "#invite=" + code);
  await expect(member.getByLabel("Invitation code")).toHaveValue(code);
  await member.getByRole("button", { name: "Join with code" }).click();
  if (mobile) await mobileHome(member);
  await expect(rivalsBrand(member)).toBeVisible();
  const invitedRoster = await (await request.get(workspace + "/players", { headers: editor })).json();
  expect(invitedRoster.filter(player => player.rosterMember)).toHaveLength(2);
  expect((await request.post(path + "/redeem", { headers: linked, data: { token }, maxRetries: 1 })).status()).toBe(404);
  expect((await request.get(path + "/join-requests", { headers: unlinked })).status()).toBe(404);

  const requestLink = await page.getByLabel("Request link").inputValue();
  const applicant = await browser.newPage({ viewport: page.viewportSize(), reducedMotion: "reduce" });
  await signIn(applicant, linked, { joinCommunity: new URL(requestLink).searchParams.get("joinCommunity") });
  await applicant.getByRole("button", { name: "Send join request", exact: true }).click();
  await expect(applicant.getByText("Request sent to Rivals United.")).toBeVisible();
  await applicant.getByRole("dialog", { name: "Create or join a community" }).getByRole("button", { name: "Close dialog" }).click();
  await page.bringToFront();
  const decision = page.getByRole("combobox", { name: "Decision", exact: true });
  await expect(decision).toBeVisible({ timeout: 26_000 });
  await decision.selectOption("approve");
  const approval = page.waitForResponse(response => response.url().includes("/join-requests/") && response.request().method() === "PATCH");
  await page.getByRole("button", { name: "Save decision" }).click();
  expect((await approval).status()).toBe(200);
  const approvedRoster = await (await request.get(workspace + "/players", { headers: editor })).json();
  expect(approvedRoster.filter(player => player.rosterMember)).toHaveLength(3);
  await applicant.bringToFront();
  const rivalsPlate = applicant.getByRole("button", { name: /^(Select|Open) Rivals United$/ });
  await expect(rivalsPlate).toBeVisible({ timeout: 26_000 });
  const picker = applicant.getByRole("group", { name: "Your communities" });
  const standings = picker.locator('[aria-current="true"]');
  const original = await standings.getAttribute("aria-label");
  await applicant.screenshot({ path: info.outputPath("community-picker.png") });
  await standings.focus();
  await applicant.keyboard.press("ArrowRight");
  await expect(standings).not.toHaveAttribute("aria-label", original);
  await applicant.keyboard.press("ArrowLeft");
  await expect(standings).toHaveAttribute("aria-label", original);
  if (await rivalsPlate.getAttribute("aria-current") === "true") await applicant.keyboard.press("ArrowRight");
  const goesRight = await rivalsPlate.evaluate(plate => Boolean(plate.parentElement
    .querySelector('[aria-current="true"]').compareDocumentPosition(plate) & Node.DOCUMENT_POSITION_FOLLOWING));
  const towardRivals = applicant.getByRole("button", { name: goesRight ? "Next community" : "Previous community" });
  if (mobile) await applicant.keyboard.press(goesRight ? "ArrowRight" : "ArrowLeft");
  else await towardRivals.click();
  await expect(rivalsPlate).toBeFocused();
  await applicant.keyboard.press(goesRight ? "ArrowLeft" : "ArrowRight");
  const selectedBeforeClick = await standings.getAttribute("aria-label");
  if (mobile) await rivalsPlate.tap();
  else {
    await rivalsPlate.hover();
    await expect(standings).toHaveAttribute("aria-label", selectedBeforeClick);
    await rivalsPlate.click();
  }
  await expect(rivalsPlate).toHaveAttribute("aria-current", "true");
  await expect(applicant.getByRole("heading", { name: "Choose your community" })).toBeVisible();
  await applicant.keyboard.press("Enter");
  await expect(rivalsBrand(applicant)).toBeVisible();
  await expect(applicant).toHaveURL(new RegExp("community=" + communityId));

  const [ownerAccount, memberAccount] = await Promise.all([editor, unlinked].map(async headers =>
    (await (await request.get(workspace + "/auth/me", { headers })).json()).user));
  expect(ownerAccount.role).toBe("admin");
  expect(memberAccount.role).toBe("viewer");
  expect(ownerAccount.playerProfile).not.toBe(playerOne);
  const date = new Date().toISOString().slice(0, 10);
  const matchData = { date, name: "Rivals friendly", teamA: { label: "Harbour", score: 1 },
    teamB: { label: "Lakeside", score: 0 },
    participants: [{ player: ownerAccount.playerProfile, team: "A", performanceCodes: ["finisher"] }, { player: memberAccount.playerProfile, team: "B", performanceCodes: [] }],
    events: [{ player: ownerAccount.playerProfile, type: "goal" }] };
  expect((await request.post(workspace + "/matches", { headers: unlinked, data: matchData })).status()).toBe(403);
  const match = await request.post(workspace + "/matches", { headers: editor, data: matchData });
  expect(match.status(), await match.text()).toBe(201);
  const matches = await (await request.get(workspace + "/matches", { headers: linked })).json();
  expect(matches).toHaveLength(1);
  expect(matches[0].participants[0].player.name).toBe(ownerAccount.name);

  const vote = await request.post(workspace + "/matches/" + matches[0]._id + "/votes", { headers: unlinked,
    data: { playerId: ownerAccount.playerProfile } });
  expect(vote.status(), await vote.text()).toBe(201);
  expect((await request.post(workspace + "/matches/" + matches[0]._id + "/finalize-vote", { headers: editor })).status()).toBe(200);
  expect((await request.get(workspace + "/stats/hall-of-fame", { headers: linked })).status()).toBe(200);
  expect((await request.post(workspace + "/chat", { headers: unlinked, data: { message: "Private Rivals discussion" } })).status()).toBe(201);
  const ownChat = await (await request.get(workspace + "/chat", { headers: editor })).json();
  const foundingChat = await (await request.get(apiUrl + "/chat", { headers: editor })).json();
  expect(ownChat.messages.some(message => message.text === "Private Rivals discussion")).toBe(true);
  expect(foundingChat.messages.some(message => message.text === "Private Rivals discussion")).toBe(false);
  const foundingMatches = await (await request.get(apiUrl + "/matches", { headers: editor })).json();
  expect(foundingMatches.some(entry => entry.name === "Rivals friendly")).toBe(false);
  expect((await request.get(workspace + "/SYSTEM/database-health", { headers: editor })).status()).toBe(404);

  await switchCommunity(applicant);
  const rivalPlayers = await (await request.get(workspace + "/stats/overview", { headers: linked })).json();
  if (!mobile) await expect(rivalsPlate.locator(".bl-card-face > .bl-card-surface .bl-plate-meta")).toContainText(String(rivalPlayers.players));
  if (await rivalsPlate.getAttribute("aria-current") !== "true") {
    await applicant.keyboard.press("ArrowRight");
  }
  if (!mobile) await expect(applicant.locator(".bl-picker-highlight").getByRole("heading", { name: name, exact: true })).toBeVisible();
  await expect(mobile ? rivalsPlate.locator(".bl-card-face > .bl-card-surface .bl-plate-totals b") : applicant.locator(".bl-picker-totals dd"))
    .toHaveText(["1", "1", String(rivalPlayers.players)]);

  const linkParams = { community: communityId, tab: "calendar", match: matches[0]._id };
  await signIn(applicant, linked, linkParams);
  const matchDetail = applicant.getByRole(mobile ? "article" : "dialog", { name: "Rivals friendly" });
  await expect(matchDetail).toBeVisible();
  await matchDetail.getByText("Share match", { exact: true }).click();
  await expect(matchDetail.getByLabel("Match link")).toHaveValue(new RegExp("community=" + communityId + ".*match=" + matches[0]._id));
  await matchDetail.getByRole("button", { name: mobile ? "← Back" : "Close dialog", exact: true }).click();
  await expect(matchDetail).toHaveCount(0);
  await expect(applicant).not.toHaveURL(/match=/);

  await page.bringToFront();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: mobile ? "Match archive" : "Open match archive", exact: true }).click();
  await expect(page.getByRole("heading", { name: mobile ? "Matches" : "Recent Matches", exact: true })).toBeVisible();
  if (mobile) {
    await page.getByRole("navigation", { name: "Ballers mobile navigation" }).getByRole("button", { name: "Clubs", exact: true }).click();
  } else await openAccountAction(page, "Clubs");
  await expect(page.getByRole("heading", { name: "Clubs", exact: true, level: 1 })).toBeVisible();
  await expect(rivalsBrand(page)).toBeVisible();
  expect(await (await request.get(workspace + "/clubs", { headers: linked })).json()).toEqual([]);
  await member.close();
  await applicant.close();
});

test("accounts that already share a GG roster link can still enter without taking over the roster name", async ({ request }) => {
  const secondAccount = identity("viewer", playerOne);
  const legacyProfiles = await (await request.get(apiUrl + "/players")).json();
  const originalName = legacyProfiles.find(player => player._id === playerOne).name;
  const readIdentity = async headers => (await request.get(apiUrl + "/communities/me", { headers })).json();
  // Make both legacy links visible before either account updates its name.
  await request.get(apiUrl + "/auth/me", { headers: editor });
  await request.get(apiUrl + "/auth/me", { headers: secondAccount });
  const [first, second] = await Promise.all([readIdentity(editor), readIdentity(secondAccount)]);
  expect(first.foundingAccess && second.foundingAccess).toBe(true);
  expect(first.linkNeedsReview && second.linkNeedsReview).toBe(true);
  expect(first.profile._id).not.toBe(second.profile._id);
  const update = await request.patch(apiUrl + "/communities/me", {
    headers: secondAccount, data: { displayName: "Account display name" },
  });
  expect(update.status()).toBe(200);
  expect(await update.json()).toMatchObject({ displayName: "Account display name" });
  const currentProfiles = await (await request.get(apiUrl + "/players", { headers: secondAccount })).json();
  expect(currentProfiles.find(player => player._id === playerOne).name).toBe(originalName);
});

test("community pages use desktop Companion rails and keep them hidden on phones", async ({ page, request }, info) => {
  test.slow();
  const profile = await request.patch(apiUrl + "/communities/me", {
    headers: editor, data: { username: "rails_editor" },
  });
  expect(profile.ok()).toBeTruthy();
  const desktop = info.project.name === "chromium-desktop";
  const rails = page.locator(".gg-companion-rail");

  async function checkRails(companionName) {
    const companion = page.getByRole("button", { name: companionName, exact: true });
    await expect(companion).toBeVisible({ timeout: 25_000 });
    await expect(rails).toHaveCount(desktop ? 2 : 0);
    for (const rail of await rails.all()) {
      if (desktop) await expect(rail).toBeVisible();
      else await expect(rail).toBeHidden();
    }
    if (!desktop) return;
    await expect(page.locator(".bl-launch, .bl-arrival")).toHaveCount(0);
    await companion.press("ArrowDown");
    await expect(page.getByRole("group", { name: "Companion actions" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(companion).toBeVisible();
  }
  await signIn(page, editor, { tab: "home" });
  await mobileHome(page);
  await checkRails("GG Companion");
  await switchCommunity(page);
  const join = page.getByRole("button", { name: "Create or join a community", exact: true });
  if (desktop) await join.click();
  else {
    await page.locator(".bl-community-plate[aria-current='true']").press("End");
    await expect(join).toBeFocused();
    await join.press("Enter");
  }
  await page.getByLabel("Community name", { exact: true }).fill("Rail Test United");
  await page.getByRole("button", { name: "Create community", exact: true }).click();
  if (!desktop) await mobileHome(page);
  await checkRails("Companion");
});
