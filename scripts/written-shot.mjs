// A screenshot of a written page (/work/..., /notes/...), for looking at the layout. No 3D world, so no SwiftShader.
// Usage: node scripts/written-shot.mjs <url> <out.png> [WIDTHxHEIGHT] [full] [wait-ms]
//   node scripts/written-shot.mjs http://localhost:5199/notes/curl-card/ .shots/pages/curl.png 1280x900 full 9000
// "full" takes the whole page instead of the first screen; wait-ms is how long to let a demo play first (default 800).
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { chromium } from "playwright-core";

const [url, out, size = "1280x900", ...rest] = process.argv.slice(2);
if (!url || !out) throw new Error("usage: written-shot.mjs <url> <out.png> [WIDTHxHEIGHT] [full] [wait-ms]");
const [width, height] = size.split("x").map(Number);
const full = rest.includes("full");
const wait = Number(rest.find((r) => /^\d+$/.test(r)) ?? 800);

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true });
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.error(`[page error] ${e.message}`));
  page.on("console", (m) => m.type() === "error" && console.error(`[console] ${m.text()}`));
  page.on("response", (r) => r.status() >= 400 && console.error(`[http ${r.status()}] ${r.url()}`));
  await page.goto(url, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  if (full) {
    // walk down the page so demos that start when seen do start, then come back up
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total; y += height) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(150); }
    await page.evaluate(() => scrollTo(0, 0));
  }
  await page.waitForTimeout(wait);
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out, fullPage: full });
  console.log(`shot -> ${out}`);
} finally {
  await browser.close();
}
