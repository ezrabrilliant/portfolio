// The Workshop's recipe: a short list of simple solid parts (what the AI returns) and the plain maths that turns it into
// coloured grid cells. Imports nothing from the app, so a server-side test can load this file directly.

/** The object lives in a cube of this many cells along each side. */
export const GRID = 16;
/** A recipe keeps at most this many parts; the rest are ignored. */
export const MAX_PARTS = 40;

/** The only colour names a part may use (plus "air", which carves a hole). */
export const COLOUR_NAMES = ["red", "orange", "yellow", "gold", "green", "leaf", "grass", "teal", "blue", "sky", "purple", "pink", "cream", "white", "skin", "brown", "wood", "plank", "earth", "roof", "stone", "grey", "iron", "black"] as const;
export type ColourName = (typeof COLOUR_NAMES)[number];

/** Each name's colour: the site's own block colours where a name matches, plus muted extras (as in the eval script). */
export const COLOURS: Record<ColourName, string> = {
  red: "#b5483f", orange: "#d9793f", yellow: "#d9b44a", gold: "#c9a13d", green: "#5f8a4e", leaf: "#6e8e57", grass: "#8ea769", teal: "#4f8f8a",
  blue: "#4f6fb8", sky: "#9cc0d8", purple: "#7a5c93", pink: "#d49aa0", cream: "#e9dfc8", white: "#f4f3ef", skin: "#d09676", brown: "#7a5a3f",
  wood: "#6b4f37", plank: "#b98f62", earth: "#94714f", roof: "#b5674b", stone: "#b5afa5", grey: "#8d8a84", iron: "#3b3d42", black: "#2e3336",
};

export type Vec = [number, number, number];
type Paint = { label: string; c: ColourName | "air" };
/**
 * One solid part. A box fills min..min+size; a ball is an ellipsoid; a rod is a round bar from a to b; a cone has radius r
 * at a and tapers to a point at b. Colour "air" carves away what earlier parts made.
 */
export type Part =
  | (Paint & { s: "box"; min: Vec; size: Vec })
  | (Paint & { s: "ball"; center: Vec; radii: Vec })
  | (Paint & { s: "rod" | "cone"; a: Vec; b: Vec; r: number });
export interface Recipe {
  name: string;
  features: string[];
  parts: Part[];
}
/** One filled cell: whole-number position in the grid and its hex colour. */
export interface Cell {
  x: number;
  y: number;
  z: number;
  c: string;
}

const POSITION = [-8, 24] as const;
const SIZE = [0.5, 32] as const;
const RADIUS = [0.3, 16] as const;

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isPaint = (v: unknown): v is Paint["c"] => v === "air" || (COLOUR_NAMES as readonly unknown[]).includes(v);

/** Three finite numbers (any further entries ignored), clamped; null when the value cannot be read as a vector. */
function vec(v: unknown, range: readonly [number, number]): Vec | null {
  if (!Array.isArray(v) || v.length < 3) return null;
  const [x, y, z] = v as unknown[];
  return isNumber(x) && isNumber(y) && isNumber(z) ? [clamp(x, range), clamp(y, range), clamp(z, range)] : null;
}

/** A part rebuilt from only the fields its shape needs, or null when it cannot be used. */
function cleanPart(raw: unknown): Part | null {
  if (typeof raw !== "object" || raw === null) return null;
  const p = raw as Record<string, unknown>;
  if (!isPaint(p.c)) return null;
  const paint: Paint = { label: typeof p.label === "string" ? p.label.slice(0, 120) : "", c: p.c };
  switch (p.s) {
    case "box": {
      const min = vec(p.min, POSITION);
      const size = vec(p.size, SIZE);
      return min && size ? { ...paint, s: "box", min, size } : null;
    }
    case "ball": {
      const center = vec(p.center, POSITION);
      const radii = vec(p.radii, RADIUS);
      return center && radii ? { ...paint, s: "ball", center, radii } : null;
    }
    case "rod":
    case "cone": {
      const a = vec(p.a, POSITION);
      const b = vec(p.b, POSITION);
      return a && b ? { ...paint, s: p.s, a, b, r: isNumber(p.r) ? clamp(p.r, RADIUS) : 0.5 } : null;
    }
    default:
      return null;
  }
}

/**
 * Takes whatever came back from the AI (or from storage) and returns a recipe that is safe to build, or null when no
 * part survives. Keeps the first {@link MAX_PARTS} valid parts, clamps every number, and drops fields it does not know.
 */
export function cleanRecipe(input: unknown): Recipe | null {
  if (typeof input !== "object" || input === null) return null;
  const raw = input as Record<string, unknown>;
  if (!Array.isArray(raw.parts)) return null;
  const parts: Part[] = [];
  for (const candidate of raw.parts as unknown[]) {
    const part = cleanPart(candidate);
    if (part) parts.push(part);
    if (parts.length >= MAX_PARTS) break;
  }
  if (parts.length === 0) return null;
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 40) : "";
  const features = Array.isArray(raw.features) ? (raw.features as unknown[]).filter((f): f is string => typeof f === "string").slice(0, 8).map((f) => f.slice(0, 80)) : [];
  return { name: name || "thing", features, parts };
}

/** A test "is this point inside the part". Points are cell centres, so a cell is filled when its centre is inside. */
type Inside = (x: number, y: number, z: number) => boolean;

function tester(p: Part): Inside {
  if (p.s === "box") {
    const [mx, my, mz] = p.min;
    const [sx, sy, sz] = p.size;
    return (x, y, z) => x >= mx && x < mx + sx && y >= my && y < my + sy && z >= mz && z < mz + sz;
  }
  if (p.s === "ball") {
    const [cx, cy, cz] = p.center;
    const [rx, ry, rz] = p.radii.map((r) => r || 1e-6);
    return (x, y, z) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1;
  }
  const [ax, ay, az] = p.a;
  const abx = p.b[0] - ax;
  const aby = p.b[1] - ay;
  const abz = p.b[2] - az;
  const len2 = abx * abx + aby * aby + abz * abz || 1e-6;
  const round = p.s === "rod";
  return (x, y, z) => {
    const cx = x - ax;
    const cy = y - ay;
    const cz = z - az;
    let t = (cx * abx + cy * aby + cz * abz) / len2;
    if (!round && (t < 0 || t > 1)) return false; // a cone ends at its two points
    t = Math.min(1, Math.max(0, t)); // a rod has rounded ends
    const d = Math.hypot(cx - abx * t, cy - aby * t, cz - abz * t);
    return d <= (round ? p.r : Math.max(p.r * (1 - t), 0.3));
  };
}

// Parts may reach this far outside the grid, so a model that overhangs can be slid back in rather than cut off.
const PAD = 8;
const LO = -PAD;
const SPAN = GRID + 2 * PAD;

/**
 * Builds the recipe's parts into cells inside the 16 cube. Later parts overwrite earlier ones and "air" deletes. A model
 * that dips below the floor or floats above it is slid to stand on y = 0, and one that sticks out sideways is slid back in
 * when it fits (a repair that costs no AI call). Whatever still lies outside is dropped and counted in `lost`.
 */
export function voxelise(recipe: Recipe): { cells: Cell[]; lost: number } {
  // one slot per scanned position: 0 is empty, otherwise the colour's index in COLOUR_NAMES plus one
  const grid = new Uint8Array(SPAN ** 3);
  for (const part of recipe.parts) {
    const inside = tester(part);
    const fill = part.c === "air" ? 0 : COLOUR_NAMES.indexOf(part.c) + 1;
    for (let i = 0; i < SPAN; i++) {
      for (let j = 0; j < SPAN; j++) {
        for (let k = 0; k < SPAN; k++) {
          if (inside(i + LO + 0.5, j + LO + 0.5, k + LO + 0.5)) grid[(i * SPAN + j) * SPAN + k] = fill;
        }
      }
    }
  }

  const all: Cell[] = [];
  for (let i = 0; i < SPAN; i++) {
    for (let j = 0; j < SPAN; j++) {
      for (let k = 0; k < SPAN; k++) {
        const v = grid[(i * SPAN + j) * SPAN + k];
        if (v) all.push({ x: i + LO, y: j + LO, z: k + LO, c: COLOURS[COLOUR_NAMES[v - 1]] });
      }
    }
  }
  const total = all.length;
  if (total === 0) return { cells: [], lost: 0 };

  const lowest = { x: Infinity, y: Infinity, z: Infinity };
  const highest = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const cell of all) {
    for (const axis of ["x", "y", "z"] as const) {
      lowest[axis] = Math.min(lowest[axis], cell[axis]);
      highest[axis] = Math.max(highest[axis], cell[axis]);
    }
  }
  const slide = (axis: "x" | "y" | "z"): number => {
    const mn = lowest[axis];
    const mx = highest[axis];
    if (axis === "y") return -mn; // stand on the floor
    if (mx - mn + 1 > GRID) return 0; // too big to fit: leave it, the overhang is dropped below
    return mn < 0 ? -mn : mx > GRID - 1 ? GRID - 1 - mx : 0;
  };
  const dx = slide("x");
  const dy = slide("y");
  const dz = slide("z");

  const cells: Cell[] = [];
  for (const { x, y, z, c } of all) {
    const nx = x + dx;
    const ny = y + dy;
    const nz = z + dz;
    if (nx >= 0 && nx < GRID && ny >= 0 && ny < GRID && nz >= 0 && nz < GRID) cells.push({ x: nx, y: ny, z: nz, c });
  }
  return { cells, lost: total - cells.length };
}

/** The cells with at least one face showing: a cell fully surrounded by other cells can never be seen, so is left out. */
export function exposed(cells: readonly Cell[]): Cell[] {
  // 1024 per axis is far wider than the grid, so no two cells share a key
  const key = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  const filled = new Set<number>();
  for (const { x, y, z } of cells) filled.add(key(x, y, z));
  return cells.filter(({ x, y, z }) => !(filled.has(key(x + 1, y, z)) && filled.has(key(x - 1, y, z)) && filled.has(key(x, y + 1, z)) && filled.has(key(x, y - 1, z)) && filled.has(key(x, y, z + 1)) && filled.has(key(x, y, z - 1))));
}
