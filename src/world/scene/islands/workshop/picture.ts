// The Workshop's picture painter: draws a built model as a flat isometric picture on a 2D canvas. One version goes to the
// AI so it can see what it made and improve it; the other is the picture a visitor can save. The projection and shading
// are those of the round-4 test sheets (docs/workshop-eval/sheet2.mjs), so the model sees what it saw when it was tested.
import { CANVAS_FONTS } from "@/world/scene/islands/shared/canvasFonts";
import { GRID, type Cell } from "./recipe";

/** The slice of CanvasRenderingContext2D the painter uses, so tests can pass a recorder. */
export interface PaintCtx {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
  fill(): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradient;
}

/** Size of the picture Improve it sends: two views of the model side by side. */
export const PAIR = { w: 512, h: 256 } as const;
/** Size of the picture Save picture downloads: one large view. */
export const PORTRAIT = { w: 1024, h: 1024 } as const;

/** Where and how large one view is drawn. `view` 1 shows the model turned, so its front and left face the viewer. */
interface ViewOptions {
  view: 0 | 1;
  /** Horizontal centre of the model, in pixels. */
  ox: number;
  /** Where the floor's near corner sits, in pixels from the top. */
  base: number;
  /** Half the width of one cell's top face; a cell is `2 * tile` wide on screen. */
  tile: number;
  /** How far one cell of height lifts the drawing. */
  rise: number;
}

const OUTLINE = "rgba(0,0,0,.13)";
const OUTLINE_WIDTH = 0.6;

// Face brightness against the cell's own colour: light from above and the front.
const TOP = 1.1;
const FRONT = 0.93;
const RIGHT = 0.78;

/** A cell colour (#rrggbb) lightened or darkened by a factor, each channel kept within 0..255. */
function shade(hex: string, factor: number): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * factor))));
  return `rgb(${r},${g},${b})`;
}

// 1024 per axis is far wider than the grid, so no two cells share a key
const keyOf = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);

/**
 * Draws the cells as one isometric view, far cells first so near ones cover them. Only faces with nothing against them are
 * drawn: the top, the front (+z) and the right (+x). Returns how many faces were drawn.
 */
export function paintModel(ctx: PaintCtx, cells: readonly Cell[], o: ViewOptions): number {
  // the turned view is the same model seen from a quarter turn: (x, y, z) becomes (z, y, GRID - 1 - x)
  const placed = cells.map(({ x, y, z, c }) => (o.view === 1 ? { x: z, y, z: GRID - 1 - x, c } : { x, y, z, c }));
  const filled = new Set(placed.map(({ x, y, z }) => keyOf(x, y, z)));
  placed.sort((a, b) => a.x + a.z - (b.x + b.z) || a.y - b.y);

  const { ox, base, tile, rise } = o;
  const point = (x: number, y: number, z: number): [number, number] => [ox + (x - z) * tile, base - GRID * tile + ((x + z) * tile) / 2 - y * rise];
  const face = (corners: [number, number][], fill: string) => {
    ctx.beginPath();
    corners.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = OUTLINE_WIDTH;
    ctx.stroke();
  };

  let drawn = 0;
  for (const { x, y, z, c } of placed) {
    if (!filled.has(keyOf(x, y + 1, z))) {
      face([point(x, y + 1, z), point(x + 1, y + 1, z), point(x + 1, y + 1, z + 1), point(x, y + 1, z + 1)], shade(c, TOP));
      drawn++;
    }
    if (!filled.has(keyOf(x, y, z + 1))) {
      face([point(x, y + 1, z + 1), point(x + 1, y + 1, z + 1), point(x + 1, y, z + 1), point(x, y, z + 1)], shade(c, FRONT));
      drawn++;
    }
    if (!filled.has(keyOf(x + 1, y, z))) {
      face([point(x + 1, y + 1, z), point(x + 1, y + 1, z + 1), point(x + 1, y, z + 1), point(x + 1, y, z)], shade(c, RIGHT));
      drawn++;
    }
  }
  return drawn;
}

/** The picture Improve it sends the AI: the model from the front-right on the left, from the front-left on the right. */
export function paintPair(ctx: PaintCtx, cells: readonly Cell[]): void {
  ctx.fillStyle = "#dfe9ee";
  ctx.fillRect(0, 0, PAIR.w, PAIR.h);
  paintModel(ctx, cells, { view: 0, ox: 128, base: 250, tile: 7, rise: 7.4 });
  paintModel(ctx, cells, { view: 1, ox: 384, base: 250, tile: 7, rise: 7.4 });
}

/**
 * The picture Save picture downloads: one large view on a sky gradient, with the site's name in the bottom-right corner.
 */
export function paintPortrait(ctx: PaintCtx, cells: readonly Cell[]): void {
  const sky = ctx.createLinearGradient(0, 0, 0, PORTRAIT.h);
  sky.addColorStop(0, "#86acd0");
  sky.addColorStop(1, "#d9e2e3");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, PORTRAIT.w, PORTRAIT.h);
  paintModel(ctx, cells, { view: 0, ox: 512, base: 900, tile: 26, rise: 27.6 });
  ctx.fillStyle = "rgba(46,51,54,.55)";
  ctx.font = `700 28px ${CANVAS_FONTS.ui}`;
  ctx.textAlign = "right";
  ctx.fillText("ezrabrilliant.com", PORTRAIT.w - 40, PORTRAIT.h - 40);
}

/**
 * The file Save picture downloads, named after the model in kebab case: `my-voxel-red-dragon.png`. Accents are dropped
 * and anything but letters and digits becomes a dash, so the name is safe on every system; a name with nothing left (or
 * none) is a thing, as cleanRecipe calls it.
 */
export function pictureFileName(name: string): string {
  const kebab = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-/, "")
    .slice(0, 40)
    .replace(/-$/, "");
  return `my-voxel-${kebab || "thing"}.png`;
}
