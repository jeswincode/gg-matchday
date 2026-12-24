import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

test("the mobile workspace shares unchanged GETs but manual no-store reads reach the server", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium-mobile");
  await page.emulateMedia({ reducedMotion: "reduce" });
  let requests = 0;
  await page.route("**/api/clubs?resource-cache-probe=1", route => route.fulfill({
    json: { sequence: ++requests },
  }));
  await page.goto("/?community=" + foundingCommunityId +
    "&tab=home&e2eRole=viewer&e2ePlayerId=65a000000000000000000002");
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await expect(dock).toBeVisible();
  const values = await page.evaluate(async () => {
    // Exercise the actual API client imported by the workspace. The probe
    // route is intercepted above; no real records are written.
    const { api, invalidateResources } = await import("/src/lib/api.js");
    const path = "/clubs?resource-cache-probe=1";
    const first = api(path);
    const second = api(path);
    invalidateResources(["/stats"]);
    const initial = await Promise.all([first, second]);
    const reused = await api(path);
    const manual = await api(path, { cache: "no-store" });
    return { initial, reused, manual };
  });
  expect(values).toEqual({
    initial: [{ sequence: 1 }, { sequence: 1 }],
    reused: { sequence: 1 },
    manual: { sequence: 2 },
  });
  expect(requests).toBe(2);
  // The read optimization must not alter normal tab navigation.
  await dock.getByRole("button", { name: "Rankings", exact: true }).tap();
  await expect(dock.getByRole("button", { name: "Rankings", exact: true })).toHaveAttribute("aria-current", "page");
  await dock.getByRole("button", { name: "Home", exact: true }).tap();
  await expect(dock.getByRole("button", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
});
