import { describe, expect, it } from "vitest";
import { COLOUR_NAMES } from "./buildPrompt.js";
import { cleanRecipe } from "./buildRecipe.js";
// The client's copy (a plain TypeScript file with no imports, so a test can load it). The two must stay alike: the last
// describe feeds both the same inputs and the same colour list is required of both.
import { cleanRecipe as clientCleanRecipe, COLOUR_NAMES as CLIENT_COLOUR_NAMES } from "../src/world/scene/islands/workshop/recipe.ts";
import { SHELF } from "../src/world/scene/islands/workshop/shelf.ts";

const good = { s: "box", min: [0, 0, 0], size: [1, 1, 1], c: "red", label: "a" };

// Every input the tests use, named so each test can pick its own. The cases of the client's cleanRecipe tests come first
// (src/world/scene/islands/workshop/recipe.test.ts), then shapes of malformed data a model or a visitor could send.
// `ALL` collects them for the parity tests at the bottom.
const ONE = {
  fortyParts: { parts: Array.from({ length: 500 }, () => good) },
  nanThenGood: { parts: [{ ...good, min: [Number.NaN, 0, 0] }, good] },
  infiniteSize: { parts: [{ ...good, size: [Infinity, 1, 1] }] },
  stringEntry: { parts: [{ ...good, min: ["1", 0, 0] }] },
  shortVector: { parts: [{ ...good, min: [0, 0] }] },
  extraEntries: { parts: [{ ...good, min: [1, 2, 3, "junk", null] }] },
  extraEntriesNaN: { parts: [{ ...good, min: [1, 2, Number.NaN, 4] }] },
  hugePositions: { parts: [{ ...good, min: [1e9, -1e9, 5] }] },
  clamps: {
    parts: [
      { ...good, size: [-5, 1, 99] },
      { s: "ball", center: [1, 1, 1], radii: [0, 5, 99], c: "red" },
      { s: "rod", a: [0, 0, 0], b: [1, 1, 1], r: 99, c: "red" },
      { s: "cone", a: [0, 0, 0], b: [1, 1, 1], r: 0, c: "red" },
    ],
  },
  radiusDefaults: {
    parts: [
      { s: "rod", a: [0, 0, 0], b: [1, 1, 1], c: "red" },
      { s: "cone", a: [0, 0, 0], b: [1, 1, 1], r: Number.NaN, c: "red" },
      { s: "rod", a: [0, 0, 0], b: [1, 1, 1], r: "wide", c: "red" },
    ],
  },
  glassColour: { parts: [{ ...good, c: "glass" }] },
  noColour: { parts: [{ ...good, c: undefined }] },
  airColour: { parts: [{ ...good, c: "air" }] },
  ballWithoutRadii: { parts: [{ s: "ball", center: [1, 1, 1], c: "red" }] },
  rodWithoutEnd: { parts: [{ s: "rod", a: [1, 1, 1], r: 1, c: "red" }] },
  boxWithoutSize: { parts: [{ s: "box", min: [1, 1, 1], c: "red" }] },
  unknownFields: { evil: 1, name: "x", parts: [{ ...good, evil: 1 }] },
  labels: { parts: [{ ...good, label: "x".repeat(300) }, { ...good, label: 7 }, { s: "box", min: [0, 0, 0], size: [1, 1, 1], c: "red" }] },
  nameTrimmed: { name: "  rocket  ", parts: [good] },
  nameLong: { name: "n".repeat(100), parts: [good] },
  nameBlank: { name: "   ", parts: [good] },
  nameNumber: { name: 5, parts: [good] },
  nameMissing: { parts: [good] },
  features: { features: ["a".repeat(200), 1, null, ...Array.from({ length: 20 }, (_, i) => `f${i}`)], parts: [good] },
  featuresNotAList: { features: "nope", parts: [good] },
  wellFormed: {
    name: "thing",
    features: ["one", "two"],
    parts: [
      { label: "a", s: "box", min: [0, 0, 0], size: [2, 2, 2], c: "red" },
      { label: "b", s: "ball", center: [4, 4, 4], radii: [1, 2, 3], c: "air" },
      { label: "c", s: "rod", a: [0, 0, 0], b: [8, 8, 8], r: 1.5, c: "wood" },
      { label: "d", s: "cone", a: [1, 1, 1], b: [2, 9, 2], r: 3, c: "black" },
    ],
  },

  // Beyond the client's own tests: malformed data of the kinds a model or a visitor could send.
  nestedJunk: {
    name: { toString: () => "sneaky" },
    features: [["a"], { 0: "a" }, "ok"],
    parts: [[], [[good]], { parts: [good] }, null, undefined, 5, "x", [good], { s: "box", c: "red", min: [[1], [2], [3]], size: [{}, {}, {}] }, good],
  },
  longStrings: { name: `  ${"n".repeat(10_000)}`, features: ["f".repeat(10_000), "g"], parts: [{ ...good, label: "l".repeat(10_000) }] },
  extraEntriesOnEveryShape: {
    parts: [
      { s: "box", min: [1, 2, 3, 4, 5], size: [1, 1, 1, 9], c: "red" },
      { s: "ball", center: [1, 2, 3, 4], radii: [1, 2, 3, 4, 5, 6], c: "blue" },
      { s: "rod", a: [0, 0, 0, "x"], b: [8, 8, 8, null], r: 1, c: "wood" },
      { s: "cone", a: [0, 0, 0, 1], b: [8, 8, 8, 1], r: 1, c: "gold" },
    ],
  },
  sparseParts: { parts: [good, , good] },
  partsLikeAnArray: { parts: { length: 1, 0: good } },
  invalidPartsFirst: { parts: [...Array.from({ length: 30 }, () => ({ s: "pyramid", c: "red" })), ...Array.from({ length: 50 }, () => good)] },
  nineFeatures: { features: Array.from({ length: 9 }, (_, i) => `feature ${i}`), parts: [good] },
  noPrototype: Object.assign(Object.create(null), { parts: [Object.assign(Object.create(null), good)] }),
  numbersAtTheEdges: { parts: [{ s: "box", min: [-8, 24, -0], size: [0.5, 32, 0.4999], c: "red" }, { s: "ball", center: [0, 0, 0], radii: [0.3, 16, 16.0001], c: "red" }] },
};

const MANY = {
  notRecipes: [null, undefined, "x", 7, true, [], [good], {}, { parts: [] }, { parts: "nope" }, { parts: [{ s: "pyramid" }] }, { parts: [null, 5, "x"] }],
};

const ALL = [...Object.values(ONE), ...Object.values(MANY).flat()];

describe("cleanRecipe", () => {
  it("refuses anything that is not a recipe with at least one valid part", () => {
    for (const bad of MANY.notRecipes) expect(cleanRecipe(bad)).toBeNull();
  });

  it("keeps the first 40 parts", () => {
    expect(cleanRecipe(ONE.fortyParts)?.parts).toHaveLength(40);
    expect(cleanRecipe(ONE.invalidPartsFirst)?.parts).toHaveLength(40);
  });

  it("drops a part with a number that is not finite, but keeps the others", () => {
    expect(cleanRecipe(ONE.nanThenGood)?.parts).toHaveLength(1);
    expect(cleanRecipe(ONE.infiniteSize)).toBeNull();
    expect(cleanRecipe(ONE.stringEntry)).toBeNull();
    expect(cleanRecipe(ONE.shortVector)).toBeNull();
  });

  it("reads a vector from its first three entries and ignores any extra ones", () => {
    expect(cleanRecipe(ONE.extraEntries)?.parts[0]).toMatchObject({ min: [1, 2, 3] });
    expect(cleanRecipe(ONE.extraEntriesNaN)).toBeNull();
    expect(cleanRecipe(ONE.extraEntriesOnEveryShape)?.parts).toHaveLength(4);
  });

  it("clamps positions to -8..24", () => {
    expect(cleanRecipe(ONE.hugePositions)?.parts[0]).toMatchObject({ min: [24, -8, 5] });
  });

  it("clamps sizes to 0.5..32 and radii to 0.3..16", () => {
    const r = cleanRecipe(ONE.clamps);
    expect(r?.parts[0]).toMatchObject({ size: [0.5, 1, 32] });
    expect(r?.parts[1]).toMatchObject({ radii: [0.3, 5, 16] });
    expect(r?.parts[2]).toMatchObject({ r: 16 });
    expect(r?.parts[3]).toMatchObject({ r: 0.3 });
  });

  it("gives a rod or cone with no usable radius 0.5", () => {
    const r = cleanRecipe(ONE.radiusDefaults);
    expect(r?.parts.map((p) => (p.s === "rod" || p.s === "cone" ? p.r : null))).toEqual([0.5, 0.5, 0.5]);
  });

  it("drops a part whose colour is not one of the 24 names or air", () => {
    expect(cleanRecipe(ONE.glassColour)).toBeNull();
    expect(cleanRecipe(ONE.noColour)).toBeNull();
    expect(cleanRecipe(ONE.airColour)?.parts).toHaveLength(1);
  });

  it("drops a part that lacks the numbers its shape needs", () => {
    expect(cleanRecipe(ONE.ballWithoutRadii)).toBeNull();
    expect(cleanRecipe(ONE.rodWithoutEnd)).toBeNull();
    expect(cleanRecipe(ONE.boxWithoutSize)).toBeNull();
  });

  it("drops fields it does not know", () => {
    const r = cleanRecipe(ONE.unknownFields);
    expect(r?.parts[0]).not.toHaveProperty("evil");
    expect(r).not.toHaveProperty("evil");
    expect(r?.parts[0]).toEqual({ s: "box", min: [0, 0, 0], size: [1, 1, 1], c: "red", label: "a" });
  });

  it("cuts the label to 120 characters, or makes it empty when missing", () => {
    expect(cleanRecipe(ONE.labels)?.parts.map((p) => p.label.length)).toEqual([120, 0, 0]);
  });

  it("trims the name and cuts it to 40 characters, falling back to thing", () => {
    expect(cleanRecipe(ONE.nameTrimmed)?.name).toBe("rocket");
    expect(cleanRecipe(ONE.nameLong)?.name).toHaveLength(40);
    expect(cleanRecipe(ONE.nameBlank)?.name).toBe("thing");
    expect(cleanRecipe(ONE.nameNumber)?.name).toBe("thing");
    expect(cleanRecipe(ONE.nameMissing)?.name).toBe("thing");
  });

  it("keeps at most 8 features that are strings, each cut to 80 characters", () => {
    const r = cleanRecipe(ONE.features);
    expect(r?.features).toHaveLength(8);
    expect(r?.features[0]).toHaveLength(80);
    expect(r?.features[1]).toBe("f0");
    expect(cleanRecipe(ONE.featuresNotAList)?.features).toEqual([]);
    expect(cleanRecipe(ONE.nineFeatures)?.features).toHaveLength(8);
  });

  it("hands a well-formed recipe of every shape back unchanged", () => {
    expect(cleanRecipe(JSON.parse(JSON.stringify(ONE.wellFormed)))).toEqual(ONE.wellFormed);
  });

  it("copes with nested junk, very long strings and array holes", () => {
    expect(cleanRecipe(ONE.nestedJunk)).toEqual({ name: "thing", features: ["ok"], parts: [good] });
    const long = cleanRecipe(ONE.longStrings);
    expect([long?.name.length, long?.features.map((f) => f.length), long?.parts[0].label.length]).toEqual([40, [80, 1], 120]);
    expect(cleanRecipe(ONE.sparseParts)?.parts).toHaveLength(2);
    expect(cleanRecipe(ONE.partsLikeAnArray)).toBeNull();
  });
});

// A small deterministic generator (a linear congruential one) so the random inputs are the same on every run.
function makeRandom(seed) {
  let state = seed;
  const next = () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  return { next, pick: (list) => list[Math.floor(next() * list.length)] };
}

/** A mostly-plausible recipe whose parts, vectors, colours and strings are sometimes wrong in some way. */
function randomInput({ next, pick }) {
  const number = () => pick([0, 1, 2.5, -3, 8, 15.9, 24, 25, -9, 1e9, -1e9, 0.1, 0.5, 32, 33, 16, 17, Number.NaN, Infinity, -Infinity, "3", null, undefined, true, [], {}]);
  const vector = () => pick([undefined, null, "abc", 5, {}, [], [1], [1, 2], [1, 2, 3], [1, 2, 3, 4, 5], [1, 2, 3, "x"], [number(), 2, 3, number()], [number(), number(), number()], [number(), number(), number()]]);
  const text = () => pick([undefined, null, 7, "", "a", " x ", "x".repeat(50), "y".repeat(130), "z".repeat(300), "  padded  ", "\n\t", {}]);
  const colour = () => pick([...CLIENT_COLOUR_NAMES, ...CLIENT_COLOUR_NAMES, "air", "glass", undefined, null, 5, "RED", "gray"]);
  const part = () => {
    const p = { s: pick(["box", "ball", "rod", "cone", "box", "ball", "rod", "cone", "pyramid", undefined, 3]), c: colour(), label: text(), evil: 1 };
    if (next() < 0.8) Object.assign(p, { min: vector(), size: vector(), center: vector(), radii: vector(), a: vector(), b: vector(), r: number() });
    return p;
  };
  const goodPart = () => pick([
    { s: "box", min: [1, 2, 3], size: [4, 5, 6], c: "red", label: "a" },
    { s: "ball", center: [8, 8, 8], radii: [2, 3, 4], c: "blue" },
    { s: "rod", a: [0, 0, 0], b: [8, 8, 8], r: 1.5, c: "wood" },
    { s: "cone", a: [0, 0, 0], b: [8, 8, 8], r: 2, c: "air" },
  ]);
  if (next() < 0.15) return pick([null, undefined, "x", 7, [], {}, true]);
  const count = pick([0, 1, 2, 5, 39, 40, 41, 100]);
  const parts = pick([undefined, null, "x", 5, {}, Array.from({ length: count }, () => (next() < 0.3 ? part() : next() < 0.1 ? pick([null, 5, "x", [], undefined]) : goodPart()))]);
  const name = pick([undefined, null, 5, "", "  ", "  rocket  ", "n".repeat(100), ` ${"m".repeat(45)}`]);
  const features = pick([undefined, null, "nope", 5, [], ["a"], ["a".repeat(200), 1, null, ...Array.from({ length: 20 }, (_, i) => `f${i}`)], [1, 2, 3], [{}, "ok"]]);
  return { parts, name, features, evil: 1 };
}

describe("parity with the client's cleanRecipe", () => {
  it("uses the same colour names, in the same order", () => {
    expect(COLOUR_NAMES).toStrictEqual(CLIENT_COLOUR_NAMES);
    expect(COLOUR_NAMES).toHaveLength(24);
  });

  it("gives the same answer as the client for every input the tests above use", () => {
    expect(ALL.length).toBeGreaterThan(40);
    const answers = ALL.map((input) => {
      const server = cleanRecipe(input);
      expect(server).toStrictEqual(clientCleanRecipe(input));
      return server;
    });
    // both kinds of answer are present, so the comparison is not only of nulls
    expect(answers.filter((a) => a === null).length).toBeGreaterThan(10);
    expect(answers.filter((a) => a !== null).length).toBeGreaterThan(20);
  });

  // The shelf's recipes are stored already cleaned (shelf.test.ts) and rebuilt from storage with no request, so both
  // copies must hand each one back unchanged. The client's hostile inputs are the first cases of ALL, above.
  it("hands each of the six shelf recipes back unchanged, as the client does", () => {
    expect(SHELF).toHaveLength(6);
    for (const { id, recipe } of SHELF) {
      const server = cleanRecipe(JSON.parse(JSON.stringify(recipe)));
      expect(server, id).toStrictEqual(clientCleanRecipe(JSON.parse(JSON.stringify(recipe))));
      expect(server, id).toStrictEqual(recipe);
    }
  });

  it("gives the same answer as the client for 2,000 seeded random inputs", () => {
    const random = makeRandom(12345);
    let recipes = 0;
    let refusals = 0;
    for (let i = 0; i < 2000; i++) {
      const input = randomInput(random);
      const server = cleanRecipe(input);
      expect(server, `random input ${i}`).toStrictEqual(clientCleanRecipe(input));
      if (server === null) refusals++;
      else recipes++;
    }
    expect(recipes).toBeGreaterThan(200);
    expect(refusals).toBeGreaterThan(200);
  });
});
