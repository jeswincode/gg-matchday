import { test, expect } from "@playwright/test";
import { enterSignedInMatchday, isPhone, openCalendar, rankingsTab } from "./entry-helpers.js";
import { clubDateKey } from "../../src/features/clubs/clubPresentation.js";

const api = "http://127.0.0.1:5000/api";
const playerOne = "65a000000000000000000001";
const playerTwo = "65a000000000000000000002";
const auth = (role, player = "unlinked") => ({
  "X-E2E-Test-Token": "gg-matchday-e2e-only-secret",
  "X-E2E-Test-Role": role,
  "X-E2E-Test-Player-Id": player,
});

function calendarResult(page, name) {
  const card = isPhone(page) ? "article.ballers-match-tile" : "article.match-card";
  return page.locator('[data-pane="current"]').locator(card)
    .filter({ has: page.getByText(name, { exact: true }), visible: true });
}

async function enter(page, role = "guest", player = "unlinked") {
  await page.goto(`/?e2eRole=${role}&e2ePlayerId=${player}`);
  await enterSignedInMatchday(page);
}

test("open calendar and leaderboard follow a saved match and recover after reconnecting", async ({ page, browser, request }, testInfo) => {
  const { viewport, isMobile, hasTouch, deviceScaleFactor } = testInfo.project.use;
  const calendar = await browser.newPage({ baseURL: testInfo.project.use.baseURL, viewport, isMobile, hasTouch, deviceScaleFactor });
  try {
    await Promise.all([enter(page), enter(calendar)]);
    await Promise.all([
      rankingsTab(page).click(),
      openCalendar(calendar),
    ]);
    if (isMobile) await calendar.locator(".ballers-matte-month").click();
    await calendar.locator(".calendar-grid [aria-current=date]").click();
    const row = isMobile ? page.getByRole("region", { name: "Player rankings" }).getByRole("button", { name: /E2E Player One/ })
      : page.getByRole("table", { name: "Player ranking statistics" }).getByRole("row").filter({ hasText: "E2E Player One" });
    const played = row.getByText(/\d+\/5 matches/);
    await expect(played).toBeVisible();
    const before = Number((await played.textContent()).split("/")[0]);
    let navigations = 0;
    for (const viewer of [page, calendar]) {
      viewer.on("framenavigated", frame => { if (frame === viewer.mainFrame()) navigations++; });
    }
    const date = isMobile ? clubDateKey() : await calendar.evaluate(() => {
      const now = new Date();
      return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(value => String(value).padStart(2, "0")).join("-");
    });
    const name = `Live Matchday fixture ${Date.now()}`;
    const data = {
      date, name, teamA: { label: "Live Home", score: 1 }, teamB: { label: "Live Away", score: 0 },
      participants: [
        { player: playerOne, team: "A", performanceCodes: [], ownGoals: 0 },
        { player: playerTwo, team: "B", performanceCodes: [], ownGoals: 0 },
      ],
      events: [{ player: playerOne, type: "goal" }],
    };
    const saved = await request.post(api + "/matches", { headers: auth("editor", playerOne), data });
    expect(saved.status(), await saved.text()).toBe(201);
    const id = (await saved.json()).match._id;
    try {
      await expect(calendarResult(calendar, name)).toBeVisible();
      await expect(played).toHaveText(`${before + 1}/5 matches`);
      await calendar.context().setOffline(true);
      const renamed = name + " edited";
      const edit = await request.put(api + "/matches/" + id, { headers: auth("editor", playerOne), data: { ...data, name: renamed } });
      expect(edit.status(), await edit.text()).toBe(200);
      await expect(calendarResult(calendar, name)).toBeVisible();
      await calendar.context().setOffline(false);
      await expect(calendarResult(calendar, renamed)).toBeVisible();
      expect(navigations).toBe(0);
    } finally {
      await request.delete(api + "/matches/" + id, { headers: auth("editor", playerOne) });
    }
  } finally {
    await calendar.close();
  }
});

test("the Calendar and match editor preserve the recorded day across time zones", async ({ browser, request }, testInfo) => {
  const { viewport, isMobile, hasTouch, deviceScaleFactor } = testInfo.project.use;
  const editor = auth("editor", playerOne);
  const date = "2025-12-31";
  const name = "Timezone boundary fixture";
  const saved = await request.post(api + "/matches", { headers: editor, data: {
    date, name, teamA: { label: "Home", score: 0 }, teamB: { label: "Away", score: 0 },
    participants: [
      { player: playerOne, team: "A", performanceCodes: [] },
      { player: playerTwo, team: "B", performanceCodes: [] },
    ],
    events: [],
  } });
  expect(saved.status(), await saved.text()).toBe(201);
  const { match } = await saved.json();
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, viewport, isMobile, hasTouch,
    deviceScaleFactor, timezoneId: "Pacific/Auckland" });
  try {
    await page.clock.setFixedTime(new Date("2025-12-31T12:30:00Z"));
    await enter(page, "editor", playerOne);
    await openCalendar(page);
    if (isMobile) await page.locator(".ballers-matte-month").click();
    if (await page.getByRole("heading", { name: "January 2026" }).isVisible()) await page.getByRole("button", { name: "Previous month" }).click();
    await expect(page.getByRole("heading", { name: "December 2025" })).toBeVisible();
    await page.locator(".calendar-day").filter({ hasText: /^31$/ }).click();
    const card = calendarResult(page, name);
    await expect(card.locator(isMobile ? "time" : ".match-date")).toHaveText(await page.evaluate(() =>
      new Date("2025-12-31T12:00:00Z").toLocaleDateString(undefined, {
        day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
      }),
    ));
    await card.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(page.getByLabel("Date", { exact: true })).toHaveValue(date);
    await page.getByLabel("Match name").fill(name + " edited");
    if (isMobile) {
      await page.getByRole("button", { name: "Continue to players" }).click();
      await page.getByRole("button", { name: "Review match" }).click();
    }
    await page.getByRole("button", { name: "Update Match" }).click();
    await expect(page.getByText("Match updated.")).toBeVisible();
    const updated = await request.get(api + "/matches/" + match._id, { headers: editor });
    expect(updated.ok()).toBe(true);
    expect((await updated.json()).match.date).toBe(match.date);
  } finally {
    await page.close();
    await request.delete(api + "/matches/" + match._id, { headers: editor });
  }
});

test("chat and announcements update open community views across accounts", async ({ page, request }) => {
  const unauthorized = await request.get(api + "/live/account");
  expect(unauthorized.status()).toBe(401);
  await enter(page, "viewer", playerTwo);
  if (isPhone(page)) {
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "Messages", exact: true }).click();
  } else await page.getByRole("button", { name: "Chat", exact: true }).click();
  const composer = page.getByRole("textbox", { name: "Message" });
  await expect(composer).toBeEnabled();
  const message = `Live chat fixture ${Date.now()}`;
  const sent = await request.post(api + "/chat", { headers: auth("editor", playerOne), data: { message } });
  expect(sent.status(), await sent.text()).toBe(201);
  await expect(page.getByText(message, { exact: true })).toBeVisible();

  await page.getByRole("tab", { name: "Notifications" }).click();
  await expect(page.getByText("Official updates")).toBeVisible();
  const title = `Live announcement fixture ${Date.now()}`;
  const announced = await request.post(api + "/notifications", {
    headers: auth("admin"), data: { title, message: "An isolated preview notification" },
  });
  expect(announced.status(), await announced.text()).toBe(201);
  const { notification } = await announced.json();
  try {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Notifications/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("html")).toHaveAttribute("data-notifications-unread", "true");
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-notifications-unread", "false");
  } finally {
    await request.delete(api + "/notifications/" + notification.id, { headers: auth("admin") });
  }
});
