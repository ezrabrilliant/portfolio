// Tilt and shake your phone (#21): the headless checks its plan asks for. Prints one line per check: PASS or FAIL, the
// value, and the limit; exits 1 if any fails. Pictures go to .shots/tilt/ (git-ignored).
//
// Usage: npm run build && node scripts/tilt-shots.mjs [check ...]
//   checks, in order: desktop reduced android still nodata shake flip iphone hidden tour (default: all)
//
// Serves dist/ with `vite preview`, as window-shots.mjs does, and drives system Chrome through scripts/lib/capture.mjs;
// the pixel sums are scripts/lib/pixels.mjs. A phone is a 520x940 page with touch (so `pointer: coarse` matches) at
// ?stop=0&tiltprobe, read through the probe `window.__tilt` (src/world/tilt/Tilt.tsx). Its sensor is a fake, set up
// before the page's own scripts:
//   - `__fake = { on, beta, gamma, jitter }` sends a deviceorientation every 50 ms while `on` (each angle ± `jitter`);
//   - `__shake(peaks, gapMs, a)` sends devicemotion peaks of linear acceleration (a, 0, 0), gravity (a, 9.8, 0);
//   - Android (`perm: "chrome"`, the default): `requestPermission` stays on both constructors, as in Chrome today,
//     wrapped to count calls in `__asked` (or added, answering "granted", where this Chrome lacks it). The page sees an
//     "ask" browser, but not Apple's (no iPhone user agent), so it must listen without a chip. `perm: "none"` deletes it,
//     as on an older Android or Firefox (the "listen" path). iPhone: an iPhone user agent, and both constructors get one
//     that counts calls in `__asked` and answers `__answer`. One tap asks both, so one tap counts 2.
//   - `__marks`: the page time the probe appeared, and when the sensor was first "on" and the chip first showed. The
//     "ms from the probe" checks are these, so a sleep in the script before it asks cannot hide a slow start.
//
// The phone pages draw on this machine's GPU (openCapture({ gpu: true })), at a phone's frame rate. SwiftShader draws
// this page at 2-3 fps with stalls of several seconds, and the world's motion counts at most 0.1 s a frame, so every
// time below (a quake within 0.3 s, floated at +2 s, home at +4 s, down by 12.5 s) would run 3-4 times slow there.
// TILT_SWIFTSHADER=1 runs them on SwiftShader anyway; expect the timed checks to fail. Each phone page notes its renderer
// and frame rate. The tour check runs `npm run shots` (SwiftShader, as the baselines in .shots/main/ were taken) on the
// next port. Env: CHROME (executable), SHOT_PORT (default 4173), SHOT_OUTDIR (dir to serve, default dist),
// TILT_SWIFTSHADER.
//
// Not checkable headless, and so not here: a real sensor and its noise, Apple's own popup, how tilting feels and how
// fast the rest angle follows a hand, walking or scrolling with the phone in hand, landscape, and a cheap phone's GPU.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createLogger, preview } from "vite";
import { openCapture } from "./lib/capture.mjs";
import { openPixels } from "./lib/pixels.mjs";

const PORT = Number(process.env.SHOT_PORT ?? 4173);
const OUTDIR = process.env.SHOT_OUTDIR ?? "dist";
const GPU = process.env.TILT_SWIFTSHADER !== "1";
const BASE = `http://localhost:${PORT}/`;
const URL = `${BASE}?stop=0&tiltprobe`;
const OUT = ".shots/tilt";
const PAGE_TIMEOUT = 120000;
const PHONE = { viewport: { width: 520, height: 940 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true };
/** Safari on an iPhone: the page shows Apple's chip only to an Apple user agent (src/world/tilt/phone.ts, applePrompts). */
const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
/** The chip's words, as the spec has them (src/world/tilt/phone.ts, CHIP_COPY). */
const CHIP = "Tilt your phone — tap to turn on";

const ALL = ["desktop", "reduced", "android", "still", "nodata", "shake", "flip", "iphone", "hidden", "tour"];
const picked = process.argv.slice(2);
const unknown = picked.filter((c) => !ALL.includes(c));
if (unknown.length) throw new Error(`unknown check "${unknown.join(" ")}", expected some of: ${ALL.join(" ")}`);
const want = (c) => !picked.length || picked.includes(c);

let failed = 0;
const show = (v) => (typeof v === "number" ? (Number.isFinite(v) ? String(+v.toFixed(3)) : String(v)) : JSON.stringify(v));
function line(pass, what, value, limit) {
  if (!pass) failed++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${what}: ${show(value)} (limit ${limit})`);
}
const atMost = (what, value, max) => line(value <= max, what, value, `≤ ${max}`);
const atLeast = (what, value, min) => line(value >= min, what, value, `≥ ${min}`);
const equals = (what, value, expected) => line(JSON.stringify(value) === JSON.stringify(expected), what, value, `= ${JSON.stringify(expected)}`);
const note = (s) => console.log(`      ${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Page and console errors from every page, for the last line. */
const errors = [];
/**
 * The 3D text's font lookup (troika, in a worker) asks cdn.jsdelivr.net for glyphs its own fonts lack, and throws
 * "Failed to fetch" when that host cannot be reached: on every page, desktop included, tilt or not. Counted apart.
 */
let fontLookups = 0;
function watch(page, tag) {
  page.on("pageerror", (e) => {
    if (/getFontsForString/.test(e.stack ?? "")) {
      fontLookups++;
      return;
    }
    errors.push(`${tag}: ${e.message}`);
    console.error(`      [${tag} page error] ${e.message}`);
  });
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) {
      errors.push(`${tag}: ${m.text()}`);
      console.error(`      [${tag} console] ${m.text()}`);
    }
  });
}

/** In the page, before its own scripts: the fake sensor, a recorder of the probe, the probe's marks, and a frame counter. */
const fakeSensor = ({ iphone, on, answer, perm }) => {
  // not on the about:blank a new page starts on, which is no secure page and so has no sensor events
  if (!window.DeviceOrientationEvent) return;
  const f = (window.__fake = { on, beta: 45, gamma: 0, jitter: 0 });
  window.__asked = 0;
  window.__answer = answer;
  window.__permOwn = typeof window.DeviceOrientationEvent.requestPermission === "function";
  for (const C of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) {
    if (!C) continue;
    if (iphone) {
      C.requestPermission = () => {
        window.__asked++;
        return Promise.resolve(window.__answer);
      };
    } else if (perm === "none") delete C.requestPermission;
    else {
      const own = C.requestPermission;
      C.requestPermission = () => {
        window.__asked++;
        return typeof own === "function" ? own.call(C) : Promise.resolve("granted");
      };
    }
  }
  const j = () => (Math.random() * 2 - 1) * f.jitter;
  setInterval(() => {
    if (f.on) window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: f.beta + j(), gamma: f.gamma + j() }));
  }, 50);
  window.__shake = async (peaks, gapMs, a) => {
    for (let i = 0; i < peaks; i++) {
      if (i) await new Promise((r) => setTimeout(r, gapMs));
      window.dispatchEvent(new DeviceMotionEvent("devicemotion", { acceleration: { x: a, y: 0, z: 0 }, accelerationIncludingGravity: { x: a, y: 9.8, z: 0 }, interval: 16 }));
    }
  };
  // every 50 ms for `ms`: page time since the start, the signal, the flip and the balls
  window.__rec = (ms) =>
    new Promise((res) => {
      const t0 = performance.now(), rows = [];
      const id = setInterval(() => {
        const p = window.__tilt;
        const t = performance.now() - t0;
        if (p) rows.push({ t, s: p.signal(), flip: p.sensor().flip, balls: p.balls() });
        if (t >= ms) {
          clearInterval(id);
          res(rows);
        }
      }, 50);
    });
  // The moment the probe appears, and the first moment after it that the sensor is on or the chip shows, all in page
  // time. The timed checks read these, so whatever the script does before it asks (open's frame-rate note sleeps 1 s)
  // cannot hide a slow start. Tilt.tsx deletes __tilt on unmount; `configurable` lets it, and a later set is plain.
  const marks = (window.__marks = {});
  let probeValue;
  Object.defineProperty(window, "__tilt", {
    configurable: true,
    enumerable: true,
    get: () => probeValue,
    set(v) {
      probeValue = v;
      if (!v || marks.probe !== undefined) return;
      marks.probe = performance.now();
      const id = setInterval(() => {
        const t = performance.now();
        if (marks.on === undefined && probeValue?.sensor().state === "on") marks.on = t;
        if (marks.chip === undefined && document.querySelector(".tilt-chip")) marks.chip = t;
        if (marks.on !== undefined || marks.chip !== undefined || t - marks.probe > 10000) clearInterval(id);
      }, 2);
    },
  });
  window.__frames = 0;
  const tick = () => {
    window.__frames++;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

/** A phone page with the fake sensor; it records any request for the lazy Tilt chunk. */
async function phone(cam, tag, { iphone = false, on = true, answer = "granted", perm = "chrome", context = {} } = {}) {
  const ctx = await cam.browser.newContext({ ...PHONE, ...(iphone ? { userAgent: IPHONE_UA } : {}), ...context });
  ctx.setDefaultTimeout(PAGE_TIMEOUT);
  await ctx.addInitScript(fakeSensor, { iphone, on, answer, perm });
  const page = await ctx.newPage();
  watch(page, tag);
  const tiltReq = [];
  page.on("request", (r) => /\/assets\/Tilt-/.test(r.url()) && tiltReq.push(r.url()));
  return { ctx, page, tiltReq };
}

/** Load the phone page and wait for the probe; notes the renderer and the frame rate the first time. */
let noted = false;
async function open(page) {
  await page.goto(URL, { waitUntil: "load" });
  await probe(page);
  if (!noted) {
    noted = true;
    const f0 = await page.evaluate(() => window.__frames);
    await sleep(1000);
    const info = await page.evaluate((f0) => {
      const g = document.querySelector("canvas")?.getContext("webgl2");
      const e = g?.getExtension("WEBGL_debug_renderer_info");
      return { fps: window.__frames - f0, renderer: e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "unknown", coarse: matchMedia("(pointer: coarse)").matches };
    }, f0);
    note(`phone pages draw with ${info.renderer}, at ${info.fps} frames in the first second after the probe; pointer: coarse ${info.coarse}`);
  }
}
const probe = (page) => page.waitForFunction(() => !!window.__tilt, null, { timeout: 90000 });
const state = (page) => page.evaluate(() => window.__tilt.sensor().state);
/** Milliseconds until `fn(arg)` holds in the page, polled every 10 ms, or Infinity after `ms`. */
async function within(page, fn, arg, ms) {
  const t0 = Date.now();
  return page.waitForFunction(fn, arg, { polling: 10, timeout: ms }).then(() => Date.now() - t0, () => Infinity);
}
/**
 * Page milliseconds from the moment the probe appeared until the page first saw `mark` ("on" or "chip"), from
 * fakeSensor's marks; Infinity if it had not come 10 s after the probe. Waits for it, but measures nothing itself.
 */
function sinceProbe(page, mark) {
  return page.evaluate(async (mark) => {
    const m = window.__marks;
    while (m[mark] === undefined && performance.now() - m.probe <= 10000) await new Promise((r) => setTimeout(r, 10));
    return m[mark] === undefined ? Infinity : m[mark] - m.probe;
  }, mark);
}
const chipShown = (page) => page.evaluate(() => !!document.querySelector(".tilt-chip"));

/** As capture.mjs waits before a shot: the canvas, the loader gone, the fonts, then `settle`. */
async function ready(page, settle = 2500) {
  await page.waitForSelector("canvas", { state: "attached" });
  await page.waitForFunction(() => {
    const l = document.querySelector(".loader");
    return !l || l.classList.contains("loader--done");
  });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await sleep(settle);
}

/** In the page: the hero island's ball (the one nearest the hero's title), its screen point, and the signal. */
const heroBall = () => {
  const p = window.__tilt;
  const near = (b) => Math.hypot(b.home.x - p.title.x, b.home.z - p.title.z);
  const b = p.balls().reduce((a, c) => (near(c) < near(a) ? c : a));
  return { ...b, px: p.screen(b.pos), s: p.signal() };
};

/** In the page: set the fake's pose, then sample the hero ball every 100 ms for `ms`. */
const rollFor = async ([pose, ms]) => {
  const p = window.__tilt;
  const near = (b) => Math.hypot(b.home.x - p.title.x, b.home.z - p.title.z);
  const hero = () => p.balls().reduce((a, c) => (near(c) < near(a) ? c : a));
  const b0 = hero(), s0 = p.screen(b0.pos);
  Object.assign(window.__fake, pose);
  const rows = [];
  for (let t = 100; t <= ms; t += 100) {
    await new Promise((r) => setTimeout(r, 100));
    const b = hero(), s = p.screen(b.pos), g = p.signal();
    rows.push({ t, moved: Math.hypot(b.pos.x - b0.pos.x, b.pos.z - b0.pos.z), dx: s.x - s0.x, dy: s.y - s0.y, slope: Math.hypot(g.x, g.z) });
  }
  return rows;
};
const most = (rows, k) => rows.reduce((m, r) => Math.max(m, r[k]), -Infinity);
const least = (rows, k) => rows.reduce((m, r) => Math.min(m, r[k]), Infinity);

/** Whether two client rects overlap (a shared edge is not an overlap). */
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
/** In the page: the chip's box and the boxes it must stay clear of. */
const boxes = () => {
  const r = (el) => {
    const b = el.getBoundingClientRect();
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
  };
  const chip = document.querySelector(".tilt-chip");
  const others = {}, absent = [];
  for (const sel of [".hud-steps", ".mc-rest", ".mc-buttons"]) {
    const el = document.querySelector(sel);
    if (el && el.getClientRects().length) others[sel] = r(el);
    else absent.push(sel);
  }
  return { chip: chip && r(chip), others, absent };
};
function clearOf(where, b) {
  const hits = Object.entries(b.others).filter(([, o]) => b.chip && overlaps(b.chip, o)).map(([sel]) => sel);
  const gaps = Object.entries(b.others).map(([sel, o]) => `${sel} ${Math.round(Math.max(o.top - b.chip.bottom, b.chip.top - o.bottom))} px`);
  line(!!b.chip && !hits.length, `iphone: ${where}, the chip's box intersects none of ${Object.keys(b.others).join(", ") || "(none shown)"}`, hits.length ? hits : b.chip ? "none" : "no chip", "none");
  if (b.chip) note(`chip ${Math.round(b.chip.left)},${Math.round(b.chip.top)} to ${Math.round(b.chip.right)},${Math.round(b.chip.bottom)}; vertical gaps: ${gaps.join(", ")}; not on the page: ${b.absent.join(", ") || "none"} (the arrows, .hud-steps, are for a desktop tour only)`);
}

function runShots(port) {
  return new Promise((res) => {
    const child = spawn("npm run shots", { shell: true, stdio: "inherit", env: { ...process.env, SHOT_PORT: String(port), SHOT_OUTDIR: OUTDIR } });
    child.on("exit", (code) => res(code ?? 1));
    child.on("error", () => res(1));
  });
}

mkdirSync(OUT, { recursive: true });
// the GTID island asks /api, which `vite preview` proxies to a server that is not running: its errors would bury the lines
const logger = createLogger();
const logError = logger.error;
logger.error = (msg, opts) => !String(msg).includes("http proxy error") && logError(msg, opts);
const server = await preview({ customLogger: logger, build: { outDir: OUTDIR }, preview: { port: PORT, strictPort: true } });
let cam, px;
try {
  cam = await openCapture({ gpu: GPU });
  px = await openPixels();

  // 1. A desktop loads none of it.
  if (want("desktop")) {
    console.log("\n== 1. desktop: 1280x720, no touch ==");
    const ctx = await cam.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    ctx.setDefaultTimeout(PAGE_TIMEOUT);
    try {
      const page = await ctx.newPage();
      watch(page, "desktop");
      const tiltReq = [];
      page.on("request", (r) => /\/assets\/Tilt-/.test(r.url()) && tiltReq.push(r.url()));
      await page.goto(URL, { waitUntil: "load" });
      await ready(page, 3000);
      equals("desktop: requests for a Tilt- asset", tiltReq.length, 0);
      equals('desktop: "__tilt" in window', await page.evaluate(() => "__tilt" in window), false);
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  // 2. Reduced motion: an iPhone that would show the chip loads nothing and shows nothing.
  if (want("reduced")) {
    console.log("\n== 2. reduced motion: an iPhone (520x940, touch), reducedMotion: reduce ==");
    const { ctx, page, tiltReq } = await phone(cam, "reduced", { iphone: true, on: false, context: { reducedMotion: "reduce" } });
    try {
      await page.goto(URL, { waitUntil: "load" });
      await ready(page, 3000);
      note(`prefers-reduced-motion matches: ${await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)}; pointer: coarse ${await page.evaluate(() => matchMedia("(pointer: coarse)").matches)}`);
      equals("reduced: requests for a Tilt- asset", tiltReq.length, 0);
      equals("reduced: .tilt-chip elements", await page.locator(".tilt-chip").count(), 0);
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  // 3. Android: on at once; a roll to the right rolls the hero ball right, and the top edge down rolls it away.
  if (want("android")) {
    console.log("\n== 3. android: Chrome, with requestPermission and no popup ==");
    const { ctx, page } = await phone(cam, "android");
    try {
      await open(page);
      note(`requestPermission on the page: ${await page.evaluate(() => typeof DeviceOrientationEvent.requestPermission)} (Chrome's own: ${await page.evaluate(() => window.__permOwn)})`);
      atMost('android: ms from the probe until the state is "on" (page time)', await sinceProbe(page, "on"), 2000);
      await sleep(1000); // the rest: beta 45, gamma 0
      const roll = await page.evaluate(rollFor, [{ gamma: 20 }, 2000]);
      const hit = roll.find((r) => r.moved >= 0.5 && r.dx >= 10 && r.slope > 0.15);
      line(!!hit, "android: gamma 20, sampled every 100 ms for 2 s: a sample with the hero ball moved ≥ 0.5 blocks, its screen x +10 px or more and the slope > 0.15",
        hit ?? { moved: most(roll, "moved"), dx: most(roll, "dx"), slope: most(roll, "slope") }, "one such sample");
      note(`peaks over the 2 s: moved ${show(most(roll, "moved"))} blocks, screen x ${show(most(roll, "dx"))} px, slope ${show(most(roll, "slope"))} (the maths: 0.197); first such sample at ${hit ? hit.t : "-"} ms`);
      await page.screenshot({ path: `${OUT}/android-tilt.png` });
      await page.reload({ waitUntil: "load" });
      await probe(page);
      await page.waitForFunction(() => window.__tilt.sensor().state === "on", null, { timeout: 5000 });
      await sleep(1000);
      const tip = await page.evaluate(rollFor, [{ beta: 33 }, 2000]);
      atMost("android: after a reload, beta 45 then 33 (the top edge down): the hero ball's screen y change within 2 s, px", least(tip, "dy"), -10);
      note(`peaks: moved ${show(most(tip, "moved"))} blocks, slope ${show(most(tip, "slope"))}`);
      equals("android: .tilt-chip elements, 3 s after the reload's probe", await page.locator(".tilt-chip").count(), 0);
      equals("android: requestPermission calls (no popup asked)", await page.evaluate(() => window.__asked), 0);
    } finally {
      await ctx.close().catch(() => {});
    }
    {
      // an older Android or Firefox: no requestPermission at all, so the page takes the "listen" path
      const { ctx, page } = await phone(cam, "android-listen", { perm: "none" });
      try {
        await open(page);
        atMost('android, no requestPermission: ms from the probe until the state is "on" (page time)', await sinceProbe(page, "on"), 2000);
        await sleep(1500);
        equals("android, no requestPermission: .tilt-chip elements 1.5 s after it is on", await page.locator(".tilt-chip").count(), 0);
      } finally {
        await ctx.close().catch(() => {});
      }
    }
  }

  // 4. A phone held still, with a hand's tremor: nothing moves.
  if (want("still")) {
    console.log("\n== 4. still: 6 s at beta 45 ± 1.5°, gamma 0 ± 1.5° ==");
    const { ctx, page } = await phone(cam, "still");
    try {
      await open(page);
      await page.waitForFunction(() => window.__tilt.sensor().state === "on", null, { timeout: 5000 });
      await sleep(1000); // the rest is taken from the first reading, exactly 45 and 0
      const home = await page.evaluate(heroBall);
      note(`before the tremor, the hero ball rests ${show(Math.hypot(home.pos.x - home.home.x, home.pos.y - home.home.y, home.pos.z - home.home.z))} blocks from its home (where physics settled it)`);
      const rows = await page.evaluate(() => {
        window.__fake.jitter = 1.5;
        return window.__rec(6000);
      });
      let worst = 0, far = 0;
      const near = (b) => Math.hypot(b.home.x - home.home.x, b.home.z - home.home.z) < 1e-6;
      for (const r of rows) {
        const s = r.s;
        worst = Math.max(worst, Math.abs(s.x), Math.abs(s.z), Math.abs(s.leanX), Math.abs(s.leanZ), Math.abs(s.lift), s.lifting ? 1 : 0, s.quakes);
        const b = r.balls.find(near);
        far = Math.max(far, Math.hypot(b.pos.x - b.home.x, b.pos.y - b.home.y, b.pos.z - b.home.z));
      }
      equals(`still: the largest signal value over ${rows.length} samples (x, z, leanX, leanZ, lift, lifting, quakes)`, worst, 0);
      atMost("still: the hero ball's largest distance from its home, blocks", far, 0.02);
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  // 5. A phone that sends nothing goes quiet.
  if (want("nodata")) {
    console.log("\n== 5. nodata: no readings ==");
    // Chrome with its sensors blocked, or a Chromium touch laptop with none: requestPermission, no popup, no data. It
    // must do nothing and show nothing, at any moment. Then the same without requestPermission (the "listen" path).
    for (const [perm, who] of [["chrome", "nodata"], ["none", "nodata, no requestPermission"]]) {
      const { ctx, page } = await phone(cam, `nodata-${perm}`, { on: false, perm });
      try {
        await page.goto(URL, { waitUntil: "load" });
        await probe(page);
        await sleep(2500);
        const s = await page.evaluate(() => window.__tilt.sensor());
        equals(`${who}: 2.5 s after the probe, the state`, s.state, "off");
        equals(`${who}: listening`, s.listening, false);
        equals(`${who}: .tilt-chip elements`, await page.locator(".tilt-chip").count(), 0);
        equals(`${who}: the chip ever shown since the probe`, await page.evaluate(() => window.__marks.chip !== undefined), false);
        equals(`${who}: requestPermission calls`, await page.evaluate(() => window.__asked), 0);
      } finally {
        await ctx.close().catch(() => {});
      }
    }
  }

  // 6. A shake: one quake, the title tumbles and is whole again; no second one too soon, none from small knocks, none
  // with the map open.
  if (want("shake")) {
    console.log("\n== 6. shake ==");
    const { ctx, page } = await phone(cam, "shake");
    try {
      await open(page);
      await page.waitForFunction(() => window.__tilt.sensor().state === "on", null, { timeout: 5000 });
      await sleep(3000);
      const title = await page.evaluate(() => window.__tilt.screen(window.__tilt.title));
      const W = 520, H = 940, bw = Math.round(0.5 * W), bh = Math.round(0.12 * H);
      const box = { x: Math.max(0, Math.min(W - bw, Math.round(title.x - bw / 2))), y: Math.max(0, Math.min(H - bh, Math.round(title.y - bh / 2))), w: bw, h: bh };
      note(`the title's middle on screen: (${show(title.x)}, ${show(title.y)}); box ${box.w}x${box.h} at ${box.x},${box.y}`);
      await page.screenshot({ path: `${OUT}/before.png` });
      const t0 = Date.now();
      const q = await page.evaluate(async () => {
        const p = window.__tilt, t0 = performance.now();
        await window.__shake(3, 100, 15);
        const sent = performance.now() - t0;
        while (performance.now() - t0 < 2000) {
          if (p.signal().quakes >= 1) return { ms: performance.now() - t0, sent, quakes: p.signal().quakes };
          await new Promise((r) => setTimeout(r, 5));
        }
        return { ms: Infinity, sent, quakes: p.signal().quakes };
      });
      const tq = Date.now();
      equals("shake: shake(3, 100, 15) makes quakes", q.quakes, 1);
      atMost("shake: ms from the first peak until quakes is 1", q.ms, 300);
      note(`the three peaks took ${show(q.sent)} ms to send; the quake came ${show(q.ms - q.sent)} ms after the last`);
      await sleep(Math.max(0, t0 + 1000 - Date.now()));
      await page.evaluate(() => void window.__shake(3, 100, 15)); // a second shake 1 s after the first: in the cooldown
      await sleep(Math.max(0, tq + 1200 - Date.now()));
      await page.screenshot({ path: `${OUT}/quake-1.2s.png` });
      await sleep(300);
      equals("shake: quakes after a second shake 1 s after the first", await page.evaluate(() => window.__tilt.signal().quakes), 1);
      await sleep(Math.max(0, tq + 8000 - Date.now()));
      await page.screenshot({ path: `${OUT}/quake-8s.png` });
      atLeast(`shake: before.png vs quake-1.2s.png in the box, mean difference`, await px.meanDiff(`${OUT}/before.png`, `${OUT}/quake-1.2s.png`, box), 4);
      atMost(`shake: before.png vs quake-8s.png in the box, mean difference`, await px.meanDiff(`${OUT}/before.png`, `${OUT}/quake-8s.png`, box), 3);
      await px.crop(`${OUT}/before.png`, { ...box, scale: 2 }, `${OUT}/before-box-x2.png`);
      await px.crop(`${OUT}/quake-1.2s.png`, { ...box, scale: 2 }, `${OUT}/quake-1.2s-box-x2.png`);
      await px.crop(`${OUT}/quake-8s.png`, { ...box, scale: 2 }, `${OUT}/quake-8s-box-x2.png`);
      const knocks = await page.evaluate(async () => {
        for (let i = 0; i < 10; i++) {
          await window.__shake(1, 0, 6);
          await new Promise((r) => setTimeout(r, 500));
        }
        return window.__tilt.signal().quakes;
      });
      equals("shake: quakes after 5 s of single 6 m/s² knocks every 500 ms", knocks, 1);
      await page.click('button[aria-label="Island map"]');
      const mapOpen = await within(page, () => !!document.querySelector('.map-overlay[aria-label="Island map"]'), null, 5000);
      note(`the map opened after ${mapOpen} ms; the last shake was over 8 s ago (cooldown 3 s)`);
      const withMap = await page.evaluate(async () => {
        await window.__shake(3, 100, 15);
        await new Promise((r) => setTimeout(r, 500));
        return window.__tilt.signal().quakes;
      });
      equals("shake: quakes after a shake with the map open", withMap, 1);
      await page.keyboard.press("Escape");
      await within(page, () => !document.querySelector(".map-overlay"), null, 5000);
      await sleep(3200); // that shake started a cooldown of its own, though it was dropped
      const after = await page.evaluate(async () => {
        await window.__shake(3, 100, 15);
        await new Promise((r) => setTimeout(r, 300));
        return window.__tilt.signal().quakes;
      });
      equals("shake: with the map closed again, a shake makes quakes", after, 2);
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  // 7. Upside down: everything loose floats up and comes back, and comes back by itself after 12 s.
  if (want("flip")) {
    console.log("\n== 7. flip: upside down ==");
    const { ctx, page } = await phone(cam, "flip");
    try {
      await open(page);
      await page.waitForFunction(() => window.__tilt.sensor().state === "on", null, { timeout: 5000 });
      await sleep(1500);
      const start = await page.evaluate(() => window.__tilt.balls());
      const t0 = Date.now();
      await page.evaluate(() => (window.__fake.beta = -90));
      atMost("flip: beta −90, ms until flip is true", await within(page, () => window.__tilt.sensor().flip, null, 2000), 500);
      await sleep(Math.max(0, t0 + 2000 - Date.now()));
      const up = await page.evaluate(() => ({ s: window.__tilt.signal(), balls: window.__tilt.balls() }));
      await page.screenshot({ path: `${OUT}/flip.png` });
      atLeast("flip: lift at +2 s", up.s.lift, 0.99);
      equals("flip: balls held at +2 s", up.balls.map((b) => b.held), start.map(() => true));
      atLeast("flip: the least rise of a ball above where it started at +2 s, blocks", Math.min(...up.balls.map((b, i) => b.pos.y - start[i].pos.y)), 2.9);
      const t1 = Date.now();
      await page.evaluate(() => (window.__fake.beta = 45));
      await sleep(Math.max(0, t1 + 4000 - Date.now()));
      const down = await page.evaluate(() => ({ s: window.__tilt.signal(), balls: window.__tilt.balls() }));
      equals("flip: beta 45 again, lift at +4 s", down.s.lift, 0);
      equals("flip: balls held at +4 s", down.balls.filter((b) => b.held).length, 0);
      atMost("flip: the largest distance of a ball from its home at +4 s, blocks",
        Math.max(...down.balls.map((b) => Math.hypot(b.pos.x - b.home.x, b.pos.y - b.home.y, b.pos.z - b.home.z))), 0.05);
      await sleep(1000);
      const rows = await page.evaluate(() => {
        window.__fake.beta = -90;
        return window.__rec(16000);
      });
      const flipped = rows.findIndex((r) => r.flip);
      const rose = rows.findIndex((r) => r.s.lifting);
      const stop = rose < 0 ? -1 : rows.findIndex((r, i) => i > rose && !r.s.lifting);
      const settled = stop < 0 ? -1 : rows.findIndex((r, i) => i >= stop && r.s.lift === 0);
      const still = flipped >= 0 && rows.slice(flipped).every((r) => r.flip);
      note(`held upside down: flip from ${flipped < 0 ? "-" : Math.round(rows[flipped].t)} ms, floating from ${rose < 0 ? "-" : Math.round(rows[rose].t)} ms (${rows.length} samples)`);
      atMost("flip: held upside down 16 s, ms until lifting is false again", stop < 0 ? Infinity : rows[stop].t, 12500);
      atMost("flip: and until lift is 0, ms", settled < 0 ? Infinity : rows[settled].t, 15800);
      equals("flip: still upside down throughout", still, true);
      await page.evaluate(() => (window.__fake.beta = 45));
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  // 8. The iPhone: the chip, out of the way, and every answer to it.
  if (want("iphone")) {
    console.log("\n== 8. iphone: a phone that asks first ==");
    {
      const { ctx, page } = await phone(cam, "iphone", { iphone: true, on: false });
      try {
        await open(page);
        atMost("iphone: ms from the probe until .tilt-chip shows (page time)", await sinceProbe(page, "chip"), 2000);
        equals("iphone: the chip's words", await page.evaluate(() => document.querySelector(".tilt-chip .hud-chip")?.textContent), CHIP);
        equals("iphone: __asked before any tap", await page.evaluate(() => window.__asked), 0);
        clearOf("in the tour", await page.evaluate(boxes));
        await page.screenshot({ path: `${OUT}/iphone-chip.png` });
        await page.click('button[aria-label="Island map"]');
        await within(page, () => !!document.querySelector(".map-overlay"), null, 5000);
        equals("iphone: with the map open, .tilt-chip elements", await page.locator(".tilt-chip").count(), 0);
        await page.keyboard.press("Escape");
        await within(page, () => !document.querySelector(".map-overlay"), null, 5000);
        equals("iphone: with the map closed again, .tilt-chip elements", await page.locator(".tilt-chip").count(), 1);
        await page.tap(".mc-rest-zone");
        const play = await within(page, () => document.documentElement.classList.contains("world-playing"), null, 20000);
        line(Number.isFinite(play), "iphone: a tap on the resting stick enters Play", Number.isFinite(play) ? `after ${play} ms` : "not within 20 s", "enters");
        await sleep(1500);
        clearOf("in Play", await page.evaluate(boxes));
        const top = await page.evaluate(() => {
          const b = document.querySelector(".tilt-chip .hud-chip")?.getBoundingClientRect();
          return !!b && !!document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest(".tilt-chip");
        });
        equals("iphone: in Play, the chip is what a tap at its middle reaches", top, true);
        await page.screenshot({ path: `${OUT}/iphone-play.png` });
        await page.tap(".tilt-chip .hud-chip");
        await sleep(300);
        equals("iphone: one tap: __asked (both sensor types are asked)", await page.evaluate(() => window.__asked), 2);
        equals("iphone: after the tap, .tilt-chip elements", await page.locator(".tilt-chip").count(), 0);
        await page.evaluate(() => (window.__fake.on = true));
        atMost('iphone: readings after the grant: ms until the state is "on"', await within(page, () => window.__tilt.sensor().state === "on", null, 3000), 3000);
      } finally {
        await ctx.close().catch(() => {});
      }
    }
    {
      const { ctx, page } = await phone(cam, "iphone-denied", { iphone: true, on: false, answer: "denied" });
      try {
        await open(page);
        await page.waitForSelector(".tilt-chip", { timeout: 5000 });
        await page.tap(".tilt-chip .hud-chip");
        await sleep(300);
        equals("iphone: denied: after the tap, .tilt-chip elements", await page.locator(".tilt-chip").count(), 0);
        equals('iphone: denied: localStorage["voxel.tilt"]', await page.evaluate(() => localStorage.getItem("voxel.tilt")), "off");
        await page.reload({ waitUntil: "load" });
        await probe(page);
        await sleep(3000);
        equals("iphone: denied: 3 s after a reload, .tilt-chip elements", await page.locator(".tilt-chip").count(), 0);
      } finally {
        await ctx.close().catch(() => {});
      }
    }
    {
      const { ctx, page } = await phone(cam, "iphone-dismissed", { iphone: true, on: false });
      try {
        await open(page);
        await page.waitForSelector(".tilt-chip", { timeout: 5000 });
        await page.tap(".tilt-chip .hud-icon");
        await sleep(300);
        equals("iphone: ×: .tilt-chip elements", await page.locator(".tilt-chip").count(), 0);
        equals("iphone: ×: __asked", await page.evaluate(() => window.__asked), 0);
        equals('iphone: ×: localStorage["voxel.tilt"]', await page.evaluate(() => localStorage.getItem("voxel.tilt")), "off");
      } finally {
        await ctx.close().catch(() => {});
      }
    }
    {
      const { ctx, page } = await phone(cam, "iphone-unanswered", { iphone: true, on: false });
      try {
        await open(page);
        await page.waitForSelector(".tilt-chip", { timeout: 5000 });
        await page.reload({ waitUntil: "load" });
        await probe(page);
        atMost("iphone: unanswered: after a reload, ms from the probe until .tilt-chip shows again (page time)", await sinceProbe(page, "chip"), 3000);
      } finally {
        await ctx.close().catch(() => {});
      }
    }
    {
      const { ctx, page } = await phone(cam, "iphone-granted", { iphone: true, on: true });
      try {
        await ctx.addInitScript(() => {
          window.__chipSeen = false;
          new MutationObserver(() => (window.__chipSeen ||= !!document.querySelector(".tilt-chip"))).observe(document, { childList: true, subtree: true });
        });
        await open(page);
        await sleep(3000);
        equals("iphone: a remembered grant: the chip ever shown", await page.evaluate(() => window.__chipSeen), false);
        equals("iphone: a remembered grant: the state", await state(page), "on");
      } finally {
        await ctx.close().catch(() => {});
      }
    }
    {
      const { ctx, page } = await phone(cam, "iphone-320", { iphone: true, on: false, context: { viewport: { width: 320, height: 568 } } });
      try {
        await open(page);
        await page.waitForSelector(".tilt-chip", { timeout: 5000 });
        const fit = await page.evaluate(() => {
          const r = (s) => document.querySelector(s).getBoundingClientRect();
          const row = r(".tilt-chip"), x = r(".tilt-chip .hud-icon"), words = document.querySelector(".tilt-chip span");
          return { width: document.documentElement.clientWidth, left: row.left, right: row.right, xLeft: x.left, xRight: x.right, cut: words.scrollWidth > words.clientWidth };
        });
        note(`a 320 px wide screen (clientWidth ${fit.width}): the row runs ${show(fit.left)} to ${show(fit.right)} px, the × ${show(fit.xLeft)} to ${show(fit.xRight)} px; the words are cut with "…": ${fit.cut}`);
        line(fit.width === 320 && fit.left >= 0 && fit.right <= 320 && fit.xRight <= 320, "iphone: on a 320 px wide screen the chip and its × lie inside it", { left: fit.left, right: fit.right, xRight: fit.xRight }, "0 to 320 px");
        await page.screenshot({ path: `${OUT}/iphone-320.png` });
      } finally {
        await ctx.close().catch(() => {});
      }
    }
  }

  // 9. A hidden tab stops listening, and starts again when it is visible.
  if (want("hidden")) {
    console.log("\n== 9. hidden tab ==");
    const { ctx, page } = await phone(cam, "hidden");
    try {
      await open(page);
      await page.waitForFunction(() => window.__tilt.sensor().state === "on", null, { timeout: 5000 });
      const set = (hidden) => page.evaluate((hidden) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event("visibilitychange"));
        return window.__tilt.sensor().listening;
      }, hidden);
      equals("hidden: hidden, listening", await set(true), false);
      equals("hidden: visible again, listening", await set(false), true);
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  // 10. The tour, unchanged: every stop against main's pictures (the hero island's new ball is the one change).
  if (want("tour")) {
    console.log(`\n== 10. tour unchanged: npm run shots (port ${PORT + 1}) against .shots/main/ ==`);
    const code = await runShots(PORT + 1);
    equals("tour: npm run shots, exit code", code, 0);
    for (let stop = 0; stop <= 9; stop++)
      for (const size of ["desktop", "phone"]) {
        const f = `stop-${stop}-${size}.png`;
        atMost(`tour: .shots/${f} vs .shots/main/${f}, mean difference`, await px.meanDiff(`.shots/${f}`, `.shots/main/${f}`), 3);
      }
    note("look at .shots/stop-0-*.png beside .shots/main/stop-0-*.png: the ball left of the info board is the only change");
  }

  if (fontLookups) note(`the 3D text's font lookup could not reach cdn.jsdelivr.net ${fontLookups} times ("Failed to fetch" in troika's worker; not tilt code)`);
  line(!errors.length, "no page or console errors on any page", errors.length ? errors : "none", "none");
} catch (err) {
  console.error(err.stack ?? err.message);
  failed++;
} finally {
  await px?.close();
  await cam?.close();
  await server.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nevery check passed");
process.exitCode = failed ? 1 : 0;
