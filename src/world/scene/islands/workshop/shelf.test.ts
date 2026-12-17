import { describe, expect, it } from "vitest";
import { cleanRecipe, voxelise } from "./recipe";
import { SHELF } from "./shelf";

describe("the shelf", () => {
  it("holds six ready-made objects, each with its own id", () => {
    expect(SHELF).toHaveLength(6);
    expect(new Set(SHELF.map((item) => item.id)).size).toBe(6);
  });

  it("keeps each recipe exactly as cleanRecipe would hand it back", () => {
    for (const { id, recipe } of SHELF) expect(cleanRecipe(JSON.parse(JSON.stringify(recipe))), id).toStrictEqual(recipe);
  });

  it("builds each into at least 200 blocks, losing none outside the grid", () => {
    for (const { id, recipe } of SHELF) {
      const { cells, lost } = voxelise(recipe);
      expect(cells.length, id).toBeGreaterThanOrEqual(200);
      expect(lost, id).toBe(0);
    }
  });
});
