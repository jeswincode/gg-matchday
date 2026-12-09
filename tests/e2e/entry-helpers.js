import { expect } from "@playwright/test";

export const mainNavigation = page => page.getByRole("navigation", { name: "Main navigation" });
export const clubNavigation = page => page.getByRole("group", { name: "Club sections" });

export async function enterSignedInMatchday(page) {
  await expect(mainNavigation(page)).toBeVisible();
}

export async function openCalendar(page) {
  await mainNavigation(page).getByRole("button", { name: "Matches", exact: true }).click();
  await page.getByRole("group", { name: "Matches views" }).getByRole("button", { name: "Calendar", exact: true }).click();
}

export async function openAccount(page) {
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("dialog", { name: "Account", exact: true }).getByRole("button", { name: "My account", exact: true }).click();
}

export async function openAdmin(page) {
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("dialog", { name: "Account", exact: true }).getByRole("button", { name: "Admin", exact: true }).click();
}
