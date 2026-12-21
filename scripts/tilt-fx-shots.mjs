// The redone tilt and shake effects (#21), shot on a fake phone: today, night (tilt right), morning (tilt left), then
// three shakes in turn (snow globe, crack, break apart). Pictures go to .shots/tilt-fx/ (git-ignored), plus one sheet of
// all of them (sheet.png).
//
// Usage: npm run build && node scripts/tilt-fx-shots.mjs [look] [shake]   (default: both)
// Serves dist/ with `vite preview` and draws on this machine's GPU, as tilt-shots.mjs does (its fake sensor, trimmed).
import { mkdirSync, readFileSync } from "node:fs";
import { createLogger, preview } from "vite";
import { openCapture } from "./lib/capture.mjs";

const PORT = Number(process.env.SHOT_PORT ?? 4173);
const URL = `http://localhost:${PORT}/world/?stop=0&tiltprobe`;
const OUT = ".shots/tilt-fx";
const PHONE = { viewport: { width: 430, height: 860 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fakeSensor = () => {
  if (!window.DeviceOrientationEvent) return;
  const f = (window.__fake = { beta: 45, gamma: 0 });
  for (const C of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) if (C) C.requestPermission = () => Promise.resolve("granted");
  setInterval(() => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: f.beta, gamma: f.gamma })), 50);
  window.__shake = async () => {
    for (let i = 0; i < 4; i++) {
      if (i) await new Promise((r) => setTimeout(r, 90));
      window.dispatchEvent(new DeviceMotionEvent("devicemotion", { acceleration: { x: 20, y: 0, z: 0 }, accelerationIncludingGravity: { x: 20, y: 9.8, z: 0 }, interval: 16 }));
    }
  };
};

mkdirSync(OUT, { recursive: true });
const logger = createLogger("warn");
const server = await preview({ customLogger: logger, preview: { port: PORT, strictPort: true } });
const cam = await openCapture({ gpu: true });
const shots = [];
try {
  const ctx = await cam.browser.newContext(PHONE);
  await ctx.addInitScript(fakeSensor);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => !/getFontsForString/.test(e.stack ?? "") && console.error(`[page error] ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load") && console.error(`[console] ${m.text()}`));
  await page.goto(URL, { waitUntil: "load" });
  await page.waitForFunction(() => !!window.__tilt, null, { timeout: 120000 });
  await page.waitForFunction(() => {
    const l = document.querySelector(".loader");
    return !l || l.classList.contains("loader--done");
  }, null, { timeout: 120000 });
  await sleep(3000);
  const shot = async (name, label) => {
    await page.screenshot({ path: `${OUT}/${name}.png` });
    shots.push({ name, label });
    console.log(`shot ${name}`);
  };
  const pose = (p) => page.evaluate((p) => Object.assign(window.__fake, p), p);

  const want = process.argv.slice(2);
  const doLook = !want.length || want.includes("look"), doShake = !want.length || want.includes("shake");
  if (doLook) {
  await shot("1-today", "Level: today");
  await pose({ gamma: 34 });
  await sleep(2500);
  await shot("2-night", "Tilt right: night");
  await pose({ gamma: -34 });
  await sleep(3000);
  await shot("3-morning", "Tilt left: morning");
  await pose({ gamma: 0 });
  await sleep(2500);
  }
  if (doShake) {
  await page.evaluate(() => window.__shake());
  await sleep(900);
  await shot("4-snow", "Shake 1: snow globe");
  await sleep(1600);
  await shot("5-snow-later", "Snow globe, 2.5 s");
  await sleep(5000);

  await page.evaluate(() => window.__shake());
  await sleep(550);
  await shot("6-crack", "Shake 2: crack");
  await sleep(3000);

  await page.evaluate(() => window.__shake());
  await sleep(700);
  await shot("7-burst", "Shake 3: break apart");
  await sleep(1000);
  await shot("8-burst-hang", "Break apart, 1.7 s");
  await sleep(3000);
  await shot("9-rebuilt", "Rebuilt");
  }
  await ctx.close();

  // one sheet with every picture and its label
  const sheet = await cam.browser.newContext({ viewport: { width: 430 * 3 + 40, height: 900 * 3 }, deviceScaleFactor: 0.6 });
  const sp = await sheet.newPage();
  const cells = shots
    .map((s) => `<figure><img src="data:image/png;base64,${readFileSync(`${OUT}/${s.name}.png`).toString("base64")}"><figcaption>${s.label}</figcaption></figure>`)
    .join("");
  await sp.setContent(`<style>body{margin:0;background:#111;color:#fff;font:600 28px system-ui;display:grid;grid-template-columns:repeat(3,430px);gap:10px;padding:10px}figure{margin:0}img{width:430px;display:block}figcaption{padding:6px 0 10px}</style>${cells}`);
  await sp.screenshot({ path: `${OUT}/sheet.png`, fullPage: true });
  await sheet.close();
} finally {
  await cam.close();
  await server.close();
}
