import { describe, expect, it } from "vitest";
import { ASSEMBLE_S, BLOCK, SQUASH_S, layersLanded, planAssembly, sampleAssembly, type Assembly } from "./assembly";
import { duck } from "./fixtures";
import { GRID, voxelise, type Cell } from "./recipe";

const cells = voxelise(duck).cells;
const plan = planAssembly(cells, 7);

/** Where a cell's block rests, relative to the model origin (the grid's floor centre, (8, 0, 8)). */
const home = (c: Cell) => ({ x: (c.x + 0.5 - GRID / 2) * BLOCK, y: (c.y + 0.5) * BLOCK, z: (c.z + 0.5 - GRID / 2) * BLOCK });
const sample = (a: Assembly, i: number, t: number, reduced = false) => {
  const out = { x: NaN, y: NaN, z: NaN, s: NaN, o: NaN };
  sampleAssembly(a, i, t, reduced, out);
  return out;
};
/** Every block of a 16 × 16 × 16 cube, the most a model can hold. */
const fullCube: Cell[] = [];
for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) for (let z = 0; z < GRID; z++) fullCube.push({ x, y, z, c: "#ffffff" });
// times from before the start to after the end, finer than the 80 ms squash
const TIMES = Array.from({ length: 301 }, (_, k) => -0.5 + (k * (ASSEMBLE_S + 1)) / 300);

describe("planAssembly", () => {
  it("plans one block per cell, one layer per row of the model", () => {
    expect(plan.count).toBe(cells.length);
    expect(plan.layers).toBe(new Set(cells.map((c) => c.y)).size);
    expect(plan.layers).toBe(15); // the duck's rows 0..14
  });

  it("takes ASSEMBLE_S whatever the size: 10 blocks or all 4,096", () => {
    const ten = planAssembly(cells.slice(0, 10), 1);
    const all = planAssembly(fullCube, 1);
    expect(ten.duration).toBe(ASSEMBLE_S);
    expect(all.duration).toBe(ASSEMBLE_S);
    expect(all.count).toBe(4096);
    for (const a of [ten, all]) {
      for (let i = 0; i < a.count; i++) expect(a.land[i]).toBeLessThanOrEqual(ASSEMBLE_S);
      expect(layersLanded(a, ASSEMBLE_S)).toBe(a.layers);
    }
  });

  it("is the same plan for the same seed", () => {
    expect(planAssembly(cells, 7)).toEqual(plan);
  });
});

describe("sampleAssembly", () => {
  it("starts with every block unseen or still above its home", () => {
    for (let i = 0; i < plan.count; i++) {
      const b = sample(plan, i, 0);
      if (b.o !== 0) expect(b.y).toBeGreaterThan(home(cells[i]).y);
    }
  });

  it("ends with every block exactly home, at scale 1 and opacity 1", () => {
    for (const reduced of [false, true]) {
      for (let i = 0; i < plan.count; i++) {
        expect(sample(plan, i, ASSEMBLE_S, reduced)).toEqual({ ...home(cells[i]), s: 1, o: 1 });
      }
    }
  });

  it("builds from the bottom: every block of layer 0 lands before any block of layer 5", () => {
    const landings = (layer: number) => cells.flatMap((c, i) => (plan.layer[i] === layer ? [plan.land[i]] : []));
    expect(landings(0).length).toBeGreaterThan(0);
    expect(landings(5).length).toBeGreaterThan(0);
    expect(Math.max(...landings(0))).toBeLessThan(Math.min(...landings(5)));
    // the layers are the rows, bottom first
    for (let i = 0; i < plan.count; i++) expect(plan.layer[i]).toBe(cells[i].y);
  });

  it("flies each block in from above and outside, squashes it to 0.85 just before it lands, then leaves it home", () => {
    for (let i = 0; i < plan.count; i += 37) {
      const h = home(cells[i]);
      const land = plan.land[i];
      // in flight, before the squash: above home and further from the middle than home
      const flying = sample(plan, i, land - SQUASH_S - 0.05);
      expect(flying.y).toBeGreaterThan(h.y);
      expect(Math.hypot(flying.x, flying.z)).toBeGreaterThan(Math.hypot(h.x, h.z));
      // the squash: at home over 80 ms, its scale dipping to 0.85 at the middle
      const squash = Array.from({ length: 9 }, (_, k) => sample(plan, i, land - SQUASH_S + (k * SQUASH_S) / 8));
      for (const b of squash) {
        expect(b.x).toBe(h.x);
        expect(b.z).toBe(h.z);
        expect(b.s).toBeGreaterThanOrEqual(0.85 - 1e-9);
      }
      expect(squash[4].s).toBeCloseTo(0.85, 9);
      // from its landing on: home, whole and solid
      for (const t of [land, land + 0.01, land + 1, ASSEMBLE_S + 5]) expect(sample(plan, i, t)).toEqual({ ...h, s: 1, o: 1 });
    }
  });

  it("under reduced motion never moves a block: each layer fades in, 0 to 1, over its slot", () => {
    let moved = 0;
    let dimmed = 0;
    for (let i = 0; i < plan.count; i++) {
      const h = home(cells[i]);
      let last = -1;
      for (const t of TIMES) {
        const b = sample(plan, i, t, true);
        if (b.x !== h.x || b.y !== h.y || b.z !== h.z || b.s !== 1) moved++;
        if (b.o < last) dimmed++;
        last = b.o;
      }
      const k = plan.layer[i];
      expect(sample(plan, i, plan.slot[2 * k], true).o).toBe(0);
      expect(sample(plan, i, (plan.slot[2 * k] + plan.slot[2 * k + 1]) / 2, true).o).toBeCloseTo(0.5, 9);
      expect(sample(plan, i, plan.slot[2 * k + 1], true).o).toBe(1);
    }
    expect(moved).toBe(0);
    expect(dimmed).toBe(0);
  });
});

describe("layersLanded", () => {
  it("counts up from 0 to every layer, never back down", () => {
    let last = 0;
    expect(layersLanded(plan, 0)).toBe(0);
    for (const t of TIMES) {
      const n = layersLanded(plan, t);
      expect(n).toBeGreaterThanOrEqual(last);
      last = n;
    }
    expect(layersLanded(plan, ASSEMBLE_S)).toBe(plan.layers);
  });

  it("counts a layer once its last block has landed", () => {
    for (let k = 0; k < plan.layers; k++) {
      const last = Math.max(...cells.flatMap((c, i) => (plan.layer[i] === k ? [plan.land[i]] : [])));
      expect(layersLanded(plan, last)).toBe(k + 1);
      expect(layersLanded(plan, last - 1e-6)).toBe(k);
    }
  });
});
