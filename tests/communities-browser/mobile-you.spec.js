import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const playerId = "65a000000000000000000002";
const savedName = "Sam Patel";
const longName = "Alexander Christopher de los Santos Fernandes";
const url = (params = {}) => "/?" + new URLSearchParams({
  community: foundingCommunityId, tab: "home", e2eRole: "viewer", e2ePlayerId: playerId, ...params,
});
const you = page => page.getByRole("dialog", { name: "You", exact: true });
const settings = page => page.getByRole("dialog", { name: "Settings", exact: true });
const youTab = page => page.getByRole("navigation", { name: "Ballers mobile navigation" }).getByRole("button", { name: "You", exact: true });
const close = dialog => dialog.getByRole("button", { name: "Close You", exact: true });

async function phone(page, width, theme, profile = {}) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.addInitScript(palette => {
    if (!sessionStorage.getItem("you-appearance-seeded")) {
      localStorage.setItem("gg-ballers-theme", palette);
      localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: palette === "gold", companion: true, gaffer: true }));
      sessionStorage.setItem("you-appearance-seeded", "true");
    }
  }, theme);
  await page.route(url => url.pathname.endsWith("/communities/me"), async route => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const info = await response.json();
    await route.fulfill({ response, json: {
      ...info, profile: { ...info.profile, displayName: width === 320 ? longName : savedName, username: "sam_pat" },
      linkNeedsReview: Boolean(profile.review),
    } });
  });
  if (profile.unlinked || profile.pending) {
    await page.route(url => url.pathname.endsWith("/auth/me"), async route => {
      const response = await route.fetch();
      const account = await response.json();
      await route.fulfill({ response, json: {
        ...account, user: { ...account.user, playerProfile: profile.unlinked ? null : account.user.playerProfile,
          accessRequest: profile.pending ? "pending" : account.user.accessRequest },
      } });
    });
  }
  const reads = [];
  await page.route("**/stats/player/" + playerId, route => {
    reads.push(route.request().url());
    return route.fulfill({ json: {
      seasons: [{ year: 2026, ggRating: width === 320 ? null : 8.61, matches: 12, goals: width === 320 ? 0 : 6,
        assists: width === 320 ? null : 3 }],
      matches: [],
    } });
  });
  return reads;
}

test.skip(({ isMobile }) => !isMobile, "The signed-in You polish is mobile only.");

for (const width of [320, 390]) {
  for (const palette of ["dark", "gold"]) {
    test(`You and Settings at ${width}px in ${palette}`, async ({ page }, info) => {
      await phone(page, width, palette);
      await page.goto(url());
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.ballersEntryTheme)).toBe(palette);
      const tab = youTab(page);
      await tab.click();
      await expect(page).toHaveURL(/panel=account/);
      const sheet = you(page);
      await expect(sheet.getByRole("heading", { name: "You", level: 1, exact: true })).toHaveCSS("font-family", /Ballers Display/);
      expect((await sheet.boundingBox()).height).toBe(await page.evaluate(() => innerHeight));
      await expect(sheet.locator(".bl-you-identity")).toContainText(width === 320 ? longName : savedName);
      await expect(sheet.locator(".bl-you-identity")).toContainText("GG Matchday");
      await expect(sheet.locator(".bl-you-ballers-id")).toHaveText("@sam_pat");
      const snapshot = sheet.getByRole("region", { name: "2026 season" });
      await expect(snapshot.getByText("Appearances", { exact: true })).toBeVisible();
      await expect(snapshot.getByText(width === 320 ? "—" : "8.61", { exact: true })).toHaveCount(width === 320 ? 2 : 1);
      await expect(snapshot.getByText(width === 320 ? "0" : "6", { exact: true })).toBeVisible();
      await expect(sheet.getByRole("button", { name: "Sign out" })).toHaveCount(0);
      await expect.poll(() => sheet.evaluate(node => node.scrollWidth)).toBeLessThanOrEqual(width);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      if (width === 390) await page.screenshot({ path: info.outputPath("you-" + palette + ".png"), scale: "css", animations: "disabled" });

      const gear = sheet.getByRole("button", { name: "Settings", exact: true });
      await gear.click();
      await expect(page).toHaveURL(/panel=settings/);
      const preferences = settings(page);
      await expect(preferences.getByRole("combobox", { name: "Theme", exact: true })).toHaveValue("dark");
      await expect(preferences.getByRole("button", { name: "Club Gold", exact: true })).toHaveCount(1);
      await expect(preferences.getByRole("heading", { name: "Help", exact: true })).toBeVisible();
      await expect.poll(() => preferences.evaluate(node => node.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 390) await page.screenshot({ path: info.outputPath("settings-" + palette + ".png"), scale: "css", animations: "disabled" });
      const bottom = preferences.getByRole("button", { name: "Sign out", exact: true });
      await bottom.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
      await expect(bottom).toBeInViewport({ ratio: 1 });
      expect(await bottom.evaluate(node => {
        const bounds = node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height - 2));
      })).toBe(true);

      const accountInfo = preferences.getByRole("button", { name: "Account information", exact: true });
      await accountInfo.click();
      const details = page.getByRole("dialog", { name: "Account information" });
      await expect(details.getByRole("button", { name: "Show email", exact: true })).toBeVisible();
      await details.getByRole("button", { name: "Back to settings", exact: true }).click();
      await expect(accountInfo).toBeFocused();

      await preferences.getByRole("button", { name: "Back to You", exact: true }).click();
      await expect(gear).toBeFocused();
      await expect(page).toHaveURL(/panel=account/);
      const player = sheet.getByRole("button", { name: "View my player profile", exact: true });
      await player.focus();
      await player.press("Enter");
      await expect(page).toHaveURL(new RegExp("player=" + playerId));
      await page.getByRole("button", { name: "← Back to You", exact: true }).click();
      await expect(player).toBeFocused();
      await close(sheet).click();
      await expect(tab).toBeFocused();
      await expect(page).toHaveURL(url => !url.searchParams.has("panel"));

      await page.getByRole("navigation", { name: "Ballers mobile navigation" }).getByRole("button", { name: "Rankings" }).click();
      await expect(page.getByRole("button", { name: "Account menu" })).toHaveCount(0);
      await tab.click();
      await expect(sheet.getByRole("heading", { name: "You", level: 1, exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(tab).toBeFocused();
      await expect(page).toHaveURL(/tab=rankings/);
    });
  }
}

test("Light, System and appearance controls use the saved preferences", async ({ page }) => {
  await phone(page, 390, "dark");
  await page.goto(url({ panel: "settings" }));
  const dialog = settings(page);
  const theme = dialog.getByRole("combobox", { name: "Theme", exact: true });
  const gold = dialog.getByRole("button", { name: "Club Gold", exact: true });
  const illustration = dialog.getByRole("switch", { name: "Show Home illustration" });
  const companion = dialog.getByRole("switch", { name: "Show GG Companion when signed in" });
  await dialog.getByRole("switch", { name: "Dock Pip" }).check();
  await illustration.uncheck();
  await companion.uncheck();
  await expect(dialog.getByRole("switch", { name: "Dock Pip" })).toHaveCount(0);
  await theme.selectOption("light");
  await gold.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "golden");
  await expect(dialog).toHaveCSS("background-color", "rgb(12, 12, 11)");
  await page.reload();
  await expect(theme).toHaveValue("light");
  await expect(gold).toHaveAttribute("aria-pressed", "true");
  await expect(illustration).not.toBeChecked();
  await expect(companion).not.toBeChecked();
  await companion.check();
  await expect(dialog.getByRole("switch", { name: "Dock Pip" })).toBeChecked();
  await theme.selectOption("system");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "golden");
  await page.reload();
  await expect(theme).toHaveValue("system");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "golden");
  await dialog.getByRole("button", { name: "Back to You", exact: true }).click();
  await expect(you(page)).toBeVisible();
});

for (const [label, options] of [["unlinked", { unlinked: true, pending: true }], ["awaiting link review", { review: true }]]) {
  test(`You shows an honest state when the player is ${label}`, async ({ page }) => {
    const reads = await phone(page, 320, "gold", options);
    await page.goto(url({ panel: "account" }));
    await expect(you(page).getByText(options.review ? "Player link awaiting administrator review." :
      "No player profile is linked to your account in this community.", { exact: true })).toBeVisible();
    await expect(you(page).getByRole("button", { name: "View my player profile" })).toHaveCount(0);
    if (options.pending) {
      await expect(you(page).getByText("Editor request pending", { exact: true })).toBeVisible();
      await expect(you(page).getByRole("button", { name: "Request editor access" })).toHaveCount(0);
    }
    expect(reads).toEqual([]);
  });
}

test("season summaries switch locally without leaving You or fetching extra data", async ({ page }) => {
  await phone(page, 320, "dark");
  let reads = 0;
  await page.route("**/stats/player/" + playerId, route => {
    reads++;
    return route.fulfill({ json: { seasons: [
      { year: 2026, ggRating: 8.61, matches: 12, goals: 6, assists: 3 },
      { year: 2025, ggRating: 7.19, matches: 10, goals: 2, assists: 4 },
    ] } });
  });
  await page.goto(url({ panel: "account" }));
  const sheet = you(page);
  await sheet.getByRole("button", { name: "Next season summary" }).click();
  await expect(sheet.getByRole("region", { name: "2025 season" })).toBeVisible();
  await expect(sheet.getByText("7.19", { exact: true })).toBeInViewport();
  await sheet.getByRole("button", { name: "Previous season summary" }).click();
  await expect(sheet.getByRole("region", { name: "2026 season" })).toBeVisible();
  expect(reads).toBe(1);
});

test("direct You has no tile flight, and Close You falls back to Home", async ({ page }) => {
  await phone(page, 390, "dark");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url({ tab: "rankings", panel: "account" }));
  await expect(you(page)).toBeVisible();
  await expect(page.locator(".bl-pass-light")).toHaveCount(0);
  await close(you(page)).click();
  await expect(page.getByRole("navigation", { name: "Ballers mobile navigation" })
    .getByRole("button", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await youTab(page).tap();
  const light = await page.locator(".bl-pass-light").elementHandle();
  await youTab(page).tap();
  expect(await light.evaluate(node => node.isConnected)).toBe(true);
  await page.locator("#bl-you-messages").tap();
  await expect(page).toHaveURL(/panel=messages/);
  await page.goBack();
  await expect(you(page)).toBeVisible();
  await expect(page.locator(".bl-pass-light")).toHaveCount(0);
  await close(you(page)).tap();
  await expect(you(page)).toHaveCount(0);
});

for (const role of ["viewer", "editor", "admin"]) {
  test(`the ordinary Pass preserves ${role} access without premium entitlements`, async ({ page }) => {
    await phone(page, 390, "dark");
    await page.goto(url({ e2eRole: role }));
    await youTab(page).click();
    const sheet = you(page);
    await expect(sheet.locator(".bl-pass-link-state[data-linked]")).toHaveText("Linked to GG Matchday");
    await expect(sheet.locator(".bl-you-row-copy", { hasText: "Communities" })).toContainText(
      role === "admin" ? "Administrator" : role === "editor" ? "Editor" : "Member");
    await expect(sheet.getByRole("button", { name: "Admin", exact: true })).toHaveCount(role === "admin" ? 1 : 0);
    await expect(sheet.getByRole("button", { name: "View my player profile", exact: true })).toHaveCount(1);
    await expect(sheet.getByText(/Premium|Subscribe|Upgrade/)).toHaveCount(0);
    await close(sheet).click();
    await expect(sheet).toHaveCount(0);
  });
}

test("one mobile Companion follows the You Pass or its active dock and returns to the original shell", async ({ page }) => {
  await phone(page, 390, "dark");
  // Keep motion reduced so the actual shared actor lands immediately; the
  // native-anchor and same-layer geometry do not depend on animation timing.
  await page.goto(url());
  const token = page.locator(".gg-companion-token");
  await expect(token).toBeVisible();
  await page.evaluate(() => { window.youActor = document.querySelector(".gg-companion-token"); });
  await youTab(page).click();
  const sheet = you(page);
  const perch = sheet.locator('[data-companion-surface="you-pass"]');
  await expect(perch).toBeVisible();
  await expect(sheet.locator(".bl-you-companion-layer .gg-companion-token")).toBeVisible();
  const stage = page.locator(".gg-companion-stage");
  await expect(token).toHaveCount(1);
  expect(await page.evaluate(() => window.youActor === document.querySelector(".gg-companion-token"))).toBe(true);
  const face = await token.locator(".gg-footballer").boundingBox();
  expect(face.width).toBeGreaterThan(45);
  expect(face.height).toBeGreaterThan(45);
  // The fixed token is a keyboard-accessible last control in the dialog.
  await token.focus();
  await expect(token).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await sheet.evaluate(dialog => dialog.contains(document.activeElement))).toBe(true);
  const passGap = async () => Math.abs((await token.boundingBox()).y + (await token.boundingBox()).height - (await perch.boundingBox()).y);
  await expect.poll(passGap).toBeLessThan(1.2);
  await sheet.evaluate(node => { node.scrollTop = 85; });
  await expect.poll(() => sheet.evaluate(node => node.scrollTop)).toBeGreaterThan(20);
  await expect.poll(passGap).toBeLessThan(1.2);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("gg:companion", { detail: { type: "move", target: "you", pose: "stand", quiet: true } })));
  await expect(sheet.locator(".bl-phone-dock-layer .gg-companion-stage")).toHaveAttribute("data-dock-attached", "");
  const dockGap = async () => Math.abs((await token.boundingBox()).y + (await token.boundingBox()).height -
    (await sheet.locator(".bl-phone-dock").boundingBox()).y);
  await expect.poll(dockGap).toBeLessThan(1.2);
  await page.setViewportSize({ width: 390, height: 780 });
  await expect.poll(dockGap).toBeLessThan(1.2);
  await sheet.evaluate(node => { node.scrollTop = 0; });
  await sheet.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(settings(page)).toBeVisible();
  await expect(token).toBeHidden();
  await settings(page).getByRole("button", { name: "Back to You", exact: true }).click();
  await expect(sheet.locator(".gg-companion-token")).toBeVisible();
  await close(sheet).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator(".bl-matchday-shell .bl-phone-dock-layer .gg-companion-stage")).toHaveAttribute("data-dock-attached", "");
  await expect(stage).toHaveCount(1);
  expect(await page.evaluate(() => window.youActor === document.querySelector(".gg-companion-token"))).toBe(true);
});

test("Pip walks across the same dock into and out of You without teleporting", async ({ page }) => {
  test.slow();
  await phone(page, 390, "dark");
  await page.goto(url());
  const token = page.locator(".gg-companion-token");
  const stage = page.locator(".gg-companion-stage");
  const nav = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  const move = target => page.evaluate(target => window.dispatchEvent(new CustomEvent("gg:companion", {
    detail: { type: "move", target, pose: "stand", quiet: true },
  })), target);
  const centre = async target => {
    const b = await target.boundingBox();
    return b.x + b.width / 2;
  };
  const actorX = () => stage.evaluate(node => parseFloat(node.style.getPropertyValue("--companion-x")));
  const gap = async () => {
    const actor = await token.boundingBox();
    const dock = await nav.boundingBox();
    return Math.abs(actor.y + actor.height - dock.y);
  };
  const intermediateWalk = async (start, end) => {
    // A snap to the destination or a jump across the dock cannot pass
    // this check: the original actor must walk at an intermediate x.
    await expect.poll(async () => {
      const x = await actorX();
      return (await token.getAttribute("data-travel")) === "walk" &&
        x > Math.min(start, end) + 5 && x < Math.max(start, end) - 5 &&
        (await stage.getAttribute("data-dock-attached")) !== null && await gap() < 2;
    }, { timeout: 2400, intervals: [50, 70, 100] }).toBe(true);
  };
  await expect(token).toBeVisible();
  await token.evaluate(node => { window.youWalkingActor = node; });
  await move("home");
  const home = await centre(nav.getByRole("button", { name: "Home", exact: true }));
  await expect.poll(async () => Math.abs(await actorX() - home)).toBeLessThan(2);

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await nav.getByRole("button", { name: "You", exact: true }).tap();
  const sheet = you(page);
  await expect(sheet).toBeVisible();
  const youCentre = await centre(nav.getByRole("button", { name: "You", exact: true }));
  await intermediateWalk(home, youCentre);
  const pass = sheet.locator('[data-companion-surface="you-pass"]');
  await expect.poll(async () => {
    const actor = await token.boundingBox();
    const perch = await pass.boundingBox();
    return Math.abs(actor.y + actor.height - perch.y);
  }, { timeout: 9000 }).toBeLessThan(2);

  // Put the actor on the active You tile before the return handoff so
  // walking, rather than dropping off a content ledge, is observable.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await move("you");
  await expect.poll(async () => Math.abs(await actorX() - youCentre)).toBeLessThan(2);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await nav.getByRole("button", { name: "Home", exact: true }).tap();
  await expect(sheet).toHaveCount(0);
  await intermediateWalk(youCentre, home);
  await expect.poll(async () => Math.abs(await actorX() - home), { timeout: 6000 }).toBeLessThan(2);
  await expect.poll(gap).toBeLessThan(2);
  expect(await page.evaluate(() => window.youWalkingActor === document.querySelector(".gg-companion-token"))).toBe(true);
});

for (const [width, palette, reduced] of [[320, "gold", true], [390, "dark", false], [430, "gold", false]]) {
  test(`tap-to-expand Ballers Pass at ${width}px in ${palette}`, async ({ page }) => {
    await phone(page, width, palette);
    await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
    await page.goto(url({ e2eRole: "viewer" }));
    const pip = page.locator(".gg-companion-token");
    await expect(pip).toBeVisible();
    await pip.evaluate(node => { node.dataset.tapPassIdentity = "same"; });
    await youTab(page).tap();
    const sheet = you(page);
    const opener = sheet.getByRole("button", { name: "Open Ballers Pass", exact: true });
    await opener.tap();
    const reveal = page.getByRole("dialog", { name: "Ballers Pass", exact: true });
    await expect(reveal).toBeVisible();
    await expect(reveal.getByRole("heading", { name: "Your Matchday identity" })).toBeVisible();
    await expect(reveal.locator(".bl-pass-link-state")).toHaveText("Linked to GG Matchday");
    await expect(reveal.getByRole("button", { name: "Close Ballers Pass" })).toBeFocused();
    const bounds = await reveal.locator(".bl-pass-preview-card").boundingBox();
    expect(bounds.x).toBeGreaterThan(-1);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
    const perch = reveal.locator('[data-companion-surface="you-pass"]');
    await expect.poll(async () => {
      const a = await pip.boundingBox(); const b = await perch.boundingBox();
      return a && b ? Math.abs(a.y + a.height - b.y) : Infinity;
    }, { timeout: 8000 }).toBeLessThan(3);
    await expect(pip).toHaveAttribute("data-tap-pass-identity", "same");
    const centered = await reveal.locator(".bl-pass-preview-card").boundingBox();
    const title = await reveal.getByRole("heading", { name: "Your Matchday identity" }).boundingBox();
    const frame = await reveal.boundingBox();
    expect(Math.abs(centered.x + centered.width / 2 - (frame.x + frame.width / 2))).toBeLessThan(5);
    expect(Math.abs(title.x + title.width / 2 - (frame.x + frame.width / 2))).toBeLessThan(2);
    expect(centered.y + centered.height / 2).toBeLessThan(frame.y + frame.height * .53);
    expect(title.y + title.height).toBeLessThan(centered.y);
    const source = await reveal.locator(".bl-pass-preview-source").boundingBox();
    const dockIcon = await page.locator("#bl-dock-you .bl-pass-mark").boundingBox();
    expect(Math.abs(source.x + source.width / 2 - dockIcon.x - dockIcon.width / 2)).toBeLessThan(2);
    expect(Math.abs(source.y + source.height / 2 - dockIcon.y - dockIcon.height / 2)).toBeLessThan(2);
    await page.keyboard.press("Escape");
    await expect(reveal).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.tap();
    await expect(reveal).toBeVisible();
    await page.goBack();
    await expect(reveal).toHaveCount(0);
    await expect(sheet).toBeVisible();
    await opener.tap();
    await expect(reveal).toBeVisible();
    await reveal.getByRole("button", { name: "My player profile", exact: true }).tap();
    await expect(page).toHaveURL(new RegExp("player=" + playerId));
    await expect(reveal).toHaveCount(0);
    await page.getByRole("button", { name: "← Back to You", exact: true }).click();
    await expect(sheet).toBeVisible();
    await expect(reveal).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: "View my player profile", exact: true })).toBeVisible();
  });
}
