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
  const videoRequests = [];
  page.on("request", request => { if (new URL(request.url()).pathname === "/ggmatchdaybg.mp4") videoRequests.push(request.url()); });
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
  await page.screenshot({ path: info.outputPath("matchday-hero.png") });
  const dock = page.getByRole("navigation", { name: /Matchday tabs|Main navigation|Matchday sections/ });
  await expect(dock).toHaveCount(0);
  await expect(page.locator("#gg-background-video")).toHaveCount(0);
  const pinned = page.getByRole("button", { name: "Back to GG Matchday home" });
  await expect(pinned).toBeHidden();
  await hero.getByRole("link", { name: "Scroll to Matchday news" }).click();
  await expect(pinned).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Matchday news" })).toBeFocused();
  await page.screenshot({ path: info.outputPath("matchday-scroll.png") });
  const rankings = page.getByRole("region", { name: "Rankings & season stats" });
  await expect(rankings.getByText("Games played", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Hall of Fame" }).getByRole("heading", { name: "Historic seasons" })).toBeVisible();
  await page.getByRole("button", { name: "Compare players", exact: true }).click();
  const compare = page.getByRole("region", { name: "Compare players" });
  await expect(compare.getByRole("heading", { name: "Select players" })).toBeVisible();
  await compare.getByRole("combobox", { name: "Player 1", exact: true }).selectOption({ label: "E2E Player One" });
  await compare.getByRole("combobox", { name: "Player 2", exact: true }).selectOption({ label: "E2E Auction Captain One" });
  await compare.getByRole("button", { name: "Compare 2 players" }).click();
  const outcome = page.getByRole("dialog", { name: "Player Comparison" });
  await expect(outcome.getByText("All-time recorded performance")).toBeVisible();
  await outcome.getByRole("button", { name: "Close dialog" }).click();
  await compare.getByRole("button", { name: "Back to Matchday" }).click();
  await expect(compare).toHaveCount(0);
  await page.getByRole("button", { name: "Record Result", exact: true }).click();
  const form = page.getByRole("region", { name: "Record match", exact: true });
  await expect(form.getByRole("heading", { name: "Match details", exact: true })).toBeVisible();
  await expect(dock).toHaveCount(0);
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
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  const calendar = info.project.name === "chromium-mobile"
    ? page.getByRole("group", { name: "Quick calendar dates" })
    : page.locator('[data-companion-surface="calendar-panel"]');
  await expect(calendar).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "clubs");
  await expect(page.locator(".clubs-app")).toBeVisible();
  const viewer = "/?e2eRole=viewer&e2ePlayerId=65a000000000000000000002";
  await page.goto(viewer + "&tab=home");
  await expect(hero).toBeVisible();
  await expect(page.getByRole("button", { name: "Record Result", exact: true })).toHaveCount(0);
  await page.goto(viewer + "&tab=matches&action=record");
  await expect(form.getByText("Recording a match requires organizer access.")).toBeVisible();
  await expect(form.getByRole("button", { name: "Save Match" })).toHaveCount(0);
  expect(videoRequests).toEqual([]);
});
