import { describe, expect, it } from "vitest";
import { cleanRecipe } from "./buildRecipe.js";

// The same cases as the client's cleanRecipe tests (src/world/scene/islands/workshop/recipe.test.ts): the two copies
// must answer alike, because the server vets what the browser will build.
describe("cleanRecipe", () => {
  const good = { s: "box", min: [0, 0, 0], size: [1, 1, 1], c: "red", label: "a" };

  it("refuses anything that is not a recipe with at least one valid part", () => {
    for (const bad of [null, undefined, "x", 7, {}, { parts: [] }, { parts: "nope" }, { parts: [{ s: "pyramid" }] }]) {
      expect(cleanRecipe(bad)).toBeNull();
    }
  });

  it("keeps the first 40 parts", () => {
    const r = cleanRecipe({ parts: Array.from({ length: 500 }, () => good) });
    expect(r?.parts).toHaveLength(40);
  });

  it("drops a part with a number that is not finite, but keeps the others", () => {
    const r = cleanRecipe({ parts: [{ ...good, min: [Number.NaN, 0, 0] }, good] });
    expect(r?.parts).toHaveLength(1);
    expect(cleanRecipe({ parts: [{ ...good, size: [Infinity, 1, 1] }] })).toBeNull();
    expect(cleanRecipe({ parts: [{ ...good, min: ["1", 0, 0] }] })).toBeNull();
    expect(cleanRecipe({ parts: [{ ...good, min: [0, 0] }] })).toBeNull();
  });

  it("reads a vector from its first three entries and ignores any extra ones", () => {
    const r = cleanRecipe({ parts: [{ ...good, min: [1, 2, 3, "junk", null] }] });
    expect(r?.parts[0]).toMatchObject({ min: [1, 2, 3] });
    expect(cleanRecipe({ parts: [{ ...good, min: [1, 2, Number.NaN, 4] }] })).toBeNull();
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

  it("hands a well-formed recipe of every shape back unchanged", () => {
    const recipe = {
      name: "thing",
      features: ["one", "two"],
      parts: [
        { label: "a", s: "box", min: [0, 0, 0], size: [2, 2, 2], c: "red" },
        { label: "b", s: "ball", center: [4, 4, 4], radii: [1, 2, 3], c: "air" },
        { label: "c", s: "rod", a: [0, 0, 0], b: [8, 8, 8], r: 1.5, c: "wood" },
        { label: "d", s: "cone", a: [1, 1, 1], b: [2, 9, 2], r: 3, c: "black" },
      ],
    };
    expect(cleanRecipe(JSON.parse(JSON.stringify(recipe)))).toEqual(recipe);
  });
});
