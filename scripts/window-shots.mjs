// Window view (#13): the headless checks its spec asks for before it is called done. Prints one line per check: PASS or
// FAIL, the value, and the limit; exits 1 if any fails. Pictures go to .shots/window/ (git-ignored).
//
// Usage: npm run build && node scripts/window-shots.mjs [check ...]
//   checks, in order: seams crossing two second tour reduced phone (default: all)
//
// Serves dist/ with `vite preview`, as shoot-stops.mjs does, and drives system Chrome + SwiftShader through
// scripts/lib/capture.mjs; the pixel sums are scripts/lib/pixels.mjs. The pages use Window view's debug hooks
// (?window&at=x,y,w,h&screen=WxH&t=S&bare) and, where `at` is given, its probe `window.__windowView` (WindowScene.tsx).
// Env: CHROME (executable), SHOT_SETTLE_MS (default 2500), SHOT_PORT (default 4173; the tour check runs `npm run shots`
// on the next port), SHOT_OUTDIR (dir to serve, default dist).
//
// Each compared shot is checked for a canvas drawn at its full CSS width: under SwiftShader a long run of slow frames
// lowers the pixel ratio and then the quality tier, which would show as a false seam. Such a shot is retaken once, and
// the last line reports any that stayed low. If a pair goes over its limit, look at the two PNGs side by side before
// calling it a seam.
//
// Not checkable headless, and so not here: dragging a real window, two real windows, page zoom, two monitors, Firefox
// and Safari. A headless popup also gets its size from window.open and reports an 800x600 outer size, so the squeezed
// placement (no room beside the window) cannot be checked either.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createLogger, preview } from "vite";
import { openCapture } from "./lib/capture.mjs";
import { openPixels } from "./lib/pixels.mjs";

const PORT = Number(process.env.SHOT_PORT ?? 4173);
const OUTDIR = process.env.SHOT_OUTDIR ?? "dist";
const SETTLE = Number(process.env.SHOT_SETTLE_MS ?? 2500);
const BASE = `http://localhost:${PORT}/`;
const OUT = ".shots/window";
/** The emulated monitor every Window view page is fitted to. */
const MON = { width: 1920, height: 1080 };
const MON_Q = `screen=${MON.width}x${MON.height}`;
/** SwiftShader draws a full-screen world in about a second; two worlds at once take longer. */
const PAGE_TIMEOUT = 120000;

const ALL = ["seams", "crossing", "two", "second", "tour", "reduced", "phone"];
const picked = process.argv.slice(2);
const unknown = picked.filter((c) => !ALL.includes(c));
if (unknown.length) throw new Error(`unknown check "${unknown.join(" ")}", expected some of: ${ALL.join(" ")}`);
const want = (c) => !picked.length || picked.includes(c);

// the copy the checks expect, as the spec words it (src/world/window/copy.ts)
const TWO = "2 windows, one world";
const ONE = "Only this window";
const OTHER = "Ezra is in your other window";
const BLOCKED = "Your browser blocked the new window. Allow pop-ups for this site, then try again.";

let failed = 0;
const show = (v) => (typeof v === "number" ? (Number.isFinite(v) ? String(+v.toFixed(3)) : String(v)) : JSON.stringify(v));
function line(pass, what, value, limit) {
  if (!pass) failed++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${what}: ${show(value)} (limit ${limit})`);
}
const atMost = (what, value, max) => line(value <= max, what, value, `≤ ${max}`);
const equals = (what, value, expected) => line(value === expected, what, value, `= ${JSON.stringify(expected)}`);
const note = (s) => console.log(`      ${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** In the page: the world canvas's backing width and CSS width (device scale factor 1, so they should match). */
const canvasWidths = () => {
  const c = document.querySelector(".world-canvas-wrap canvas");
  return { backing: c ? c.width : 0, css: c ? c.clientWidth : -1 };
};

/** Every compared shot, with its canvas widths. */
const shots = [];

/** Take a picture with `take()`; if its canvas was not drawn at full width, take it once more. */
async function fullWidth(name, take) {
  let s = await take();
  if (s.backing !== s.css) {
    note(`${name}: the canvas was ${s.backing} px for ${s.css} CSS px (quality dropped under SwiftShader), retaking once`);
    s = { ...(await take()), retaken: true };
  }
  shots.push({ name, ...s });
  return s;
}

/** A Window view shot of a `w`×`h` window on the 1920×1080 monitor; `extra(page)` reads more after the picture. */
async function shot(cam, name, query, w, h, extra) {
  const out = `${OUT}/${name}.png`;
  const s = await fullWidth(name, async () => {
    let state;
    await cam.shot({
      url: BASE + query, out, width: w, height: h, settleMs: SETTLE, timeoutMs: PAGE_TIMEOUT,
      contextOptions: { screen: MON },
      after: async (page) => {
        state = await page.evaluate(canvasWidths);
        if (extra) state.extra = await extra(page);
      },
    });
    return state;
  });
  return { file: out, ...s };
}

function watch(page, tag) {
  page.on("pageerror", (e) => console.error(`      [${tag} page error] ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) console.error(`      [${tag} console] ${m.text()}`);
  });
}

/** As capture.mjs waits before a shot: the canvas, the loader gone, the fonts, then the settle time. */
async function ready(page) {
  await page.waitForSelector(".world-canvas-wrap canvas", { state: "attached" });
  await page.waitForFunction(() => {
    const l = document.querySelector(".loader");
    return !l || l.classList.contains("loader--done");
  });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(SETTLE);
}

/** Window view's panel is up (it shows once the scene has drawn its first frame). */
const panelUp = (page) => page.waitForFunction(() => {
  const e = document.querySelector(".wv");
  return !!e && !e.hidden;
});

/** The probe has a fit (the scene's first frame has run). */
const probeUp = (page) => page.waitForFunction(() => Number.isFinite(window.__windowView?.ezraNow().x));

/**
 * In the page, from the probe: the journey's length; `cross`, the first t (in steps of 0.02 s) at which Ezra's head
 * crosses x = 960, the middle of the monitor; and `two`, a later t at which he is well inside the right half, for the
 * two-window check.
 */
const findTimes = () => {
  const p = window.__windowView;
  const n = Math.floor(p.duration * 50);
  const T = (k) => Math.round(k * 2) / 100;
  let prev = p.ezraAt(0), cross = null, two = null;
  for (let k = 1; k <= n && !cross; k++) {
    const e = p.ezraAt(T(k));
    if (prev.x < 960 !== e.x < 960) cross = { t: T(k), x: e.x, y: e.y, xBefore: prev.x };
    prev = e;
  }
  for (let k = cross ? Math.round(cross.t * 50) : n + 1; k <= n && !two; k++) {
    const e = p.ezraAt(T(k));
    if (e.x >= 1450 && e.x < 1800 && e.y > 40 && e.y < 1040) two = { t: T(k), x: e.x, y: e.y };
  }
  return { duration: p.duration, cross, two };
};

/** The times from a probe page of its own, when the seams check (which reads them on its way) did not run. */
async function probeTimes(cam) {
  const ctx = await cam.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, screen: MON });
  ctx.setDefaultTimeout(PAGE_TIMEOUT);
  try {
    const page = await ctx.newPage();
    watch(page, "probe");
    await page.goto(`${BASE}?window&at=0,0,1920,1080&${MON_Q}&t=30&bare`, { waitUntil: "load" });
    await probeUp(page);
    return await page.evaluate(findTimes);
  } finally {
    await ctx.close().catch(() => {});
  }
}

function runShots(port) {
  return new Promise((res) => {
    const child = spawn("npm run shots", {
      shell: true, stdio: "inherit", env: { ...process.env, SHOT_PORT: String(port), SHOT_OUTDIR: OUTDIR },
    });
    child.on("exit", (code) => res(code ?? 1));
    child.on("error", () => res(1));
  });
}

mkdirSync(OUT, { recursive: true });
// the GTID island asks /api, which `vite preview` proxies to a server that is not running: its errors would bury the
// check lines (the island shows its fallback, as in the tour baseline)
const logger = createLogger();
const logError = logger.error;
logger.error = (msg, opts) => !String(msg).includes("http proxy error") && logError(msg, opts);
const server = await preview({ customLogger: logger, build: { outDir: OUTDIR }, preview: { port: PORT, strictPort: true } });
let cam, px;
try {
  cam = await openCapture();
  px = await openPixels();
  let times = null;

  // 1. Seams: rectangles side by side join the full window's picture.
  if (want("seams")) {
    console.log("\n== 1. seams: t = 30, bare, monitor 1920x1080 ==");
    const q = (at) => `?window&at=${at}&${MON_Q}&t=30&bare`;
    const full = await shot(cam, "seam-full", q("0,0,1920,1080"), 1920, 1080, async (page) => {
      await probeUp(page);
      return page.evaluate(findTimes);
    });
    times = full.extra;
    const thirds = [];
    for (const [i, x] of [0, 640, 1280].entries()) thirds.push(await shot(cam, `seam-third-${i}`, q(`${x},0,640,1080`), 640, 1080));
    const small = await shot(cam, "seam-small", q("560,240,800,600"), 800, 600);
    const comp = await px.composite(thirds.map((s, i) => ({ file: s.file, x: i * 640, y: 0 })), 1920, 1080, `${OUT}/seam-thirds-composite.png`);
    atMost("seams: the three thirds side by side vs the full window, mean difference", await px.meanDiff(comp, full.file), 2);
    for (const x of [640, 1280])
      atMost(`seams: within ±3 px of x = ${x}, mean difference`, await px.meanDiff(comp, full.file, { x: x - 3, y: 0, w: 6, h: 1080 }), 4);
    const crop = await px.crop(full.file, { x: 560, y: 240, w: 800, h: 600 }, `${OUT}/seam-full-crop-small.png`);
    atMost("seams: the 800x600 window at 560,240 vs the same crop of the full window, mean difference", await px.meanDiff(small.file, crop), 2);
  }

  // 2. Ezra crossing the seam between two halves: half in each, lined up.
  if (want("crossing")) {
    console.log("\n== 2. Ezra crossing x = 960 ==");
    times ??= await probeTimes(cam);
    const c = times.cross;
    line(!!c, "crossing: a t at which Ezra's head crosses x = 960", c ? c.t : null, "found within one journey");
    if (c) {
      note(`journey ${show(times.duration)} s; t* = ${c.t} s: head at (${show(c.x)}, ${show(c.y)}) px, ${show(c.xBefore)} px 0.02 s before`);
      const q = (at) => `?window&at=${at}&${MON_Q}&t=${c.t}&bare`;
      const left = await shot(cam, "cross-left", q("0,0,960,1080"), 960, 1080);
      const right = await shot(cam, "cross-right", q("960,0,960,1080"), 960, 1080);
      const full = await shot(cam, "cross-full", q("0,0,1920,1080"), 1920, 1080, async (page) => {
        await probeUp(page);
        return page.evaluate((t) => window.__windowView.ezraAt(t), c.t);
      });
      const e = full.extra;
      const comp = await px.composite([{ file: left.file, x: 0, y: 0 }, { file: right.file, x: 960, y: 0 }], 1920, 1080, `${OUT}/cross-composite.png`);
      const box = { x: Math.round(Math.min(Math.max(e.x - 80, 0), 1920 - 160)), y: Math.round(Math.min(Math.max(e.y - 100, 0), 1080 - 200)), w: 160, h: 200 };
      atMost(`crossing: the two halves vs the full window in a 160x200 box at ${box.x},${box.y} around Ezra, mean difference`, await px.meanDiff(comp, full.file, box), 4);
      await px.crop(comp, { ...box, scale: 3 }, `${OUT}/cross-composite-ezra-x3.png`);
      await px.crop(full.file, { ...box, scale: 3 }, `${OUT}/cross-full-ezra-x3.png`);
      note(`look at ${OUT}/cross-composite-ezra-x3.png: the seam is at x = ${(960 - box.x) * 3} px in it`);
    }
  }

  // 3. Two windows find each other, the marker points across, and a closed window is dropped.
  if (want("two")) {
    console.log("\n== 3. two windows: at=0,0,960,1080 and at=960,0,960,1080 ==");
    times ??= await probeTimes(cam);
    const two = times.two;
    line(!!two && two.x > 1100 && two.x < 1800, "two windows: a t with Ezra's head at 1100 < x < 1800", two && two.x, "found");
    if (two) {
      note(`t = ${two.t} s: head at (${show(two.x)}, ${show(two.y)}) px`);
      const ctx = await cam.browser.newContext({ viewport: { width: 960, height: 1080 }, deviceScaleFactor: 1, screen: MON });
      ctx.setDefaultTimeout(PAGE_TIMEOUT);
      // Two worlds drawn by SwiftShader on one CPU stall: just after its panel comes up, a page's main thread was measured
      // blocked for 13 s in one go (no frame, no heartbeat, no message handled), and on the high tier a run of slow frames
      // also switches the tier mid-check, a frame that rebuilds every shader. A real GPU does neither. So these pages start
      // on the low tier, as a 4-core machine does (the finder is the same, the frames are not), every frame's wall-clock
      // time is kept, and the 3 s are counted from the moment both pages are drawing again after both panels came up.
      await ctx.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, "hardwareConcurrency", { get: () => 4 });
        window.__frameAt = [];
        const tick = () => {
          window.__frameAt.push(Date.now());
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      try {
        const left = await ctx.newPage();
        const right = await ctx.newPage();
        watch(left, "left");
        watch(right, "right");
        const q = (at) => `${BASE}?window&at=${at}&${MON_Q}&t=${two.t}`;
        await Promise.all([left.goto(q("0,0,960,1080"), { waitUntil: "load" }), right.goto(q("960,0,960,1080"), { waitUntil: "load" })]);
        await Promise.all([panelUp(left), panelUp(right)]);
        const up = Date.now();
        // each page's first frame after both panels were up: from then on both are running and can hear each other
        const drawing = (p) => p.waitForFunction((t) => window.__frameAt.some((f) => f > t), up, { polling: 25, timeout: 60000 })
          .then(() => p.evaluate((t) => window.__frameAt.find((f) => f > t), up), () => Infinity);
        const [dl, dr] = await Promise.all([drawing(left), drawing(right)]);
        const t0 = Math.max(dl, dr);
        const reads = (p) => p.waitForFunction((s) => document.querySelector(".wv-count")?.textContent === s, TWO, { polling: 25, timeout: 15000 })
          .then(() => Date.now(), () => Infinity);
        const [a, b] = await Promise.all([reads(left), reads(right)]);
        const both = Math.max(a, b);
        for (const [tag, p, first] of [["left", left, dl], ["right", right, dr]]) {
          const at = (await p.evaluate(() => window.__frameAt)).filter((t) => t >= up - 3000 && t <= Math.min(both, Date.now()));
          const gap = at.reduce((m, t, i) => (i ? Math.max(m, t - at[i - 1]) : m), 0);
          note(`${tag}: first frame ${first - up} ms after both panels were up; longest gap between frames ${gap} ms`);
        }
        note(`from both panels up until both read "${TWO}": ${both - up} ms`);
        atMost(`two windows: ms from both pages drawing (each a frame since both panels came up) until both read "${TWO}"`, Math.max(0, both - t0), 3000);
        const marker = (p) => p.evaluate(() => {
          const m = document.querySelector(".wv-marker");
          return m && !m.hidden ? m.textContent : null;
        });
        await left.waitForFunction((s) => {
          const m = document.querySelector(".wv-marker");
          return !!m && !m.hidden && m.textContent === s;
        }, OTHER, { polling: 25, timeout: 5000 }).catch(() => {});
        equals("two windows: the left window's marker", await marker(left), OTHER);
        equals("two windows: the right window's marker (Ezra is in it)", await marker(right), null);
        await left.screenshot({ path: `${OUT}/two-left.png` });
        await right.screenshot({ path: `${OUT}/two-right.png` });
        const t1 = Date.now();
        await right.close();
        const dropped = await left.waitForFunction((s) => document.querySelector(".wv-count")?.textContent === s, ONE, { polling: 25, timeout: 15000 })
          .then(() => Date.now() - t1, () => Infinity);
        atMost(`two windows: ms from closing the right one until the left reads "${ONE}"`, dropped, 3500);
        await left.screenshot({ path: `${OUT}/two-left-alone.png` });
      } finally {
        await ctx.close().catch(() => {});
      }
    }
  }

  // 4. "Open a second window": a silent popup that opens folded and can close itself; a blocked popup says so.
  if (want("second")) {
    console.log("\n== 4. the second window (viewport 1280x720, debug monitor 2600x1440 so a popup fits beside it) ==");
    const ctx = await cam.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, screen: MON });
    ctx.setDefaultTimeout(PAGE_TIMEOUT);
    try {
      const opener = await ctx.newPage();
      watch(opener, "opener");
      await opener.goto(`${BASE}?window&at=0,0,1280,720&screen=2600x1440&t=40`, { waitUntil: "load" });
      await panelUp(opener);
      const sound = () => opener.evaluate(() => localStorage.getItem("voxel.sound"));
      const before = await sound();
      note(`the opener's sound button: aria-pressed="${await opener.getAttribute('[aria-label="Sound"]', "aria-pressed")}"`);
      const [popup] = await Promise.all([ctx.waitForEvent("page"), opener.click(".wv-btn--go")]);
      watch(popup, "popup");
      await popup.waitForLoadState("load");
      line(popup.url().includes("?window&place="), "second window: its URL", popup.url(), 'contains "?window&place="');
      const name = await popup.evaluate(() => window.name);
      line(name.startsWith("ezra-window-"), "second window: window.name", name, 'starts with "ezra-window-"');
      await panelUp(popup);
      const folded = await popup.evaluate(() => ({ pill: !!document.querySelector(".wv-pill"), panel: !!document.querySelector(".wv-panel") }));
      line(folded.pill && !folded.panel, "second window: opens folded", folded, "the pill, no panel");
      await popup.screenshot({ path: `${OUT}/second-popup-folded.png` });
      await popup.click(".wv-pill");
      const closeBtn = popup.getByRole("button", { name: "Close this window" });
      const offered = await closeBtn.waitFor({ timeout: 15000 }).then(() => true, () => false);
      line(offered, 'second window: unfolded, it offers "Close this window"', offered, "offered");
      equals("second window: its sound button's aria-pressed", await popup.getAttribute('[aria-label="Sound"]', "aria-pressed"), "false");
      await popup.screenshot({ path: `${OUT}/second-popup-unfolded.png` });
      equals(`second window: the opener's localStorage["voxel.sound"] (before: ${JSON.stringify(before)})`, await sound(), before);
      const t0 = Date.now();
      const closed = popup.waitForEvent("close", { timeout: 30000 }).then(() => Date.now() - t0, () => Infinity);
      if (offered) await closeBtn.click().catch(() => {}); // the page may close under the click
      const ms = await closed;
      line(Number.isFinite(ms), 'second window: clicking "Close this window" closes it', Number.isFinite(ms) ? `closed after ${ms} ms` : "still open after 30 s", "closes");
      await opener.evaluate(() => {
        window.open = () => null;
      });
      await opener.click(".wv-btn--go");
      await opener.waitForFunction((s) => document.querySelector(".wv-note")?.textContent === s, BLOCKED, { polling: 25, timeout: 10000 }).catch(() => {});
      const blocked = await opener.evaluate(() => {
        const n = document.querySelector(".wv-note");
        return n && !n.hidden ? n.textContent : null;
      });
      equals("second window: with window.open blocked, the note", blocked, BLOCKED);
      await opener.screenshot({ path: `${OUT}/second-blocked.png` });
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  // 5. Tour and Play unchanged: every tour stop, and the tour after entering and leaving Window view.
  if (want("tour")) {
    console.log(`\n== 5. tour and Play unchanged: npm run shots (port ${PORT + 1}) against .shots/main/ ==`);
    const code = await runShots(PORT + 1);
    equals("tour: npm run shots, exit code", code, 0);
    for (let stop = 0; stop <= 9; stop++)
      for (const size of ["desktop", "phone"]) {
        const f = `stop-${stop}-${size}.png`;
        atMost(`tour: .shots/${f} vs .shots/main/${f}, mean difference`, await px.meanDiff(`.shots/${f}`, `.shots/main/${f}`), 3);
      }
    const out = `${OUT}/tour-stop3-after-window.png`;
    const s = await fullWidth("tour-stop3-after-window", async () => {
      const ctx = await cam.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      ctx.setDefaultTimeout(PAGE_TIMEOUT);
      try {
        const page = await ctx.newPage();
        watch(page, "stop-3");
        await page.goto(`${BASE}?stop=3`, { waitUntil: "load" });
        await ready(page);
        await page.waitForFunction(() => {
          const b = document.querySelector('[aria-label="Window view"]');
          return !!b && !b.disabled;
        });
        const cls = (c) => page.evaluate((c) => document.documentElement.classList.contains(c), c);
        await page.click('[aria-label="Window view"]');
        await page.waitForTimeout(2000);
        const entered = await cls("world-window");
        await page.keyboard.press("Escape");
        await page.waitForTimeout(3000);
        const left = !(await cls("world-window"));
        await page.screenshot({ path: out });
        const widths = await page.evaluate(canvasWidths);
        await page.keyboard.press("KeyW");
        const play = await page.waitForFunction(() => document.documentElement.classList.contains("world-playing"), null, { timeout: 20000 }).then(() => true, () => false);
        await page.keyboard.press("Escape");
        const back = await page.waitForFunction(() => !document.documentElement.classList.contains("world-playing"), null, { timeout: 20000 }).then(() => true, () => false);
        return { ...widths, entered, left, play, back };
      } finally {
        await ctx.close().catch(() => {});
      }
    });
    line(s.entered && s.left, "tour: ?stop=3, the HUD button enters Window view and Escape leaves it", { entered: s.entered, left: s.left }, "both");
    atMost("tour: ?stop=3 after Window view (button, 2 s, Escape, 3 s) vs .shots/main/stop-3-desktop.png, mean difference", await px.meanDiff(out, ".shots/main/stop-3-desktop.png"), 3);
    equals("tour: then KeyW adds html.world-playing", s.play, true);
    equals("tour: and Escape removes it", s.back, true);
  }

  // 6. Reduced motion: no walk; Ezra stands on the hero island's middle.
  if (want("reduced")) {
    console.log("\n== 6. reduced motion, wall clock (no t) ==");
    const ctx = await cam.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, screen: MON, reducedMotion: "reduce" });
    ctx.setDefaultTimeout(PAGE_TIMEOUT);
    try {
      const page = await ctx.newPage();
      watch(page, "reduced");
      await page.goto(`${BASE}?window&at=0,0,1280,720&${MON_Q}`, { waitUntil: "load" });
      await panelUp(page);
      await probeUp(page);
      const now = () => page.evaluate(() => window.__windowView.ezraNow());
      // count the frames between the reads, so that equal reads mean a still Ezra, not a stalled page
      await page.evaluate(() => {
        window.__frames = 0;
        const tick = () => {
          window.__frames++;
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      const a = await now();
      await page.waitForTimeout(2000);
      const b = await now();
      const info = await page.evaluate(() => ({
        frames: window.__frames,
        reduce: matchMedia("(prefers-reduced-motion: reduce)").matches,
        hero: window.__windowView.ezraAt(0),
        walk: window.__windowView.ezraAt(Date.now() / 1000),
      }));
      note(`prefers-reduced-motion matches: ${info.reduce}; ${info.frames} frames drawn between the reads`);
      note(`reads (${show(a.x)}, ${show(a.y)}) and (${show(b.x)}, ${show(b.y)}); hero middle (${show(info.hero.x)}, ${show(info.hero.y)}); the walk would have him at (${show(info.walk.x)}, ${show(info.walk.y)})`);
      atMost("reduced motion: Ezra's move between two reads 2 s apart, px", Math.hypot(a.x - b.x, a.y - b.y), 0.001);
      atMost("reduced motion: his distance from the hero middle's monitor px (the journey's first pause, ezraAt(0)), px", Math.hypot(a.x - info.hero.x, a.y - info.hero.y), 0.001);
      await page.screenshot({ path: `${OUT}/reduced.png` });
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  // 7. Desktop only: a touch phone gets no button, and ?window is ignored there.
  if (want("phone")) {
    console.log("\n== 7. a touch phone, 520x940 ==");
    const ctx = await cam.browser.newContext({ viewport: { width: 520, height: 940 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    ctx.setDefaultTimeout(PAGE_TIMEOUT);
    try {
      const page = await ctx.newPage();
      watch(page, "phone");
      await page.goto(`${BASE}?stop=0`, { waitUntil: "load" });
      await ready(page);
      note(`the HUD's map button is there: ${await page.locator('[aria-label="Island map"]').count()}`);
      equals('phone: [aria-label="Window view"] buttons', await page.locator('[aria-label="Window view"]').count(), 0);
      await page.screenshot({ path: `${OUT}/phone.png` });
      await page.goto(`${BASE}?window`, { waitUntil: "load" });
      await ready(page);
      await page.waitForTimeout(2000);
      equals("phone: ?window puts world-window on html", await page.evaluate(() => document.documentElement.classList.contains("world-window")), false);
      await page.screenshot({ path: `${OUT}/phone-window.png` });
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  const low = shots.filter((s) => s.backing !== s.css);
  for (const s of shots.filter((s) => s.retaken)) note(`${s.name} was retaken: ${s.backing} px for ${s.css} CSS px the second time`);
  line(!low.length, "every compared shot drawn at its full width (canvas backing px = CSS px)",
    low.length ? low.map((s) => `${s.name} ${s.backing}/${s.css}`).join(", ") : `${shots.length} of ${shots.length}`, "all");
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
