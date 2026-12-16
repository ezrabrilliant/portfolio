import type { Recipe } from "./recipe";

// The two worked examples the AI is shown (docs/workshop-eval/v3prompt.mjs), shared by the workshop's tests. Their cell
// counts were measured by running the original voxel.mjs with { ground: true }: the rocket is 428 cells, the duck 658.
export const rocket: Recipe = {
  name: "rocket",
  features: ["tall white body", "red pointed nose", "four red fins at the base", "round porthole on the front", "dark engine nozzle"],
  parts: [
    { label: "body tube, standing upright", s: "rod", a: [8, 4, 8], b: [8, 10, 8], r: 3, c: "white" },
    { label: "nose cone on top of the body, tip at the top of the grid", s: "cone", a: [8, 11, 8], b: [8, 16, 8], r: 3, c: "red" },
    { label: "engine nozzle under the body, widest on the ground", s: "cone", a: [8, 0, 8], b: [8, 3, 8], r: 2.5, c: "iron" },
    { label: "left fin, touching the body's left side", s: "box", min: [3, 0, 7], size: [2, 5, 2], c: "red" },
    { label: "right fin", s: "box", min: [11, 0, 7], size: [2, 5, 2], c: "red" },
    { label: "front fin", s: "box", min: [7, 0, 11], size: [2, 5, 2], c: "red" },
    { label: "back fin", s: "box", min: [7, 0, 3], size: [2, 5, 2], c: "red" },
    { label: "porthole on the body's front surface (body front is at z = 8 + 3 = 11, so the porthole fills z 10..11)", s: "box", min: [7, 8, 10], size: [2, 2, 1], c: "sky" },
  ],
};

export const duck: Recipe = {
  name: "duck",
  features: ["plump body", "round head lifted on a neck", "flat orange beak sticking forward", "wings on both sides", "pointed tail", "orange feet"],
  parts: [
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
  ],
};
