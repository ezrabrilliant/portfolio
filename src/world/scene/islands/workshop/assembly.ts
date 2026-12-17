import { mulberry32 } from "@/world/engine/gen/rng";
import { GRID, type Cell } from "./recipe";

// How a model's blocks fly in and assemble on the plinth, free of three/React so it can be sampled in tests. Modelled on
// voxelTitleSim.ts and the prototype's build()/stepBuild() (docs/previews/23/index.html), but sampled at a time instead
// of stepped, so any frame can be drawn straight from the plan. Lengths are world blocks, times seconds.

/** One object block, in world blocks: a whole 16-block model is about 5.3 across (spec §2). */
export const BLOCK = 0.33;
/** The whole assembly, whatever the size: the last block lands this long after the first sets off. */
export const ASSEMBLE_S = 4;
/** How long the model on the plinth lifts and fades before a new one assembles. */
export const LEAVE_S = 0.6;
/** One block's flight, from its start in the air to its home. */
export const FLIGHT_S = 0.6;
/** The squash at the end of a flight: the block sits home and its scale dips to SQUASH_DIP, then it has landed. */
export const SQUASH_S = 0.08;
const SQUASH_DIP = 0.85;
/** The first landing: no flight may start before 0. */
const FIRST_LANDING = FLIGHT_S + SQUASH_S;

/**
 * A planned assembly. `count` blocks, one per cell given to planAssembly and in that order, landing one row of the model
 * (a layer) after another within `duration`. The arrays hold each block's numbers (three per block for a point).
 */
export interface Assembly {
  count: number;
  layers: number;
  duration: number;
  /** Where each block rests, relative to the model origin (the grid's floor centre, cell corner (8, 0, 8)). */
  readonly home: Float64Array;
  /** Where each block's flight starts, above and outside its home. */
  readonly from: Float64Array;
  /** The point each block's curved path bends toward (a quadratic Bézier's control point). */
  readonly bend: Float64Array;
  /** Each block's layer: its row's rank among the model's rows, 0 at the bottom. */
  readonly layer: Uint16Array;
  /** When each block has landed: home, whole and solid from then on. */
  readonly land: Float64Array;
  /** Each layer's slot (start and end, two per layer): its blocks land within it, the last at its end. */
  readonly slot: Float64Array;
}

/**
 * Time over the landing window, slower for the first and last blocks and fastest in the middle (the prototype's ease):
 * `f` is how far through the blocks (0..1), the result how far through the window.
 */
const ease = (f: number) => f + Math.sin(2 * Math.PI * f) / (4 * Math.PI);

/**
 * Plans how `cells` assemble: bottom layer first, each layer's blocks in a turn around the model's middle (a spiral, as
 * the turn starts further round on each layer). Layers get time by the square root of their size, so a wide base takes
 * longer than a spire's tip without starving it. `seed` varies the paths and the order within a layer.
 */
export function planAssembly(cells: readonly Cell[], seed: number): Assembly {
  const count = cells.length;
  const r = mulberry32(seed);
  const rows = [...new Set(cells.map((c) => c.y))].sort((a, b) => a - b);
  const rank = new Map(rows.map((y, k) => [y, k]));
  const layers = rows.length;
  const home = new Float64Array(count * 3);
  const from = new Float64Array(count * 3);
  const bend = new Float64Array(count * 3);
  const layer = new Uint16Array(count);
  const land = new Float64Array(count);
  const slot = new Float64Array(layers * 2);

  const members: number[][] = rows.map(() => []);
  const turn = new Float64Array(count);
  cells.forEach((c, i) => {
    const hx = (c.x + 0.5 - GRID / 2) * BLOCK;
    const hy = (c.y + 0.5) * BLOCK;
    const hz = (c.z + 0.5 - GRID / 2) * BLOCK;
    home.set([hx, hy, hz], i * 3);
    const k = rank.get(c.y) ?? 0;
    layer[i] = k;
    members[k].push(i);
    const around = Math.atan2(hz, hx);
    turn[i] = ((((around - k * 2.4) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) + r() * 0.5;
    // from above and outside, roughly along the block's own direction from the middle (the prototype's numbers)
    const a = (hx || hz ? around : r() * 2 * Math.PI) + (r() - 0.5);
    const out = 3.5 + r() * 3;
    const up = 3.5 + r() * 3;
    const sx = hx + Math.cos(a) * out;
    const sz = hz + Math.sin(a) * out;
    from.set([sx, hy + up, sz], i * 3);
    bend.set([hx + (sx - hx) * 0.22, hy + 1.4 + r() * 1.2 + up * 0.25, hz + (sz - hz) * 0.22], i * 3);
  });

  // each layer's share of the landing window, then its blocks spread over its slot in turn order
  const weight = members.map((m) => Math.sqrt(m.length));
  const total = weight.reduce((a, b) => a + b, 0);
  const at = (f: number) => FIRST_LANDING + (ASSEMBLE_S - FIRST_LANDING) * ease(f);
  let done = 0;
  members.forEach((m, k) => {
    const start = at(done / total);
    done += weight[k];
    const end = k === layers - 1 ? ASSEMBLE_S : at(done / total);
    slot[2 * k] = start;
    slot[2 * k + 1] = end;
    m.sort((a, b) => turn[a] - turn[b]);
    m.forEach((i, j) => {
      land[i] = j === m.length - 1 ? end : start + ((end - start) * (j + 1)) / m.length;
    });
  });
  return { count, layers, duration: ASSEMBLE_S, home, from, bend, layer, land, slot };
}

/** Block i at time t (seconds since the start): position relative to the model origin, scale and opacity. */
export function sampleAssembly(a: Assembly, i: number, t: number, reduced: boolean, out: { x: number; y: number; z: number; s: number; o: number }): void {
  const j = i * 3;
  const hx = a.home[j];
  const hy = a.home[j + 1];
  const hz = a.home[j + 2];
  const land = a.land[i];
  if (reduced) {
    // no flight: the block's whole layer fades in over its slot
    const k = a.layer[i];
    const start = a.slot[2 * k];
    const end = a.slot[2 * k + 1];
    out.x = hx;
    out.y = hy;
    out.z = hz;
    out.s = 1;
    out.o = t >= end ? 1 : t <= start ? 0 : (t - start) / (end - start);
    return;
  }
  if (t >= land) {
    out.x = hx;
    out.y = hy;
    out.z = hz;
    out.s = 1;
    out.o = 1;
    return;
  }
  const squashAt = land - SQUASH_S;
  if (t >= squashAt) {
    // home, squashed: its bottom stays on what it landed on
    const s = 1 - (1 - SQUASH_DIP) * Math.sin((Math.PI * (t - squashAt)) / SQUASH_S);
    out.x = hx;
    out.y = hy - ((1 - s) * BLOCK) / 2;
    out.z = hz;
    out.s = s;
    out.o = 1;
    return;
  }
  const p = (t - (squashAt - FLIGHT_S)) / FLIGHT_S;
  if (p < 0) {
    // not yet set off: unseen at its start
    out.x = a.from[j];
    out.y = a.from[j + 1];
    out.z = a.from[j + 2];
    out.s = 0;
    out.o = 0;
    return;
  }
  // along the curve, gathering speed as it falls in; it grows from a quarter size and fades in as it sets off
  const u = 0.35 * p + 0.65 * p * p;
  const w0 = (1 - u) * (1 - u);
  const w1 = 2 * u * (1 - u);
  const w2 = u * u;
  out.x = w0 * a.from[j] + w1 * a.bend[j] + w2 * hx;
  out.y = w0 * a.from[j + 1] + w1 * a.bend[j + 1] + w2 * hy;
  out.z = w0 * a.from[j + 2] + w1 * a.bend[j + 2] + w2 * hz;
  out.s = p < 0.25 ? 0.25 + 3 * p : 1;
  out.o = Math.min(1, p / 0.2);
}

/** How many layers have wholly landed by time t: one more each time a layer's last block lands (one pop per layer). */
export function layersLanded(a: Assembly, t: number): number {
  let n = 0;
  while (n < a.layers && t >= a.slot[2 * n + 1]) n++;
  return n;
}
