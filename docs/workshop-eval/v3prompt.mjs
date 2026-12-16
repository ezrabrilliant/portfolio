import { COLOUR_NAMES } from "./voxel.mjs";

// Two worked examples. Both are rendered and looked at (examples.png) before the prompt is used.
export const EXAMPLES = {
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

export const SYSTEM3 = `You design small voxel models for a calm, hand-made voxel world. You describe each object as a list of simple solid parts, and a program turns them into blocks. People judge your model in two seconds from a three-quarter view, so it must read instantly as the thing they asked for.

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

const V3 = { type: "ARRAY", items: { type: "NUMBER" } };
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
