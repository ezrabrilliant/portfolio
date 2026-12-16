import { describe, expect, it } from "vitest";
import { WORKSHOP, WORKSHOP_MODEL_ORIGIN } from "../layouts";
import { modelSpace, plinthBlocks } from "./blocks";

describe("the Workshop's plinth", () => {
  const blocks = plinthBlocks();

  it("is 36 whole stone columns, one per block of its 6 × 6 top", () => {
    expect(blocks).toHaveLength(36);
    expect(new Set(blocks.map((b) => `${b.x},${b.z}`)).size).toBe(36);
    for (const b of blocks) expect([b.sx ?? 1, b.sy ?? 1, b.sz ?? 1]).toEqual([1, 1, 1]);
    expect(WORKSHOP.plinth).toMatchObject({ w: 6, d: 6, h: 1 });
  });

  it("is centred on the island, with its top 1 above the grass", () => {
    const xs = blocks.map((b) => b.x), zs = blocks.map((b) => b.z);
    expect(Math.min(...xs) - 0.5).toBe(-3);
    expect(Math.max(...xs) + 0.5).toBe(3);
    expect(Math.min(...zs) - 0.5).toBe(-3);
    expect(Math.max(...zs) + 0.5).toBe(3);
    for (const b of blocks) expect(b.y + (b.sy ?? 1) / 2).toBe(1);
  });

  it("puts a model's (8, 0, 8) on the centre of its top", () => {
    expect(WORKSHOP_MODEL_ORIGIN).toEqual([0, 1, 0]);
  });

  it("keeps the model's space above it: a 5.6 × 5.6 box, 6 tall, standing on its top", () => {
    const s = modelSpace();
    expect([s.sx, s.sy, s.sz]).toEqual([5.6, 6, 5.6]);
    expect([s.x, s.y - s.sy / 2, s.z]).toEqual([...WORKSHOP_MODEL_ORIGIN]);
  });
});
