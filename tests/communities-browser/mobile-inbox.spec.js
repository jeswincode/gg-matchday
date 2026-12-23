import { test, expect } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const url = panel => "/?" + new URLSearchParams({ tab: "home", panel, community: foundingCommunityId,
  e2eRole: "viewer", e2ePlayerId: "65a000000000000000000002" });
const notice = { id: "one", title: "Team meeting", message: "Read /?tab=home&panel=chat", authorName: "Organizer",
  createdAt: Date.now(), expiresAt: Date.now() + 600000 };
test.skip(({ isMobile }) => !isMobile, "Phone routes only");

test("Messages preserves a draft, retries an isolated send and supports a direct thread", async ({ page }) => {
  let sent = 0;
  const messages = [];
  await page.route("**/chat", async r => {
    if (r.request().method() === "POST") {
      if (!sent++) return r.fulfill({ status: 503, json: { message: "Try again later" } });
      messages.push({ ...notice, name: "Sam", text: r.request().postDataJSON().message });
    }
    await r.fulfill({ json: { messages, messagesRemaining: 3 - messages.length } });
  });
  await page.goto(url("account"));
  await page.locator("#bl-you-messages").click();
  const thread = page.locator("#bl-community-thread");
  await expect(thread).toContainText("No messages yet");
  await thread.click();
  const draft = page.getByRole("textbox", { name: "Message", exact: true });
  await draft.fill("Fixture draft");
  await page.goBack();
  await thread.click();
  await expect(draft).toHaveValue("Fixture draft");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Try again later");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByRole("log")).toContainText("Fixture draft");
  await expect(draft).toHaveValue("");
  await page.reload();
  await expect(page.getByRole("log")).toContainText("Fixture draft");
  await page.getByRole("button", { name: "Back to Messages" }).click();
  await expect(thread).toBeVisible();
  expect(sent).toBe(2);
});

test("Notifications uses server unread state, validates targets and returns from chat", async ({ page }) => {
  let reads = 0;
  const background = [];
  page.on("request", r => { if (/\/(matches|players|news|stats\/seasons)$/.test(new URL(r.url()).pathname)) background.push(r.url()); });
  await page.route("**/notifications", r => r.fulfill({ json: { unread: !reads, notifications: [
    { ...notice, read: !!reads }, { ...notice, id: "two", title: "Another club", message: "/?community=elsewhere&tab=clubs", read: true },
  ] } }));
  await page.route("**/notifications/read-all", r => { reads++; return r.fulfill({ json: { ok: true } }); });
  await page.goto(url("notifications"));
  await expect(page.getByText("Link unavailable in this community.")).toBeVisible();
  await expect.poll(() => reads).toBe(1);
  expect(background).toEqual([]);
  await page.getByRole("button", { name: /Team meeting/ }).click();
  await expect(page).toHaveURL(/panel=chat/);
  await expect(page.getByRole("heading", { name: "Community chat" })).toBeVisible();
  await page.goBack();
  await expect(page.getByText("Team meeting", { exact: true })).toBeVisible();
  expect(reads).toBe(1);
});

test("You displays truthful unread dots and clears them after opening the corresponding feed", async ({ page }) => {
  let reads = 0;
  const now = Date.now();
  const chats = [{ id: "a", name: "Sam", text: "Kickoff update", createdAt: now - 1000, expiresAt: now + 600000 }];
  await page.route("**/chat", r => r.fulfill({ json: { messages: chats, messagesRemaining: 3 } }));
  await page.route("**/notifications", r => r.fulfill({ json: { unread: !reads, notifications: [{ ...notice, message: "Pitch confirmed.", read: !!reads }] } }));
  await page.route("**/notifications/read-all", r => { reads++; return r.fulfill({ json: { ok: true } }); });
  await page.goto(url("account"));
  const chatDot = page.locator("#bl-you-chat-dot");
  const notificationDot = page.locator("#bl-you-notification-dot");
  await expect(chatDot).toBeVisible();
  await expect(notificationDot).toBeVisible();
  await page.locator("#bl-you-messages").click();
  await expect(page.locator("#bl-community-thread")).toContainText("Kickoff update");
  // The preview list isn't a read receipt.
  await page.goBack();
  await expect(chatDot).toBeVisible();
  await page.locator("#bl-you-messages").click();
  await page.locator("#bl-community-thread").click();
  await expect(page.getByRole("log")).toContainText("Kickoff update");
  await page.goBack();
  await page.goBack();
  await expect(page.locator("#bl-you-messages")).toBeVisible();
  await expect(chatDot).toHaveCount(0);
  await expect(notificationDot).toBeVisible();
  await page.locator("#bl-you-notifications").click();
  await expect.poll(() => reads).toBe(1);
  await page.goBack();
  await expect(notificationDot).toHaveCount(0);
  // A new message after the local read cursor becomes unread, even after reload.
  chats.push({ id: "b", name: "Alex", text: "New kickoff", createdAt: now, expiresAt: now + 600000 });
  await page.reload();
  await expect(chatDot).toBeVisible();
  await expect(notificationDot).toHaveCount(0);
});
