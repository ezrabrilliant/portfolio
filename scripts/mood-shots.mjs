// Phone and desktop pictures of tour stops for judging the look (mood, terrain, the phone guide bar).
// Usage: npm run build && node scripts/mood-shots.mjs <label> [stop ...]   → .shots/mood/<label>-stop<N>-{phone,desktop}.png
// The phone shot is a touch device (pointer: coarse), so it shows what a phone shows: the low quality tier and the touch HUD.
// Env: MOOD_ONLY ("phone" or "desktop": just that size), SHOT_PORT (default 4173), SHOT_OUTDIR (default dist), SHOT_SETTLE_MS (default 2500), MOOD_QUERY (extra query, e.g. "&sheet").
import { preview } from "vite";
import { openCapture } from "./lib/capture.mjs";

const PORT = Number(process.env.SHOT_PORT ?? 4173);
const OUTDIR = process.env.SHOT_OUTDIR ?? "dist";
const [label = "now", ...rest] = process.argv.slice(2);
const stops = rest.length ? rest.map(Number) : [0];
const extra = process.env.MOOD_QUERY ?? "";
const only = process.env.MOOD_ONLY; // "phone" or "desktop": just that size
const sizes = [
  ["phone", 430, 932, { hasTouch: true, isMobile: true }],
  ["desktop", 1280, 720, {}],
].filter(([name]) => !only || name === only);

const server = await preview({ build: { outDir: OUTDIR }, preview: { port: PORT, strictPort: true } });
let cam;
try {
  cam = await openCapture();
  for (const stop of stops) {
    for (const [name, width, height, contextOptions] of sizes) {
      const out = `.shots/mood/${label}-stop${stop}-${name}.png`;
      try {
        console.log(`shot ${await cam.shot({ url: `http://localhost:${PORT}/world/?stop=${stop}${extra}`, out, width, height, contextOptions })}`);
      } catch (err) {
        console.error(`MISSING ${out}: ${err.message}`);
        process.exitCode = 1;
      }
    }
  }
} finally {
  await cam?.close();
  await server.close();
}
