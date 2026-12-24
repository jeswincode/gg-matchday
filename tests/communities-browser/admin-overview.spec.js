import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

// Admin rights do not require a linked player. Use the suite's existing unlinked
// admin instead of creating a second owner of Player Two before the community
// linked-profile workflow (which intentionally requires a unique ownership link).
const entry = "/?" + new URLSearchParams({
  community: foundingCommunityId, e2eRole: "admin", e2ePlayerId: "unlinked", tab: "home",
});
const emptyCounts = {
  pendingApplications: 0, renewalRisks: 0, leadershipVotes: 0, fixtureRequests: 0, syncFailures: 0,
};

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!isMobile, "Phone Admin overview refinements");
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/communities/me", async route => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ response, json: { ...data, profile: { ...data.profile, username: "sam_patel" } } });
  });
});

async function openAdmin(page) {
  await page.goto(entry);
  await page.locator("#bl-dock-you").tap();
  await page.getByRole("dialog", { name: "You", exact: true }).getByRole("button", { name: "Admin", exact: true }).tap();
  return page.getByRole("region", { name: "Needs attention" });
}

test("the overview shows a clear queue only after both reads complete and keeps all three mobile counts aligned", async ({ page }) => {
  let resolveRequests;
  const pendingRequests = new Promise(resolve => { resolveRequests = resolve; });
  await page.route("**/auth/admin/requests", async route => {
    await pendingRequests;
    await route.fulfill({ json: [] });
  });
  await page.route("**/clubs/admin/overview", route => route.fulfill({ json: { counts: emptyCounts } }));
  let inbox;
  try {
    inbox = await openAdmin(page);
    await expect(inbox.getByText("Checking editor requests…")).toBeVisible();
    await expect(inbox.getByText("All caught up", { exact: true })).toHaveCount(0);
  } finally {
    resolveRequests();
  }
  await expect(inbox.getByText("All caught up", { exact: true })).toBeVisible();
  await expect(inbox.getByText("No pending editor requests or club alerts.")).toBeVisible();

  const grid = page.locator(".admin-overview .admin-kpi-grid");
  const cards = grid.locator(".admin-kpi");
  await expect(cards).toHaveCount(3);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 720 });
    await expect.poll(() => cards.evaluateAll(nodes => {
      const rects = nodes.map(node => node.getBoundingClientRect());
      const container = nodes[0].parentElement.getBoundingClientRect();
      return rects.every(rect =>
        Math.abs(rect.top - rects[0].top) <= 1 &&
        Math.abs(rect.height - rects[0].height) <= 1 &&
        Math.abs(rect.width - rects[0].width) <= 1 &&
        rect.left >= container.left - 1 && rect.right <= container.right + 1 &&
        rect.right <= window.innerWidth + 1);
    })).toBe(true);
  }
});

test("a failed editor request read cannot report all caught up", async ({ page }) => {
  await page.route("**/auth/admin/requests", route => route.fulfill({ status: 503, json: { message: "Requests temporarily unavailable." } }));
  await page.route("**/clubs/admin/overview", route => route.fulfill({ json: { counts: emptyCounts } }));
  const inbox = await openAdmin(page);
  await expect(inbox.getByRole("button", { name: /Editor requests unavailable/ })).toBeVisible();
  await expect(inbox.getByText("All caught up", { exact: true })).toHaveCount(0);
  await inbox.getByRole("button", { name: /Editor requests unavailable/ }).click();
  await expect(page.getByRole("button", { name: "Retry requests" })).toBeVisible();
});

test("unavailable club information or a real club alert is not a clear queue", async ({ page }) => {
  await page.route("**/auth/admin/requests", route => route.fulfill({ json: [] }));
  await page.route("**/clubs/admin/overview", route => route.fulfill({ status: 503, json: { message: "Club status unavailable." } }));
  let inbox = await openAdmin(page);
  await expect(inbox.getByRole("button", { name: /Club status unavailable/ })).toBeVisible();
  await expect(inbox.getByText("All caught up", { exact: true })).toHaveCount(0);

  await page.unroute("**/clubs/admin/overview");
  await page.route("**/clubs/admin/overview", route => route.fulfill({
    json: { counts: { ...emptyCounts, renewalRisks: 2 } },
  }));
  inbox = await openAdmin(page);
  await expect(inbox.getByRole("button", { name: "Contract reviews 2" })).toBeVisible();
  await expect(inbox.getByText("All caught up", { exact: true })).toHaveCount(0);
});

test("mobile editor approvals expose accurate totals and review one person at a time", async ({page}) => {
  const requests = [
    {_id:"65a000000000000000000099", name:"Sam Patel", email:"sam@example.test", createdAt:"2025-01-01"},
    {_id:"65a000000000000000000098", name:"Taylor Fernandes", email:"taylor@example.test"},
  ];
  await page.route("**/auth/admin/requests", route => route.fulfill({json:requests}));
  await page.route("**/auth/admin/editors", route => route.fulfill({json:[{name:"Existing editor", email:"editor@example.test", _id:"65a000000000000000000097"}]}));
  await page.route("**/clubs/admin/overview", route => route.fulfill({json:{counts:{...emptyCounts,renewalRisks:1}}}));
  const inbox = await openAdmin(page);
  await expect(page.getByRole("button",{name:"3 Needs attention"})).toBeVisible();
  await expect(page.getByRole("button",{name:"1 Active editors"})).toBeVisible();
  await inbox.getByRole("button",{name:"Editor requests 2"}).tap();
  const card = page.locator(".admin-approval-card");
  await expect(card.getByText("Sam Patel")).toBeVisible();
  await expect(card.getByText("sam@example.test")).toBeVisible();
  await expect(card.getByText("Requested on")).toHaveCount(0); // account creation != request date
  await expect(card.getByText("Matchday editor",{exact:true})).toBeVisible();
  await page.getByRole("region",{name:"Other requests"}).getByRole("button",{name:/Taylor Fernandes/}).tap();
  await expect(card.getByText("Taylor Fernandes")).toBeVisible();
  let writes=0;
  await page.route("**/auth/admin/requests/*/approve",async route=>{writes++;await route.abort();});
  page.once("dialog", dialog=>dialog.dismiss());
  await card.getByRole("button",{name:"Approve editor"}).tap();
  expect(writes).toBe(0);
  await page.getByRole("group",{name:"Editor access views"}).getByRole("button",{name:"Active editors"}).tap();
  await expect(page.getByText("Existing editor")).toBeVisible();
  await page.getByRole("button",{name:"Admin",exact:true}).tap();
  await expect(page.getByRole("heading",{name:"Admin workspace"})).toBeVisible();
});
