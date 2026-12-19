import { expect, test } from "@playwright/test";

const landing = "/?e2eRole=guest";
const viewer = "e2eRole=viewer&e2ePlayerId=65a000000000000000000002";
const picker = "/?communities=1&" + viewer;
const title = "Your football. On the record.";
const enter = page => page.getByRole("button", { name: "Open Ballers", exact: true }).first();
const signIn = page => page.getByRole("dialog", { name: "Sign in to Ballers" });

async function readyProfile(page) {
  await page.route("**/api/communities/me", async route => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ response, json: {
      ...data, profile: { ...data.profile, username: "sam_pat", displayName: "Sam Patel" },
    } });
  });
}

test("the public landing and entry load independently of database health and artwork", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  let release;
  const art = new Promise(resolve => { release = resolve; });
  await page.route("**/api/health", route => route.fulfill({ status: 503, json: { communities: true } }));
  await page.route("**/floodlights/floodlit-pitch-*.png", async route => { await art; await route.continue(); });
  await page.goto(landing, { waitUntil: "domcontentloaded" });
  try {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(enter(page)).toBeInViewport();
    await expect(page.locator(".bl-launch")).toHaveCount(0);
    await expect(signIn(page)).toHaveCount(0);
    await enter(page).click();
    await expect(signIn(page)).toBeVisible();
    await signIn(page).getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("dialog", { name: "Create your account" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(enter(page)).toBeFocused();
  } finally { release(); }
});

test("the public score uses the authorized result and member links identify their destination", async ({ page }) => {
  await page.goto(landing);
  const stadium = page.getByRole("figure", { name: "Floodlit pitch and public scoreboard" });
  await expect(stadium.getByText("E2E Rating Explanation Match")).toBeVisible();
  await expect(stadium.getByText("Full time")).toBeVisible();
  await expect(stadium.locator("time")).toBeVisible();
  await expect(stadium.getByRole("link", { name: "View result" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open Matchday" })).toHaveAttribute("href", /tab=matches/);
  await expect(page.getByRole("link", { name: "Explore Clubs" })).toHaveAttribute("href", /tab=clubs/);
  await expect(page.getByRole("link", { name: "Explore Rankings" })).toHaveAttribute("href", /tab=rankings/);
  await page.getByRole("link", { name: "Open Matchday" }).click();
  await expect(signIn(page)).toBeVisible();
});

test("the public scoreboard distinguishes no results from a failed read", async ({ page }) => {
  let available = true;
  await page.route("**/api/matches?page=1&limit=1", route => available
    ? route.fulfill({ json: [] })
    : route.fulfill({ status: 503, json: { message: "Unavailable" } }));
  await page.goto(landing);
  const stadium = page.getByRole("figure", { name: "Floodlit pitch and public scoreboard" });
  await expect(stadium.getByText("No public results yet.")).toBeVisible();
  await expect(stadium.getByText("Full time")).toHaveCount(0);
  available = false;
  await page.reload();
  await expect(stadium.getByText("The public score is temporarily unavailable.")).toBeVisible();
});

test("an invite entered on the landing keeps the existing join destination through entry", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await readyProfile(page);
  const code = "f".repeat(64) + "." + "a".repeat(43);
  await page.goto(landing);
  await page.locator(".uf-invite summary").click();
  const invite = page.getByLabel("Invite link or code");
  await invite.fill("invalid");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Paste a complete Ballers invite");
  await invite.fill("https://gg-matchday.vercel.app/#invite=" + code);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(signIn(page)).toBeVisible();
  expect(new URL(page.url()).hash).toBe("#invite=" + code);
  // The isolated test identity stands in for Firebase returning to the same URL.
  await page.goto("/?" + viewer + "#invite=" + code);
  await expect(page.getByRole("dialog", { name: "Create or join a community" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Invitation code" })).toHaveValue(code);
  await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
});

test("a signed-out legacy match link waits for login and the member reaches the exact result", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const response = await request.get("http://127.0.0.1:5000/api/matches");
  const match = (await response.json()).find(entry => entry.name === "E2E Rating Explanation Match");
  const legacy = "/?tab=calendar&match=" + match._id;
  await page.goto(legacy + "&e2eRole=guest");
  await expect(signIn(page)).toBeVisible();
  await expect(page.getByRole("navigation", { name: /Matchday tabs|Main navigation/ })).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp("match=" + match._id));
  await page.goto(legacy + "&" + viewer);
  await expect(page.getByRole("heading", { name: match.name, exact: true }).last()).toBeVisible();
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp("match=" + match._id));
});

test("the signed-in loader can retry when the account request is unavailable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await readyProfile(page);
  let restored = false;
  await page.route("**/api/communities/me", route => restored ? route.fallback() :
    route.fulfill({ status: 503, json: { message: "Unavailable" } }));
  await page.goto(picker);
  const retry = page.getByRole("button", { name: "Retry connection" });
  await expect(retry).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".uf-page")).toHaveCount(0);
  restored = true;
  await retry.click();
  await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible();
});

test("returning members can open the picker without a health preflight or a public landing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await readyProfile(page);
  const health = [];
  await page.route("**/api/health", route => {
    health.push(route.request().url());
    return route.fulfill({ status: 503, json: { communities: true } });
  });
  let release;
  const directory = new Promise(resolve => { release = resolve; });
  await page.route("**/api/communities/directory", async route => { await directory; await route.continue(); });
  try {
    await page.goto(picker);
    await expect(page.getByRole("status").filter({ hasText: "Loading your Matchday access" })).toBeVisible();
    await expect(page.locator(".uf-page")).toHaveCount(0);
  } finally { release(); }
  await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible();
  expect(health).toEqual([]);
});

for (const [width, height, theme] of [
  [320, 568, "dark"], [390, 844, "dark"], [320, 568, "gold"], [390, 844, "gold"],
]) {
  test(`the Matchday preview shows only confirmed kickoffs at ${width}px in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(value => localStorage.setItem("gg-ballers-theme", value), theme);
    const fixture = {
      status: "accepted",
      fixtureDate: "2099-05-23",
      scheduledAt: "2099-05-23T13:00:00.000Z",
      clubAName: "Harbour FC",
      clubBName: "North End",
    };
    await page.route("**/api/clubs/matches", route => route.fulfill({ json: [fixture] }));

    const matchday = page.getByRole("region", { name: "Matchday", exact: true });
    const kickoff = matchday.getByRole("heading", { name: "Next kickoff" });
    const report = matchday.getByRole("heading", { name: "Inside a match report" });
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

    await page.goto(landing);
    await expect(kickoff).toBeVisible();
    await expect(matchday.getByText("Harbour FC vs North End")).toBeVisible();
    await expect(matchday.locator("time")).toHaveAttribute("datetime", fixture.fixtureDate);
    await expect(matchday.getByText(/6:30 pm IST/i)).toBeVisible();
    await expect(report).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Latest result" })).toHaveCount(1);
    await expect(matchday.getByRole("heading", { name: "Latest result" })).toHaveCount(0);
    await expect(matchday.getByRole("link")).toHaveText(/Open Matchday/);
    await expect(matchday.locator("img")).toHaveAttribute("src", new RegExp(`touchline-${theme}\\.png$`));
    expect(await fits()).toBe(true);

    fixture.scheduledAt = "2099-05-22T18:30:00.000Z";
    await page.reload();
    await expect(kickoff).toBeVisible();
    await expect(matchday.getByText("Time to be agreed", { exact: false })).toBeVisible();

    fixture.status = "pending";
    await page.reload();
    await expect(report).toBeVisible();
    await expect(matchday.getByRole("listitem")).toHaveText(["Lineups", "Recorded scorers", "Player ratings"]);
    await expect(kickoff).toHaveCount(0);
    await expect(matchday.getByText("Harbour FC vs North End")).toHaveCount(0);
    await expect(matchday.getByRole("link")).toHaveText(/Open Matchday/);
    expect(await fits()).toBe(true);
  });

  test(`the mobile landing fits at ${width}px in ${theme} and keeps install optional`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(value => localStorage.setItem("gg-ballers-theme", value), theme);
    await page.goto(landing);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(enter(page)).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("Join with an invite", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".uf-stadium img")).toHaveCSS("animation-name", "none");
    await expect(page.locator(".uf-tunnel .uf-door-left")).toHaveCSS("animation-name", "none");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("link", { name: "Get the app" }).click();
    await expect(page.getByText(/open Ballers in Safari/i)).toBeVisible();
    await expect(page.getByText(/open Ballers in Chrome/i)).toBeVisible();
    await page.getByRole("button", { name: "Use in browser" }).click();
    await expect(signIn(page)).toBeVisible();
  });
}

test("entry closes with Back and a direct private link never paints the public landing", async ({ page }) => {
  await page.goto(landing);
  await enter(page).click();
  await expect(signIn(page)).toBeVisible();
  await page.goBack();
  await expect(enter(page)).toBeFocused();
  await page.goto(landing + "&community=" + "f".repeat(64) + "&match=" + "a".repeat(24));
  await expect(signIn(page)).toContainText("Sign in to continue to this match");
  await expect(page.locator(".uf-page")).toHaveCount(0);
  await signIn(page).getByRole("button", { name: "Close sign-in" }).click();
  await expect(enter(page)).toBeVisible();
  expect(new URL(page.url()).searchParams.has("match")).toBe(false);
});

test("an incomplete invitation can be corrected before signing in", async ({ page }) => {
  await page.goto(landing + "#invite=incomplete");
  const retry = page.getByRole("dialog", { name: "Check your invite" });
  await expect(retry).toBeVisible();
  await retry.getByLabel("Invite link or code").fill("e".repeat(64));
  await retry.getByRole("button", { name: "Continue" }).click();
  await expect(signIn(page)).toContainText("your community invitation");
});

test("unknown private destinations wait for explicit access requests and reveal no workspace", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await readyProfile(page);
  const id = "f".repeat(64);
  const target = "/?" + viewer + "&community=" + id + "&match=" + "a".repeat(24);
  let requests = 0;
  let workspaceReads = 0;
  await page.route("**/api/communities/" + id + "/join", route => {
    requests++;
    return route.fulfill({ json: { status: requests === 1 ? "pending" : "declined", name: "Private team" } });
  });
  await page.route("**/api/workspaces/" + id + "/**", route => {
    workspaceReads++;
    return route.abort();
  });
  await page.goto(target);
  await expect(page.getByRole("dialog", { name: "Membership required" })).toBeVisible();
  expect(requests).toBe(0);
  await page.getByRole("button", { name: "Request access" }).click();
  await expect(page.getByRole("dialog", { name: "Awaiting approval" })).toBeVisible();
  await expect(page.getByText("Private team")).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Request access" }).click();
  await expect(page.getByRole("dialog", { name: "Request declined" })).toBeVisible();
  await page.getByRole("button", { name: "Go to communities" }).click();
  await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible();
  expect(workspaceReads).toBe(0);
});
