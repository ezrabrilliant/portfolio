// The world is one inflatable: eight tubes of the same pink vinyl.
// A scene is a pose (where each tube runs, how fat it is). Between scenes every tube bends from one
// pose to the next, segment by segment, and springs carry the weight. Letting the air out is one
// more pose: the whole thing sprawled flat on the floor.
{
const $ = s => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const TAU = Math.PI * 2;
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const ease = (stops, t) => { // stops: [t, value] pairs
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
    const [a, x] = stops[i - 1], [b, y] = stops[i]; return lerp(x, y, smooth((t - a) / (b - a)));
  }
  return stops[stops.length - 1][1];
};
// a round end: 1 along the tube, falling to 0 over the first a and the last b of its length
const cap = (a, b, n = 2) => t => { const x = t < a ? (a - t) / a : t > 1 - b ? (t - (1 - b)) / b : 0; return Math.pow(Math.max(0, 1 - Math.pow(x, n)), 1 / n); };
const ring = (R, y, n = 14) => Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + i / n * TAU; return V(Math.cos(a) * R, y, Math.sin(a) * R); });
const turn = (tubes, a) => { const c = Math.cos(a), s = Math.sin(a); tubes.forEach(t => t.pts.forEach(p => p.set(p.x * c + p.z * s, p.y, -p.x * s + p.z * c))); return tubes; };

// ---------- the eight tubes ----------
// M nodes each; band: where its white stripes sit; ord: how late it joins a change; loose: how floppy its tip is
const TUBE = [
  { M: 48, band: [.2, .05, -.02], ord: 0, lvl: 0, loose: .3 },    // 0 body
  { M: 28, band: [.25, .2, .034], ord: .3, lvl: 1, loose: .55 },  // 1 arm
  { M: 28, band: [.25, .2, .034], ord: .45, lvl: 2, loose: .55 }, // 2 arm
  { M: 28, band: [.25, .2, .034], ord: .6, lvl: 3, loose: .5 },   // 3 spare
  { M: 28, band: [.25, .2, .034], ord: .75, lvl: 4, loose: .5 },  // 4 spare
  { M: 14, band: [99, 5, 0], ord: .85, lvl: 4.3, loose: .6 },     // 5 tuft
  { M: 14, band: [99, 5, 0], ord: .9, lvl: 4.3, loose: .6 },      // 6 tuft
  { M: 14, band: [99, 5, 0], ord: .95, lvl: 4.3, loose: .6 }];    // 7 tuft
let NN = 0; TUBE.forEach(t => { t.o = NN; NN += t.M; });

// ---------- the poses ----------
const CROC = .45, tip = cap(0, .16), ball = cap(.5, .5), hide = (x, y, z, x2 = x, y2 = y + .8, z2 = z) => ({ pts: [V(x, y, z), V(x2, y2, z2)], r: .05 });
const bodyR = t => (.8 - .2 * t) * cap(.02, .09)(t);
const POSES = [
  // 0: the air dancer outside the shop
  { tubes: [
      { pts: [V(0, 0, 0), V(0, 3, 0), V(0, 5.9, 0)], r: bodyR },
      { pts: [V(-.5, 4.05, 0), V(-1.7, 4.8, .15), V(-2.9, 5.7, 0)], r: t => .27 * tip(t) },
      { pts: [V(.5, 4.05, 0), V(1.7, 4.8, .15), V(2.9, 5.7, 0)], r: t => .27 * tip(t) },
      hide(-.15, .5, 0), hide(.15, .5, 0),
      { pts: [V(-.22, 5.72, 0), V(-.5, 6.35, 0), V(-.95, 6.75, 0)], r: t => .12 * tip(t) },
      { pts: [V(0, 5.8, 0), V(.05, 6.5, 0), V(0, 7.15, 0)], r: t => .12 * tip(t) },
      { pts: [V(.22, 5.72, 0), V(.5, 6.35, 0), V(.95, 6.75, 0)], r: t => .12 * tip(t) }],
    eyes: [[0, .82, V(-.42, 0, 1)], [0, .82, V(.42, 0, 1)]], eye: .29 },
  // 1: four rings on top of each other, and a head looking out of the top one
  { tubes: [
      { pts: ring(2.35, .66), r: .66, closed: 1 },
      { pts: ring(2.35, 1.9), r: .66, closed: 1 },
      { pts: ring(2.35, 3.14), r: .66, closed: 1 },
      { pts: ring(2.35, 4.38), r: .66, closed: 1 },
      hide(0, .3, 0),
      hide(-.1, 4.7, 0), { pts: [V(0, 4.1, 0), V(0, 6.2, 0)], r: t => 1.05 * ball(t) }, hide(.1, 4.7, 0)],
    eyes: [[6, .7, V(-.42, .2, 1)], [6, .7, V(.42, .2, 1)]], eye: .27 },
  // 2: a crocodile pool float
  { tubes: turn([
      { pts: [V(-3.35, 1.62), V(-2.6, 1.42), V(-1.85, 1.18), V(-.9, .98), V(.3, .95), V(1.4, .86), V(2.3, .82), V(2.95, 1.35), V(3.15, 2.3)],
        r: t => ease([[0, .12], [.03, .36], [.2, .42], [.3, .64], [.42, .8], [.55, .9], [.68, .7], [.78, .45], [.92, .2], [1, .03]], t), flat: t => ease([[0, .5], [.24, .55], [.36, .88], [1, .92]], t) },
      { pts: [V(-.9, .75, .55), V(-1.15, .5, 1.25), V(-1.5, .38, 1.8)], r: t => ease([[0, .3], [.55, .28], [.82, .42], [1, .4]], t) * tip(t) },
      { pts: [V(-.9, .75, -.55), V(-1.15, .5, -1.25), V(-1.5, .38, -1.8)], r: t => ease([[0, .3], [.55, .28], [.82, .42], [1, .4]], t) * tip(t) },
      { pts: [V(1.35, .7, .5), V(1.6, .48, 1.2), V(1.95, .38, 1.7)], r: t => ease([[0, .3], [.55, .28], [.82, .42], [1, .4]], t) * tip(t) },
      { pts: [V(1.35, .7, -.5), V(1.6, .48, -1.2), V(1.95, .38, -1.7)], r: t => ease([[0, .3], [.55, .28], [.82, .42], [1, .4]], t) * tip(t) },
      { pts: [V(-1.85, 1.3, .34), V(-1.85, 1.98, .34)], r: t => .32 * ball(t) },
      { pts: [V(-1.85, 1.3, -.34), V(-1.85, 1.98, -.34)], r: t => .32 * ball(t) },
      { pts: [V(-1.6, .8, 0), V(-2.4, .62, 0), V(-3.2, .56, 0)], r: t => ease([[0, .46], [.35, .4], [1, .32]], t) * cap(0, .22)(t), flat: .5 }], CROC),
    eyes: [[5, .62, V(-.75, .3, .8)], [6, .62, V(-.9, .3, .45)]], eye: .21 },
  // 3: a bouncy castle
  { tubes: turn([
      { pts: [V(-2.9, .66, 0), V(0, .66, 0), V(2.9, .66, 0)], r: t => 2.0 * cap(.07, .07, 4)(t), flat: .32 },
      { pts: [V(-2.2, 1.0, 1.35), V(-2.2, 2.6, 1.35), V(-2.2, 4.2, 1.35)], r: t => ease([[0, .5], [.6, .5], [.66, .7], [1, .02]], t) },
      { pts: [V(2.2, 1.0, 1.35), V(2.2, 2.6, 1.35), V(2.2, 4.2, 1.35)], r: t => ease([[0, .5], [.6, .5], [.66, .7], [1, .02]], t) },
      { pts: [V(-2.2, 1.0, -1.35), V(-2.2, 3.2, -1.35), V(-2.2, 5.4, -1.35)], r: t => ease([[0, .5], [.64, .5], [.7, .7], [1, .02]], t) },
      { pts: [V(2.2, 1.0, -1.35), V(2.2, 3.2, -1.35), V(2.2, 5.4, -1.35)], r: t => ease([[0, .5], [.64, .5], [.7, .7], [1, .02]], t) },
      { pts: [V(-2.2, 3.1, -1.35), V(-1.2, 4.2, -1.35), V(0, 4.6, -1.35), V(1.2, 4.2, -1.35), V(2.2, 3.1, -1.35)], r: .3 },
      hide(-2.2, 1.6, 1.35), hide(2.2, 1.6, 1.35)], -.36),
    eyes: [[0, .43, V(.1, .25, 1)], [0, .57, V(.1, .25, 1)]], eye: .3 },
  // 4: out of air. This pose is also where it goes whenever it leaks.
  { tubes: [
      { pts: [V(-3.0, .2, .5), V(-1.6, .2, -.5), V(0, .2, .45), V(1.4, .2, -.3), V(2.7, .2, .6)], r: bodyR },
      { pts: [V(-1.3, .2, .1), V(-1.9, .2, 1.2), V(-2.8, .2, 1.9)], r: t => .3 * tip(t) },
      { pts: [V(.9, .2, .2), V(1.5, .2, 1.4), V(2.6, .2, 1.8)], r: t => .3 * tip(t) },
      { pts: [V(-2.5, .2, -.9), V(-1.3, .2, -1.7), V(-.2, .2, -1.5)], r: t => .32 * tip(t) },
      { pts: [V(.6, .2, -1.2), V(1.7, .2, -1.8), V(2.8, .2, -1.3)], r: t => .32 * tip(t) },
      { pts: [V(2.7, .2, .6), V(3.0, .2, 1.1), V(3.1, .2, 1.6)], r: t => .12 * tip(t) },
      { pts: [V(2.75, .2, .6), V(3.25, .2, .7), V(3.6, .2, .95)], r: t => .12 * tip(t) },
      { pts: [V(2.7, .2, .55), V(3.15, .2, .3), V(3.55, .2, .25)], r: t => .12 * tip(t) }],
    eyes: [[0, .8, V(0, 1, -.42)], [0, .8, V(0, 1, .42)]], eye: .24 }];

function compile(spec) {
  const o = { pos: new Float32Array(NN * 3), dir: new Float32Array(NN * 3), len: new Float32Array(NN), r: new Float32Array(NN), fl: new Float32Array(NN), att: new Int16Array(TUBE.length), off: new Float32Array(TUBE.length * 3), eyes: spec.eyes, eye: spec.eye };
  spec.tubes.forEach((s, k) => {
    const tb = TUBE[k], M = tb.M, pts = new THREE.CatmullRomCurve3(s.pts, !!s.closed, 'catmullrom', .5).getSpacedPoints(M - 1);
    for (let i = 0; i < M; i++) {
      const j = tb.o + i, u = i / (M - 1), a = pts[Math.min(i, M - 2)], b = pts[Math.min(i + 1, M - 1)], d = b.clone().sub(a), l = d.length() || 1;
      o.pos.set([pts[i].x, pts[i].y, pts[i].z], j * 3); o.dir.set([d.x / l, d.y / l, d.z / l], j * 3); o.len[j] = i < M - 1 ? l : 0;
      o.r[j] = typeof s.r === 'function' ? s.r(u) : s.r; o.fl[j] = s.flat == null ? 1 : typeof s.flat === 'function' ? s.flat(u) : s.flat;
    }
  });
  for (let k = 1; k < TUBE.length; k++) { // every other tube hangs off the body node nearest its root
    const r = TUBE[k].o * 3; let best = 1e9, at = 0;
    for (let i = 0; i < TUBE[0].M; i++) { const d = (o.pos[i * 3] - o.pos[r]) ** 2 + (o.pos[i * 3 + 1] - o.pos[r + 1]) ** 2 + (o.pos[i * 3 + 2] - o.pos[r + 2]) ** 2; if (d < best) { best = d; at = i; } }
    o.att[k] = at; for (let c = 0; c < 3; c++) o.off[k * 3 + c] = o.pos[r + c] - o.pos[at * 3 + c];
  }
  return o;
}

function start() {
  const small = innerWidth < 900 || matchMedia('(pointer:coarse)').matches, SIDES = small ? 10 : 16;
  const canvas = $('#world');
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 2)); R.setClearColor(0, 0);
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 1, 200);

  // light: one big lamp up left, and a small studio for the shine
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.3); sun.position.set(-7, 15, 11); sun.target.position.set(0, 2, 0); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; sun.shadow.radius = 6;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 46 });
  const sky = new THREE.HemisphereLight(0xffffff, 0xffd21e, 1.2);
  scene.add(sun, sun.target, sky);
  {
    const room = new THREE.Scene(), pm = new THREE.PMREMGenerator(R);
    room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color: 0x7a6a72, side: THREE.BackSide })));
    [[-9, 11, 9, 8, 6, 9], [11, 5, 7, 2.5, 10, 4], [0, 15, -6, 12, 3, 3], [2, -12, 4, 12, 8, .9]].forEach(([x, y, z, w, h, e]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(e, e, e), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
    });
    scene.environment = pm.fromScene(room, .03).texture;
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.ShadowMaterial({ opacity: .26 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // ---------- state of the vinyl ----------
  const POSE = POSES.map(compile), FL = POSE[4], NT = TUBE.length;
  const P = new Float32Array(NN * 3), Vl = new Float32Array(NN * 3), T = new Float32Array(NN * 3), L = new Float32Array(NN);
  const rad = new Float32Array(NN), flt = new Float32Array(NN), wrk = new Float32Array(NN), inf = new Float32Array(NN), FA = new Float32Array(NN * 3), tubeOf = new Uint8Array(NN), uOf = new Float32Array(NN);
  TUBE.forEach((tb, k) => { for (let i = 0; i < tb.M; i++) { tubeOf[tb.o + i] = k; uOf[tb.o + i] = i / (tb.M - 1); } });
  P.set(POSE[0].pos);

  // ---------- its skin: one mesh, rebuilt around the nodes every frame ----------
  const NV = NN * SIDES + NT * 2, pos = new Float32Array(NV * 3), nor = new Float32Array(NV * 3), band = new Float32Array(NV * 4), side = [], caps = [];
  TUBE.forEach((tb, k) => {
    for (let i = 0; i < tb.M; i++) for (let s = 0; s < SIDES; s++) band.set([i / (tb.M - 1), ...tb.band], ((tb.o + i) * SIDES + s) * 4);
    for (let i = 0; i < tb.M - 1; i++) for (let s = 0; s < SIDES; s++) { const a = (tb.o + i) * SIDES + s, b = (tb.o + i) * SIDES + (s + 1) % SIDES; side.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
    const c0 = NN * SIDES + k * 2, c1 = c0 + 1, e = (tb.o + tb.M - 1) * SIDES; band.set([0, 99, 5, 0], c0 * 4); band.set([1, 99, 5, 0], c1 * 4);
    for (let s = 0; s < SIDES; s++) caps.push(c0, tb.o * SIDES + (s + 1) % SIDES, tb.o * SIDES + s, c1, e + s, e + (s + 1) % SIDES);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('band', new THREE.BufferAttribute(band, 4));
  geo.setIndex([...side, ...caps]);
  const vinyl = new THREE.MeshPhysicalMaterial({ color: 0xff2f86, roughness: .3, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: .75, side: THREE.DoubleSide });
  vinyl.onBeforeCompile = sh => { // white stripes, drawn by position along the tube
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 band;varying vec4 vBand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBand=band;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vBand;').replace('#include <color_fragment>', `#include <color_fragment>
      { float w=fwidth(vBand.x)+1e-5, d=abs(fract((vBand.x-vBand.z)/vBand.y+.5)-.5)*vBand.y, hw=abs(vBand.w), m=1.-smoothstep(hw-w,hw+w,d);
        if(vBand.w<0.) m*=1.-smoothstep(.7,.7+w,vBand.x); if(hw==0.) m=0.; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.97,.95),m); }`);
  };
  const G = new THREE.Group(), H = new THREE.Group(), PIVOT = V(0, .5, 0); scene.add(G); G.add(H);
  const skinMesh = new THREE.Mesh(geo, vinyl); skinMesh.castShadow = skinMesh.receiveShadow = true; skinMesh.frustumCulled = false; H.add(skinMesh);
  const cosS = [], sinS = []; for (let s = 0; s < SIDES; s++) { cosS[s] = Math.cos(s / SIDES * TAU); sinS[s] = Math.sin(s / SIDES * TAU); }
  const sideIdx = new Uint32Array(side);
  function skin(onFloor) {
    for (let k = 0; k < NT; k++) {
      const tb = TUBE[k], o = tb.o, M = tb.M; let nx = 0, ny = 0, nz = 0;
      for (let i = 0; i < M; i++) {
        const j = o + i, a = (o + Math.max(0, i - 1)) * 3, b = (o + Math.min(M - 1, i + 1)) * 3, q = j * 3;
        let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
        if (i === 0) { // which way it goes flat: down for a tube lying on the floor, away from the camera for one standing up
          const ux = -ty * tx, uy = 1 - ty * ty, uz = -ty * tz, um = Math.hypot(ux, uy, uz), zx = -tz * tx, zy = -tz * ty, zz = 1 - tz * tz;
          nx = ux * um - zx * (1 - um) * (ty * tz < 0 ? -1 : 1); ny = uy * um - zy * (1 - um) * (ty * tz < 0 ? -1 : 1); nz = uz * um - zz * (1 - um) * (ty * tz < 0 ? -1 : 1);
        }
        let d = nx * tx + ny * ty + nz * tz; nx -= tx * d; ny -= ty * d; nz -= tz * d; l = Math.hypot(nx, ny, nz);
        if (l < 1e-4) { nx = ty; ny = -tx; nz = .01; l = Math.hypot(nx, ny, nz) || 1; } nx /= l; ny /= l; nz /= l;
        FA[q] = nx; FA[q + 1] = ny; FA[q + 2] = nz;
        const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx, r = rad[j], f = flt[j], w = wrk[j];
        for (let s = 0, v = j * SIDES * 3; s < SIDES; s++, v += 3) {
          const ang = s / SIDES * TAU, rr = r * (1 + w * (.6 * Math.sin(i * .5 + ang * 2) + .4 * Math.sin(i * .27 - ang * 3 + 2))), c = cosS[s] * rr * f, g = sinS[s] * rr;
          pos[v] = P[q] + nx * c + bx * g; pos[v + 1] = P[q + 1] + ny * c + by * g; pos[v + 2] = P[q + 2] + nz * c + bz * g;
          if (onFloor && pos[v + 1] < .012) pos[v + 1] = .012;
        }
        if (i === 0 || i === M - 1) { const v = (NN * SIDES + k * 2 + (i ? 1 : 0)) * 3, s = i ? 1 : -1; pos[v] = P[q]; pos[v + 1] = Math.max(onFloor ? .012 : -99, P[q + 1]); pos[v + 2] = P[q + 2]; nor[v] = tx * s; nor[v + 1] = ty * s; nor[v + 2] = tz * s; }
      }
    }
    nor.fill(0, 0, NN * SIDES * 3); // smooth normals from the faces, so dents and wrinkles catch the light
    for (let i = 0; i < sideIdx.length; i += 3) {
      const a = sideIdx[i] * 3, b = sideIdx[i + 1] * 3, c = sideIdx[i + 2] * 3;
      const ex = pos[b] - pos[a], ey = pos[b + 1] - pos[a + 1], ez = pos[b + 2] - pos[a + 2], fx = pos[c] - pos[a], fy = pos[c + 1] - pos[a + 1], fz = pos[c + 2] - pos[a + 2];
      const x = ey * fz - ez * fy, y = ez * fx - ex * fz, z = ex * fy - ey * fx;
      nor[a] += x; nor[a + 1] += y; nor[a + 2] += z; nor[b] += x; nor[b + 1] += y; nor[b + 2] += z; nor[c] += x; nor[c + 1] += y; nor[c + 2] += z;
    }
    for (let v = 0; v < NN * SIDES * 3; v += 3) { const l = Math.hypot(nor[v], nor[v + 1], nor[v + 2]) || 1; nor[v] /= l; nor[v + 1] /= l; nor[v + 2] /= l; }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  }
  // a point on the vinyl: tube k, u along it, facing dir
  const sp = V(), sn = V();
  function onSkin(k, u, dir, lift = 1) {
    const tb = TUBE[k], x = clamp(u) * (tb.M - 1), i = Math.min(Math.floor(x), tb.M - 2), fr = x - i, j = tb.o + i, q = j * 3;
    let tx = P[q + 3] - P[q], ty = P[q + 4] - P[q + 1], tz = P[q + 5] - P[q + 2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    let d = dir.x * tx + dir.y * ty + dir.z * tz, nx = dir.x - tx * d, ny = dir.y - ty * d, nz = dir.z - tz * d; l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const r = lerp(rad[j], rad[j + 1], fr) * lift, f = lerp(flt[j], flt[j + 1], fr), ax = FA[q], ay = FA[q + 1], az = FA[q + 2], c = nx * ax + ny * ay + nz * az;
    sp.set(lerp(P[q], P[q + 3], fr) + (nx - ax * c * (1 - f)) * r, lerp(P[q + 1], P[q + 4], fr) + (ny - ay * c * (1 - f)) * r, lerp(P[q + 2], P[q + 5], fr) + (nz - az * c * (1 - f)) * r);
    sn.set(nx + ax * c * (1 / f - 1), ny + ay * c * (1 / f - 1), nz + az * c * (1 / f - 1)).normalize();
  }

  // ---------- eyes, a smile, plasters ----------
  const gloss = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .25, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: .7, ...o });
  const eyes = [0, 1].map(() => {
    const g = new THREE.Group(), w = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), gloss(0xffffff)), b = new THREE.Mesh(new THREE.SphereGeometry(.46, 20, 14), gloss(0x17101a, { roughness: .1 }));
    w.scale.z = .62; b.position.z = .44; b.scale.z = .5; w.castShadow = true; g.add(w, b); H.add(g); return { g, b, x: 0, y: 0, vx: 0, vy: 0, last: V(), a: V(), an: V(), c: V(), cn: V() };
  });
  const smile = new THREE.Mesh(new THREE.TorusGeometry(.4, .07, 10, 24, Math.PI * .8), gloss(0x17101a)); smile.rotation.z = Math.PI * 1.1; const mouth = new THREE.Group(); mouth.add(smile); H.add(mouth);
  const plasterGeo = new THREE.BoxGeometry(1, .34, .08), plasterMat = new THREE.MeshStandardMaterial({ color: 0xfff4e2, roughness: .8 }), plasters = [];
  const stick = (k, u, dir, quiet) => {
    if (plasters.length >= 12) { const old = plasters.shift(); H.remove(old.g); }
    const g = new THREE.Group(), a = new THREE.Mesh(plasterGeo, plasterMat), b = new THREE.Mesh(plasterGeo, plasterMat); b.rotation.z = Math.PI / 2; g.add(a, b); g.rotation.z = rnd() * 3; const h = new THREE.Group(); h.add(g); H.add(h);
    plasters.push({ g: h, k, u, dir: dir.clone(), s: quiet ? 1 : 0 });
    try { localStorage.setItem('puff-plasters', JSON.stringify(plasters.map(p => [p.k, +p.u.toFixed(3), +p.dir.x.toFixed(2), +p.dir.y.toFixed(2), +p.dir.z.toFixed(2)]))); } catch { }
  };
  // teeth, for when it is a crocodile
  const toothGeo = new THREE.ConeGeometry(.08, .27, 8).rotateX(Math.PI / 2).translate(0, 0, .08), toothMat = gloss(0xfffaf0), teeth = [];
  { const c = Math.cos(CROC), s = Math.sin(CROC), yaw = v => v.set(v.x * c + v.z * s, v.y, -v.x * s + v.z * c).normalize();
    for (const z of [-1, 1]) { for (let i = 0; i < 5; i++) teeth.push({ k: 0, u: .04 + i * .037, dir: yaw(V(0, -1, z * .8)) }); for (let i = 0; i < 4; i++) teeth.push({ k: 7, u: .42 + i * .15, dir: yaw(V(0, 1, z * .8)) }); }
    teeth.forEach(t => { t.g = new THREE.Mesh(toothGeo, toothMat); H.add(t.g); }); }
  try { JSON.parse(localStorage.getItem('puff-plasters') || '[]').slice(-12).forEach(([k, u, x, y, z]) => { if (TUBE[k]) stick(k, u, V(x, y, z), true); }); } catch { }

  // ---------- scenes: colour, and whether the words go dark ----------
  const C = h => new THREE.Color(h);
  const LOOK = [{ c: C(0xffd21e), dark: 1 }, { c: C(0x2545ff) }, { c: C(0x14c9b6), dark: 1 }, { c: C(0x17a34a) }, { c: C(0x151515) }];
  const secs = [...document.querySelectorAll('main>section')], copies = secs.slice(0, 4).map(s => s.firstElementChild), label = $('#label');
  let p = 0, pGoal = 0, W = 1, H0 = 1, wide = true, shown = -2, unit = 50, floorY = 0, shift = 0;
  const readScroll = () => {
    const y = scrollY; let k = 0; while (k < 3 && y >= secs[k + 1].offsetTop) k++;
    const f = clamp((y - secs[k].offsetTop) / (secs[k + 1].offsetTop - secs[k].offsetTop));
    pGoal = clamp(k + smooth((f - .3) / .62), 0, 4);
    const on = f < .33 ? k : f > .9 ? k + 1 : -1;
    if (on !== shown) { shown = on; copies.forEach((c, i) => c.classList.toggle('on', i === on)); }
  };
  // the camera is set once per window size and then left alone
  const BOX = { w: 7.6, h: 7.7, cy: 3.75 }, PITCH = .16;
  const fit = () => {
    W = innerWidth; H0 = innerHeight; wide = W >= 900; R.setSize(W, H0, false); cam.aspect = W / H0;
    label.classList.remove('tight'); if (!wide && label.offsetHeight > H0 - 84 - 150) label.classList.add('tight');
    let x0, x1, y0, y1;
    if (wide) { x0 = Math.max(.46 * W, copies[0].getBoundingClientRect().right + 20); x1 = W - Math.max(16, .02 * W); y0 = 76; y1 = H0 - 92; }
    else { const tall = Math.max(...copies.map(c => c.offsetHeight)); x0 = 6; x1 = W - 6; y0 = 58; y1 = Math.max(.3 * H0, Math.min(.58 * H0, H0 - 84 - tall - 16)); }
    const h = Math.max(BOX.h * H0 / (2 * (y1 - y0)), BOX.w * H0 / (2 * (x1 - x0))) * 1.03, d = h / Math.tan(cam.fov * Math.PI / 360);
    cam.position.set(0, BOX.cy + Math.sin(PITCH) * d, Math.cos(PITCH) * d); cam.lookAt(0, BOX.cy, 0);
    cam.setViewOffset(W, H0, W / 2 - (x0 + x1) / 2, H0 / 2 - (y0 + y1) / 2, W, H0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    unit = H0 / (2 * h); floorY = V(0, 0, 0).project(cam).y * -.5 * H0 + H0 / 2; readScroll();
  };
  addEventListener('scroll', readScroll, { passive: true }); addEventListener('resize', fit);
  document.body.classList.add('live'); fit(); p = pGoal;
  document.fonts?.ready.then(fit);

  // ---------- air ----------
  let clock = 0, infl = 1, iv = 0, over = 0, leak = 0, spent = false, armed = true, pumped = 0, fly = null, flyG = 0, swell = 0, inflTot = 1;
  const pulse = new Float32Array(NT).fill(1), pulseV = new Float32Array(NT), lastR = new Float32Array(NT);
  let buckle = { at: 2.2, j: 20, side: 1 }, hop = 0, hidTop = false, hidPump = false;

  // ---------- pointer ----------
  const mouse = new THREE.Vector2(9, 9), ray = new THREE.Raycaster(), hit = V(), plane = new THREE.Plane(), look = V(), tmp = V(), tmp2 = V();
  const sx = new Float32Array(NN), sy = new Float32Array(NN), sz = new Float32Array(NN), gw = new Float32Array(NN), grabFrom = V(), drag = V();
  let over_ = false, touch = false, grab = -1, gz = 20, downAt = 0, downX = 0, downY = 0, moved = 0;
  const at = (z, out) => { ray.setFromCamera(mouse, cam); cam.getWorldDirection(look); plane.setFromNormalAndCoplanarPoint(look, tmp.copy(cam.position).addScaledVector(look, z)); return ray.ray.intersectPlane(plane, out); };
  const project = () => { for (let j = 0; j < NN; j++) { tmp.set(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]).applyMatrix4(H.matrixWorld).project(cam); sx[j] = (tmp.x + 1) * W / 2; sy[j] = (1 - tmp.y) * H0 / 2; sz[j] = tmp.z; } };
  const pick = (x, y, pad) => { let best = 1e9, id = -1; for (let j = 0; j < NN; j++) { if (rad[j] < .09) continue; const d = Math.hypot(sx[j] - x, sy[j] - y), r = rad[j] * unit * G.scale.x + pad; if (d < r && d - r + sz[j] * 300 < best) { best = d - r + sz[j] * 300; id = j; } } return id; };
  const move = e => { mouse.set(e.clientX / W * 2 - 1, 1 - (e.clientY + shift) / H0 * 2); touch = e.pointerType === 'touch'; over_ = !e.target.closest?.('a,button,.label'); };
  addEventListener('pointermove', e => { move(e); if (grab >= 0) moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY)); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => over_ = false);
  addEventListener('pointerdown', e => {
    move(e); if (!over_ || e.button || fly) return;
    grab = pick(e.clientX, e.clientY + shift, touch ? 16 : 8); if (grab < 0) return;
    tmp.set(P[grab * 3], P[grab * 3 + 1], P[grab * 3 + 2]); grabFrom.copy(tmp); cam.getWorldDirection(look); gz = tmp.sub(cam.position).dot(look);
    const k = tubeOf[grab];
    for (let j = 0; j < NN; j++) { const d2 = (P[j * 3] - grabFrom.x) ** 2 + (P[j * 3 + 1] - grabFrom.y) ** 2 + (P[j * 3 + 2] - grabFrom.z) ** 2; gw[j] = Math.max(tubeOf[j] === k ? Math.exp(-(((j - grab) / 7) ** 2)) : 0, .5 * Math.exp(-d2 / 2.6)); }
    downAt = clock; downX = e.clientX; downY = e.clientY; moved = 0; squeak(.8); if (!touch) document.body.style.userSelect = 'none';
  });
  const drop = () => {
    if (grab >= 0 && moved < 7 && clock - downAt < .4) { // a poke
      cam.getWorldDirection(look); for (let j = 0; j < NN; j++) { const w = gw[j] * 7; Vl[j * 3] += look.x * w; Vl[j * 3 + 1] += (look.y - .25) * w; Vl[j * 3 + 2] += look.z * w; }
      squeak(1.4);
    }
    grab = -1; document.body.style.userSelect = '';
  };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop); addEventListener('blur', drop);
  addEventListener('touchstart', e => { if (grab >= 0 && e.cancelable) e.preventDefault(); }, { passive: false }); // a finger on the vinyl pulls it; anywhere else it scrolls

  // ---------- sounds, made here ----------
  let ac; const audio = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch { } return ac; };
  const noise = (len, shape) => { const n = ac.sampleRate * len | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * shape(i / n); const s = ac.createBufferSource(); s.buffer = b; return s; };
  const squeak = pitch => { if (!audio()) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime, f = 520 * pitch * (1 + Math.random() * .2); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + .07); o.frequency.exponentialRampToValueAtTime(f * 1.2, t + .16); g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.1, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g).connect(ac.destination); o.start(); o.stop(t + .2); };
  const puff = k => { if (!audio()) return; const t = ac.currentTime, s = noise(.3, x => Math.sin(x * Math.PI) ** .6), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(500 + k * 260, t); f.frequency.exponentialRampToValueAtTime(1700 + k * 500, t + .25); g.gain.value = .32; s.connect(f).connect(g).connect(ac.destination); s.start(); };
  const hiss = len => { if (!audio()) return; const t = ac.currentTime, s = noise(len, x => (1 - x) ** 1.4), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'highpass'; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(1800, t + len); g.gain.value = .16; s.connect(f).connect(g).connect(ac.destination); s.start(); };
  const bang = () => { if (!audio()) return; const t = ac.currentTime, s = noise(.22, x => (1 - x) ** 3), g = ac.createGain(); g.gain.value = .5; s.connect(g).connect(ac.destination); s.start(); const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(40, t + .2); og.gain.setValueAtTime(.5, t); og.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(og).connect(ac.destination); o.start(); o.stop(t + .26); };
  const raspberry = len => { if (!audio()) return; const t = ac.currentTime, o = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(70, t + len); m.type = 'square'; m.frequency.setValueAtTime(34, t); m.frequency.linearRampToValueAtTime(15, t + len); mg.gain.value = .12; g.gain.setValueAtTime(.12, t); g.gain.linearRampToValueAtTime(.001, t + len); f.type = 'lowpass'; f.frequency.value = 900; m.connect(mg).connect(g.gain); o.connect(f).connect(g).connect(ac.destination); o.start(); m.start(); o.stop(t + len); m.stop(t + len); };

  // ---------- the pump ----------
  const pumpBtn = $('#pump'); let sayT;
  const say = s => { const e = $('#say'); e.textContent = s; e.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('on'), 2600); };
  const MORE = ['More air. Nobody asked.', 'It was already full.', 'It is getting tight.', 'Please stop.', 'It is making a noise.'], BACK = ['One of five.', 'Two. A bit of shape.', 'Three. It can sit up.', 'Four. Nearly.'];
  const tear = (j, why) => { stick(tubeOf[j], uOf[j], tmp2.set(P[j * 3] - cam.position.x * .02, .3, 1).normalize()); if (!spent) leak = 3; hiss(1.6); say(why); };
  const pop = () => {
    over = 0; bang(); const j = TUBE[0].o + 8 + (rnd() * 30 | 0); stick(0, uOf[j], V(rnd() - .5, .2, 1).normalize());
    if (calm) { leak = 3; say('Bang. That was you.'); return; }
    fly = { t: 0, a: rnd() * 6 }; raspberry(1.9); say('Bang. That was you.');
  };
  function pump() {
    if (fly) return;
    pumpBtn.classList.add('down'); setTimeout(() => pumpBtn.classList.remove('down'), 130);
    if (spent) {
      pumped++; puff(pumped * .4);
      if (pumped >= 5) { spent = false; pumped = 0; iv = 1.2; pumpBtn.classList.remove('want'); say('It lives. The plasters are for good.'); } else say(BACK[pumped - 1]);
      return;
    }
    over += 1; puff(over * .5); iv += 1.1; squeak(.7 + over * .25);
    if (over >= 5.3) pop(); else say(MORE[Math.min(4, Math.floor(over) - 1)]);
  }
  pumpBtn.addEventListener('click', pump);

  // ---------- one frame ----------
  const wall = (x, a, lim) => Math.abs(x) < a ? x : Math.sign(x) * (a + (lim - a) * Math.tanh((Math.abs(x) - a) / (lim - a)));
  const near = i => clamp(1 - Math.abs(p - i) * 1.5), da = V(), db = V(), bg = C(0), ink = [0, 0];
  const slerp = (A, B, q, w, out) => { // bend one unit vector toward another, along the arc
    const ax = A[q], ay = A[q + 1], az = A[q + 2], bx = B[q], by = B[q + 1], bz = B[q + 2], d = ax * bx + ay * by + az * bz;
    if (w <= 0) return out.set(ax, ay, az); if (w >= 1) return out.set(bx, by, bz);
    if (d > .9995) return out.set(lerp(ax, bx, w), lerp(ay, by, w), lerp(az, bz, w)).normalize();
    if (d < -.9995) { tmp.set(ay, -ax, .3).normalize(); return out.set(ax, ay, az).applyAxisAngle(tmp, Math.PI * w); }
    const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - w) * th) / s, wb = Math.sin(w * th) / s; return out.set(ax * wa + bx * wb, ay * wa + by * wb, az * wa + bz * wb);
  };
  function step(dt) {
    clock += dt; const t = calm ? 0 : clock, live = calm ? 0 : 1;
    p = calm ? pGoal : lerp(p, pGoal, 1 - Math.exp(-dt * 6.5)); if (Math.abs(p - pGoal) < 1e-4) p = pGoal;
    const k = Math.min(3, Math.floor(p)), f = p - k;

    // air: what the pump, a tear, a burst and the last scene do to it
    over = Math.max(0, over - dt * .32); leak = Math.max(0, leak - dt);
    if (!spent && armed && p >= 3.96) { spent = true; armed = false; pumped = 0; over = 0; pumpBtn.classList.add('want'); say('Empty. It will not get up by itself.'); }
    if (!spent && p < 3.1) armed = true;
    let goal = spent ? pumped / 5 : 1;
    if (leak > 0) goal *= leak > 2.5 ? lerp(1, .26, (3 - leak) / .5) : leak > 1.4 ? .26 : lerp(1, .26, leak / 1.4);
    if (fly) { fly.t += dt; goal = fly.t < 2.3 ? .16 : spent ? 0 : 1; if (fly.t > 3.2) fly = null; }
    flyG = lerp(flyG, fly && fly.t < 1.9 ? 1 : 0, 1 - Math.exp(-dt * (fly && fly.t < 1.9 ? 14 : 7)));
    if (calm) { infl = goal; iv = 0; } else { iv += ((goal - infl) * 44 - iv * 5.4) * dt; infl += iv * dt; }
    inflTot = clamp(infl) * (armed ? 1 - smooth((p - 3.12) / .8) : 1); swell = Math.max(0, infl - 1) * .6 + over * .095;
    const D = 1 - inflTot, w0 = near(0) * live, w1 = near(1) * live, w2 = near(2) * live, w3 = near(3) * live;

    // colour
    bg.copy(LOOK[k].c).lerp(LOOK[k + 1].c, smooth(f * 1.5 - .25)); const dark = LOOK[Math.round(p)].dark ? 1 : 0, last = p > 3.5 ? 1 : 0;
    document.documentElement.style.setProperty('--bg', '#' + bg.getHexString()); sky.groundColor.copy(bg);
    if (ink[0] !== dark || ink[1] !== last) { ink[0] = dark; ink[1] = last; document.documentElement.style.setProperty('--ink', dark ? '#1c1320' : '#fff'); pumpBtn.style.boxShadow = last ? '0 5px 0 #ff3d8f' : ''; }

    // the dancer folds over now and then
    if (clock > buckle.at) buckle = { at: clock + 1.6 + rnd() * 2.6, j: 16 + (rnd() * 14 | 0), side: rnd() < .5 ? -1 : 1, t0: clock };
    const be = buckle.t0 == null ? 0 : (x => x < 0 || x > 1 ? 0 : x < .3 ? smooth(x / .3) : 1 - smooth((x - .3) / .7))((clock - buckle.t0) / .8);
    // the castle gets jumped on
    if (w3 > .5 && inflTot > .8 && clock > hop) { hop = clock + .35 + rnd() * .5; const c = 6 + (rnd() * 36 | 0); for (let i = 0; i < TUBE[0].M; i++) Vl[i * 3 + 1] -= 3.4 * Math.exp(-(((i - c) / 5) ** 2)); }

    // where every node should be
    const A = POSE[k], B = POSE[k + 1], holding = grab >= 0;
    if (holding) { at(gz, hit); drag.copy(hit).sub(grabFrom); if (drag.length() > 3.4) { tear(grab, 'You tore it. Plaster is on.'); grab = -1; } }
    for (let ti = 0; ti < NT; ti++) {
      const tb = TUBE[ti], o = tb.o, M = tb.M, small = ti >= 5 && k < 3, tk = f * 1.9 - .5 * tb.ord, mr = small ? smooth((tk - .25) / .5) : smooth(clamp(tk)), dr = smooth(clamp(D * 1.5 - .5));
      let x, y, z;
      if (ti === 0) { x = lerp(lerp(A.pos[0], B.pos[0], mr), FL.pos[0], dr); y = lerp(lerp(A.pos[1], B.pos[1], mr), FL.pos[1], dr) + w2 * .1 * Math.sin(t * 1.6) * (1 - D); z = lerp(lerp(A.pos[2], B.pos[2], mr), FL.pos[2], dr); }
      else {
        const ja = A.att[ti] * 3, jb = B.att[ti] * 3, jf = FL.att[ti] * 3, q = ti * 3, sw = w1 * tb.lvl * (1 - D);
        x = lerp(lerp(P[ja] + A.off[q], P[jb] + B.off[q], mr), P[jf] + FL.off[q], dr) + sw * .05 * Math.sin(t * 1.3 + tb.lvl * .8);
        y = lerp(lerp(P[ja + 1] + A.off[q + 1], P[jb + 1] + B.off[q + 1], mr), P[jf + 1] + FL.off[q + 1], dr);
        z = lerp(lerp(P[ja + 2] + A.off[q + 2], P[jb + 2] + B.off[q + 2], mr), P[jf + 2] + FL.off[q + 2], dr) + sw * .04 * Math.cos(t * 1.1 + tb.lvl);
      }
      let aZ = 0, aX = 0, aY = 0, rSum = 0; const tuck = small ? Math.max(1 - smooth(tk / .25), smooth((tk - .75) / .25)) : 1;
      for (let i = 0; i < M; i++) {
        const j = o + i, q = j * 3, u = i / (M - 1), m = small ? (tk > .5 ? 1 : 0) : smooth(clamp(tk - .4 * u)), d = smooth(clamp(D * 1.5 - .5 * (1 - u))), e = 1 - d;
        slerp(A.dir, B.dir, q, m, da); db.set(FL.dir[q], FL.dir[q + 1], FL.dir[q + 2]);
        if (d > 0) { const c = da.dot(db); if (c > .9995 || d >= 1) da.lerp(db, d).normalize(); else if (c < -.9995) da.applyAxisAngle(tmp.set(da.y, -da.x, .3).normalize(), Math.PI * d); else { const th = Math.acos(c), s = Math.sin(th); da.multiplyScalar(Math.sin((1 - d) * th) / s).addScaledVector(db, Math.sin(d * th) / s); } }
        // each scene moves in its own way
        if (ti === 0) {
          aZ += e * (w0 * (.015 * Math.sin(t * 2.3 - u * 3.4) + .008 * Math.sin(t * 3.7 + u * 5.1) + (i >= buckle.j && i < buckle.j + 4 ? buckle.side * .2 * be : 0)));
          aX += e * w0 * .009 * Math.sin(t * 1.7 + u * 2.6); aY += e * w2 * (u > .66 ? .07 * Math.sin(t * 3.1 - u * 7) : 0);
        } else if (ti < 5) {
          const s = ti % 2 ? -1 : 1;
          aZ += e * (w0 * s * ((i < 4 ? .15 * Math.sin(t * (ti === 2 ? 6.4 : 2.7) + ti) : 0) + .04 * Math.sin(t * 5.1 - u * 5 + ti * 2)) + w3 * .007 * Math.sin(t * 4.2 + ti * 1.7));
          aX += e * (w0 * .03 * Math.sin(t * 4.3 + u * 4 + ti) + w3 * .007 * Math.cos(t * 3.6 + ti));
        } else aZ += e * w0 * .07 * Math.sin(t * 8 + u * 3 + ti * 2.1);
        if (aZ) { const c = Math.cos(aZ), s = Math.sin(aZ), X = da.x * c - da.y * s; da.y = da.x * s + da.y * c; da.x = X; }
        if (aX) { const c = Math.cos(aX), s = Math.sin(aX), Y = da.y * c - da.z * s; da.z = da.y * s + da.z * c; da.y = Y; }
        if (aY) { const c = Math.cos(aY), s = Math.sin(aY), Z = da.z * c - da.x * s; da.x = da.z * s + da.x * c; da.z = Z; }
        const grow = B.len[j] > A.len[j] ? m * m * m : 1 - (1 - m) ** 3;
        const len = lerp(lerp(A.len[j], B.len[j], grow), FL.len[j], d) * tuck; L[j] = len;
        T[q] = wall(x, 2.7, 3.3); T[q + 1] = y > 6.3 ? 6.3 + .75 * Math.tanh((y - 6.3) / .75) : y; T[q + 2] = z; x += da.x * len; y += da.y * len; z += da.z * len;
        const r = lerp(A.r[j], B.r[j], m); rSum += r;
        rad[j] = r < .09 || tuck < .03 ? 0 : r * (1 - .2 * Math.sin(Math.PI * m)) * tuck * lerp(1, 1.35, d) * (1 + swell) * pulse[ti];
        flt[j] = lerp(lerp(A.fl[j], B.fl[j], m), .17, smooth(d * 1.8 - .8)); wrk[j] = d * .15; inf[j] = e;
        if (holding) { const w = gw[j]; T[q] += drag.x * w; T[q + 1] += drag.y * w; T[q + 2] += drag.z * w; }
      }
      // a tube that just got fatter overshoots, then settles
      if (!calm) { pulseV[ti] += ((1 + (rSum - lastR[ti]) / (rSum + .5) * 9 - pulse[ti]) * 150 - pulseV[ti] * 7) * dt; pulse[ti] = clamp(pulse[ti] + pulseV[ti] * dt, .7, 1.35); } lastR[ti] = rSum;
    }

    // a cursor passing by pushes it
    project();
    if (over_ && !holding && !touch && !calm && !fly) {
      const mx = (mouse.x + 1) * W / 2, my = (1 - mouse.y) * H0 / 2;
      for (let j = 0; j < NN; j++) { if (rad[j] < .09) continue; const dx = sx[j] - mx, dy = sy[j] - my, d = Math.hypot(dx, dy), r = rad[j] * unit + 26; if (d < r) { const w = (1 - d / r) ** 2 * .5; T[j * 3] += dx / (d + 4) * w; T[j * 3 + 1] -= dy / (d + 4) * w; T[j * 3 + 2] -= w * .5; } }
    }

    // springs
    if (calm) P.set(T);
    else {
      const steps = Math.min(3, Math.max(1, Math.round(dt * 120))), h = dt / steps;
      for (let s = 0; s < steps; s++) for (let j = 0; j < NN; j++) {
        const q = j * 3; if (holding && j === grab) { P[q] = T[q]; P[q + 1] = T[q + 1]; P[q + 2] = T[q + 2]; Vl[q] = Vl[q + 1] = Vl[q + 2] = 0; continue; }
        const e = inf[j], kk = lerp(26, 125, e) * (1 + swell * 1.6) * (1 - TUBE[tubeOf[j]].loose * uOf[j]), c = lerp(9.5, 5.2, e);
        Vl[q] += ((T[q] - P[q]) * kk - Vl[q] * c) * h; Vl[q + 1] += ((T[q + 1] - P[q + 1]) * kk - Vl[q + 1] * c) * h; Vl[q + 2] += ((T[q + 2] - P[q + 2]) * kk - Vl[q + 2] * c) * h;
        P[q] += Vl[q] * h; P[q + 1] += Vl[q + 1] * h; P[q + 2] += Vl[q + 2] * h;
      }
      for (let pass = 0; pass < 2; pass++) for (let ti = 0; ti < NT; ti++) { // vinyl does not stretch far
        const tb = TUBE[ti]; for (let i = 0; i < tb.M - 1; i++) {
          const a = (tb.o + i) * 3, b = a + 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.hypot(dx, dy, dz), max = L[tb.o + i] * 1.35 + .02;
          if (d > max) { const c = (d - max) / d * .5, wa = holding && tb.o + i === grab ? 0 : 1, wb = holding && tb.o + i + 1 === grab ? 0 : 1; P[a] += dx * c * wa; P[a + 1] += dy * c * wa; P[a + 2] += dz * c * wa; P[b] -= dx * c * wb; P[b + 1] -= dy * c * wb; P[b + 2] -= dz * c * wb; }
        }
      }
    }

    // a burst sends it round the room
    if (flyG > .002) {
      const a = fly ? fly.a + fly.t * 7 : 0, g = flyG;
      G.position.set(PIVOT.x + Math.sin(a * 1.3) * 2.3 * g, PIVOT.y + (3.2 + Math.sin(a * 1.9 + 1) * 2.2) * g, PIVOT.z + Math.cos(a * .7) * .9 * g);
      G.rotation.set(Math.sin(a * .8) * .7 * g, 0, fly && fly.t < 1.9 ? fly.t * 13 : G.rotation.z + (Math.round(G.rotation.z / TAU) * TAU - G.rotation.z) * Math.min(1, dt * 12)); G.scale.setScalar(lerp(1, .5, g));
    } else { G.position.copy(PIVOT); G.rotation.set(0, 0, 0); G.scale.setScalar(1); }
    H.position.copy(PIVOT).negate(); G.updateMatrixWorld(true);
    skin(flyG < .01);

    // eyes look at the cursor, and rattle
    const ea = A.eyes, eb = B.eyes, ef = FL.eyes, em = smooth(f * 1.6 - .3), size = lerp(lerp(A.eye, B.eye, em), FL.eye, D) * (1 + swell * .9) * (k < 3 ? 1 - .95 * Math.sin(Math.PI * em) ** .6 : 1);
    if (over_) at(cam.position.z - 2.5, hit);
    eyes.forEach((e, i) => {
      onSkin(ea[i][0], ea[i][1], ea[i][2], .8); e.a.copy(sp); e.an.copy(sn); onSkin(eb[i][0], eb[i][1], eb[i][2], .8); e.a.lerp(sp, em); e.an.lerp(sn, em);
      onSkin(ef[i][0], ef[i][1], ef[i][2], .8); e.a.lerp(sp, D); e.an.lerp(sn, D).normalize();
      e.g.position.copy(e.a); e.g.lookAt(tmp.copy(e.a).add(e.an).applyMatrix4(H.matrixWorld)); e.g.scale.set(size, size * lerp(1, .32, smooth(D * 1.4 - .3)), size);
      // pupil: pulled to the cursor, thrown about by the eye's own movement
      e.g.updateMatrixWorld(); e.g.worldToLocal(tmp.copy(over_ && !calm ? hit : cam.position)); tmp.z = 0; const l = tmp.length() || 1, lx = tmp.x / l * Math.min(1, l / 6) * .36, ly = tmp.y / l * Math.min(1, l / 6) * .36;
      const ax = (e.a.x - e.last.x) / Math.max(dt, .004), ay = (e.a.y - e.last.y) / Math.max(dt, .004); e.last.copy(e.a);
      if (calm) { e.x = 0; e.y = 0; } else { e.vx += ((lx - e.x) * 90 - e.vx * 9 - ax * 3.5) * dt; e.vy += ((ly - e.y) * 90 - e.vy * 9 - ay * 3.5) * dt; e.x += e.vx * dt; e.y += e.vy * dt; const m = Math.hypot(e.x, e.y); if (m > .42) { e.x *= .42 / m; e.y *= .42 / m; e.vx *= -.4; e.vy *= -.4; } }
      e.b.position.set(e.x, e.y, .44 * Math.sqrt(Math.max(.2, 1 - (e.x * e.x + e.y * e.y) * 1.6)));
    });
    const sm = near(0) * inflTot * (calm ? 1 : 1); mouth.visible = sm > .02;
    if (mouth.visible) { onSkin(0, .735, tmp.set(0, 0, 1), 1.01); mouth.position.copy(sp); mouth.lookAt(tmp.copy(sp).add(sn).applyMatrix4(H.matrixWorld)); mouth.scale.setScalar(sm * (1 + swell)); }
    const tw = smooth((near(2) - .5) / .45) * inflTot;
    teeth.forEach(th => { th.g.visible = tw > .02; if (th.g.visible) { onSkin(th.k, th.u, th.dir, .93); th.g.position.copy(sp); th.g.lookAt(tmp.copy(sp).add(sn).applyMatrix4(H.matrixWorld)); th.g.scale.setScalar(tw); } });
    plasters.forEach(pl => { pl.s = Math.min(1, pl.s + dt * 5); onSkin(pl.k, pl.u, pl.dir, 1.01); pl.g.position.copy(sp); pl.g.lookAt(tmp.copy(sp).add(sn).applyMatrix4(H.matrixWorld)); pl.g.scale.setScalar(.36 * pl.s * (1 + .3 * Math.sin(pl.s * Math.PI))); pl.g.visible = rad[TUBE[pl.k].o + Math.round(pl.u * (TUBE[pl.k].M - 1))] > .1; });

    // on a narrow screen the flat skin rides up on top of the label as it scrolls in
    let s = 0; if (!wide) { const top = label.getBoundingClientRect().top; if (top < H0) { let b = 0; for (let j = 0; j < NN; j++) if (rad[j] > .09 && sy[j] + rad[j] * flt[j] * unit > b) b = sy[j] + rad[j] * flt[j] * unit; s = Math.max(0, Math.min(b, floorY + 10) + 14 - top); } }
    const lr = label.getBoundingClientRect(), covered = lr.top < 60, under = lr.top < H0 - 80 && lr.bottom > H0 - 78;
    if (covered !== hidTop) { hidTop = covered; document.body.classList.toggle('covered', covered); } if (under !== hidPump) { hidPump = under; pumpBtn.classList.toggle('away', under); }
    if (s !== shift) { shift = s; canvas.style.transform = s ? `translateY(${-s}px)` : ''; }
    R.render(scene, cam);
  }

  let last = performance.now(), run = true, slow = 0, frames = 0, since = last, fps = 60;
  const loop = now => {
    if (!run) return; requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; step(clamp(raw, .001, .04));
    if (++frames === 30) { fps = 30000 / (now - since); since = now; frames = 0; }
    if (raw > .03 && raw < .3) { if (++slow === 70 && R.getPixelRatio() > 1) { R.setPixelRatio(1); fit(); } } else slow = Math.max(0, slow - 2); // weak GPU: draw fewer pixels
  };
  skin(true); requestAnimationFrame(loop);
  window.__puff = {
    stop() { run = false; }, step, pump, state: () => ({ p, pGoal, infl, inflTot, over, spent, fps: Math.round(fps), plasters: plasters.length, shift, wide, flying: !!fly }),
    bounds() { let l = 1e9, t = 1e9, r = -1e9, b = -1e9; for (let v = 0; v < NN * SIDES; v++) { if (rad[v / SIDES | 0] < .09) continue; tmp.set(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]).applyMatrix4(H.matrixWorld).project(cam); const x = (tmp.x + 1) * W / 2, y = (1 - tmp.y) * H0 / 2 - shift; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } return { l, t, r, b }; },
    node: j => ({ x: sx[j], y: sy[j] - shift })
  };
}

try { if (!window.THREE) throw new Error('three.js did not load'); start(); } catch (e) { console.error(e); document.body.classList.remove('live'); }
}
