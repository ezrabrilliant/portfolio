// Shared: recipe -> cells, for both recipe formats used in the tests.
export const N = 16;
// the site's own block colours where a name matches (src/world/engine/voxel/blocks.ts), plus muted extras
export const COLOURS = {
  grass: "#8ea769", leaf: "#6e8e57", earth: "#94714f", wood: "#6b4f37", plank: "#b98f62", roof: "#b5674b", stone: "#b5afa5",
  white: "#f4f3ef", iron: "#3b3d42", orange: "#d9793f", blue: "#4f6fb8",
  red: "#b5483f", yellow: "#d9b44a", gold: "#c9a13d", green: "#5f8a4e", teal: "#4f8f8a", sky: "#9cc0d8", purple: "#7a5c93",
  pink: "#d49aa0", cream: "#e9dfc8", skin: "#d09676", brown: "#7a5a3f", grey: "#8d8a84", gray: "#8d8a84", black: "#2e3336",
};
export const COLOUR_NAMES = ["red", "orange", "yellow", "gold", "green", "leaf", "grass", "teal", "blue", "sky", "purple", "pink", "cream", "white", "skin", "brown", "wood", "plank", "earth", "roof", "stone", "grey", "iron", "black"];

const AXIS = { x: 0, y: 1, z: 2 };
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const vec = (v) => (Array.isArray(v) && v.length >= 3 ? [num(v[0]), num(v[1]), num(v[2])] : null);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

/** A test "is this point inside the part", or null when the part cannot be read. */
function tester(p) {
  if (p.s === "box") {
    const m = vec(p.min), s = vec(p.size);
    return m && s ? (c) => c.every((v, i) => v >= m[i] && v < m[i] + s[i]) : null;
  }
  if (p.s === "ball") {
    const ce = vec(p.center), r = vec(p.radii) ?? vec(p.r) ?? (Number.isFinite(+p.r) ? [+p.r, +p.r, +p.r] : null);
    return ce && r ? (c) => c.reduce((a, v, i) => a + ((v - ce[i]) / (r[i] || 1e-6)) ** 2, 0) <= 1 : null;
  }
  if ((p.s === "rod" || p.s === "cone") && vec(p.a) && vec(p.b)) { // two-point form: from a to b
    const a = vec(p.a), ab = sub(vec(p.b), a), len2 = dot(ab, ab) || 1e-6, r = num(p.r, 0.5);
    return (c) => {
      const ac = sub(c, a);
      let t = dot(ac, ab) / len2;
      if (p.s === "cone" && (t < 0 || t > 1)) return false;
      t = Math.max(0, Math.min(1, t)); // a rod has rounded ends
      const d = Math.hypot(...ac.map((v, i) => v - ab[i] * t));
      return d <= (p.s === "rod" ? r : Math.max(r * (1 - t), 0.3));
    };
  }
  if (p.s === "cyl" || p.s === "cone") { // the first tests' axis form
    const a = AXIS[p.axis] ?? 1, r = num(p.r), len = num(p.len), o = vec(p.s === "cyl" ? p.center : p.base);
    if (!o) return null;
    return (c) => {
      const along = c[a] - o[a];
      const t = p.s === "cyl" ? along / len + 0.5 : along / len;
      if (!(t >= 0 && t <= 1)) return false;
      const rad = Math.hypot(...c.map((v, i) => (i === a ? 0 : v - o[i])));
      return rad <= (p.s === "cyl" ? r : r * (1 - t));
    };
  }
  return null;
}

/**
 * Recipe -> cells [[x,y,z,colour]...] inside the 16-cube.
 * ground: when true, a model that dips below the floor or floats above it is slid vertically to stand on y = 0, and
 * one that sticks out sideways is slid back in when it fits (a program-side repair that costs no AI call).
 */
export function voxelise(recipe, { ground = false } = {}) {
  const PAD = 8, lo = -PAD, hi = N + PAD;
  const cells = new Map(), unknown = new Set();
  let bad = 0;
  for (const p of recipe?.parts ?? []) {
    const inside = tester(p);
    if (!inside) { bad++; continue; }
    const colour = p.c === "air" ? null : COLOURS[p.c];
    if (p.c !== "air" && !colour) unknown.add(String(p.c));
    for (let x = lo; x < hi; x++) for (let y = lo; y < hi; y++) for (let z = lo; z < hi; z++) {
      if (!inside([x + 0.5, y + 0.5, z + 0.5])) continue;
      const k = `${x},${y},${z}`;
      if (p.c === "air") cells.delete(k); else cells.set(k, colour ?? "#c44fd0");
    }
  }
  let all = [...cells].map(([k, c]) => [...k.split(",").map(Number), c]);
  const total = all.length;
  let shift = [0, 0, 0];
  if (ground && total) {
    for (const i of [0, 1, 2]) {
      const mn = Math.min(...all.map((c) => c[i])), mx = Math.max(...all.map((c) => c[i]));
      if (i === 1) shift[i] = -mn; // stand on the floor
      else if (mx - mn + 1 <= N) shift[i] = mn < 0 ? -mn : mx > N - 1 ? N - 1 - mx : 0; // slide back in when it fits
    }
    all = all.map(([x, y, z, c]) => [x + shift[0], y + shift[1], z + shift[2], c]);
  }
  const kept = all.filter(([x, y, z]) => x >= 0 && x < N && y >= 0 && y < N && z >= 0 && z < N);
  return { cells: kept, lost: total - kept.length, shift, unknown: [...unknown], bad };
}
