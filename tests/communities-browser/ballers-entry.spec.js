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

test("older Chrome without AbortSignal.any can open Ballers and reach the community picker", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    delete AbortSignal.any;
    delete Array.prototype.toSorted;
  });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  // Verify the public preview and signed-in startup in the same browser.
  await page.goto(landing);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByRole("figure", { name: "Floodlit pitch and public scoreboard" })
    .getByText("E2E Rating Explanation Match")).toBeVisible();
  await readyProfile(page);
  await page.goto(picker);
  await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible();
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  expect(errors).toEqual([]);
});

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

test("the signed-in loader automatically retries when the account request is unavailable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await readyProfile(page);
  let restored = false;
  await page.route("**/api/communities/me", route => restored ? route.fallback() :
    route.fulfill({ status: 503, json: { message: "Unavailable" } }));
  await page.goto(picker);
  await expect(page.getByRole("status")).toHaveText("The server may be starting. We’ll keep trying.", { timeout: 15000 });
  await expect(page.locator(".uf-page, .bl-recovery")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry connection" })).toHaveCount(0);
  restored = true;
  await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible();
});

test("startup fills the pixel word and plays the device reveal before handing off", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await readyProfile(page);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route("**/api/communities/me", async route => {
    await gate;
    await route.fallback();
  });
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const launch = document.querySelector(".bl-launch[data-reveal]");
      if (!launch) return;
      const motion = selector => getComputedStyle(document.querySelector(selector)).animationName;
      document.documentElement.dataset.launchMotion = [
        motion(".bl-launch-word"), motion(".bl-launch-light"), motion(".bl-launch-blackout"),
        motion(".bl-arena-world"), motion(".bl-picker-track"),
      ].join(" ");
      observer.disconnect();
    });
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ["data-reveal"] });
  });
  try {
    await page.goto(picker);
    const fill = page.locator(".bl-launch .bl-pixel-fill");
    await expect(fill).toHaveCSS("animation-name", "bl-loading-sheen");
    await expect(fill).toHaveCSS("clip-path", "inset(0px 42% 0px 0px)");
    await expect(page.locator(".bl-community-page")).toHaveCount(0);
  } finally { release(); }
  await expect(page.locator("html")).toHaveAttribute("data-launch-motion", isMobile
    ? "bl-mobile-word-out bl-mobile-glow none none bl-mobile-plates-in"
    : "bl-word-out bl-floodlight bl-uncover bl-camera-land bl-deck-reveal");
  await expect(page.locator(".bl-launch")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible();
});

test("a slow first read and directory have independent deadlines and open automatically", async ({ page }) => {
  await readyProfile(page);
  await page.clock.install();
  let accounts = 0;
  let directories = 0;
  let releaseAccount, releaseDirectory;
  const account = new Promise(resolve => { releaseAccount = resolve; });
  const directory = new Promise(resolve => { releaseDirectory = resolve; });
  await page.route("**/api/communities/me", async route => {
    accounts++;
    await account;
    await route.fallback();
  });
  await page.route("**/api/communities/directory", async route => {
    directories++;
    await directory;
    await route.continue();
  });
  try {
    await page.goto(picker);
    await expect.poll(() => accounts).toBe(1);
    await expect(page.getByRole("status")).toHaveText("Connecting to Ballers…");
    await page.clock.fastForward(62_000);
    await expect(page.getByRole("status")).toContainText("server may be starting");
    await expect(page.locator(".bl-community-page, .bl-matchday-shell, .bl-recovery")).toHaveCount(0);
    expect(directories).toBe(0);
    releaseAccount();
    await expect.poll(() => directories).toBe(1);
    await page.clock.fastForward(7500);
    await expect(page.locator(".bl-recovery")).toHaveCount(0);
    releaseDirectory();
    await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible();
    expect([accounts, directories]).toEqual([1, 1]);
  } finally { releaseAccount(); releaseDirectory(); }
});

test("temporary API failures recover within their stage without a tap", async ({ page }) => {
  await readyProfile(page);
  let accounts = 0;
  let directories = 0;
  await page.route("**/api/communities/me", route => ++accounts === 1
    ? route.fulfill({ status: 503, json: {} }) : route.fallback());
  await page.route("**/api/communities/directory", route => ++directories === 1
    ? route.abort("connectionreset") : route.continue());
  await page.goto(picker);
  await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible();
  expect([accounts, directories]).toEqual([2, 2]);
});

test("automatic recovery survives exhausted attempts and resumes the exact match without a tap", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 285 });
  const response = await request.get("http://127.0.0.1:5000/api/matches");
  const match = (await response.json()).find(entry => entry.name === "E2E Rating Explanation Match");
  let calls = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route("**/api/communities/me", async route => {
    if (++calls <= 3) return route.fulfill({ status: 503, json: {} });
    await gate;
    await route.continue();
  });
  try {
    await page.goto("/?tab=calendar&match=" + match._id + "&" + viewer);
    await expect(page.getByRole("status")).toHaveText("The server may be starting. We’ll keep trying.", { timeout: 15000 });
    await expect(page.locator(".bl-matchday-shell, .uf-page, .bl-recovery")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Retry connection" })).toHaveCount(0);
    await expect.poll(() => calls, { timeout: 15000 }).toBe(4);
    await page.evaluate(() => {
      for (let i = 0; i < 4; i++) {
        window.dispatchEvent(new Event("focus"));
        window.dispatchEvent(new Event("online"));
        document.dispatchEvent(new Event("visibilitychange"));
      }
    });
    expect(calls).toBe(4);
    await expect(page).toHaveURL(new RegExp("match=" + match._id));
    release();
    await expect(page.getByRole("heading", { name: match.name, exact: true }).last()).toBeVisible();
    expect(calls).toBe(4);
  } finally { release(); }
});

test("startup continues retrying across multiple failed cycles", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await readyProfile(page);
  let attempts = 0;
  await page.route("**/api/communities/me", route => ++attempts <= 6
    ? route.fulfill({ status: 503, json: {} }) : route.fallback());
  test.setTimeout(60_000);
  await page.goto(picker);
  await expect(page.getByRole("status")).toHaveText("The server may be starting. We’ll keep trying.", { timeout: 15000 });
  await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible({ timeout: 40_000 });
  expect(attempts).toBe(7);
  await expect(page.locator(".bl-launch")).toHaveCount(0);
});

test("a directory timeout keeps the animated loading screen and retries automatically", async ({ page }) => {
  await readyProfile(page);
  await page.clock.install();
  let directories = 0;
  await page.route("**/api/communities/directory", route => {
    if (++directories > 1) return route.continue();
  });
  await page.goto(picker);
  await expect.poll(() => directories).toBe(1);
  await page.clock.fastForward(13_000);
  await expect(page.getByRole("status")).toHaveText("The server may be starting. We’ll keep trying.");
  await expect(page.locator(".bl-recovery")).toHaveCount(0);
  await page.clock.fastForward(6000);
  await expect(page.getByRole("heading", { name: "Choose your community" })).toBeVisible();
  expect(directories).toBe(2);
});

test("offline startup resumes on reconnect without dropping the invitation", async ({ page }) => {
  await readyProfile(page);
  let attempts = 0;
  await page.route("**/api/communities/me", async route => {
    if (++attempts > 1) return route.fallback();
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await route.abort();
  });
  await page.goto("/?" + viewer + "&joinCommunity=" + "a".repeat(64));
  await expect(page.getByRole("status")).toHaveText("You’re offline. We’ll keep trying when you’re back online.");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByRole("dialog", { name: "Create or join a community" })).toBeVisible();
  expect(attempts).toBe(2);
});

for (const status of [401, 403]) {
  test(`HTTP ${status} does not enter the connection retry loop`, async ({ page }) => {
    let attempts = 0;
    await page.route("**/api/communities/me", route => {
      attempts++;
      return route.fulfill({ status, json: {} });
    });
    await page.goto("/?" + viewer + "&tab=matches");
    await expect(page.getByRole("dialog", { name: status === 401 ? "Sign in to Ballers" : "Access required" })).toBeVisible();
    await expect(page.locator(".bl-recovery, .bl-matchday-shell, .bl-community-page")).toHaveCount(0);
    expect(attempts).toBe(1);
  });
}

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
    await expect(page.getByRole("status").filter({ hasText: "Connecting to Ballers" })).toBeVisible();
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

test("the account mode survives a refresh and Back returns to the launcher", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(landing);
  await enter(page).click();
  await signIn(page).getByRole("button", { name: "Create account" }).click();
  const create = page.getByRole("dialog", { name: "Create your account" });
  await expect(create).toBeVisible();
  await page.reload();
  await expect(create).toBeVisible();
  await expect(create.getByRole("button", { name: "Create account" })).toHaveAttribute("aria-pressed", "true");
  await create.getByRole("button", { name: "Close sign-in" }).click();
  await expect(enter(page)).toBeVisible();
  await expect(create).toHaveCount(0);
  await expect(signIn(page)).toHaveCount(0);
});

test("removing an active community membership closes the workspace at its requested URL", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await readyProfile(page);
  let removed = false;
  let directories = 0;
  await page.route("**/api/communities/directory", async route => {
    directories++;
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ response, json: removed ? { items: [], next: null } : data });
  });
  const { foundingCommunityId } = await import("../../shared/foundingCommunity.js");
  const target = "/?" + viewer + "&community=" + foundingCommunityId + "&tab=matches";
  await page.goto(target);
  await expect(page.locator(".bl-matchday-shell")).toBeVisible();
  await expect.poll(() => directories).toBeGreaterThanOrEqual(1);
  removed = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("dialog", { name: "Membership required" })).toBeVisible();
  await expect(page.locator(".bl-matchday-shell")).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("community")).toBe(foundingCommunityId);
  await page.getByRole("button", { name: "Go to communities" }).click();
  await expect(page.getByRole("heading", { name: "Start with your community" })).toBeVisible();
  await expect(page.locator(".bl-matchday-shell")).toHaveCount(0);
  await expect(page.locator(".bl-community-plate[aria-current='true']")).toHaveAccessibleName(/Create or join a community/);
  const destination = new URL(page.url());
  expect(destination.searchParams.has("community")).toBe(false);
  expect(destination.searchParams.get("communities")).toBe("1");
});

test("returning to the mobile workspace rechecks organizer access without a reload", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Mobile header actions expose the permission snapshot directly.");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await readyProfile(page);
  let role = "editor";
  let reads = 0;
  await page.route("**/api/auth/me", async route => {
    const response = await route.fetch();
    const data = await response.json();
    reads++;
    await route.fulfill({ response, json: { user: { ...data.user, role } } });
  });
  const { foundingCommunityId } = await import("../../shared/foundingCommunity.js");
  await page.goto("/?" + viewer + "&community=" + foundingCommunityId + "&tab=matches");
  const record = page.getByRole("button", { name: "Record match", exact: true });
  const ballot = page.getByRole("button", { name: "POTM voting", exact: true });
  await expect(record).toBeVisible();
  const firstRead = reads;
  role = "viewer";
  await page.clock.fastForward(16_000);
  await page.evaluate(() => {
    for (let index = 0; index < 4; index++) window.dispatchEvent(new Event("focus"));
  });
  await expect(record).toHaveCount(0);
  await expect(ballot).toBeVisible();
  expect(reads).toBe(firstRead + 1);
  await expect(page.locator(".bl-matchday-shell")).toBeVisible();
});
