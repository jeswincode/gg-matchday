import { test, expect } from "@playwright/test";
import config from "../../playwright.config.js";
import { openFeature } from "../e2e/entry-helpers.js";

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
  await expect(hero.locator("img.bl-matchday-crest")).toHaveAttribute("src", "/ballers-mark-dark.svg");
  const background = page.locator(".bl-journal-light-field");
  await expect(background).toHaveCSS("position", "fixed");
  if (info.project.name === "chromium-desktop") {
    const rect = await hero.boundingBox();
    const liquid = hero.locator(".bl-liquid-spotlight");
    await page.mouse.move(rect.x + rect.width * .29, rect.y + rect.height * .44);
    await expect.poll(() => hero.evaluate(element => parseFloat(element.style.getPropertyValue("--hero-light-x")))).toBeCloseTo(29);
    const wake = liquid.locator("defs path");
    const initial = await wake.getAttribute("d");
    await page.mouse.move(rect.x + rect.width * .60, rect.y + rect.height * .51);
    await expect(wake).not.toHaveAttribute("d", initial);
    await expect.poll(() => hero.evaluate(element => parseFloat(element.style.getPropertyValue("--hero-light-x")))).toBeCloseTo(60);
    await expect(liquid).toHaveCSS("opacity", /^(?:0\.99\d*|1)$/);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(liquid).toBeHidden();
    await expect(background.locator(".bl-journal-light-lines").first()).toHaveCSS("animation-name", "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
  await page.screenshot({ path: info.outputPath("matchday-hero.png") });
  const dock = page.getByRole("navigation", { name: /Matchday tabs|Main navigation|Matchday sections/ });
  await expect(dock).toHaveCount(0);
  await expect(page.locator("#gg-background-video")).toHaveCount(0);
  const features = page.getByRole("navigation", { name: "Matchday features" });
  await expect(features).toBeInViewport();
  const discover = features.getByRole("button", { name: "Discover", exact: true });
  await expect(features.getByRole("link", { name: "Hall of Fame" })).toBeVisible();
  await expect(features.getByRole("link", { name: "Career" })).toBeVisible();
  if (info.project.name === "chromium-desktop") {
    await discover.hover();
    const recent = features.getByRole("link", { name: "Recent matches", exact: true });
    await recent.hover({ timeout: 5000 });
    await expect(discover).toHaveAttribute("aria-expanded", "true");
    await expect(discover).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(features.getByRole("list", { name: "Discover links" }).getByRole("link")).toHaveText([
      "Matchday news", "Recent matches", "Matchday moment", "About",
    ]);
    await expect(features.locator(".bl-feature-preview")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(discover).toHaveAttribute("aria-expanded", "false");
    await discover.focus();
    await page.keyboard.press("ArrowDown");
    await expect(features.getByRole("link", { name: "Matchday news" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(discover).toBeFocused();
  }
  await openFeature(page, "Discover", "Recent matches");
  await expect(page.getByRole("heading", { name: "Recent results" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Recent results" })).toBeInViewport();
  await expect(features).not.toBeInViewport();
  await openFeature(page, "Discover", "Matchday moment");
  await expect(page.locator("#journal-matchday-moment")).toBeFocused();
  await expect(page.locator("#journal-matchday-moment")).toBeInViewport();
  await openFeature(page, "Discover", "Matchday news");
  await expect(page.locator("#journal-matchday-news")).toBeFocused();
  await expect(page.locator("#journal-matchday-news")).toBeInViewport();
  await expect(page.locator(".bl-journal-results [data-arrived]").first()).toBeAttached();
  await openFeature(page, "Discover", "About");
  await expect(page.getByRole("heading", { name: "About GG Matchday" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "About GG Matchday" })).toBeInViewport();
  await expect(background).toBeInViewport();
  await expect(page).toHaveURL(url => url.searchParams.get("tab") === "home");
  await expect(page.getByRole("heading", { name: "Get the Ballers app" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rankings & season stats" })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("matchday-scroll.png") });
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
  await page.getByRole("button", { name: "Open calendar", exact: true }).click();
  const calendar = info.project.name === "chromium-mobile"
    ? page.getByRole("group", { name: "Quick calendar dates" })
    : page.locator('[data-companion-surface="calendar-panel"]');
  await expect(calendar).toBeVisible();
  await page.goBack();
  await openFeature(page, "Club", "Overview");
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
