import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const seededName = "E2E Rating Explanation Match";
const recordUrl = "/?tab=matches&action=record";

test("the real Companion opens its match, a scorer profile, and the same match on Back", async ({ page }) => {
  await page.goto("/?tab=home&e2eRole=viewer");
  await expect(page.getByRole("button", { name: "GG Companion", exact: true })).toBeVisible();
  const vote = page.getByRole("button", { name: "Open vote", exact: true });
  await expect(vote).toBeVisible({ timeout: 19_000 });
  await vote.click();
  const detail = page.getByRole("article", { name: seededName });
  await expect(detail.getByRole("heading", { name: "Player of the Match" })).toBeVisible();
  const matchUrl = page.url();
  expect(new URL(matchUrl).searchParams.get("match")).toMatch(/^[a-f0-9]{24}$/);
  await detail.getByRole("button", { name: "E2E Player One (1)" }).click();
  await expect(page.getByRole("heading", { name: "E2E Player One", exact: true, level: 2 })).toBeVisible();
  await expect(page).toHaveURL(/tab=players.*player=/);
  await page.goBack();
  await expect(page).toHaveURL(matchUrl);
  await expect(detail.getByRole("button", { name: "E2E Player One (1)" })).toBeVisible();
  await detail.getByRole("button", { name: "Back", exact: false }).click();
  await expect(page.getByRole("heading", { name: "Match centre" })).toBeVisible();
});

test("the Companion opens the exact confirmed fixture from its reminder", async ({ page }) => {
  const club = { _id: "651000000000000000000001", name: "Home Club" };
  const fixture = { _id: "651000000000000000000002", clubAId: club._id, clubAName: club.name,
    clubBName: "Away Club", status: "accepted", source: "booked", fixtureDate: "2099-07-01" };
  await page.route("**/api/matches/pending-votes", route => route.fulfill({ json: [] }));
  await page.route("**/api/clubs/home", route => route.fulfill({ json: { currentClub: club, upcomingMatches: [fixture] } }));
  await page.route("**/api/clubs/matches", route => route.fulfill({ json: [fixture] }));
  await page.goto("/?tab=home&e2eRole=viewer");
  const shortcut = page.getByRole("button", { name: "View fixture", exact: true });
  await expect(shortcut).toBeVisible({ timeout: 19_000 });
  await shortcut.click();
  await expect(page).toHaveURL(new RegExp("section=fixtures&fixture=" + fixture._id));
  const preview = page.getByRole("dialog", { name: "Fixture preview" });
  await expect(preview).toContainText("Away Club");
  await preview.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("heading", { name: "Match centre" })).toBeVisible();
});

test("the account menu retains the existing Companion locker and saves its appearance", async ({ page }) => {
  await page.goto("/?tab=home&e2eRole=viewer");
  const openLocker = async () => {
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "My account", exact: true }).click();
    await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: "Companion", exact: true }).click();
  };
  await openLocker();
  await page.getByRole("combobox", { name: "Character", exact: true }).selectOption("captain");
  await page.getByRole("button", { name: "Save companion" }).click();
  await expect(page.getByText("Companion saved.")).toBeVisible();
  await page.goto("/?tab=home&e2eRole=viewer");
  await openLocker();
  await expect(page.getByRole("combobox", { name: "Character", exact: true })).toHaveValue("captain");
});

test("an old public share opens cold, retries a failed read, and shares a clean URL", async ({ page, request, context }) => {
  const response = await request.get("http://127.0.0.1:5000/api/matches");
  const match = (await response.json()).find(item => item.name === seededName);
  await page.route(`**/api/matches/${match._id}`, route => route.fulfill({ status: 503, json: { message: "Temporarily unavailable" } }));
  await page.goto(`/?community=${foundingCommunityId}&tab=calendar&match=${match._id}&e2eRole=guest`);
  const retry = page.getByRole("button", { name: "Retry loading match" });
  await expect(retry).toBeVisible();
  await page.unroute(`**/api/matches/${match._id}`);
  await retry.click();
  const detail = page.getByRole("article", { name: seededName });
  await expect(detail.getByRole("button", { name: "E2E Player One (1)" })).toBeVisible();
  await detail.getByText("Share match", { exact: true }).click();
  const shared = new URL(await detail.getByRole("textbox", { name: "Match link" }).inputValue());
  expect(shared.searchParams.toString()).toBe(`tab=matches&match=${match._id}`);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await detail.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(detail.getByText("Match link copied.")).toBeVisible();
});

test("recording is a separate route with guest, viewer and organizer permissions", async ({ page }) => {
  await page.goto(recordUrl + "&e2eRole=guest");
  await expect(page.getByText("Sign in so Matchday can check whether you have organizer access.")).toBeVisible();
  // The fixture identity stands in for the provider return, retaining the routing query.
  await page.goto(recordUrl + "&e2eRole=viewer");
  await expect(page.getByText("Recording a match requires organizer access.")).toBeVisible();
  await page.goto(recordUrl + "&e2eRole=editor");
  await expect(page.getByLabel("Match Name", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Back to matches" }).click();
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();
});

test("legacy browse destinations, empty fixtures and saved appearance work at 320, 390 and desktop", async ({ page }, info) => {
  test.slow();
  test.skip(info.project.name.includes("mobile"), "This test sets each viewport explicitly.");
  await page.route("**/api/clubs/matches", route => route.fulfill({ json: [] }));
  await page.goto("/?tab=record&e2eRole=guest");
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();
  await page.goto("/?tab=calendar&e2eRole=guest");
  await expect(page.getByRole("button", { name: "Calendar", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Fixtures", exact: true }).click();
  await expect(page.getByText("Nothing on the fixture board yet.")).toBeVisible();
  await page.getByRole("button", { name: "See recent results" }).click();
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();

  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 844 });
    for (const theme of ["dark", "light"]) {
      await page.goto("/?tab=home&e2eRole=guest");
      await page.getByRole("button", { name: "Account menu" }).click();
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.getByRole("combobox", { name: "Theme", exact: true }).selectOption(theme);
      await page.getByLabel("Club Gold accent").check();
      await page.getByLabel("Show Gaffer", { exact: true }).uncheck();
      await page.reload();
      await expect(page.getByRole("combobox", { name: "Theme", exact: true })).toHaveValue(theme);
      await expect(page.getByLabel("Club Gold accent")).toBeChecked();
      await expect(page.getByLabel("Show Gaffer", { exact: true })).not.toBeChecked();
      await page.getByLabel("Club Gold accent").uncheck();
      await page.getByLabel("Show Gaffer", { exact: true }).check();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden();
      await expect(page).toHaveURL(/tab=home(?:&e2eRole=guest)?$/);
      const viewMatch = page.getByRole("button", { name: "View match", exact: true });
      await expect(viewMatch).toBeInViewport();
      const navigation = page.getByRole("navigation", { name: "Main navigation" });
      await expect(navigation.getByRole("button")).toHaveCount(5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 390) await page.screenshot({ path: info.outputPath(`home-${theme}.png`) });
      await viewMatch.click();
      await expect(page.getByRole("heading", { name: seededName })).toBeVisible();
      await expect(page.getByRole("button", { name: "E2E Player One (1)" })).toBeVisible();
      if (width === 390) await page.screenshot({ path: info.outputPath(`match-${theme}.png`) });
    }
  }
});

test("organizers can save a result and Gaffer confirms the successful write", async ({ page }, info) => {
  await page.goto(recordUrl + "&e2eRole=editor");
  await page.getByLabel("Match name").fill("E2E Match Centre Organizer Result");
  const mobile = info.project.name === "chromium-mobile";
  if (mobile) await page.getByRole("button", { name: "Continue to players" }).click();
  await page.getByRole("button", { name: "E2E Player One Side 1", exact: true }).click();
  await page.getByRole("button", { name: "E2E Player Two Side 2", exact: true }).click();
  if (mobile) await page.getByRole("button", { name: "Review match" }).click();
  const saving = page.waitForResponse(response => response.request().method() === "POST" &&
    new URL(response.url()).pathname === "/api/matches");
  await page.getByRole("button", { name: "Save Match", exact: true }).click();
  expect((await saving).ok()).toBe(true);
  await expect(page.locator(".mc-gaffer").filter({ hasText: "Match recorded." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "E2E Match Centre Organizer Result", exact: true })).toBeVisible();
});
