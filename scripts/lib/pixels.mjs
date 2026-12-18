/**
 * Pixel sums over PNG files, done in a headless Chrome page with a 2D canvas, so no image package is needed.
 *
 * @example
 *   import { openPixels } from "./lib/pixels.mjs";
 *   const px = await openPixels();
 *   try {
 *     await px.composite([{ file: "a.png", x: 0, y: 0 }, { file: "b.png", x: 640, y: 0 }], 1280, 1080, "ab.png");
 *     console.log(await px.meanDiff("ab.png", "full.png", { x: 637, y: 0, w: 6, h: 1080 }));
 *   } finally {
 *     await px.close();
 *   }
 *
 * - meanDiff(a, b, box?): the mean absolute difference per colour channel (red, green, blue; alpha is left out, since
 *   screenshots are opaque), 0..255, over `box` (the same box in both pictures) or over the whole picture. Two pictures
 *   of different sizes without a box are an error rather than a silent crop.
 * - composite(parts, w, h, out): a w×h PNG with each part drawn at its x, y (on transparent black where none lands).
 * - crop(file, box, out): the box of a PNG as a new PNG. `box.scale` (a whole number, default 1) enlarges it without
 *   smoothing, to look at a few pixels.
 * Options for openPixels(): chrome, the executable (default: CHROME env var, else the standard Windows path).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright-core";

const DEFAULT_CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const dataUrl = (file) => "data:image/png;base64," + readFileSync(resolve(file)).toString("base64");

function writePng(out, url) {
  const file = resolve(out);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
  return file;
}

/** Helpers defined once in the page; every call below goes through them. */
const PAGE_HELPERS = () => {
  const load = (src) =>
    new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error("pixels: a picture did not decode"));
      img.src = src;
    });
  const canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const inside = (img, b) => Number.isInteger(b.x) && Number.isInteger(b.y) && b.w > 0 && b.h > 0 && b.x >= 0 && b.y >= 0 && b.x + b.w <= img.width && b.y + b.h <= img.height;
  window.__px = {
    async meanDiff(a, b, box) {
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      if (!box && (ia.width !== ib.width || ia.height !== ib.height))
        throw new Error(`pixels: sizes differ (${ia.width}x${ia.height} vs ${ib.width}x${ib.height}); give a box`);
      const r = box ?? { x: 0, y: 0, w: ia.width, h: ia.height };
      if (!inside(ia, r) || !inside(ib, r)) throw new Error(`pixels: box ${JSON.stringify(r)} is not inside both pictures`);
      const read = (img) => {
        const g = canvas(r.w, r.h).getContext("2d", { willReadFrequently: true });
        g.drawImage(img, -r.x, -r.y);
        return g.getImageData(0, 0, r.w, r.h).data;
      };
      const A = read(ia), B = read(ib);
      let sum = 0;
      for (let i = 0; i < A.length; i += 4) sum += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
      return sum / (r.w * r.h * 3);
    },
    async composite(parts, w, h) {
      const c = canvas(w, h);
      const g = c.getContext("2d");
      for (const p of parts) g.drawImage(await load(p.src), p.x, p.y);
      return c.toDataURL("image/png");
    },
    async crop(src, box) {
      const img = await load(src);
      if (!inside(img, box)) throw new Error(`pixels: box ${JSON.stringify(box)} is not inside the picture`);
      const k = Math.max(1, Math.round(box.scale ?? 1));
      const c = canvas(box.w * k, box.h * k);
      const g = c.getContext("2d");
      g.imageSmoothingEnabled = false;
      g.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, box.w * k, box.h * k);
      return c.toDataURL("image/png");
    },
  };
};

/** Launch Chrome with one blank page to do the sums in; close() when done. */
export async function openPixels({ chrome = process.env.CHROME ?? DEFAULT_CHROME } = {}) {
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const page = await (await browser.newContext()).newPage();
    await page.evaluate(PAGE_HELPERS);
    return {
      meanDiff: (a, b, box) => page.evaluate(([a, b, box]) => window.__px.meanDiff(a, b, box), [dataUrl(a), dataUrl(b), box ?? null]),
      composite: async (parts, w, h, out) => {
        const src = parts.map((p) => ({ src: dataUrl(p.file), x: p.x, y: p.y }));
        return writePng(out, await page.evaluate(([src, w, h]) => window.__px.composite(src, w, h), [src, w, h]));
      },
      crop: async (file, box, out) => writePng(out, await page.evaluate(([src, box]) => window.__px.crop(src, box), [dataUrl(file), box])),
      close: () => browser.close().catch(() => {}),
    };
  } catch (err) {
    await browser.close().catch(() => {});
    throw err;
  }
}
