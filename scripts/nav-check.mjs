// Checks the tour's navigation in a real browser: the Next button, a swipe up, a swipe sideways and one wheel gesture
// each move exactly one island, and the page cannot be scrolled by hand.
// Usage: npm run build && node scripts/nav-check.mjs      Env: SHOT_PORT (default 4173), SHOT_OUTDIR (default dist)
import { preview } from "vite";
import { openCapture } from "./lib/capture.mjs";

const PORT = Number(process.env.SHOT_PORT ?? 4173);
const server = await preview({ build: { outDir: process.env.SHOT_OUTDIR ?? "dist" }, preview: { port: PORT, strictPort: true } });
// the machine's own GPU: SwiftShader draws a few frames a second, and the tour camera then takes a minute to arrive
const cam = await openCapture({ gpu: true });
const results = [];
const errors = [];
const watch = (page) => page.on("pageerror", (e) => errors.push(String(e)));
// the card's island, and the page's scroll position as a share of the tour (each step moves it at once)
const title = (page) =>
  page.evaluate(() => {
    const at = window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return `${document.querySelector(".card-title")?.textContent ?? "(no card)"}  [tour at ${(at * 100).toFixed(0)} %]`;
  });
const settle = (page) => page.waitForTimeout(3500);
const ready = async (page) => {
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector(".loader")?.classList.contains("loader--done") ?? true, null, { timeout: 60000 });
  await page.waitForSelector(".dock-next:not([disabled])");
  await page.waitForTimeout(4000); // the opening descent
};
const swipe = (page, dx, dy) =>
  page.evaluate(([dx, dy]) => {
    const t = (x, y) => new Touch({ identifier: 1, target: document.body, clientX: x, clientY: y });
    window.dispatchEvent(new TouchEvent("touchstart", { touches: [t(200, 400)], changedTouches: [t(200, 400)], bubbles: true }));
    window.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: [t(200 + dx, 400 + dy)], bubbles: true }));
  }, [dx, dy]);
try {
  // phone
  const phone = await cam.browser.newContext({ viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true });
  let page = await phone.newPage();
  watch(page);
  await ready(page);
  results.push(["phone: starts at", await title(page)]);
  await page.click(".dock-next");
  await settle(page);
  results.push(["phone: Next button", await title(page)]);
  await swipe(page, 5, -120);
  await settle(page);
  results.push(["phone: swipe up", await title(page)]);
  await swipe(page, -120, 5);
  await settle(page);
  results.push(["phone: swipe left", await title(page)]);
  await swipe(page, 5, 120);
  await settle(page);
  results.push(["phone: swipe down", await title(page)]);
  // flicked up and down, faster than a flight lasts: every flick counts, and it ends where it began
  for (let i = 0; i < 8; i++) {
    await swipe(page, 5, i % 2 ? 120 : -120);
    await page.waitForTimeout(220);
  }
  await settle(page);
  results.push(["phone: 8 flicks up and down, 220 ms apart", await title(page)]);
  results.push(["phone: page overflow", await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)]);
  await phone.close();
  // desktop
  const desk = await cam.browser.newContext({ viewport: { width: 1280, height: 720 } });
  page = await desk.newPage();
  watch(page);
  await ready(page);
  await page.mouse.move(640, 300);
  results.push(["desktop: starts at", await title(page)]);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 100); // one long gesture
  await settle(page);
  results.push(["desktop: one wheel gesture (6 notches at once)", await title(page)]);
  await page.mouse.wheel(0, 100);
  await settle(page);
  results.push(["desktop: next notch", await title(page)]);
  await page.mouse.wheel(0, -100);
  await settle(page);
  results.push(["desktop: notch back", await title(page)]);
  await page.keyboard.press("ArrowRight");
  await settle(page);
  results.push(["desktop: → key", await title(page)]);
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, i % 2 ? -100 : 100);
    await page.waitForTimeout(250);
  }
  await settle(page);
  results.push(["desktop: 12 notches up and down, 250 ms apart", await title(page)]);
  await desk.close();
} finally {
  await cam.close();
  await server.close();
}
console.log(`page errors: ${errors.length}${errors.length ? "\n  " + errors.join("\n  ") : ""}`);
for (const [what, got] of results) console.log(`${what.padEnd(48)} ${got}`);
