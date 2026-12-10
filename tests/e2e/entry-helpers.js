import { expect } from "@playwright/test";

export const isPhone = page => page.viewportSize().width < 768;
export const mainNavigation = page => page.getByRole("navigation", { name: isPhone(page) ? "Main navigation" : "Matchday tabs", exact: true });
export const clubNavigation = page => isPhone(page) ? page.getByRole("group", { name: "Club sections" })
  : page.getByRole("navigation", { name: "Clubs navigation", exact: true });

export async function enterSignedInMatchday(page) {
  await expect(mainNavigation(page)).toBeVisible();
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
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("dialog", { name: "Account", exact: true }).getByRole("button", { name: "My account", exact: true }).click();
}

export async function openAdmin(page) {
  if (!isPhone(page)) {
    await page.getByRole("button", { name: "⚙ Admin", exact: true }).click();
    return;
  }
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("dialog", { name: "Account", exact: true }).getByRole("button", { name: "Admin", exact: true }).click();
}
