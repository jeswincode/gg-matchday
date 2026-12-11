import { test, expect } from "@playwright/test";
import config from "../../playwright.config.js";

const api = "http://127.0.0.1:5000/api";
const headers = {
  "X-E2E-Test-Token": config.webServer[0].env.E2E_TEST_AUTH_SECRET,
  "X-E2E-Test-Role": "editor",
  "X-E2E-Test-Player-Id": "65a000000000000000000001",
};

test("the Matchday chapters open a full-page recorder and return the saved result", async ({ page, request }, info) => {
  test.slow();
  const profile = await request.patch(api + "/communities/me", { headers, data: { username: "journal_recorder" } });
  expect(profile.ok()).toBe(true);
  await page.goto("/?e2eRole=editor&tab=home");
  const hero = page.locator("[data-ballers-matchday-hero]");
  await expect(hero.getByRole("heading", { name: "GG Matchday" })).toBeVisible();
  await expect(page.locator(".bl-launch")).toHaveCount(0, { timeout: 20_000 });
  if (info.project.name === "chromium-desktop") {
    const rect = await hero.boundingBox();
    await hero.hover({ position: { x: rect.width * .29, y: rect.height * .44 } });
    await expect.poll(() => hero.evaluate(element => element.style.getPropertyValue("--hero-light-x"))).toMatch(/^2\d/);
  }
  const chapters = page.getByRole("navigation", { name: "Matchday sections" });
  await chapters.getByRole("button", { name: "Rankings" }).click();
  await expect(page.getByRole("heading", { name: "Rankings & season stats" })).toBeFocused();
  await expect(page.getByRole("region", { name: "Rankings & season stats" }).getByText("Games played", { exact: true })).toBeVisible();
  await chapters.getByRole("button", { name: "Squad" }).click();
  await expect(page.getByRole("heading", { name: "Squad", exact: true })).toBeFocused();
  await chapters.getByRole("button", { name: "Record" }).click();
  await page.getByRole("button", { name: "Record Result", exact: true }).click();
  const form = page.getByRole("region", { name: "Record match", exact: true });
  await expect(form.getByRole("heading", { name: "Match details", exact: true })).toBeVisible();
  await expect(chapters).toHaveCount(0);
  const name = "Ballers journal workflow " + info.project.name;
  await form.getByLabel("Match name").fill(name);
  await form.getByRole("button", { name: "Continue to players" }).click();
  await form.getByRole("button", { name: "E2E Player One Side 1" }).click();
  await form.getByRole("button", { name: "E2E Auction Captain One Side 2" }).click();
  await form.getByRole("button", { name: "Add goals for E2E Player One" }).click();
  await form.getByRole("button", { name: "Review match" }).click();
  await expect(form.getByText("1–0", { exact: true })).toBeVisible();
  const saved = page.waitForResponse(response => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/matches");
  await form.getByRole("button", { name: "Save Match", exact: true }).click();
  const response = await saved;
  expect(response.ok(), await response.text()).toBe(true);
  const { match } = await response.json();
  try {
    await expect(form).toHaveCount(0);
    await expect(hero).toBeVisible();
    await expect(page.getByText("Match recorded.", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Recent results" }).getByText(name, { exact: true })).toBeVisible();
  } finally {
    if (match._id) await request.delete(api + "/matches/" + match._id, { headers });
  }
  await hero.getByRole("button", { name: "Calendar", exact: true }).click();
  const calendar = info.project.name === "chromium-mobile"
    ? page.getByRole("group", { name: "Quick calendar dates" })
    : page.locator('[data-companion-surface="calendar-panel"]');
  await expect(calendar).toBeVisible();
  await page.goBack();
  await hero.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "clubs");
  await expect(page.locator(".clubs-app")).toBeVisible();
  const viewer = "/?e2eRole=viewer&e2ePlayerId=65a000000000000000000002";
  await page.goto(viewer + "&tab=home");
  await expect(hero).toBeVisible();
  await expect(page.getByRole("button", { name: "Record Result", exact: true })).toHaveCount(0);
  await page.goto(viewer + "&tab=matches&action=record");
  await expect(form.getByText("Recording a match requires organizer access.")).toBeVisible();
  await expect(form.getByRole("button", { name: "Save Match" })).toHaveCount(0);
});
