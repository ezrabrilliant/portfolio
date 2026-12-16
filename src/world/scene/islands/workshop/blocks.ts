import { mulberry32 } from "@/world/engine/gen/rng";
import { WORKSHOP, WORKSHOP_MODEL_ORIGIN, type Slab } from "../layouts";
import { LANTERN_Y } from "../plaza/blocks";
import { PALETTE, pickColor, type PropBlock } from "../shared/props";
import { COLOURS } from "./recipe";

/** The chalkboard's slate, as in the prototype (docs/previews/23). */
export const SLATE = "#34393b";
/**
 * The lectern's sloping desk (w × d, `thick` thick, its centre `y` up, tilted `tilt` toward the visitor in front of it)
 * and the height of its raised back edge, the lectern's top (layouts.test keeps the map board off it).
 */
const DESK = { w: 0.7, d: 0.5, thick: 0.06, y: 1.02, tilt: 0.4 } as const;
export const LECTERN = {
  w: DESK.w,
  top: DESK.y + (DESK.d / 2) * Math.sin(DESK.tilt) + (DESK.thick / 2) * Math.cos(DESK.tilt),
} as const;
/**
 * The space a model may fill above the plinth: 16 object blocks of 0.33 make 5.3 blocks across and tall, with a little
 * room round them. colliders.ts keeps Ezra out of it with one invisible box.
 */
export const MODEL_SPACE = { w: 5.6, h: 6 } as const;
// The board's posts stand this far behind its plane (as the plaza sign's), so their front faces stay behind the frame.
const BOARD_POST_BACK = 0.1;

/** The plinth: 36 stone columns, one block each, its top WORKSHOP.plinth.h above the grass. */
export function plinthBlocks(): PropBlock[] {
  const { x0, z0, w, d, h } = WORKSHOP.plinth;
  const r = mulberry32(61);
  const out: PropBlock[] = [];
  for (let i = 0; i < w; i++) for (let k = 0; k < d; k++) {
    out.push({ x: x0 + i + 0.5, y: h / 2, z: z0 + k + 0.5, c: pickColor(PALETTE.stone, r), sy: h });
  }
  return out;
}

/**
 * The chalkboard: its two posts, a dark frame, the slate face and a chalk tray with one stick of chalk on it
 * (Workshop.tsx writes on the slate).
 */
export function chalkboardBlocks(): PropBlock[] {
  const { board } = WORKSHOP;
  const c = Math.cos(board.ry);
  const s = Math.sin(board.ry);
  // a point `along` the board's width and `out` in front of its plane (a three.js turn about y)
  const at = (along: number, out: number) => ({ x: board.x + c * along + s * out, z: board.z - s * along + c * out });
  const top = board.y + board.h / 2;
  const out: PropBlock[] = [];
  for (const side of [-1, 1]) {
    out.push({ ...at(side * (board.w / 2 - 0.1), -BOARD_POST_BACK), y: top / 2, c: PALETTE.wood, sx: 0.18, sy: top, sz: 0.18, ry: board.ry });
  }
  out.push({ ...at(0, 0), y: board.y, c: PALETTE.woodDark, sx: board.w + 0.12, sy: board.h + 0.12, sz: 0.08, ry: board.ry });
  out.push({ ...at(0, 0.05), y: board.y, c: SLATE, sx: board.w, sy: board.h, sz: 0.06, ry: board.ry });
  const trayY = board.y - board.h / 2 - 0.09;
  out.push({ ...at(0, 0.1), y: trayY, c: PALETTE.wood, sx: board.w, sy: 0.06, sz: 0.16, ry: board.ry });
  out.push({ ...at(board.w / 4, 0.12), y: trayY + 0.045, c: PALETTE.white, sx: 0.16, sy: 0.03, sz: 0.03, ry: board.ry });
  return out;
}

/** The workbench: a plank top on four legs, three loose blocks in the workshop's own colours lying on it. */
export function benchBlocks(): PropBlock[] {
  const { x, z } = WORKSHOP.bench;
  const top = { w: 1.6, d: 0.7, y: 0.78, thick: 0.12 };
  const out: PropBlock[] = [{ x, y: top.y, z, c: PALETTE.plank[0], sx: top.w, sy: top.thick, sz: top.d }];
  const legH = top.y - top.thick / 2;
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
    out.push({ x: x + dx * (top.w / 2 - 0.12), y: legH / 2, z: z + dz * (top.d / 2 - 0.1), c: PALETTE.wood, sx: 0.12, sy: legH, sz: 0.12 });
  }
  const on = top.y + top.thick / 2 + 0.15;
  out.push({ x: x - 0.5, y: on, z: z - 0.05, c: COLOURS.red, sx: 0.3, sy: 0.3, sz: 0.3 });
  out.push({ x: x + 0.05, y: on, z: z + 0.1, c: COLOURS.yellow, sx: 0.3, sy: 0.3, sz: 0.3, ry: 0.5 });
  out.push({ x: x + 0.05, y: on + 0.3, z: z + 0.1, c: COLOURS.blue, sx: 0.3, sy: 0.3, sz: 0.3, ry: 0.2 });
  return out;
}

/** The lectern (a foot, its post and the sloping desk with a sheet of paper) and the lamp post with its lantern's cap. */
export function workshopPropBlocks(): PropBlock[] {
  const { lectern, lamp } = WORKSHOP;
  const n = { y: Math.cos(DESK.tilt), z: Math.sin(DESK.tilt) }; // the desk's upward normal, leaning toward the visitor
  const paper = DESK.thick / 2 + 0.008;
  return [
    { x: lectern.x, y: 0.04, z: lectern.z, c: PALETTE.woodDark, sx: 0.5, sy: 0.08, sz: 0.4 },
    { x: lectern.x, y: 0.54, z: lectern.z, c: PALETTE.wood, sx: 0.14, sy: 0.92, sz: 0.14 },
    { x: lectern.x, y: DESK.y, z: lectern.z, c: PALETTE.plank[1], sx: DESK.w, sy: DESK.thick, sz: DESK.d, rx: DESK.tilt },
    { x: lectern.x, y: DESK.y + n.y * paper, z: lectern.z + n.z * paper, c: COLOURS.cream, sx: 0.44, sy: 0.015, sz: 0.32, rx: DESK.tilt },
    { x: lamp.x, y: 0.82, z: lamp.z, c: PALETTE.wood, sx: 0.16, sy: 1.64, sz: 0.16 },
    { x: lamp.x, y: LANTERN_Y + 0.17, z: lamp.z, c: PALETTE.woodDark, sx: 0.36, sy: 0.06, sz: 0.36 },
  ];
}

/** The model's space (MODEL_SPACE) standing on the plinth's top, centred on WORKSHOP_MODEL_ORIGIN. */
export function modelSpace(): Slab {
  const [x, y, z] = WORKSHOP_MODEL_ORIGIN;
  return { x, y: y + MODEL_SPACE.h / 2, z, sx: MODEL_SPACE.w, sy: MODEL_SPACE.h, sz: MODEL_SPACE.w };
}
