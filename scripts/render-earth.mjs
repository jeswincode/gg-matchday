import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route("http://atlas.local/**", async (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (!name) return route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" });
    const file = path.resolve(name);
    if (!file.startsWith(process.cwd() + path.sep)) return route.abort();
    return route.fulfill({
      contentType: name.endsWith("png") ? "image/png" : "text/javascript",
      body: await readFile(file),
    });
  });
  await page.goto("http://atlas.local/");
  const args = process.argv.slice(2);
  for (const name of args.length ? args : ["earth", "region"]) {
    const result = await page.evaluate(async (name) => {
      const canvas = document.createElement("canvas");
      if (name === "landmarks" || name === "quayside") {
        const img = new Image();
        img.src = "/scripts/earth-sources/" + name + ".png";
        await img.decode();
        canvas.width = img.width;
        canvas.height = img.height;
        canvas.getContext("2d").drawImage(img, 0, 0);
      } else {
        const { renderAtlas } = await import("/scripts/earth-geography.mjs");
        canvas.width = name === "region" ? 1728 : 1120;
        canvas.height = name === "region" ? 972 : 1120;
        renderAtlas(canvas.getContext("2d"), name === "region");
      }
      return canvas.toDataURL("image/webp", 0.94).split(",")[1];
    }, name);
    await writeFile("public/earth/" + name + ".webp", Buffer.from(result, "base64"));
  }
} finally {
  await browser.close();
}
