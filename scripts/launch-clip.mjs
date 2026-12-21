// Records a short clip of the tour for sharing: the opening descent onto the first island, then one island after
// another to the Workshop. Only the 3D canvas is recorded (no interface), at 1920x1080, on this machine's own GPU.
// Usage: npm run build && node scripts/launch-clip.mjs [out.mp4]      (default docs/launch/world-tour.mp4)
// Needs ffmpeg on the PATH: the browser records WebM, ffmpeg cuts off the loading time and writes H.264 MP4, which
// LinkedIn, Reddit and X all take. Env: CHROME, SHOT_PORT, SHOT_OUTDIR as in shot.mjs; CLIP_HOP_MS (default 2300);
// CLIP_SIZE (default 1920x1080). The browser encodes while it draws, so the encoder is the cheap one (VP8, 30 frames a
// second): VP9 at 60 stalled the page for three seconds on a laptop GPU and left a black stretch. The script fails if the
// finished clip has a black stretch or the page ever went more than half a second without a frame.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright-core";
import { preview } from "vite";

const out = resolve(process.argv[2] ?? "docs/launch/world-tour.mp4");
const raw = resolve(".shots/launch/world-tour.webm");
const PORT = Number(process.env.SHOT_PORT ?? 4173);
const OUTDIR = process.env.SHOT_OUTDIR ?? "dist";
const HOP = Number(process.env.CLIP_HOP_MS ?? 2300); // one island: the flight (about 2 s) and a breath
const HOPS = 9; // the tour has ten stops
const OPENING = 4200; // the descent (3.2 s) and a look at the first island
const ENDING = 1500;
const [WIDTH, HEIGHT] = (process.env.CLIP_SIZE ?? "1920x1080").split("x").map(Number);

const server = await preview({ build: { outDir: OUTDIR }, preview: { port: PORT, strictPort: true } });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.error(`[page error] ${e.message}`));
  const chunks = [];
  await page.exposeFunction("clipChunk", (b64) => { chunks.push(Buffer.from(b64, "base64")); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
  await page.waitForSelector("canvas", { state: "attached" });

  // record from before the world is ready, so the opening descent is whole; the loading time is cut off afterwards
  await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const type = ["video/webm;codecs=vp8", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 12_000_000 });
    const sent = [];
    rec.ondataavailable = (e) => {
      if (!e.data.size) return;
      sent.push(e.data.arrayBuffer().then((buf) => {
        let s = "";
        const bytes = new Uint8Array(buf);
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return window.clipChunk(btoa(s));
      }));
    };
    window.__clip = { rec, started: performance.now(), stop: () => new Promise((done) => { rec.onstop = () => Promise.all(sent).then(done); rec.stop(); }) };
    rec.start(500);
  });
  await page.waitForFunction(() => {
    const loader = document.querySelector(".loader");
    return !loader || loader.classList.contains("loader--done");
  }, null, { timeout: 60000 });
  const lead = await page.evaluate(() => {
    // from here on, note every wait of more than half a second between two frames
    window.__clip.gaps = [];
    let last = performance.now();
    const tick = (now) => { if (now - last > 500) window.__clip.gaps.push(Math.round(now - last)); last = now; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    return (performance.now() - window.__clip.started) / 1000;
  });

  await page.waitForTimeout(OPENING);
  for (let i = 0; i < HOPS; i++) {
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(HOP);
  }
  await page.waitForTimeout(ENDING);
  // chunks arrive in order, each awaited in the page before the next is sent on stop
  const gaps = await page.evaluate(() => window.__clip.stop().then(() => window.__clip.gaps));

  mkdirSync(dirname(raw), { recursive: true });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(raw, Buffer.concat(chunks));
  const seconds = (OPENING + HOPS * HOP + ENDING) / 1000;
  console.log(`recorded ${(Buffer.concat(chunks).length / 1e6).toFixed(1)} MB; the world was ready ${lead.toFixed(2)} s in; the clip is ${seconds.toFixed(1)} s`);
  // -ss after -i: exact cut (the WebM has no index to seek by). yuv420p and faststart: plays everywhere, starts at once
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw, "-ss", lead.toFixed(2), "-t", seconds.toFixed(2), "-r", "30", "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out], { stdio: "inherit" });
  // blackdetect writes its findings to stderr
  const probe = spawnSync("ffmpeg", ["-i", out, "-vf", "blackdetect=d=0.2:pix_th=0.05", "-an", "-f", "null", "-"], { encoding: "utf8" });
  const black = (probe.stderr.match(/black_start:\S+ black_end:\S+/g) ?? []);
  if (gaps.length || black.length) throw new Error(`the clip is not clean: frame gaps over 0.5 s ${JSON.stringify(gaps)}, black stretches ${JSON.stringify(black)}`);
  console.log(`clip -> ${out} (no black stretch, no frame gap over 0.5 s)`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await browser.close().catch(() => {});
  await server.close();
}
