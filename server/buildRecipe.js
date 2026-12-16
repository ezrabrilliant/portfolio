// The server's copy of the client's recipe cleaning (src/world/scene/islands/workshop/recipe.ts, `cleanRecipe`).
// Whatever Gemini answers, and whatever a visitor posts to Improve it, passes through here before it is trusted. The two
// copies must answer alike, rule for rule, because the server vets what the browser will then build; the last tests in
// buildRecipe.test.js feed the same inputs to both and require the same colour list of both, so a change to one copy
// without the other fails there. It checks structure only: the server never voxelises (a Worker on the free plan has 10 ms of CPU).

import { COLOUR_NAMES } from "./buildPrompt.js";

/** A recipe keeps at most this many parts; the rest are ignored. */
const MAX_PARTS = 40;

const POSITION = [-8, 24];
const SIZE = [0.5, 32];
const RADIUS = [0.3, 16];

const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
const isNumber = (v) => typeof v === "number" && Number.isFinite(v);
const isPaint = (v) => v === "air" || COLOUR_NAMES.includes(v);

/** Three finite numbers (any further entries ignored), clamped; null when the value cannot be read as a vector. */
function vec(v, range) {
  if (!Array.isArray(v) || v.length < 3) return null;
  const [x, y, z] = v;
  return isNumber(x) && isNumber(y) && isNumber(z) ? [clamp(x, range), clamp(y, range), clamp(z, range)] : null;
}

/** A part rebuilt from only the fields its shape needs, or null when it cannot be used. */
function cleanPart(raw) {
  if (typeof raw !== "object" || raw === null) return null;
  if (!isPaint(raw.c)) return null;
  const paint = { label: typeof raw.label === "string" ? raw.label.slice(0, 120) : "", c: raw.c };
  switch (raw.s) {
    case "box": {
      const min = vec(raw.min, POSITION);
      const size = vec(raw.size, SIZE);
      return min && size ? { ...paint, s: "box", min, size } : null;
    }
    case "ball": {
      const center = vec(raw.center, POSITION);
      const radii = vec(raw.radii, RADIUS);
      return center && radii ? { ...paint, s: "ball", center, radii } : null;
    }
    case "rod":
    case "cone": {
      const a = vec(raw.a, POSITION);
      const b = vec(raw.b, POSITION);
      return a && b ? { ...paint, s: raw.s, a, b, r: isNumber(raw.r) ? clamp(raw.r, RADIUS) : 0.5 } : null;
    }
    default:
      return null;
  }
}

/**
 * Takes whatever came back from the AI (or from a visitor) and returns a recipe that is safe to hand to the browser, or
 * null when no part survives. Keeps the first 40 valid parts, clamps every number, and drops fields it does not know.
 * @param {unknown} input
 * @returns {{ name: string, features: string[], parts: object[] } | null}
 */
export function cleanRecipe(input) {
  if (typeof input !== "object" || input === null) return null;
  if (!Array.isArray(input.parts)) return null;
  const parts = [];
  for (const candidate of input.parts) {
    const part = cleanPart(candidate);
    if (part) parts.push(part);
    if (parts.length >= MAX_PARTS) break;
  }
  if (parts.length === 0) return null;
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 40) : "";
  const features = Array.isArray(input.features) ? input.features.filter((f) => typeof f === "string").slice(0, 8).map((f) => f.slice(0, 80)) : [];
  return { name: name || "thing", features, parts };
}
