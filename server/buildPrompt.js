// What the Workshop says to Gemini, and what a call costs. Plain JavaScript shared by the Cloudflare Worker and the
// Express dev server; imports nothing, so either can load it.
//
// SYSTEM and SCHEMA are the round-3 set from docs/workshop-eval/v3prompt.mjs (SYSTEM3, SCHEMA and its two worked
// examples), reproduced character for character because the evaluation of the Workshop's output was run against exactly
// this text; only the SAFETY paragraph at the end is new. The improve wording is round 4's (docs/workshop-eval/run4.mjs).
// Edit any of it and the evaluation no longer describes what visitors get.

/** The model the evaluation used. */
export const MODEL = "gemini-3.5-flash-lite";
/** What the model charges, in US dollars per million tokens. Thinking is billed as output. */
export const PRICE = { in: 0.3, out: 2.5 };

/** The only colour names a part may use (plus "air", which carves a hole). The same 24, in the same order, as the client's. */
export const COLOUR_NAMES = ["red", "orange", "yellow", "gold", "green", "leaf", "grass", "teal", "blue", "sky", "purple", "pink", "cream", "white", "skin", "brown", "wood", "plank", "earth", "roof", "stone", "grey", "iron", "black"];

// Two worked examples. Both were rendered and looked at before the prompt was used.
const EXAMPLES = {
  rocket: { name: "rocket", features: ["tall white body", "red pointed nose", "four red fins at the base", "round porthole on the front", "dark engine nozzle"], parts: [
    { label: "body tube, standing upright", s: "rod", a: [8, 4, 8], b: [8, 10, 8], r: 3, c: "white" },
    { label: "nose cone on top of the body, tip at the top of the grid", s: "cone", a: [8, 11, 8], b: [8, 16, 8], r: 3, c: "red" },
    { label: "engine nozzle under the body, widest on the ground", s: "cone", a: [8, 0, 8], b: [8, 3, 8], r: 2.5, c: "iron" },
    { label: "left fin, touching the body's left side", s: "box", min: [3, 0, 7], size: [2, 5, 2], c: "red" },
    { label: "right fin", s: "box", min: [11, 0, 7], size: [2, 5, 2], c: "red" },
    { label: "front fin", s: "box", min: [7, 0, 11], size: [2, 5, 2], c: "red" },
    { label: "back fin", s: "box", min: [7, 0, 3], size: [2, 5, 2], c: "red" },
    { label: "porthole on the body's front surface (body front is at z = 8 + 3 = 11, so the porthole fills z 10..11)", s: "box", min: [7, 8, 10], size: [2, 2, 1], c: "sky" },
  ] },
  duck: { name: "duck", features: ["plump body", "round head lifted on a neck", "flat orange beak sticking forward", "wings on both sides", "pointed tail", "orange feet"], parts: [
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
  ] },
};

const line = (ex) => `{"name":${JSON.stringify(ex.name)},"features":${JSON.stringify(ex.features)},"parts":[\n${ex.parts.map((p) => JSON.stringify(p)).join(",\n")}]}`;

const SYSTEM3 = `You design small voxel models for a calm, hand-made voxel world. You describe each object as a list of simple solid parts, and a program turns them into blocks. People judge your model in two seconds from a three-quarter view, so it must read instantly as the thing they asked for.

GRID
- 16 x 16 x 16 cells. x runs 0..16 left to right, y runs 0..16 bottom to top, z runs 0..16 back to front.
- The object stands on the ground (its lowest part touches y = 0), is centred on x = 8, z = 8, and faces the viewer along +z: its face or front is on the high-z side.
- Every part must stay inside 0..16 on all three axes. Nothing goes below y = 0 or above 16.
- Fill the grid: the object's longest dimension spans 13 to 16 cells.

PARTS (later parts overwrite earlier ones where they overlap). Every part starts with a "label" that says what it is and where it attaches; write the label first, then the numbers that make it true.
- box:  {"label":"...","s":"box","min":[x,y,z],"size":[w,h,d],"c":"colour"}        fills x..x+w, y..y+h, z..z+d
- ball: {"label":"...","s":"ball","center":[x,y,z],"radii":[rx,ry,rz],"c":"colour"} an ellipsoid; it reaches center - radius to center + radius on each axis
- rod:  {"label":"...","s":"rod","a":[x,y,z],"b":[x,y,z],"r":radius,"c":"colour"}   a round bar from point a to point b, in any direction; use it for bodies, necks, legs, tails, masts, handles, spokes, tentacles, wings' bones
- cone: {"label":"...","s":"cone","a":[x,y,z],"b":[x,y,z],"r":radius,"c":"colour"}  radius r at point a, tapering to a point at b, in any direction
- Colour "air" carves a hole.
- Numbers may be halves. A cell is filled when its centre lies inside the part.

COLOURS (only these): ${COLOUR_NAMES.join(", ")}

SURFACE RULE (the most common mistake)
A detail only shows if it sits on the OUTSIDE of the part it belongs to. Work out where that surface is, then place the detail there: a window on the front of a body whose centre is z = 8 and radius 3 sits at z 10..11, not at z = 8. An eye on a head centred at z = 11.5 with radius 3 sits at z 13..14. Details placed at the centre of a body are buried and invisible.

HOW TO BUILD A GOOD ONE
1. List the 4 to 7 features that make the object unmistakable. Each becomes its own clearly separate part or group of parts.
2. Exaggerate them: chunky and a little cartoonish reads better than accurate.
3. Separate things in space: wings stick far out sideways, a tail extends well behind, legs stand apart with a gap between them, a neck lifts the head clear of the body. Merged lumps are the usual failure.
4. Thin things use a rod with r of at least 0.6 (1 when longer than 6 cells).
5. Mirror left and right around x = 8.
6. Neighbouring parts get different colours so features show. Two or three main colours plus small accents; muted, never rainbow.
7. Use 15 to 32 parts: big masses first, then identifying features, then small details.

EXAMPLE 1
${line(EXAMPLES.rocket)}

EXAMPLE 2
${line(EXAMPLES.duck)}

Answer with JSON only: {"name":"short name","features":["..."],"parts":[...]}`;

// The visitor's words go into the prompt, so the model is told what to refuse. A refusal is an empty parts list (422).
const SAFETY = `SAFETY
If the request is hateful, sexual or gory, or is about a real person, do not build it: answer {"name":"declined","features":[],"parts":[]}. If it names a character or a brand, build a generic object of that kind instead.`;

/** The instructions sent with every call: the round-3 prompt with its two worked examples, then the safety paragraph. */
export const SYSTEM = `${SYSTEM3}\n\n${SAFETY}`;

const V3 = { type: "ARRAY", items: { type: "NUMBER" } };
/** The shape Gemini must answer in (its structured-output schema). */
export const SCHEMA = {
  type: "OBJECT",
  properties: {
    name: { type: "STRING" },
    features: { type: "ARRAY", items: { type: "STRING" } },
    parts: { type: "ARRAY", items: {
      type: "OBJECT",
      properties: {
        label: { type: "STRING" }, s: { type: "STRING", enum: ["box", "ball", "rod", "cone"] },
        min: V3, size: V3, center: V3, radii: V3, a: V3, b: V3, r: { type: "NUMBER" },
        c: { type: "STRING", enum: [...COLOUR_NAMES, "air"] },
      },
      required: ["label", "s", "c"],
      propertyOrdering: ["label", "s", "min", "size", "center", "radii", "a", "b", "r", "c"],
    } },
  },
  required: ["name", "features", "parts"],
  propertyOrdering: ["name", "features", "parts"],
};

// 8,000 tokens including thinking caps one call at about $0.022 (the evaluation's largest answer used 5,244).
const generationConfig = () => ({ responseMimeType: "application/json", responseSchema: SCHEMA, maxOutputTokens: 8000, thinkingConfig: { thinkingLevel: "medium" } });

/**
 * The body of a first build: the instructions, then one user turn `Build: <prompt>`.
 * @param {string} prompt The visitor's words, already checked and tidied.
 */
export function buildRequest(prompt) {
  return {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: `Build: ${prompt}` }] }],
    generationConfig: generationConfig(),
  };
}

/**
 * The body of an improve call: the same instructions, then the first attempt and a picture of how it rendered, with the
 * round-4 wording that asks the model to look at it as a stranger would and return a corrected model.
 * @param {string} prompt The visitor's words, already checked and tidied.
 * @param {object} recipe The first attempt, already cleaned.
 * @param {string} picture The PNG of its two views, as base64.
 */
export function improveRequest(prompt, recipe, picture) {
  return {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [
      { text: `Build: ${prompt}\n\nYour first attempt was:\n${JSON.stringify(recipe)}\n\nThe picture shows how those parts actually rendered as blocks. Left: the model seen from its front-right. Right: the same model seen from its front-left.` },
      { inlineData: { mimeType: "image/png", data: picture } },
      { text: `Look at the picture as a stranger would: would they say "${prompt}" within two seconds? Name what is wrong (buried or invisible details, parts merged into a lump, missing identifying features, wrong proportions, floating pieces, too small for the grid), then return the complete corrected model. Keep what already works; change or add parts where the picture shows a problem.` },
    ] }],
    generationConfig: generationConfig(),
  };
}

const count = (n) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

/**
 * What one call cost in US dollars, from the token counts Google returns: prompt at the input price, answer plus thinking
 * at the output price. 0 when the counts are missing, so a call whose figures were lost counts as free.
 * @param {{ promptTokenCount?: number, candidatesTokenCount?: number, thoughtsTokenCount?: number } | undefined} usageMetadata
 */
export function costUsd(usageMetadata) {
  const u = usageMetadata ?? {};
  return (count(u.promptTokenCount) * PRICE.in + (count(u.candidatesTokenCount) + count(u.thoughtsTokenCount)) * PRICE.out) / 1e6;
}
