// Pictures for the written pages (pages/site.ts), taken from the built world with the interface hidden:
//   public/media/work/<project>.jpg     each project's island at its tour stop, 1280x720
//   public/media/notes/window-world.jpg the whole archipelago as Window view fits it to a 1600x900 screen
// Usage: npm run build && node scripts/page-shots.mjs [work|window ...]   (default: both)
// Serves dist/ with `vite preview` and captures with scripts/lib/capture.mjs (system Chrome, SwiftShader), so the
// pictures come out the same on every machine. Env: CHROME, SHOT_SETTLE_MS, SHOT_PORT, SHOT_OUTDIR as in shot.mjs.
import { preview } from "vite";
import { openCapture } from "./lib/capture.mjs";

const PORT = Number(process.env.SHOT_PORT ?? 4173);
const OUTDIR = process.env.SHOT_OUTDIR ?? "dist";
const wanted = process.argv.slice(2);
const want = (name) => wanted.length === 0 || wanted.includes(name);

// the tour's stops that are projects (scripts/shoot-stops.mjs lists all ten)
const STOPS = { gtid: 1, "petak-umpet": 2, "orbit-store": 3, "ezra-bot": 4, "pos-monosuko": 6, "bee-furniture-crm": 7, pedulipasal: 8 };
// everything but the 3D canvas is the interface: hidden for the picture
// (the second rule names #root too, or the first, which does, would win)
const NO_HUD = "#root * { visibility: hidden !important } #root .world-canvas-wrap, #root .world-canvas-wrap * { visibility: visible !important }";

/** Shoots `url`, then hides the interface and writes the picture kept, as a JPEG. */
async function picture(cam, { url, out, width, height, contextOptions }) {
  await cam.shot({
    url, out: ".shots/pages/last.png", width, height, contextOptions,
    after: async (page) => {
      await page.addStyleTag({ content: NO_HUD });
      await page.screenshot({ path: out, type: "jpeg", quality: 84 });
    },
  });
  console.log(`picture -> ${out}`);
}

const server = await preview({ build: { outDir: OUTDIR }, preview: { port: PORT, strictPort: true } });
let cam;
try {
  cam = await openCapture();
  if (want("work")) {
    for (const [id, stop] of Object.entries(STOPS)) {
      await picture(cam, { url: `http://localhost:${PORT}/world/?stop=${stop}`, out: `public/media/work/${id}.jpg`, width: 1280, height: 720 });
    }
  }
  if (want("window")) {
    // t=27.14: the moment of the journey used in the Window view checks (Ezra at the middle of the screen)
    await picture(cam, {
      url: `http://localhost:${PORT}/world/?window&at=0,0,1600,900&screen=1600x900&t=27.14&bare`,
      out: "public/media/notes/window-world.jpg", width: 1600, height: 900,
      contextOptions: { screen: { width: 1600, height: 900 } },
    });
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await cam?.close();
  await server.close();
}
