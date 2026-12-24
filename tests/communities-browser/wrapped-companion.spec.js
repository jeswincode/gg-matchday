import { expect, test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";

test("Wrapped leases the original phone Companion without losing dock geometry or skill access", async ({ page }, info) => {
  test.skip(!info.project.name.includes("mobile"), "Wrapped entrance is mobile only.");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    localStorage.setItem("gg-ballers-theme", "dark");
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", gold: false, companion: true }));
  });
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?matches\/pending-votes(?:\?.*)?$/, route => route.fulfill({ json: [] }));
  await page.route(/\/api\/(?:workspaces\/[^/]+\/)?clubs\/home(?:\?.*)?$/, route => route.fulfill({ json: {} }));
  await page.goto("/?" + new URLSearchParams({ community: foundingCommunityId, tab: "home",
    e2eRole: "viewer", e2ePlayerId: "65a000000000000000000002" }));
  const companion = page.getByRole("button", { name: "GG Companion", exact: true });
  const stage = page.locator(".gg-companion-stage");
  const dock = page.getByRole("navigation", { name: "Ballers mobile navigation" });
  await expect(dock).toBeVisible();
  await expect(companion).toBeVisible();
  await expect(companion).toHaveAttribute("data-pose", "stand");
  const kit = await companion.locator(".gg-footballer").getAttribute("data-kit");
  const geometry = await page.evaluate(async () => {
    const { prepareWrappedCompanion } = await import("/src/features/companion/wrappedCompanionBridge.js");
    window.wrappedTestToken = document.querySelector(".gg-companion-token");
    window.wrappedTestSession = prepareWrappedCompanion();
    return window.wrappedTestSession?.getGeometry();
  });
  expect(geometry?.tokenRect.width).toBe(58);
  expect(Math.abs(geometry.y - (await dock.boundingBox()).y)).toBeLessThan(3);
  await expect(stage).toHaveAttribute("data-wrapped", "");
  const kick = await page.evaluate(() => window.wrappedTestSession.kick());
  expect(kick).toEqual({ duration: 2200, contactAt: 1500 });
  await expect(companion.locator(".gg-footballer")).toHaveAttribute("data-action", "wrapped-kick");
  await expect(companion.locator(".gg-footballer")).toHaveAttribute("data-kit", kit);
  await page.evaluate(() => {
    document.getElementById("root").inert = true;
    window.wrappedTestSession.release();
    document.getElementById("root").inert = false;
  });
  await expect(stage).not.toHaveAttribute("data-wrapped", "");
  await expect(companion.locator(".gg-footballer")).not.toHaveAttribute("data-action", "wrapped-kick");
  await expect(companion).toHaveAttribute("data-pose", "stand");
  expect(await page.evaluate(() => window.wrappedTestToken === document.querySelector(".gg-companion-token"))).toBe(true);
  await expect.poll(async () => {
    const actor = await companion.boundingBox();
    const floor = await dock.boundingBox();
    return Math.abs(actor.y + actor.height - floor.y);
  }).toBeLessThan(3);
  // The same actor resumes its ordinary skill command, with no lease left.
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("gg:companion", {
    detail: { type: "skill", quiet: true },
  })));
  await expect(page.locator(".gg-companion-ball")).toBeVisible();
});
