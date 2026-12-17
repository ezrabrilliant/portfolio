import { describe, expect, it } from "vitest";
import { duck } from "./fixtures";
import { PAIR, PORTRAIT, paintModel, paintPair, paintPortrait, pictureFileName, type PaintCtx } from "./picture";
import { voxelise, type Cell } from "./recipe";

type Pt = [number, number];
type Op =
  | { op: "moveTo" | "lineTo"; x: number; y: number }
  | { op: "fill"; style: string | CanvasGradient | CanvasPattern }
  | { op: "stroke"; style: string | CanvasGradient | CanvasPattern; width: number }
  | { op: "fillRect"; x: number; y: number; w: number; h: number; style: string | CanvasGradient | CanvasPattern }
  | { op: "fillText"; text: string; x: number; y: number; font: string; align: string };

/** A canvas that only writes down what it was asked to draw (Vitest runs in node: there is no canvas). */
function recorder() {
  const log: Op[] = [];
  const stops: [number, string][] = [];
  const gradients: number[][] = [];
  const gradient = { addColorStop: (offset: number, colour: string) => stops.push([offset, colour]) } as unknown as CanvasGradient;
  const ctx: PaintCtx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "start",
    beginPath: () => undefined,
    closePath: () => undefined,
    moveTo: (x, y) => log.push({ op: "moveTo", x, y }),
    lineTo: (x, y) => log.push({ op: "lineTo", x, y }),
    fill: () => log.push({ op: "fill", style: ctx.fillStyle }),
    stroke: () => log.push({ op: "stroke", style: ctx.strokeStyle, width: ctx.lineWidth }),
    fillRect: (x, y, w, h) => log.push({ op: "fillRect", x, y, w, h, style: ctx.fillStyle }),
    fillText: (text, x, y) => log.push({ op: "fillText", text, x, y, font: ctx.font, align: ctx.textAlign }),
    createLinearGradient: (...args) => {
      gradients.push(args);
      return gradient;
    },
  };
  const points = (): Pt[] => log.flatMap((o): Pt[] => (o.op === "moveTo" || o.op === "lineTo" ? [[o.x, o.y]] : []));
  const fills = () => log.flatMap((o) => (o.op === "fill" ? [o.style] : []));
  return { ctx, log, points, fills, stops, gradients, gradient };
}

const cell = (x: number, y: number, z: number, c = "#808080"): Cell => ({ x, y, z, c });
const view0 = { view: 0, ox: 100, base: 200, tile: 8, rise: 8.5 } as const;

describe("PaintCtx", () => {
  it("is satisfied by a real canvas context, so the painter can draw on one", () => {
    // the real check is the compiler's (npm run build): a context that did not fit would not compile
    const asPaintCtx = (real: CanvasRenderingContext2D): PaintCtx => real;
    expect(asPaintCtx).toBeTypeOf("function");
  });
});

describe("paintModel", () => {
  it("draws the top, front and right of a lone cell", () => {
    expect(paintModel(recorder().ctx, [cell(0, 0, 0)], view0)).toBe(3);
  });

  it("hides the faces that touch another cell", () => {
    expect(paintModel(recorder().ctx, [cell(0, 0, 0), cell(0, 1, 0)], view0)).toBe(5); // stacked: the lower top is covered
    expect(paintModel(recorder().ctx, [cell(0, 0, 0), cell(1, 0, 0)], view0)).toBe(5); // side by side along x: the right is covered
    expect(paintModel(recorder().ctx, [cell(0, 0, 0), cell(0, 0, 1)], view0)).toBe(5); // side by side along z: the front is covered
  });

  it("starts with the top face of the first cell, corner P(0,1,0)", () => {
    const r = recorder();
    paintModel(r.ctx, [cell(0, 0, 0)], view0);
    // P(x,y,z) = [ox + (x-z)*tile, base - 16*tile + (x+z)*tile/2 - y*rise] = [100, 200 - 128 - 8.5]
    expect(r.points()[0]).toEqual([100, 63.5]);
    expect(r.log[0]).toMatchObject({ op: "moveTo" });
  });

  it("turns the model for view 1, so x = 15 lands where x = 0 was", () => {
    const turned = recorder();
    const plain = recorder();
    paintModel(turned.ctx, [cell(15, 0, 0)], { ...view0, view: 1 });
    paintModel(plain.ctx, [cell(0, 0, 0)], view0);
    expect(turned.points()).toEqual(plain.points());
    expect(turned.points().length).toBeGreaterThan(0);
  });

  it("shades the top lightest, the front a little darker and the right darkest, then outlines each face thinly", () => {
    const r = recorder();
    paintModel(r.ctx, [cell(0, 0, 0, "#808080")], view0); // 128 x 1.1 = 141, x 0.93 = 119, x 0.78 = 100
    expect(r.fills()).toEqual(["rgb(141,141,141)", "rgb(119,119,119)", "rgb(100,100,100)"]);
    const strokes = r.log.filter((o) => o.op === "stroke");
    expect(strokes).toHaveLength(3);
    for (const s of strokes) expect(s).toMatchObject({ style: "rgba(0,0,0,.13)", width: 0.6 });
  });

  it("keeps each colour channel within 0..255 when brightening", () => {
    const r = recorder();
    paintModel(r.ctx, [cell(0, 0, 0, "#ffffff")], view0);
    expect(r.fills()[0]).toBe("rgb(255,255,255)");
  });

  it("paints far cells before near ones, whatever order the cells arrive in", () => {
    const near = cell(1, 0, 1, "#800000");
    const far = cell(0, 0, 0, "#000080");
    const a = recorder();
    const b = recorder();
    paintModel(a.ctx, [near, far], view0);
    paintModel(b.ctx, [far, near], view0);
    expect(a.log).toEqual(b.log);
    expect(a.fills()[0]).toBe("rgb(0,0,141)"); // the far (blue) cell's top comes first
  });

  it("does not reorder the caller's cells", () => {
    const cells = [cell(1, 0, 1), cell(0, 0, 0)];
    paintModel(recorder().ctx, cells, view0);
    expect(cells.map((c) => c.x)).toEqual([1, 0]);
  });

  it("draws nothing for an empty model", () => {
    const r = recorder();
    expect(paintModel(r.ctx, [], view0)).toBe(0);
    expect(r.log).toEqual([]);
  });
});

describe("paintPair", () => {
  const { cells } = voxelise(duck);

  it("fills the whole 512 x 256 picture with the pale background first", () => {
    const r = recorder();
    paintPair(r.ctx, cells);
    expect(r.log[0]).toEqual({ op: "fillRect", x: 0, y: 0, w: PAIR.w, h: PAIR.h, style: "#dfe9ee" });
    expect(PAIR).toEqual({ w: 512, h: 256 });
  });

  it("keeps every point of the duck inside the picture", () => {
    const r = recorder();
    paintPair(r.ctx, cells);
    const pts = r.points();
    expect(pts.length).toBeGreaterThan(0);
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(PAIR.w);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(PAIR.h);
    }
  });

  it("keeps even a model that fills the whole grid inside the picture", () => {
    const r = recorder();
    const full: Cell[] = [];
    for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) full.push(cell(x, y, z));
    paintPair(r.ctx, full);
    for (const [x, y] of r.points()) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(PAIR.w);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(PAIR.h);
    }
  });

  it("puts the front-right view on the left half and the front-left view on the right half", () => {
    const r = recorder();
    paintPair(r.ctx, cells);
    const pts = r.points();
    const left = pts.filter(([x]) => x < PAIR.w / 2);
    const right = pts.filter(([x]) => x >= PAIR.w / 2);
    expect(left.length).toBeGreaterThan(0);
    expect(right.length).toBeGreaterThan(0);
    expect(left.length + right.length).toBe(pts.length); // no view straddles the middle
    // the two views are different pictures of the model, not a copy shifted across
    const shifted = left.map(([x, y]): Pt => [x + PAIR.w / 2, y]);
    expect(right).not.toEqual(shifted);
  });
});

describe("paintPortrait", () => {
  const { cells } = voxelise(duck);

  it("paints a vertical sky gradient over the whole 1024 x 1024 picture", () => {
    const r = recorder();
    paintPortrait(r.ctx, cells);
    expect(PORTRAIT).toEqual({ w: 1024, h: 1024 });
    expect(r.gradients).toEqual([[0, 0, 0, PORTRAIT.h]]);
    expect(r.stops).toEqual([
      [0, "#86acd0"],
      [1, "#d9e2e3"],
    ]);
    expect(r.log[0]).toEqual({ op: "fillRect", x: 0, y: 0, w: PORTRAIT.w, h: PORTRAIT.h, style: r.gradient });
  });

  it("draws one view of the model, inside the picture", () => {
    const r = recorder();
    paintPortrait(r.ctx, cells);
    const pts = r.points();
    expect(pts.length).toBeGreaterThan(0);
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(PORTRAIT.w);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(PORTRAIT.h);
    }
  });

  it("signs the picture once, in the bottom-right corner, at 28 px", () => {
    const r = recorder();
    paintPortrait(r.ctx, cells);
    const texts = r.log.flatMap((o) => (o.op === "fillText" ? [o] : []));
    expect(texts).toHaveLength(1);
    const [mark] = texts;
    expect(mark).toMatchObject({ text: "ezrabrilliant.com", align: "right" });
    expect(mark.font).toMatch(/\b28px\b/);
    expect(mark.x).toBeGreaterThan(PORTRAIT.w * 0.75);
    expect(mark.x).toBeLessThanOrEqual(PORTRAIT.w);
    expect(mark.y).toBeGreaterThan(PORTRAIT.h * 0.9);
    expect(mark.y).toBeLessThanOrEqual(PORTRAIT.h);
  });
});

describe("pictureFileName", () => {
  it("names the download after the model, in kebab case", () => {
    expect(pictureFileName("Red Dragon!")).toBe("my-voxel-red-dragon.png");
    expect(pictureFileName("duck")).toBe("my-voxel-duck.png");
    expect(pictureFileName("  bakso   cart 2 ")).toBe("my-voxel-bakso-cart-2.png");
  });

  it("calls a model with no usable name a thing", () => {
    expect(pictureFileName("")).toBe("my-voxel-thing.png");
    expect(pictureFileName("  !?/ ")).toBe("my-voxel-thing.png");
  });

  it("drops accents and anything a file name should not hold, keeping other scripts' letters", () => {
    expect(pictureFileName("Café au lait")).toBe("my-voxel-cafe-au-lait.png");
    expect(pictureFileName('a/b\\c:d*e?"f<g>h|i')).toBe("my-voxel-a-b-c-d-e-f-g-h-i.png");
    expect(pictureFileName("猫")).toBe("my-voxel-猫.png");
  });

  it("keeps a long name to 40 characters, never ending on a dash", () => {
    const name = pictureFileName(`${"a".repeat(39)} tail`);
    expect(name).toBe(`my-voxel-${"a".repeat(39)}.png`);
    expect(pictureFileName("b".repeat(80))).toBe(`my-voxel-${"b".repeat(40)}.png`);
  });
});
