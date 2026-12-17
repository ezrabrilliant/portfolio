import { describe, expect, it } from "vitest";
import { blockGeometry } from "./blockGeometry";

describe("blockGeometry", () => {
  it("is one shared unit block per quality tier", () => {
    for (const q of ["high", "low"] as const) {
      const g = blockGeometry(q);
      expect(blockGeometry(q)).toBe(g);
      g.computeBoundingBox();
      expect(g.boundingBox?.max.toArray()).toEqual([0.5, 0.5, 0.5]);
      expect(g.boundingBox?.min.toArray()).toEqual([-0.5, -0.5, -0.5]);
    }
    expect(blockGeometry("high")).not.toBe(blockGeometry("low"));
  });
});
