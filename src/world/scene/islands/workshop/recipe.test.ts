import { describe, expect, it } from "vitest";
import { cleanRecipe, COLOURS, exposed, GRID, MAX_PARTS, voxelise, type Part, type Recipe } from "./recipe";

// The two worked examples the AI is shown (docs/workshop-eval/v3prompt.mjs), used here as fixtures. Their cell counts
// were measured by running the original voxel.mjs with { ground: true }.
const rocket: Recipe = {
  name: "rocket",
  features: ["tall white body", "red pointed nose", "four red fins at the base", "round porthole on the front", "dark engine nozzle"],
  parts: [
    { label: "body tube, standing upright", s: "rod", a: [8, 4, 8], b: [8, 10, 8], r: 3, c: "white" },
    { label: "nose cone on top of the body, tip at the top of the grid", s: "cone", a: [8, 11, 8], b: [8, 16, 8], r: 3, c: "red" },
    { label: "engine nozzle under the body, widest on the ground", s: "cone", a: [8, 0, 8], b: [8, 3, 8], r: 2.5, c: "iron" },
    { label: "left fin, touching the body's left side", s: "box", min: [3, 0, 7], size: [2, 5, 2], c: "red" },
    { label: "right fin", s: "box", min: [11, 0, 7], size: [2, 5, 2], c: "red" },
    { label: "front fin", s: "box", min: [7, 0, 11], size: [2, 5, 2], c: "red" },
    { label: "back fin", s: "box", min: [7, 0, 3], size: [2, 5, 2], c: "red" },
    { label: "porthole on the body's front surface (body front is at z = 8 + 3 = 11, so the porthole fills z 10..11)", s: "box", min: [7, 8, 10], size: [2, 2, 1], c: "sky" },
  ],
};
const duck: Recipe = {
  name: "duck",
  features: ["plump body", "round head lifted on a neck", "flat orange beak sticking forward", "wings on both sides", "pointed tail", "orange feet"],
  parts: [
    { label: "body, long from back to front", s: "ball", center: [8, 4.5, 7], radii: [4.5, 3.8, 6], c: "yellow" },
    { label: "tail, pointing back and up from the rear of the body", s: "cone", a: [8, 6, 2.5], b: [8, 8.5, 0], r: 2, c: "yellow" },
    { label: "neck, rising from the front of the body to the head", s: "rod", a: [8, 7, 10.5], b: [8, 10, 11], r: 1.8, c: "yellow" },
    { label: "head", s: "ball", center: [8, 12, 11.5], radii: [3, 3, 3], c: "yellow" },
    { label: "beak, sticking out past the head's front surface (head front is at z = 14.5)", s: "box", min: [6.5, 11, 14], size: [3, 1, 2], c: "orange" },
    { label: "left eye, on the head's front surface", s: "box", min: [6, 12, 13], size: [1, 1, 1], c: "black" },
    { label: "right eye, mirrored around x = 8", s: "box", min: [9, 12, 13], size: [1, 1, 1], c: "black" },
    { label: "left wing, on the body's left surface", s: "ball", center: [3.5, 5, 7], radii: [1, 2.6, 4], c: "gold" },
    { label: "right wing, mirrored", s: "ball", center: [12.5, 5, 7], radii: [1, 2.6, 4], c: "gold" },
    { label: "left foot, flat on the ground", s: "box", min: [5, 0, 9], size: [2, 1, 3], c: "orange" },
    { label: "right foot", s: "box", min: [9, 0, 9], size: [2, 1, 3], c: "orange" },
  ],
};

const box = (min: [number, number, number], size: [number, number, number], c: Part["c"] = "red"): Part => ({ label: "", s: "box", min, size, c });
const recipeOf = (...parts: Part[]): Recipe => ({ name: "t", features: [], parts });

describe("voxelise", () => {
  it("turns the rocket into 428 cells and the duck into 658, losing none", () => {
    const r = voxelise(rocket);
    const d = voxelise(duck);
    expect(r.cells).toHaveLength(428);
    expect(r.lost).toBe(0);
    expect(d.cells).toHaveLength(658);
    expect(d.lost).toBe(0);
  });

  it("keeps every cell on whole numbers inside the grid, in a colour from the palette", () => {
    const palette = new Set(Object.values(COLOURS));
    for (const { cells } of [voxelise(rocket), voxelise(duck)]) {
      for (const cell of cells) {
        for (const v of [cell.x, cell.y, cell.z]) {
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(GRID);
        }
        expect(palette.has(cell.c)).toBe(true);
      }
    }
  });

  it("slides a model that dips below the floor up onto it", () => {
    const { cells, lost } = voxelise(recipeOf(box([0, -3, 0], [2, 2, 2])));
    expect(cells).toHaveLength(8);
    expect(lost).toBe(0);
    expect(cells.every((c) => c.y === 0 || c.y === 1)).toBe(true);
  });

  it("slides a model that sticks out sideways back in when it fits", () => {
    const { cells, lost } = voxelise(recipeOf(box([20, 0, 0], [2, 2, 2])));
    expect(cells).toHaveLength(8);
    expect(lost).toBe(0);
    expect(cells.every((c) => c.x === 14 || c.x === 15)).toBe(true);
  });

  it("drops what cannot fit and counts it as lost", () => {
    const { cells, lost } = voxelise(recipeOf(box([-2, 0, 0], [20, 1, 1])));
    expect(cells).toHaveLength(16);
    expect(lost).toBe(4);
  });

  it("lets a later air part carve away what an earlier part made", () => {
    const solid = voxelise(recipeOf(box([0, 0, 0], [4, 4, 4])));
    const carved = voxelise(recipeOf(box([0, 0, 0], [4, 4, 4]), box([0, 0, 0], [2, 4, 4], "air")));
    expect(solid.cells).toHaveLength(64);
    expect(carved.cells).toHaveLength(32);
    expect(carved.cells.every((c) => c.x >= 2)).toBe(true);
  });

  it("lets a later part overwrite the colour of an earlier one", () => {
    const { cells } = voxelise(recipeOf(box([0, 0, 0], [2, 2, 2], "red"), box([0, 0, 0], [1, 2, 2], "blue")));
    expect(cells).toHaveLength(8);
    expect(cells.filter((c) => c.c === COLOURS.blue)).toHaveLength(4);
    expect(cells.filter((c) => c.c === COLOURS.red)).toHaveLength(4);
  });

  it("returns nothing for a recipe that makes no cells", () => {
    expect(voxelise(recipeOf(box([0, 0, 0], [2, 2, 2], "air")))).toEqual({ cells: [], lost: 0 });
  });
});

describe("exposed", () => {
  it("keeps only the cells with a face showing: a solid 16 cube is its 1,352-cell shell", () => {
    const { cells } = voxelise(recipeOf(box([0, 0, 0], [16, 16, 16])));
    expect(cells).toHaveLength(4096);
    expect(exposed(cells)).toHaveLength(16 ** 3 - 14 ** 3);
  });

  it("keeps every cell of a thin model", () => {
    const { cells } = voxelise(recipeOf(box([0, 0, 0], [3, 3, 1])));
    expect(exposed(cells)).toHaveLength(9);
  });
});

describe("cleanRecipe", () => {
  const good = { s: "box", min: [0, 0, 0], size: [1, 1, 1], c: "red", label: "a" };

  it("refuses anything that is not a recipe with at least one valid part", () => {
    for (const bad of [null, "x", {}, { parts: [] }, { parts: [{ s: "pyramid" }] }]) {
      expect(cleanRecipe(bad)).toBeNull();
    }
  });

  it("keeps the first 40 parts", () => {
    const r = cleanRecipe({ parts: Array.from({ length: 500 }, () => good) });
    expect(r?.parts).toHaveLength(MAX_PARTS);
    expect(MAX_PARTS).toBe(40);
  });

  it("drops a part with a number that is not finite, but keeps the others", () => {
    const r = cleanRecipe({ parts: [{ ...good, min: [Number.NaN, 0, 0] }, good] });
    expect(r?.parts).toHaveLength(1);
    expect(cleanRecipe({ parts: [{ ...good, size: [Infinity, 1, 1] }] })).toBeNull();
    expect(cleanRecipe({ parts: [{ ...good, min: ["1", 0, 0] }] })).toBeNull();
    expect(cleanRecipe({ parts: [{ ...good, min: [0, 0] }] })).toBeNull();
  });

  it("clamps positions to -8..24", () => {
    const r = cleanRecipe({ parts: [{ ...good, min: [1e9, -1e9, 5] }] });
    expect(r?.parts[0]).toMatchObject({ min: [24, -8, 5] });
  });

  it("clamps sizes to 0.5..32 and radii to 0.3..16", () => {
    const r = cleanRecipe({
      parts: [
        { ...good, size: [-5, 1, 99] },
        { s: "ball", center: [1, 1, 1], radii: [0, 5, 99], c: "red" },
        { s: "rod", a: [0, 0, 0], b: [1, 1, 1], r: 99, c: "red" },
        { s: "cone", a: [0, 0, 0], b: [1, 1, 1], r: 0, c: "red" },
      ],
    });
    expect(r?.parts[0]).toMatchObject({ size: [0.5, 1, 32] });
    expect(r?.parts[1]).toMatchObject({ radii: [0.3, 5, 16] });
    expect(r?.parts[2]).toMatchObject({ r: 16 });
    expect(r?.parts[3]).toMatchObject({ r: 0.3 });
  });

  it("gives a rod or cone with no usable radius 0.5", () => {
    const r = cleanRecipe({
      parts: [
        { s: "rod", a: [0, 0, 0], b: [1, 1, 1], c: "red" },
        { s: "cone", a: [0, 0, 0], b: [1, 1, 1], r: Number.NaN, c: "red" },
        { s: "rod", a: [0, 0, 0], b: [1, 1, 1], r: "wide", c: "red" },
      ],
    });
    expect(r?.parts.map((p) => (p.s === "rod" || p.s === "cone" ? p.r : null))).toEqual([0.5, 0.5, 0.5]);
  });

  it("drops a part whose colour is not one of the 24 names or air", () => {
    expect(cleanRecipe({ parts: [{ ...good, c: "glass" }] })).toBeNull();
    expect(cleanRecipe({ parts: [{ ...good, c: undefined }] })).toBeNull();
    expect(cleanRecipe({ parts: [{ ...good, c: "air" }] })?.parts).toHaveLength(1);
  });

  it("drops a part that lacks the numbers its shape needs", () => {
    expect(cleanRecipe({ parts: [{ s: "ball", center: [1, 1, 1], c: "red" }] })).toBeNull();
    expect(cleanRecipe({ parts: [{ s: "rod", a: [1, 1, 1], r: 1, c: "red" }] })).toBeNull();
    expect(cleanRecipe({ parts: [{ s: "box", min: [1, 1, 1], c: "red" }] })).toBeNull();
  });

  it("drops fields it does not know", () => {
    const r = cleanRecipe({ evil: 1, name: "x", parts: [{ ...good, evil: 1 }] });
    expect(r?.parts[0]).not.toHaveProperty("evil");
    expect(r).not.toHaveProperty("evil");
    expect(r?.parts[0]).toEqual({ s: "box", min: [0, 0, 0], size: [1, 1, 1], c: "red", label: "a" });
  });

  it("cuts the label to 120 characters, or makes it empty when missing", () => {
    const r = cleanRecipe({ parts: [{ ...good, label: "x".repeat(300) }, { ...good, label: 7 }, { s: "box", min: [0, 0, 0], size: [1, 1, 1], c: "red" }] });
    expect(r?.parts.map((p) => p.label.length)).toEqual([120, 0, 0]);
  });

  it("trims the name and cuts it to 40 characters, falling back to thing", () => {
    expect(cleanRecipe({ name: "  rocket  ", parts: [good] })?.name).toBe("rocket");
    expect(cleanRecipe({ name: "n".repeat(100), parts: [good] })?.name).toHaveLength(40);
    expect(cleanRecipe({ name: "   ", parts: [good] })?.name).toBe("thing");
    expect(cleanRecipe({ name: 5, parts: [good] })?.name).toBe("thing");
    expect(cleanRecipe({ parts: [good] })?.name).toBe("thing");
  });

  it("keeps at most 8 features that are strings, each cut to 80 characters", () => {
    const features = ["a".repeat(200), 1, null, ...Array.from({ length: 20 }, (_, i) => `f${i}`)];
    const r = cleanRecipe({ features, parts: [good] });
    expect(r?.features).toHaveLength(8);
    expect(r?.features[0]).toHaveLength(80);
    expect(r?.features[1]).toBe("f0");
    expect(cleanRecipe({ features: "nope", parts: [good] })?.features).toEqual([]);
  });

  it("produces a recipe that voxelises (the rocket survives a round trip)", () => {
    const r = cleanRecipe(JSON.parse(JSON.stringify(rocket)));
    expect(r).not.toBeNull();
    expect(voxelise(r as Recipe).cells).toHaveLength(428);
  });
});
