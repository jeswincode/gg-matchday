import { expect } from "@playwright/test";

export async function openFeature(page, category, label) {
  const nav = page.getByRole("navigation", { name: "Matchday features" });
  if (isPhone(page)) {
    const crest = page.getByRole("button", { name: /^Open .+ navigation$/ });
    if (!(await nav.isVisible())) await crest.tap();
    if (label) {
      const summary = nav.locator("summary").filter({ hasText: new RegExp("^" + category + "$") });
      if ((await summary.locator("..").getAttribute("open")) === null) await summary.tap();
    }
    await nav.getByRole("link", { name: label || category, exact: true }).tap();
    return;
  }
  await nav.evaluate(element => {
    element.scrollIntoView({ block: "nearest", behavior: "instant" });
  });
  if (!label) {
    const direct = nav.getByRole("link", { name: category, exact: true });
    await direct.click();
    return;
  }
  const trigger = nav.getByRole("button", { name: category, exact: true });
  if (await trigger.getAttribute("aria-expanded") !== "true") {
    await trigger.click();
  }
  const link = nav.getByRole("link", { name: label, exact: true });
  await link.click({ timeout: 8000 });
}

export const isPhone = page => page.viewportSize().width < 768;
export const mainNavigation = page => page.getByRole("navigation", { name: isPhone(page) ? "Main navigation" : "Matchday tabs", exact: true });
export const clubNavigation = page => isPhone(page) ? page.getByRole("group", { name: "Club sections" })
  : page.getByRole("navigation", { name: "Clubs navigation", exact: true });
export const rankingsTab = page => mainNavigation(page).getByRole("button", { name: isPhone(page) ? "Rankings" : "Leaderboard", exact: true });
export const matchesTab = page => mainNavigation(page).getByRole("button", { name: isPhone(page) ? "Matches" : "Record", exact: true });

export async function enterSignedInMatchday(page) {
  await expect(mainNavigation(page).or(clubNavigation(page)).filter({ visible: true }).first()).toBeVisible();
}

export async function openCalendar(page) {
  if (!isPhone(page)) {
    await mainNavigation(page).getByRole("button", { name: "Calendar", exact: true }).click();
    return;
  }
  await mainNavigation(page).getByRole("button", { name: "Matches", exact: true }).click();
  await page.getByRole("group", { name: "Matches views" }).getByRole("button", { name: "Calendar", exact: true }).click();
}

export async function openAccount(page) {
  if (!isPhone(page)) {
    await page.getByRole("button", { name: "Account profile settings" }).click();
    return;
  }
  const account = page.getByRole("dialog", { name: "Account", exact: true });
  if (!(await account.isVisible())) await page.getByRole("button", { name: "Account menu" }).click();
  await account.getByRole("button", { name: "My account", exact: true }).click();
}

export async function closeAccountSettings(page) {
  const settings = page.getByRole("dialog", { name: "Account profile settings", exact: true });
  await settings.getByRole("button", { name: "Close dialog" }).click();
  await expect(settings).toBeHidden();
  const account = page.getByRole("dialog", { name: "Account", exact: true });
  if (await account.isVisible()) {
    await account.getByRole("button", { name: "Close dialog" }).click();
    await expect(account).toBeHidden();
  }
}

export async function openAdmin(page) {
  if (!isPhone(page)) {
    await page.getByRole("button", { name: "⚙ Admin", exact: true }).click();
    return;
  }
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("dialog", { name: "Account", exact: true }).getByRole("button", { name: "Admin", exact: true }).click();
}

export async function openClubsAdmin(page) {
  await openAdmin(page);
  await expect(page.getByRole("region", { name: /admin control center/i })).toBeVisible();
  const menu = page.getByRole("button", { name: "Open admin sections" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("navigation", { name: "Administration sections" })
    .getByRole("button", { name: /^Clubs operations/ }).click();
  await expect(page.getByRole("region", { name: "Clubs admin workspace" })).toBeVisible();
}

export async function openClubsAdminSection(page, name) {
  const menu = page.getByRole("button", { name: "Open Clubs admin sections" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("navigation", { name: "Clubs admin navigation" })
    .getByRole("button", { name, exact: typeof name === "string" }).click();
}

export async function openClubSection(page, key) {
  const navigation = clubNavigation(page);
  const button = navigation.locator(`[data-primary-tab="${key}"]`);
  const more = navigation.getByRole("button", { name: "More", exact: true });
  if (!(await button.isVisible()) && await more.isVisible()) await more.click();
  await button.click();
}

export async function openStartingXI(page) {
  if (isPhone(page)) {
    await page.getByRole("group", { name: "Players views" }).getByRole("button", { name: "Starting XI" }).click();
  }
}
