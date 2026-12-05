import { test, expect } from "@playwright/test";
import localTestConfig from "../../playwright.config.js";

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
  await setup.getByLabel("Player ID").fill(id);
  await setup.getByRole("button", { name: "Continue to communities" }).click();
  await expect(setup).toHaveCount(0);
}

async function mobileHome(page) {
  await expect(page.getByRole("button", { name: /^Matchday Recap/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Close highlights" })).toHaveCount(0);
}

async function switchCommunity(page, mobile) {
  if (mobile) await page.getByRole("button", { name: "Account shortcuts", exact: true }).click();
  await page.getByRole("button", { name: mobile ? "Switch community" : "Communities", exact: true }).click();
}


test("the entry and founding workspace preserve correct linked profiles", async ({ page, request }, info) => {
  const mobile = info.project.name === "chromium-mobile";
  const rankings = mobile ? "Rankings" : "Leaderboard";
  const homeHeading = mobile ? "GG Matchday" : "Welcome to GG Matchday";
  await expect.poll(async () => (await request.get(apiUrl + "/matches")).status()).toBe(200);
  expect((await request.get(apiUrl + "/clubs/admin/overview")).status()).toBe(401);
  await page.goto("/?e2eRole=guest");
  await expect(page).toHaveTitle("Ballers · Football communities");
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/ballers-mark.png");
  await expect(page.getByRole("dialog", { name: "Sign in to Ballers" })).toBeVisible();
  await expect(page.locator(".ballers-entry-backdrop")).toBeVisible();
  await page.getByRole("button", { name: "Explore GG Matchday as a guest" }).click();
  if (mobile) await mobileHome(page);
  await expect(page.getByRole("heading", { name: homeHeading, exact: true })).toBeVisible();
  const workspaceTitle = page.getByRole("heading", { name: "Ballers", level: 1, exact: true });
  await expect(workspaceTitle).toBeVisible();
  await expect.poll(() => workspaceTitle.locator("img").evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText("Public read-only access")).toBeVisible();
  if (mobile) {
    const dock = page.getByRole("navigation", { name: "Matchday tabs" });
    await expect(dock.getByRole("button")).toHaveText(["Home", "Matches", "Squad", "Clubs"]);
    await dock.getByRole("button", { name: "Matches", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Matches", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "+ Record", exact: true })).toHaveCount(0);
    await dock.getByRole("button", { name: "Home", exact: true }).click();
  }
  if (!mobile) {
    const header = page.locator(".topbar");
    const dock = page.getByRole("navigation", { name: "Matchday tabs" });
    await expect(header.getByRole("button", { name: "Clubs", exact: true })).toBeVisible();
    await expect(dock.locator("button small")).toHaveText(["Home", "Record", "Leaderboard", "Calendar", "Players"]);
    await expect(page.locator(".ballers-atmosphere, .ballers-highlights-dialog")).toHaveCount(0);
    expect(await page.evaluate(() => document.fullscreenElement === null)).toBe(true);
    await header.getByRole("button", { name: "Gold", exact: true }).click();
    await expect(page.locator("html")).toHaveCSS("--signature-base", "#0e0b09");
    await header.getByRole("button", { name: "Dark", exact: true }).click();
    await expect(page.locator("html")).toHaveCSS("--signature-base", "#0b111b");
  }
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Sign in to Ballers" })).toBeVisible();

  await signIn(page, unlinked);
  await setupPlayer(page, "Playwright viewer", "friendly_viewer");
  await expect(page.getByRole("heading", { name: "Start with your community" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open GG Matchday" })).toHaveCount(0);
  expect((await request.get(apiUrl + "/matches", { headers: unlinked })).status()).toBe(403);

  await signIn(page, linked);
  const before = await (await request.get(apiUrl + "/communities/me", { headers: linked })).json();
  await setupPlayer(page, "E2E Player Two", "player_two");
  if (mobile) await mobileHome(page);
  else await page.getByRole("button", { name: "Open GG Matchday" }).click();
  await expect(page.getByRole("heading", { name: homeHeading, exact: true })).toBeVisible();
  await expect(page).toHaveTitle("Ballers · Football communities");
  const rankingsDock = page.getByRole("navigation", { name: "Matchday tabs" });
  await rankingsDock.locator(mobile ? 'button[data-primary-tab="players"]' : 'button[data-primary-tab="leaderboard"]').click();
  if (mobile) await page.getByRole("group", { name: "Squad views" }).getByRole("button", { name: rankings, exact: true }).click();
  await expect(page).toHaveTitle(`Ballers · ${rankings} | Football communities`);
  if (mobile) await page.getByRole("navigation", { name: "Matchday tabs" }).getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Community chat" })).toBeVisible();
  await expect(page).toHaveTitle("Ballers · Messages | Football communities");
  await page.keyboard.press("Escape");
  await expect(page).toHaveTitle(mobile ? "Ballers · Football communities" : `Ballers · ${rankings} | Football communities`);
  await page.getByRole("button", { name: "Account profile settings" }).click();
  const profile = page.getByRole("dialog", { name: "Account profile settings" });
  await expect(page).toHaveTitle("Ballers · Account settings | Football communities");
  await expect(profile.getByText("@player_two").first()).toBeVisible();
  await profile.getByRole("button", { name: "Show email" }).click();
  await expect(profile.getByRole("button", { name: "Hide email" })).toBeVisible();
  await profile.getByRole("button", { name: "Edit profile" }).click();
  const id = before.profile._id;
  expect(id).toMatch(/^[\da-f-]{36}$/);
  await expect(profile.getByLabel("Player name")).toHaveValue("E2E Player Two");
  await profile.getByLabel("Player name").fill("Updated Player Two");
  await profile.getByLabel("Player ID").fill("updated_player_two");
  await profile.getByRole("button", { name: "Appearance", exact: true }).click();
  await expect(profile.getByRole("group", { name: "Account appearance" })).toBeVisible();
  await expect(profile.getByRole("button", { name: mobile ? "Light" : "Gold", exact: true })).toBeVisible();
  await profile.getByRole("button", { name: "Football profile", exact: true }).click();
  await expect(profile.getByLabel("Player ID")).toHaveValue("updated_player_two");
  await profile.getByRole("button", { name: "Save profile" }).click();
  await expect(profile.getByText("Profile saved.")).toBeVisible();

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
  const mobile = info.project.name === "chromium-mobile";
  const name = "Rivals United";
  for (const [headers, username] of [[linked, "reserved_player_id"], [unlinked, "friendly_viewer"]]) {
    expect((await request.patch(apiUrl + "/communities/me", { headers, data: { username } })).status()).toBe(200);
  }
  await signIn(page, editor);
  const setup = page.getByRole("dialog", { name: "Set up your player profile" });
  await setup.getByLabel("Player ID").fill("reserved_player_id");
  await setup.getByRole("button", { name: "Continue to communities" }).click();
  await expect(setup.getByText("That Player ID is already taken. Choose another one.")).toBeVisible();
  await setupPlayer(page, "E2E Player One", "rivals_owner");
  if (mobile) {
    await mobileHome(page);
    await switchCommunity(page, true);
  }
  const communityName = page.getByLabel("Community name", { exact: true });
  await communityName.click();
  await expect(communityName).toBeFocused();
  await communityName.pressSequentially(name);
  await expect(communityName).toHaveValue(name);
  const creation = page.waitForResponse(response => response.url() === apiUrl + "/communities/" && response.request().method() === "POST");
  await page.getByRole("button", { name: "Create community", exact: true }).click();
  expect((await creation).status()).toBe(201);
  if (mobile) await mobileHome(page);
  if (mobile) await expect(page.locator(".topbar")).toContainText("RIVALS UNITED");
  else {
    await expect(page.getByRole("heading", { name: "Welcome to Rivals United" })).toBeVisible();
    expect(await page.locator(".home-hero").evaluate(node => getComputedStyle(node, "::after").content)).toContain("RU");
  }
  const tabs = page.getByRole("navigation", { name: "Matchday tabs" });
  await expect(tabs).toBeVisible();
  await expect(page.getByRole("button", { name: "Companion", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Community settings" }).click();
  await page.getByRole("button", { name: "Generate invitation code" }).click();
  const codeField = page.getByLabel("Invitation code", { exact: true });
  await expect(codeField).toHaveValue(/^[a-f0-9]{64}\.[\w-]{43}$/);
  const code = await codeField.inputValue();
  const [communityId, token] = code.split(".");
  const path = apiUrl + "/communities/" + communityId;
  const workspace = apiUrl + "/workspaces/" + communityId;
  expect((await request.get(workspace + "/matches", { headers: unlinked })).status()).toBe(404);
  expect((await request.get(workspace + "/clubs", { headers: admin })).status()).toBe(404);

  const member = await browser.newPage({ viewport: page.viewportSize() });
  expect(code).toBeTruthy();
  await signIn(member, unlinked, {}, "#invite=" + code);
  await expect(member.getByLabel("Invitation code")).toHaveValue(code);
  await member.getByRole("button", { name: "Join with code" }).click();
  if (mobile) await mobileHome(member);
  if (mobile) await expect(member.locator(".topbar")).toContainText("RIVALS UNITED");
  else await expect(member.getByRole("heading", { name: "Welcome to Rivals United" })).toBeVisible();
  expect((await request.post(path + "/redeem", { headers: linked, data: { token }, maxRetries: 1 })).status()).toBe(404);
  expect((await request.get(path + "/join-requests", { headers: unlinked })).status()).toBe(404);

  const requestLink = await page.getByLabel("Request link").inputValue();
  const applicant = await browser.newPage({ viewport: page.viewportSize() });
  await signIn(applicant, linked, { joinCommunity: new URL(requestLink).searchParams.get("joinCommunity") });
  await applicant.getByRole("button", { name: "Send join request", exact: true }).click();
  await expect(applicant.getByText("Request sent to Rivals United.")).toBeVisible();
  await page.bringToFront();
  const decision = page.getByRole("combobox", { name: "Decision", exact: true });
  await expect(decision).toBeVisible({ timeout: 26_000 });
  await decision.selectOption("approve");
  await page.getByRole("button", { name: "Save decision" }).click();
  await applicant.bringToFront();
  await expect(applicant.getByRole("button", { name: "Open Rivals United" })).toBeVisible({ timeout: 26_000 });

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

  const linkParams = { community: communityId, tab: "calendar", match: matches[0]._id };
  await signIn(applicant, linked, linkParams);
  const matchDetail = applicant.getByRole("dialog", { name: "Rivals friendly" });
  await expect(matchDetail).toBeVisible();
  await matchDetail.getByText("Share match", { exact: true }).click();
  await expect(matchDetail.getByLabel("Match link")).toHaveValue(new RegExp("community=" + communityId + ".*match=" + matches[0]._id));
  await matchDetail.getByRole("button", { name: "Close dialog" }).click();
  await expect(matchDetail).toHaveCount(0);
  await expect(applicant).not.toHaveURL(/match=/);

  await page.bringToFront();
  await page.getByRole("button", { name: "Close dialog" }).click();
  const matchesTab = test.info().project.name === "chromium-mobile" ? "Matches" : "Calendar";
  await tabs.getByRole("button", { name: matchesTab }).click();
  await expect(page.getByRole("heading", { name: matchesTab, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Club Hub" })).toBeVisible();
  await expect(page.getByText("RIVALS UNITED", { exact: true })).toBeVisible();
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
  const tabs = page.getByRole("navigation", { name: "Matchday tabs" });

  async function checkRails(companionName, gapSide) {
    const companion = page.getByRole("button", { name: companionName, exact: true });
    await expect(companion).toBeVisible({ timeout: 25_000 });
    await expect(rails).toHaveCount(2);
    for (const rail of await rails.all()) {
      if (desktop) await expect(rail).toBeVisible();
      else await expect(rail).toBeHidden();
    }
    if (!desktop) return;

    await companion.click();
    await expect(companion).toHaveAttribute("data-pose", "stand");
    await tabs.getByRole("button", { name: "Calendar" }).click();
    await expect(companion).toHaveAttribute("data-travel", "walk");
    await expect(companion).not.toHaveAttribute("data-travel", "walk");
    const dock = await tabs.boundingBox();
    const actor = await companion.boundingBox();
    const wall = await rails.first().boundingBox();
    const panel = await page.locator('[data-companion-surface="calendar-panel"]').boundingBox();
    await companion.evaluate(token => {
      const observer = new MutationObserver(records => {
        if (token.dataset.pose !== "slide" && !records.some(record => record.oldValue === "slide")) return;
        token.dataset.sawRailSlide = "true";
        observer.disconnect();
      });
      observer.observe(token, { attributes: true, attributeFilter: ["data-pose"], attributeOldValue: true });
    });
    await page.mouse.move(actor.x + actor.width / 2, actor.y + actor.height / 2);
    await page.mouse.down();
    await page.mouse.move(dock.x / 2, panel.y - 30, { steps: 12 });
    await page.mouse.move(wall.x + wall.width + 5, panel.y - 30, { steps: 8 });
    await page.mouse.up();
    await expect(companion).toHaveAttribute("data-saw-rail-slide", "true");
    await expect(companion).toHaveAttribute("data-skill", "volley");
    await expect(page.locator(".gg-companion-ball")).toBeVisible();
    await expect(companion).toHaveAttribute("data-pose", "stand");
    await expect.poll(async () => {
      const landed = await companion.boundingBox();
      return landed.x > dock.x && Math.abs(landed.y + landed.height - dock.y) < 3;
    }).toBe(true);

    const afterRail = await companion.boundingBox();
    const middle = await tabs.getByRole("button", { name: "Leaderboard" }).boundingBox();
    const viewport = page.viewportSize();
    await page.mouse.move(afterRail.x + afterRail.width / 2, afterRail.y + afterRail.height / 2);
    await page.mouse.down();
    await page.mouse.move(middle.x + middle.width / 2, Math.min(viewport.height - 3, dock.y + dock.height + 4), { steps: 12 });
    await page.waitForTimeout(125);
    await page.mouse.up();
    await expect(companion).toHaveAttribute("data-skill", "volley");
    await expect(page.locator(".gg-companion-ball")).toBeVisible();
    await expect(companion).toHaveAttribute("data-pose", "stand");
    await expect.poll(async () => {
      const landed = await companion.boundingBox();
      const center = landed.x + landed.width / 2;
      return center >= middle.x && center <= middle.x + middle.width && Math.abs(landed.y + landed.height - dock.y) < 3;
    }).toBe(true);

    const rail = await page.locator(".gg-companion-rail--" + gapSide).boundingBox();
    const dockEdge = gapSide === "left" ? dock.x : dock.x + dock.width;
    const gapX = (rail.x + dockEdge) / 2;
    const settled = await companion.boundingBox();
    await page.mouse.move(settled.x + settled.width / 2, settled.y + settled.height / 2);
    await page.mouse.down();
    await page.mouse.move(gapX, dock.y - 92, { steps: 12 });
    // Hold the final point long enough that this gesture is a drop rather than a throw.
    await page.waitForTimeout(125);
    await page.mouse.up();
    await expect(companion).toHaveAttribute("data-skill", "volley");
    await expect(page.locator(".gg-companion-ball")).toBeVisible();
    await expect(companion).toHaveAttribute("data-pose", "stand");
    await expect.poll(async () => {
      const landed = await companion.boundingBox();
      const center = landed.x + landed.width / 2;
      const distance = Math.abs(center - dockEdge);
      return distance < dock.width / 4 && Math.abs(landed.y + landed.height - dock.y) < 3;
    }).toBe(true);
  }

  await signIn(page, editor);
  const directory = page.getByRole("button", { name: "Open GG Matchday", exact: true });
  if (await directory.or(page.getByRole("button", { name: /^Matchday Recap/ })).first().waitFor().then(() => directory.isVisible())) await directory.click();
  if (!desktop) await mobileHome(page);
  await checkRails("GG Companion", "left");
  await switchCommunity(page, !desktop);
  await page.getByLabel("Community name", { exact: true }).fill("Rail Test United");
  await page.getByRole("button", { name: "Create community", exact: true }).click();
  if (!desktop) await mobileHome(page);
  await checkRails("Companion", "right");
});
