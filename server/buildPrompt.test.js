import { describe, expect, it } from "vitest";
import { buildRequest, COLOUR_NAMES, costUsd, improveRequest, MODEL, PRICE, SCHEMA, SYSTEM } from "./buildPrompt.js";
import { COLOUR_NAMES as CLIENT_COLOUR_NAMES } from "../src/world/scene/islands/workshop/recipe.ts";

const recipe = { name: "cat", features: ["tail"], parts: [{ label: "body", s: "box", min: [0, 0, 0], size: [4, 4, 4], c: "grey" }] };

describe("the instructions", () => {
  it("are the round-3 set with both worked examples and the safety paragraph at the end", () => {
    expect(SYSTEM).toContain("EXAMPLE 1");
    expect(SYSTEM).toContain("EXAMPLE 2");
    expect(SYSTEM).toContain("SAFETY");
    expect(SYSTEM.startsWith("You design small voxel models")).toBe(true);
    expect(SYSTEM.endsWith('answer {"name":"declined","features":[],"parts":[]}. If it names a character or a brand, build a generic object of that kind instead.')).toBe(true);
  });

  it("list the 24 colour names, in the order the client uses", () => {
    // written out in full: the order is part of what the evaluation ran against (buildRecipe.test.js checks the client's list)
    expect(COLOUR_NAMES).toStrictEqual([
      "red", "orange", "yellow", "gold", "green", "leaf", "grass", "teal", "blue", "sky", "purple", "pink",
      "cream", "white", "skin", "brown", "wood", "plank", "earth", "roof", "stone", "grey", "iron", "black",
    ]);
    expect(SYSTEM).toContain(`COLOURS (only these): ${COLOUR_NAMES.join(", ")}`);
  });

  it("use the very list the client paints with, so every name the AI may answer with has a colour", () => {
    expect(COLOUR_NAMES).toStrictEqual(CLIENT_COLOUR_NAMES);
  });

  it("come with a schema whose colour enum is the 24 names plus air", () => {
    expect(SCHEMA.properties.parts.items.properties.c.enum).toEqual([...COLOUR_NAMES, "air"]);
    expect(SCHEMA.properties.parts.items.properties.s.enum).toEqual(["box", "ball", "rod", "cone"]);
    expect(SCHEMA.required).toEqual(["name", "features", "parts"]);
  });
});

describe("the price", () => {
  it("is $0.30 in and $2.50 out per million tokens, on the model the evaluation used", () => {
    expect(MODEL).toBe("gemini-3.5-flash-lite");
    expect(PRICE).toEqual({ in: 0.3, out: 2.5 });
  });

  it("counts thinking as output", () => {
    expect(costUsd({ promptTokenCount: 2000, candidatesTokenCount: 600, thoughtsTokenCount: 1900 })).toBe(0.00685);
  });

  it("is 0 when the figures are missing or unusable", () => {
    expect(costUsd(undefined)).toBe(0);
    expect(costUsd(null)).toBe(0);
    expect(costUsd({})).toBe(0);
    expect(costUsd({ promptTokenCount: "lots", candidatesTokenCount: Number.NaN, thoughtsTokenCount: -5 })).toBe(0);
    expect(costUsd({ promptTokenCount: 1_000_000 })).toBe(0.3);
  });
});

describe("buildRequest", () => {
  it("sends the instructions, one user turn, and the fixed generation settings", () => {
    const req = buildRequest("a red dragon");
    expect(req.systemInstruction).toEqual({ parts: [{ text: SYSTEM }] });
    expect(req.contents).toEqual([{ role: "user", parts: [{ text: "Build: a red dragon" }] }]);
    expect(req.generationConfig).toEqual({
      responseMimeType: "application/json",
      responseSchema: SCHEMA,
      maxOutputTokens: 8000,
      thinkingConfig: { thinkingLevel: "medium" },
    });
  });
});

describe("improveRequest", () => {
  const req = improveRequest("a cat", recipe, "iVBORw0KGgoAAAA");
  const parts = req.contents[0].parts;

  it("shows the model its first attempt and the picture, in the round-4 wording", () => {
    expect(req.contents).toHaveLength(1);
    expect(req.contents[0].role).toBe("user");
    expect(parts).toHaveLength(3);
    expect(parts[0].text.startsWith("Build: a cat\n\nYour first attempt was:\n")).toBe(true);
    expect(parts[0].text).toContain(JSON.stringify(recipe));
    expect(parts[0].text).toContain("Left: the model seen from its front-right. Right: the same model seen from its front-left.");
    expect(parts[1]).toEqual({ inlineData: { mimeType: "image/png", data: "iVBORw0KGgoAAAA" } });
    expect(parts[2].text).toContain('would they say "a cat" within two seconds?');
    expect(parts[2].text).toContain("then return the complete corrected model.");
  });

  it("uses the same instructions and settings as a first build", () => {
    expect(req.systemInstruction).toEqual(buildRequest("a cat").systemInstruction);
    expect(req.generationConfig).toEqual(buildRequest("a cat").generationConfig);
  });
});
