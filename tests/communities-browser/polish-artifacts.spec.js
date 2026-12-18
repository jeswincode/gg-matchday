import { expect, test } from "@playwright/test";

test("capture public landing for review", async ({ page, isMobile }, info) => {
  for (const [width, height] of isMobile ? [[320, 680], [390, 867]] : [[1280, 720], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?e2eRole=guest");
    const hero = page.getByRole("figure", { name: "Floodlit pitch and public scoreboard" });
    await expect(hero.locator(".uf-score")).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Open Ballers", exact: true }).first()).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath(`public-${width}.png`), scale: "css" });
    if (isMobile) continue;
    const nav = page.getByRole("navigation", { name: "Explore Ballers" });
    for (const [label, heading] of [["Matchday", "Matchday"], ["Clubs", "The Clubhouse"], ["Rankings", "Rankings"]]) {
      await nav.getByRole("link", { name: label }).click();
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeInViewport();
    }
    await page.getByRole("link", { name: "Get the app" }).click();
    const install = page.getByRole("region", { name: "Get the app" });
    await expect(install).toBeInViewport();
    await expect(install.getByRole("link")).toHaveAttribute("href", "https://gg-matchday.vercel.app/");
    await expect(install.getByRole("img")).toBeVisible();
    await expect(install.getByText(/Add to Home Screen/i)).toHaveCount(2);
    await page.locator(".uf-example img").evaluateAll(images => Promise.all(images.map(img => {
      img.loading = "eager";
      return img.decode();
    })));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: info.outputPath(`public-${width}-full.png`), scale: "css", fullPage: true });
    await install.getByRole("button", { name: "Use in browser" }).click();
    await expect(page.getByRole("dialog", { name: "Sign in to Ballers" })).toBeVisible();
  }
});
