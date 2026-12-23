// Lift: small helpers shared by the car and the floors. Lengths are in metres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE, mergeGeometries };

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
let seed = 20261223;
export const rand = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const rr = (a, b) => a + (b - a) * rand();

// materials: `mat` is lit by the floor's light, `lit` shines by itself (and blooms when k > 1)
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, metalness: 0, ...o });
export const lit = (color, k = 1, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), fog: false, ...o });

export function put(parent, geo, material, p = [0, 0, 0], o = {}) {
  const m = new THREE.Mesh(geo, material); m.position.set(p[0], p[1], p[2]);
  if (o.r) m.rotation.set(o.r[0], o.r[1], o.r[2]);
  if (o.s !== undefined) { if (Array.isArray(o.s)) m.scale.set(o.s[0], o.s[1], o.s[2]); else m.scale.setScalar(o.s); }
  m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false; parent.add(m); return m;
}
export const group = (parent, p = [0, 0, 0]) => { const g = new THREE.Group(); g.position.set(p[0], p[1], p[2]); parent.add(g); return g; };
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const ball = (r = 1, w = 32, h = 20) => new THREE.SphereGeometry(r, w, h);
export const cyl = (r1, r2, h, n = 24) => new THREE.CylinderGeometry(r1, r2, h, n);
export const lathe = (pts, n = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// a thin rod between two points
export function rod(parent, a, b, r, material, o = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), m = put(parent, cyl(r, r, d.length(), 10), material, A.clone().add(B).multiplyScalar(.5).toArray(), o);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
}
// points that keep their size on screen or in the world
export function specks(parent, n, place, { size = .06, color = 0xffffff, k = 1, world = true, opacity = 1 } = {}) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { place(i, v); pos.set([v.x, v.y, v.z], i * 3); col.set([1, 1, 1], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: world, color: new THREE.Color(color).multiplyScalar(k), vertexColors: true, transparent: true, opacity, depthWrite: false, fog: false }));
  p.frustumCulled = false; parent.add(p); return { points: p, pos, col, n, dirty() { g.attributes.position.needsUpdate = true; }, tint() { g.attributes.color.needsUpdate = true; } };
}
// one small fish, nose towards +x
export function fishGeo() {
  const b = ball(.5, 14, 10); b.scale(1, .5, .3);
  const t = new THREE.ConeGeometry(.34, .5, 4); t.rotateZ(-Math.PI / 2); t.scale(1, 1, .25); t.translate(-.62, 0, 0);
  return mergeGeometries([b, t]);
}

// ---------------------------------------------------------------- the car
export const CAR = { W: 3.2, D: 3.4, H: 2.7, DW: 2.4, DH: 2.3 };   // a wide goods lift: the doorway is the picture
export const M = {};
export function carMaterials(envMap) {
  const terrazzo = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#d8cdb8'; g.fillRect(0, 0, w, h);
    const chips = ['#8b3a2f', '#2f5d50', '#f1eadb', '#c9a24a', '#3d3a36', '#a9b7b0'];
    for (let i = 0; i < 1100; i++) { g.fillStyle = chips[i % chips.length]; g.beginPath(); g.ellipse(rand() * w, rand() * h, 2 + rand() * 8, 2 + rand() * 5, rand() * 3, 0, TAU); g.fill(); }
  });
  terrazzo.wrapS = terrazzo.wrapT = THREE.RepeatWrapping; terrazzo.repeat.set(2.6, 2.8);
  M.floor = mat(0xffffff, { map: terrazzo, roughness: .5 });
  M.wall = mat(0x3f917d, { roughness: .5 });
  M.dado = mat(0x2a6b5c, { roughness: .55 });
  M.ceil = mat(0xb8bfae, { roughness: .9 });
  M.steel = mat(0xc4cad0, { roughness: .45, metalness: .85, envMap, envMapIntensity: .7 });
  M.brass = mat(0xb98f45, { roughness: .55, metalness: .85, envMap, envMapIntensity: .5 });
  M.door = mat(0x8f979e, { roughness: .62, metalness: .7, envMap, envMapIntensity: .5 });
  M.lamp = lit(0xfff0d2, 1.12);
  M.dark = mat(0x101314, { roughness: .9 });
}
export function buildCar({ back = true, rail = true } = {}) {
  const g = new THREE.Group(), { W, D, H, DW, DH } = CAR, T = .1, side = (W - DW) / 2;
  put(g, box(W + T * 2, T, D + T), M.floor, [0, -T / 2, D / 2]);
  put(g, box(W + T * 2, T, D + T), M.ceil, [0, H + T / 2, D / 2]);
  for (const s of [-1, 1]) {
    put(g, box(T, H, D + T), M.wall, [s * (W / 2 + T / 2), H / 2, D / 2]);
    put(g, box(.02, .95, D), M.dado, [s * (W / 2 - .01), .475, D / 2]);
    put(g, box(.03, .035, D), M.brass, [s * (W / 2 - .015), .97, D / 2]);
    if (rail) { rod(g, [s * (W / 2 - .1), 1.08, .35], [s * (W / 2 - .1), 1.08, D - .3], .022, M.brass); for (const z of [.5, D - .45]) rod(g, [s * (W / 2 - .1), 1.08, z], [s * W / 2, 1.08, z], .014, M.brass); }
    // the wall the doors are in
    put(g, box(side + T, H, .12), M.wall, [s * (DW / 2 + (side + T) / 2), H / 2, 0]);
    put(g, box(.05, DH, .17), M.brass, [s * (DW / 2 + .025), DH / 2, 0]);
  }
  if (back) put(g, box(W, H, T), M.wall, [0, H / 2, D + T / 2]);
  put(g, box(DW, H - DH, .12), M.wall, [0, DH + (H - DH) / 2, 0]);
  put(g, box(DW + .1, .05, .17), M.brass, [0, DH + .025, 0]);
  put(g, box(DW, .02, .22), M.brass, [0, -.005, 0]);
  put(g, box(W * .55, .02, D * .45), M.lamp, [0, H - .012, D / 2], { cast: false, receive: false });
  const leaves = [-1, 1].map(s => { const l = put(g, box(DW / 2, DH, .04), M.door, [s * DW / 4, DH / 2, -.03]); put(l, box(.012, DH, .045), M.dark, [-s * (DW / 4 - .006), 0, 0], { cast: false }); l.userData.s = s; return l; });
  g.userData.setOpen = d => { for (const l of leaves) l.position.x = l.userData.s * (DW / 4 + d * (DW / 2 - .015)); };
  return g;
}
