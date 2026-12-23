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
