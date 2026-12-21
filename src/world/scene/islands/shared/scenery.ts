import type { IslandShape } from "@/world/engine/gen/islandGen";
import type { IslandPlacement, WorldLayout } from "@/world/engine/gen/layout";
import { mulberry32 } from "@/world/engine/gen/rng";
import type { Vec3 } from "@/world/engine/types";
import { blockDef, blockId } from "@/world/engine/voxel/blocks";
import { VIEW_F, VIEW_R } from "../types";
import { PALETTE, pickColor, treeBlocks, type PropBlock } from "./props";

/**
 * Scenery every island shares (mood pass, 21 Dec 2026): ground cover, a spring with a brook and a waterfall, roots and
 * crystals under the rock, and small islets adrift around it. All of it is drawn only, nothing collides: it is ankle
 * high where Ezra walks, or out of his reach. Island-local coordinates, y = 0 on the grass.
 */

const colors = (name: "grass" | "earth" | "stone") => blockDef(blockId(name))!.colors;
export const GRASS = colors("grass");
export const EARTH = colors("earth");
export const STONE = colors("stone");
export const BLADES = ["#5c9e3e", "#6fb048", "#4e8f39"] as const;
export const WATER = ["#4fb3e8", "#62c0ee"] as const;
export const FOAM = "#eaf8ff";

/** What grows on an island and what glints under it: each island has its own colours. */
export interface SceneryTheme { petals: readonly string[]; crystals: readonly string[] }

const DEFAULT_THEME: SceneryTheme = { petals: ["#f25c54", "#f7b32b", "#f08fb0", "#fff3d6", "#9a7bd6", "#ff8a4a"], crystals: ["#7fe3ff", "#b79bff"] };
export const THEMES: Record<string, SceneryTheme> = {
  hero: DEFAULT_THEME,
  gtid: { petals: ["#fa5d19", "#fff3d6", "#f7b32b"], crystals: ["#7fe3ff", "#4fb3e8"] },
  "petak-umpet": { petals: ["#f25c54", "#f7b32b", "#f08fb0", "#fff3d6"], crystals: ["#ffd166", "#7fe3ff"] },
  "orbit-store": { petals: ["#3d62f8", "#9fb4ff", "#fff3d6"], crystals: ["#9fb4ff", "#7fe3ff"] },
  "ezra-bot": { petals: ["#9a7bd6", "#f08fb0", "#fff3d6"], crystals: ["#b79bff", "#f08fb0"] },
  "web-plaza": { petals: ["#efe7cf", "#f08fb0", "#9a7bd6", "#f7b32b"], crystals: ["#7fe3ff", "#b79bff"] },
  workshop: { petals: ["#f7b32b", "#fff3d6", "#ff8a4a"], crystals: ["#ffd166", "#ff8a4a"] },
};
export const themeOf = (id: string): SceneryTheme => THEMES[id] ?? DEFAULT_THEME;

/** Is the grass at this spot open, with `pad` blocks of room round it? */
export type Open = (x: number, z: number, pad?: number) => boolean;

/** The whole top cells of an island's grass (a tuft never hangs over the rim). */
export function topCells(shape: IslandShape, reach = 14): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) if (shape.surface(x, z) !== null) out.push([x, z]);
  return out;
}

/**
 * Grass tufts, flowers in drifts, low bushes and pebbles scattered over the open grass. As much of each as the open
 * ground has room for, seeded: the same garden on every visit.
 */
export function groundCover(cells: ReadonlyArray<readonly [number, number]>, open: Open, theme: SceneryTheme, seed: number): PropBlock[] {
  const r = mulberry32(seed);
  const out: PropBlock[] = [];
  const free = cells.filter(([x, z]) => open(x, z));
  if (free.length === 0) return out;
  const spot = (pad: number): [number, number] | null => {
    for (let tries = 0; tries < 30; tries++) {
      const [cx, cz] = free[Math.floor(r() * free.length)];
      const x = cx + (r() - 0.5) * 0.8;
      const z = cz + (r() - 0.5) * 0.8;
      if (open(x, z, pad)) return [x, z];
    }
    return null;
  };
  const n = free.length;
  // grass tufts: a few blades each
  for (let i = 0; i < Math.round(n * 0.55); i++) {
    const p = spot(0);
    if (!p) continue;
    const blades = 2 + Math.floor(r() * 2);
    for (let k = 0; k < blades; k++) {
      const h = 0.18 + r() * 0.26;
      out.push({ x: p[0] + (r() - 0.5) * 0.22, y: h / 2, z: p[1] + (r() - 0.5) * 0.22, c: pickColor(BLADES, r), sx: 0.06, sy: h, sz: 0.06, sway: 1 });
    }
  }
  // flowers, in loose drifts of one to three
  for (let i = 0; i < Math.round(n * 0.13); i++) {
    const p = spot(0.1);
    if (!p) continue;
    const c = pickColor(theme.petals, r);
    const count = 1 + Math.floor(r() * 3);
    for (let k = 0; k < count; k++) {
      const x = p[0] + (r() - 0.5) * 0.7;
      const z = p[1] + (r() - 0.5) * 0.7;
      if (!open(x, z, 0.1)) continue;
      const h = 0.2 + r() * 0.14;
      out.push({ x, y: h / 2, z, c: BLADES[0], sx: 0.05, sy: h, sz: 0.05, sway: 0.5 });
      out.push({ x, y: h + 0.05, z, c, sx: 0.2, sy: 0.1, sz: 0.2, sway: 1 });
      out.push({ x, y: h + 0.11, z, c: "#ffe58a", sx: 0.08, sy: 0.05, sz: 0.08, sway: 1 });
    }
  }
  // low bushes: leaf blocks that bend aside when Ezra walks through
  for (let i = 0; i < Math.round(n * 0.045); i++) {
    const p = spot(0.5);
    if (!p) continue;
    const s = 0.5 + r() * 0.25;
    out.push({ x: p[0], y: s * 0.4, z: p[1], c: pickColor(PALETTE.leaf, r), sx: s, sy: s * 0.8, sz: s, sway: 0.4, ry: r() });
    out.push({ x: p[0] + 0.22, y: s * 0.3, z: p[1] + 0.18, c: pickColor(PALETTE.leaf, r), sx: s * 0.7, sy: s * 0.6, sz: s * 0.7, sway: 0.4, ry: r() });
    if (r() < 0.6) out.push({ x: p[0] - 0.1, y: s * 0.82, z: p[1] + 0.05, c: pickColor(theme.petals, r), sx: 0.14, sy: 0.1, sz: 0.14, sway: 0.6 });
  }
  // pebbles
  for (let i = 0; i < Math.round(n * 0.07); i++) {
    const p = spot(0.2);
    if (!p) continue;
    const s = 0.16 + r() * 0.2;
    out.push({ x: p[0], y: s * 0.3, z: p[1], c: pickColor(STONE, r), sx: s, sy: s * 0.6, sz: s * 0.8, ry: r() * 3 });
  }
  return out;
}

/** Roots hanging off the front rim, crystals under the rock and loose stones drifting below its tip. */
export function undersideBlocks(shape: IslandShape, theme: SceneryTheme, seed: number, radius: number, depth: number): PropBlock[] {
  const r = mulberry32(seed);
  const out: PropBlock[] = [];
  const low = new Map<string, number>();
  for (const c of shape.cells) {
    const k = `${c.x},${c.z}`;
    if (c.y < (low.get(k) ?? 1)) low.set(k, c.y);
  }
  const cells = topCells(shape);
  for (const [x, z] of cells) {
    if (shape.surface(x, z + 1) !== null) continue;
    // a front-facing rim cell: roots down its face
    for (let k = 0; k < 2; k++) {
      if (r() < 0.45) continue;
      const len = 0.6 + r() * 1.6;
      out.push({ x: x + (r() - 0.5) * 0.7, y: -1 - len / 2, z: z + 0.5 + 0.04, c: r() < 0.5 ? PALETTE.woodDark : "#4f7f3c", sx: 0.09, sy: len, sz: 0.09 });
    }
  }
  // crystals: under the rock where the front of the underside shows
  const front = cells.filter(([x, z]) => z >= -1 && Math.hypot(x, z) < radius * 0.6);
  for (let i = 0; i < Math.min(front.length, 4 + Math.round(radius / 2)); i++) {
    const [x, z] = front[Math.floor(r() * front.length)];
    const bottom = low.get(`${x},${z}`);
    if (bottom === undefined) continue;
    const len = 0.5 + r() * 0.7;
    out.push({ x: x + (r() - 0.5) * 0.4, y: bottom - 1 - len / 2 + 0.1, z: z + 0.2, c: pickColor(theme.crystals, r), sx: 0.26, sy: len, sz: 0.26, rz: (r() - 0.5) * 0.5, rx: (r() - 0.5) * 0.4 });
  }
  // loose stones below the tip
  for (let i = 0; i < 7; i++) {
    const s = 0.3 + r() * 0.5;
    out.push({ x: (r() - 0.5) * radius, y: -depth - 2 - r() * 5, z: (r() - 0.5) * radius * 0.8 + 1, c: pickColor(i % 3 ? STONE : EARTH, r), sx: s, sy: s, sz: s, ry: r() * 3, rx: r() });
  }
  return out;
}

/** A spring by the front rim: the column it runs down (`x`), the rim cell it leaves by (`z`), and how far the water falls. */
export interface Fall { x: number; z: number; w: number; length: number }

/**
 * A place for a spring, a short brook and a waterfall off the front rim: a front rim cell with three open cells behind it
 * and open ground either side, the one nearest a third of the way in from the island's left. null when the front is taken.
 */
export function findFall(shape: IslandShape, open: Open, radius: number, length: number): Fall | null {
  let best: Fall | null = null;
  let bestD = Infinity;
  const want = -radius * 0.45;
  for (const [x, z] of topCells(shape)) {
    if (z < radius * 0.35 || shape.surface(x, z + 1) !== null) continue;
    let ok = true;
    // the rim cell itself may stand alone on a stepped rim; the three behind it need open ground either side
    for (let k = 0; ok && k <= 3; k++) ok = open(x, z - k, k === 0 ? 0 : 0.55);
    if (!ok) continue;
    const d = Math.abs(x - want);
    if (d < bestD) {
      bestD = d;
      best = { x, z, w: 0.8, length };
    }
  }
  return best;
}

/** The ground a spring and its brook take: nothing else grows there. */
export const inFall = (f: Fall | null, x: number, z: number, pad = 0) => f !== null && Math.abs(x - f.x) < 0.95 + pad && z > f.z - 3.6 - pad && z < f.z + 0.6;

/** The spring's stones, its pool, the brook to the rim and the foam where it tips over (the falling sheet is Waterfall's). */
export function fallBlocks(f: Fall, seed: number): PropBlock[] {
  const r = mulberry32(seed);
  const out: PropBlock[] = [
    // the pool and the brook
    { x: f.x, y: 0.035, z: f.z - 2.1, c: WATER[0], sx: 1.5, sy: 0.07, sz: 1.3 },
    { x: f.x + 0.15, y: 0.05, z: f.z - 2.15, c: WATER[1], sx: 0.7, sy: 0.07, sz: 0.55 },
    { x: f.x, y: 0.035, z: f.z - 0.5, c: WATER[0], sx: f.w, sy: 0.07, sz: 2.1 },
    { x: f.x, y: 0.06, z: f.z + 0.4, c: FOAM, sx: f.w, sy: 0.1, sz: 0.24 },
    // the spring: a small stack of stones at the pool's back, water welling over it
    { x: f.x - 0.15, y: 0.3, z: f.z - 2.95, c: STONE[0], sx: 0.9, sy: 0.6, sz: 0.6, ry: 0.2 },
    { x: f.x + 0.5, y: 0.2, z: f.z - 2.9, c: STONE[2], sx: 0.6, sy: 0.4, sz: 0.5, ry: -0.3 },
    { x: f.x - 0.1, y: 0.72, z: f.z - 2.95, c: STONE[1], sx: 0.5, sy: 0.3, sz: 0.45, ry: 0.5 },
    { x: f.x - 0.05, y: 0.45, z: f.z - 2.62, c: WATER[1], sx: 0.28, sy: 0.84, sz: 0.08 },
  ];
  for (const [dx, dz] of [[-0.85, -2.3], [0.85, -1.8], [-0.8, -1.5], [0.58, -0.8], [-0.6, -0.2], [0.58, 0.25]] as const) {
    const s = 0.26 + r() * 0.22;
    out.push({ x: f.x + dx, y: s * 0.35, z: f.z + dz, c: pickColor(STONE, r), sx: s, sy: s * 0.7, sz: s * 0.85, ry: r() * 3 });
  }
  for (const [dx, dz] of [[-0.8, -2.7], [0.85, -2.4], [-0.62, -1.0]] as const) {
    for (let k = 0; k < 3; k++) {
      const h = 0.5 + r() * 0.5;
      out.push({ x: f.x + dx + (r() - 0.5) * 0.3, y: h / 2, z: f.z + dz + (r() - 0.5) * 0.3, c: pickColor(BLADES, r), sx: 0.07, sy: h, sz: 0.07, sway: 1 });
    }
  }
  return out;
}

export interface IsletSpec {
  /** centre of its grass top, island-local */
  x: number; y: number; z: number;
  radius: number;
  seed: number;
  /** what grows on it */
  top: "tree" | "bush" | "rock";
}

/** One islet's blocks about its own centre (y = 0 on its grass): a wobbly grass top over earth, tapering to stone. */
export function isletBlocks(spec: IsletSpec, theme: SceneryTheme = DEFAULT_THEME): PropBlock[] {
  const r = mulberry32(spec.seed);
  const out: PropBlock[] = [];
  const R = spec.radius;
  const a1 = r() * 6.28;
  const depth = Math.max(2, Math.round(R * 1.6));
  const N = Math.ceil(R) + 1;
  for (let x = -N; x <= N; x++) for (let z = -N; z <= N; z++) {
    const d = Math.hypot(x, z);
    const rad = R * (1 + 0.16 * Math.sin(Math.atan2(z, x) * 3 + a1));
    if (d > rad) continue;
    out.push({ x, y: -0.5, z, c: pickColor(GRASS, r) });
    for (let y = 1; y <= depth; y++) {
      const rs = (rad - 0.5) * Math.pow(1 - (y - 1) / depth, 0.9);
      if (d > rs) break;
      out.push({ x, y: -0.5 - y, z, c: pickColor(y === 1 ? EARTH : STONE, r) });
    }
  }
  if (spec.top === "tree") {
    out.push(...treeBlocks(0, 0, 2, spec.seed));
    out.push({ x: 1, y: 0.16, z: 1, c: theme.petals[0], sx: 0.2, sy: 0.1, sz: 0.2, sway: 1 }, { x: -1, y: 0.16, z: 1, c: theme.petals[1 % theme.petals.length], sx: 0.2, sy: 0.1, sz: 0.2, sway: 1 });
  } else if (spec.top === "bush") {
    out.push({ x: 0.2, y: 0.35, z: -0.2, c: PALETTE.leaf[0], sx: 0.9, sy: 0.7, sz: 0.9, sway: 0.4 }, { x: -0.5, y: 0.25, z: 0.4, c: PALETTE.leaf[3], sx: 0.6, sy: 0.5, sz: 0.6, sway: 0.4 });
    out.push({ x: 0.3, y: 0.75, z: -0.1, c: theme.petals[0], sx: 0.18, sy: 0.12, sz: 0.18, sway: 0.6 });
  } else {
    out.push({ x: 0, y: 0.4, z: 0, c: STONE[0], sx: 0.9, sy: 0.8, sz: 0.8, ry: 0.4 }, { x: 0.5, y: 0.2, z: 0.4, c: STONE[2], sx: 0.5, sy: 0.4, sz: 0.5, ry: 1 });
    out.push({ x: -0.1, y: 1.05, z: 0, c: theme.crystals[0], sx: 0.24, sy: 0.6, sz: 0.24, rz: 0.2 });
  }
  return out;
}

/** The hero island's islets, placed by hand (the first view of the world). */
export const HERO_ISLETS: readonly IsletSpec[] = [
  { x: -3.5, y: 3.5, z: -11.5, radius: 2.3, seed: 11, top: "tree" },
  { x: 6.5, y: -5, z: 10.5, radius: 1.9, seed: 23, top: "bush" },
  { x: -10.5, y: -2.5, z: 6.5, radius: 1.3, seed: 37, top: "rock" },
  { x: 9, y: 6, z: -15, radius: 1.5, seed: 41, top: "rock" },
];

/** Where an islet may drift, from the island's centre: `left` and `back` in radii plus blocks, seen from the tour camera. */
const DRIFTS: ReadonlyArray<{ left: [number, number]; back: [number, number]; y: number; r: number; top: IsletSpec["top"] }> = [
  { left: [0.6, 2], back: [1.2, 4], y: 3.5, r: 2.2, top: "tree" },
  { left: [-0.7, -2], back: [-1.0, -4], y: -5, r: 1.8, top: "bush" },
  { left: [1.3, 4], back: [-0.3, 0], y: -2.5, r: 1.3, top: "rock" },
  { left: [-1.0, -3], back: [1.6, 6], y: 6, r: 1.5, top: "rock" },
  { left: [1.5, 5], back: [0.9, 2], y: 1.5, r: 1.6, top: "bush" },
];

const segDist = (p: Vec3, a: Vec3, b: Vec3, flat: boolean): number => {
  const ax = b.x - a.x, ay = flat ? 0 : b.y - a.y, az = b.z - a.z;
  const px = p.x - a.x, py = flat ? 0 : p.y - a.y, pz = p.z - a.z;
  const t = Math.min(1, Math.max(0, (px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az || 1)));
  return Math.hypot(px - ax * t, py - ay * t, pz - az * t);
};

/**
 * Islets for every island (island-local), up to three each: the hero's by hand, the others at the DRIFTS spots that are
 * clear of every other island, every crossing, every islet already placed and every sight line (`sights`: a tour
 * camera and what it looks at, so no islet drifts between a camera and its island, nor into a camera).
 */
export function planIslets(layout: WorldLayout, sights: ReadonlyArray<{ camera: Vec3; target: Vec3 }>, extra: readonly Vec3[] = []): Record<string, IsletSpec[]> {
  const out: Record<string, IsletSpec[]> = {};
  const placed: Array<{ p: Vec3; r: number }> = [];
  const world = (isl: IslandPlacement, s: { x: number; y: number; z: number }): Vec3 => ({ x: isl.origin.x + 0.5 + s.x, y: isl.origin.y + 1 + s.y, z: isl.origin.z + 0.5 + s.z });
  const hero = layout.islands.find((i) => i.id === "hero");
  if (hero) {
    out.hero = [...HERO_ISLETS];
    for (const s of HERO_ISLETS) placed.push({ p: world(hero, s), r: s.radius });
  }
  for (const isl of layout.islands) {
    if (isl.id === "hero") continue;
    const list: IsletSpec[] = [];
    DRIFTS.forEach((d, i) => {
      if (list.length >= 3) return;
      // a small island's islets are smaller and drift further off, or they would crowd it
      const small = isl.radius < 5;
      const scale = small ? 0.7 : 1;
      const left = d.left[0] * isl.radius + d.left[1] * (small ? 1.8 : 1);
      const back = d.back[0] * isl.radius + d.back[1] * (small ? 1.8 : 1);
      const spec: IsletSpec = {
        x: -VIEW_R.x * left + VIEW_F.x * back, y: d.y, z: -VIEW_R.z * left + VIEW_F.z * back,
        radius: d.r * scale, seed: isl.seed % 9973 + i * 131 + 7, top: d.top,
      };
      const p = world(isl, spec);
      const r = spec.radius;
      const flat = { ...p, y: 0 };
      if (layout.islands.some((o) => o.id !== isl.id && Math.hypot(o.origin.x + 0.5 - p.x, o.origin.z + 0.5 - p.z) < o.radius * 1.25 + r + 3)) return;
      if (layout.crossings.some((c) => segDist(flat, { ...c.a, y: 0 }, { ...c.b, y: 0 }, true) < r + 3.5)) return;
      if (extra.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < r + 3.5)) return;
      if (placed.some((o) => Math.hypot(o.p.x - p.x, o.p.y - p.y, o.p.z - p.z) < o.r + r + 2.5)) return;
      if (sights.some((s) => segDist(p, s.camera, s.target, false) < r + 3.5)) return;
      list.push(spec);
      placed.push({ p, r });
    });
    out[isl.id] = list;
  }
  return out;
}
