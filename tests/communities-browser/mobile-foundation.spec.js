import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

const query = "e2eRole=viewer&e2ePlayerId=65a000000000000000000002";

test("a returning phone opens the remembered community and can still open the picker", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium-mobile");
  await page.emulateMedia({ reducedMotion: "reduce" });
  // A returning member has already completed the mandatory profile setup.
  await page.route("**/api/communities/me", async route => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ response, json: { ...data, profile: { ...data.profile, username: "returning_member" } } });
  });
  await page.goto("/?community=" + foundingCommunityId + "&" + query);

  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await expect(dock).toBeVisible();
  await expect(dock.getByRole("button", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await page.evaluate(() => window.scrollTo(0, 700));
  expect((await dock.boundingBox()).y).toBeLessThan(page.viewportSize().height);

  await page.goto("/?" + query);
  await expect(page).toHaveURL(new RegExp("community=" + foundingCommunityId));
  await expect(dock).toBeVisible();
  await dock.getByRole("button", { name: "You" }).click();
  await page.getByRole("button", { name: "Lifetime Pass", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Account profile settings" });
  await expect(settings.getByText("Coming soon", { exact: true })).toBeVisible();
  await expect(settings.getByText(/across communities/)).toBeVisible();

  await page.goto("/?" + query + "&communities=1");
  await expect(dock).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create or join a community, panel 4", exact: true })).toBeVisible();

  await page.evaluate(() => {
    const preference = Object.keys(localStorage).find(key => key.startsWith("ballers:last-community:"));
    localStorage.setItem(preference, "a".repeat(64));
  });
  await page.goto("/?" + query);
  await expect(page.getByRole("button", { name: "Create or join a community, panel 4", exact: true })).toBeVisible();
  await expect(dock).toHaveCount(0);
});
