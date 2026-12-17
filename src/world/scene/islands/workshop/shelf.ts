import { duck, rocket } from "./fixtures";
import { COLOURS, type Recipe } from "./recipe";

/** A ready-made object: what its chip says, the chip's colour (hex), and the recipe it builds with no AI call. */
export interface ShelfItem {
  id: string;
  label: string;
  chip: string;
  recipe: Recipe;
}

// The four beside the two worked examples were written by the real model during the evaluation (docs/workshop-eval) and
// are stored as cleanRecipe hands them back. They were picked from both sides for reading at a glance, each a different
// kind of thing from the rest: a building, a sea creature, a figure and a plant (the rocket is the vehicle, the duck the
// bird). Two parts are fixed by hand where a detail was buried, each noted at its part.

/** The lighthouse, as the model drew it after seeing its own picture (results-v4.json): 631 blocks. */
const lighthouse: Recipe = {
  name: "lighthouse",
  features: ["grassy ground with rocks", "stone base platform", "tall white and red striped tower", "entrance door at the base", "window on the tower", "iron lantern room with glowing light", "red conical roof with a metal tip"],
  parts: [
    { label: "ground grass layer", s: "box", min: [0, 0, 0], size: [16, 1, 16], c: "grass" },
    { label: "stone base platform", s: "box", min: [4, 1, 4], size: [8, 2, 8], c: "stone" },
    { label: "tower bottom white section", s: "rod", a: [8, 3, 8], b: [8, 5, 8], r: 2.5, c: "white" },
    { label: "tower lower red stripe", s: "rod", a: [8, 5, 8], b: [8, 7, 8], r: 2.5, c: "red" },
    { label: "tower middle white section", s: "rod", a: [8, 7, 8], b: [8, 9, 8], r: 2.5, c: "white" },
    { label: "tower upper red stripe", s: "rod", a: [8, 9, 8], b: [8, 11, 8], r: 2.5, c: "red" },
    { label: "tower top white section", s: "rod", a: [8, 11, 8], b: [8, 12, 8], r: 2.5, c: "white" },
    { label: "entrance door at base front", s: "box", min: [7, 3, 10.4], size: [2, 3, 1], c: "black" },
    { label: "window on tower front", s: "box", min: [7.5, 8, 10.4], size: [1, 1, 1], c: "sky" },
    { label: "rock left of base", s: "ball", center: [2.5, 1, 8], radii: [2, 1, 2], c: "earth" },
    { label: "rock right of base", s: "ball", center: [13.5, 1, 8], radii: [2, 1, 2], c: "earth" },
    { label: "lantern room floor", s: "box", min: [5, 12, 5], size: [6, 1, 6], c: "iron" },
    { label: "lantern glass enclosure", s: "box", min: [6, 13, 6], size: [4, 2, 4], c: "sky" },
    // by hand: radii [1, 1, 1] lit 8 blocks inside the glass, none of them seen; wider, it shows between the glass corners
    { label: "glowing light inside lantern", s: "ball", center: [8, 14, 8], radii: [2, 1, 2], c: "yellow" },
    { label: "conical roof", s: "cone", a: [8, 15, 8], b: [8, 16, 8], r: 3.2, c: "red" },
    { label: "roof tip", s: "ball", center: [8, 16, 8], radii: [0.5, 0.5, 0.5], c: "iron" },
  ],
};

/** The octopus, as the model drew it after seeing its own picture (results-v4.json): 1,006 blocks, two-block eyes. */
const octopus: Recipe = {
  name: "octopus",
  features: ["bulbous purple head", "two expressive eyes on the front", "pink underside", "eight spreading tentacles around the base"],
  parts: [
    { label: "mantle head", s: "ball", center: [8, 10, 8], radii: [5, 6, 5], c: "purple" },
    { label: "pink underside", s: "box", min: [5, 3, 5], size: [6, 2, 6], c: "pink" },
    { label: "left eye white", s: "box", min: [5, 10, 13], size: [2, 2, 1], c: "white" },
    { label: "left pupil", s: "box", min: [5, 10, 14], size: [1, 1, 1], c: "black" },
    { label: "right eye white", s: "box", min: [9, 10, 13], size: [2, 2, 1], c: "white" },
    { label: "right pupil", s: "box", min: [10, 10, 14], size: [1, 1, 1], c: "black" },
    { label: "front-left tentacle", s: "rod", a: [6, 3, 9], b: [2, 1, 13], r: 1.5, c: "purple" },
    { label: "front-right tentacle", s: "rod", a: [10, 3, 9], b: [14, 1, 13], r: 1.5, c: "purple" },
    { label: "back-left tentacle", s: "rod", a: [6, 3, 7], b: [2, 1, 3], r: 1.5, c: "purple" },
    { label: "back-right tentacle", s: "rod", a: [10, 3, 7], b: [14, 1, 3], r: 1.5, c: "purple" },
    { label: "left tentacle", s: "rod", a: [5, 3, 8], b: [1, 1, 8], r: 1.5, c: "purple" },
    { label: "right tentacle", s: "rod", a: [11, 3, 8], b: [15, 1, 8], r: 1.5, c: "purple" },
    { label: "front tentacle", s: "rod", a: [8, 3, 10], b: [8, 1, 15], r: 1.5, c: "purple" },
    { label: "back tentacle", s: "rod", a: [8, 3, 6], b: [8, 1, 1], r: 1.5, c: "purple" },
  ],
};

/** The snowman, as the model drew it after seeing its own picture (results-v4.json): 436 blocks with the nose. */
const snowman: Recipe = {
  name: "snowman",
  features: ["large white snowball base", "medium white snowball torso with black buttons", "small white snowball head", "carrot nose and coal eyes", "woody stick arms", "red scarf around the neck", "black top hat with a red band"],
  parts: [
    { label: "bottom snowball, resting on the ground", s: "ball", center: [8, 3.5, 8], radii: [4, 3.5, 4], c: "white" },
    { label: "middle snowball, torso", s: "ball", center: [8, 7.5, 8], radii: [3, 2.5, 3], c: "white" },
    { label: "head snowball", s: "ball", center: [8, 11.5, 8], radii: [2, 2, 2], c: "white" },
    { label: "left arm stick", s: "rod", a: [5, 8, 8], b: [1, 9.5, 8], r: 0.6, c: "brown" },
    { label: "right arm stick", s: "rod", a: [11, 8, 8], b: [15, 9.5, 8], r: 0.6, c: "brown" },
    // by hand: along x 8 (between two columns) and starting in front of the head, the cone held no block's centre, so
    // the nose was missing; on column 8 and starting inside the head it is three blocks, two of them sticking out
    { label: "carrot nose, sticking out of the head's front surface", s: "cone", a: [8.5, 11.5, 9.5], b: [8.5, 11.5, 12], r: 0.6, c: "orange" },
    { label: "left eye on the head's front", s: "box", min: [7, 12, 9.8], size: [1, 1, 1], c: "black" },
    { label: "right eye on the head's front", s: "box", min: [9, 12, 9.8], size: [1, 1, 1], c: "black" },
    { label: "scarf base around the neck", s: "box", min: [5.5, 9.5, 5.5], size: [5, 1.5, 5], c: "red" },
    { label: "scarf hanging tail", s: "box", min: [6.5, 7.5, 9.5], size: [1.5, 3, 1], c: "red" },
    { label: "top hat brim", s: "box", min: [6, 13.5, 6], size: [4, 0.5, 4], c: "black" },
    { label: "top hat cylinder", s: "box", min: [6.5, 14, 6.5], size: [3, 2, 3], c: "black" },
    { label: "top hat red ribbon", s: "box", min: [6.4, 14, 6.4], size: [3.2, 0.5, 3.2], c: "red" },
    { label: "top button on torso", s: "box", min: [7.5, 8.5, 10.2], size: [1, 1, 1], c: "black" },
    { label: "middle button on torso", s: "box", min: [7.5, 7, 10.5], size: [1, 1, 1], c: "black" },
    { label: "bottom button on base", s: "box", min: [7.5, 4.5, 11.2], size: [1, 1, 1], c: "black" },
  ],
};

/** The mushroom, from the first call (results-v3.json; its second look lost 32 blocks outside the grid): 856 blocks. */
const mushroom: Recipe = {
  name: "mushroom",
  features: ["thick cream stem", "wide red cap", "white polka dots on the cap", "white gills underneath", "earthy grass base"],
  parts: [
    { label: "stem", s: "rod", a: [8, 0, 8], b: [8, 9, 8], r: 2.5, c: "cream" },
    { label: "cap", s: "ball", center: [8, 10.5, 8], radii: [6.5, 3.5, 6.5], c: "red" },
    { label: "gills underneath", s: "cone", a: [8, 9, 8], b: [8, 10, 8], r: 5.5, c: "white" },
    { label: "top spot", s: "box", min: [7, 13.5, 7], size: [2, 1, 2], c: "white" },
    { label: "front spot", s: "box", min: [7, 10, 13.5], size: [2, 2, 1], c: "white" },
    { label: "back spot", s: "box", min: [7, 10, 2], size: [2, 2, 1], c: "white" },
    { label: "left spot", s: "box", min: [1.5, 10, 7], size: [1, 2, 2], c: "white" },
    { label: "right spot", s: "box", min: [13.5, 10, 7], size: [1, 2, 2], c: "white" },
    { label: "front-left spot", s: "box", min: [3, 11, 12], size: [2, 2, 1], c: "white" },
    { label: "front-right spot", s: "box", min: [11, 11, 12], size: [2, 2, 1], c: "white" },
    { label: "back-left spot", s: "box", min: [3, 11, 4], size: [2, 2, 1], c: "white" },
    { label: "back-right spot", s: "box", min: [11, 11, 4], size: [2, 2, 1], c: "white" },
    { label: "earth base", s: "ball", center: [8, 1, 8], radii: [5, 1, 5], c: "earth" },
    { label: "grass left", s: "box", min: [3, 0, 7], size: [1, 2, 2], c: "grass" },
    { label: "grass right", s: "box", min: [12, 0, 7], size: [1, 2, 2], c: "grass" },
    { label: "grass front", s: "box", min: [7, 0, 12], size: [2, 2, 1], c: "grass" },
  ],
};

/**
 * The six ready-made objects (spec, Claude's call 3): the suggestion chips, and what the workshop offers when the AI is
 * unavailable. They cost nothing and build at once. Each chip takes one of its object's own colours, no two alike (the
 * mushroom's red cap is the rocket's red, so its chip takes the earth it grows from).
 */
export const SHELF: readonly ShelfItem[] = [
  { id: "duck", label: "Duck", chip: COLOURS.yellow, recipe: duck },
  { id: "rocket", label: "Rocket", chip: COLOURS.red, recipe: rocket },
  { id: "lighthouse", label: "Lighthouse", chip: COLOURS.sky, recipe: lighthouse },
  { id: "octopus", label: "Octopus", chip: COLOURS.purple, recipe: octopus },
  { id: "snowman", label: "Snowman", chip: COLOURS.white, recipe: snowman },
  { id: "mushroom", label: "Mushroom", chip: COLOURS.earth, recipe: mushroom },
];
