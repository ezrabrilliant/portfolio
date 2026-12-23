// Lift: the upper four floors. Same rules as floors-a.js.
import { THREE, TAU, clamp, lerp, smooth, ease, rand, rr, mat, lit, put, group, box, ball, cyl, lathe, canvasTex, rod, specks, CAR, M } from './kit.js';
import { blob, ground } from './floors-a.js';

const V = new THREE.Vector3(), C = new THREE.Color(), dummy = new THREE.Object3D();

// ---------------------------------------------------------------- 7: one machine, still open
export function night() {
  const g = new THREE.Group();
  put(g, ground(200, 140, 1, 1), mat(0x0a1424, { roughness: .2, metalness: .25 }), [0, -.3, 0], { cast: false });
  const soil = mat(0x4a3a2a, { roughness: 1 });
  put(g, box(1.3, .36, 9.4), soil, [0, -.18, -4.75]); put(g, box(3, .36, 2.6), soil, [0, -.18, -8.3]);
  { const rows = [], gz = new THREE.ConeGeometry(.035, .36, 5); for (let x = -17; x <= 17; x += .62) for (let z = -1; z > -30; z -= .8) if (Math.abs(x) > .95 && !(Math.abs(x) < 1.8 && z < -6.8 && z > -9.8)) rows.push([x + rr(-.08, .08), z + rr(-.08, .08)]);
    const rice = new THREE.InstancedMesh(gz, mat(0x8fd066, { roughness: .8 }), rows.length); rice.frustumCulled = false;
    rows.forEach(([x, z], i) => { dummy.position.set(x, -.12, z); dummy.rotation.set(rr(-.15, .15), 0, rr(-.15, .15)); dummy.scale.setScalar(rr(.8, 1.3)); dummy.updateMatrix(); rice.setMatrixAt(i, dummy.matrix); }); g.add(rice); }
  // the machine
  const vm = group(g, [0, 0, -7.9]), cans = [0xff3b4e, 0xffd23a, 0x39d98a, 0x38b6ff, 0xff7fd1, 0xff8a2a];
  put(vm, box(1.2, 2.05, .9), mat(0xe2e7ee, { roughness: .35 }), [0, 1.025, 0]);
  put(vm, new THREE.PlaneGeometry(.8, 1.2), lit(0xf3fbff, 1.2), [-.14, 1.3, .452], { cast: false, receive: false });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) put(vm, box(.1, .18, .02), lit(cans[(r * 2 + c) % 6], 1.7), [-.14 + (c - 2) * .145, 1.74 - r * .28, .46], { cast: false, receive: false });
  put(vm, box(.22, 1.2, .02), mat(0x1a1e24, { roughness: .4 }), [.44, 1.3, .455]); put(vm, box(.06, .06, .02), lit(0xff4a4a, 3), [.44, 1.6, .47], { cast: false, receive: false });
  put(vm, box(.84, .24, .02), mat(0x101317, { roughness: .4 }), [-.12, .4, .455]);
  put(vm, box(1.2, .32, .12), lit(0xff3f86, 2.1), [0, 2.22, .34], { cast: false, receive: false });
  // far things
  const dark = mat(0x0c1424, { roughness: 1 });
  for (const [x, s] of [[-90, 1.2], [-30, .8], [35, 1.1], [100, .9]]) put(g, ball(30, 24, 14), dark, [x, -14, -118], { s: [1.7 * s, s, .4], cast: false });
  for (const [x, z, h] of [[-5.5, -17, 6.5], [7, -22, 7.5], [-3, -30, 8], [12, -15, 6]]) { const p = group(g, [x, -.3, z]); rod(p, [0, 0, 0], [.9, h, 0], .11, dark, { cast: false }); for (let i = 0; i < 7; i++) put(p, ball(1, 12, 8), mat(0x14301f, { roughness: 1 }), [.9 + Math.cos(i * .9) * 1.1, h - .25, Math.sin(i * .9) * 1.1], { s: [1.5, .1, .34], r: [0, -i * .9, -.35], cast: false }); }
  const stars = specks(g, 420, (i, v) => { const a = rr(-1.1, 1.1), el = rr(.02, .5); v.set(Math.sin(a) * Math.cos(el), Math.sin(el), -Math.cos(a) * Math.cos(el)).multiplyScalar(190); }, { size: 1.7, world: false });
  for (let i = 0; i < stars.n; i++) { const b = rr(.25, 1); stars.col.set([b, b, b * 1.1], i * 3); } stars.tint();
  const NF = 70, home = Array.from({ length: NF }, () => [rr(-7, 7), rr(.1, 2.4), rr(-1.5, -16), rand() * 6]), flies = specks(g, NF, (i, v) => v.set(...home[i]), { size: .09, color: 0xd8ff5a, k: 3 });
  // frogs
  const frog = (x, z) => { const f = group(g, [x, .06, z]); put(f, ball(1, 16, 12), mat(0x4fae4a, { roughness: .4 }), [0, 0, 0], { s: [.1, .07, .12] }); for (const s of [-1, 1]) put(f, ball(.028, 10, 8), mat(0xe9f7c0, { roughness: .3 }), [s * .05, .06, .07]); return f; };
  frog(-.4, -2.3).rotation.y = .5; const hopper = frog(-.5, -3.6); hopper.rotation.y = Math.PI / 2;
  // what the machine gives out
  const pool = Array.from({ length: 10 }, (_, i) => { const m = put(g, cyl(.05, .05, .17, 14), lit(cans[i % 6], 2.2), [0, -5, 0], { cast: false, receive: false }); m.visible = false; return { m, life: 99, ph: rand() * 6 }; }); let next = 0;
  return { group: g,
    poke(e) { const c = pool[next++ % pool.length]; c.life = 0; c.m.visible = true; e.tone(140, 90, .16, 'square', .07); e.tone(880, 1320, .5, 'sine', .04); },
    update(e) {
      for (let i = 0; i < NF; i++) { const h = home[i], o = i * 3; flies.pos[o] = h[0] + Math.sin(e.t * .4 + h[3]) * .7; flies.pos[o + 1] = h[1] + Math.sin(e.t * .7 + h[3] * 2) * .3; flies.pos[o + 2] = h[2] + Math.cos(e.t * .33 + h[3]) * .7; const b = smooth(.1, .9, Math.sin(e.t * 1.4 + h[3] * 3)); flies.col.set([b, b, b], o); }
      flies.dirty(); flies.tint();
      const u = (e.t % 7) / .6, dir = Math.floor(e.t / 7) % 2 ? -1 : 1;
      if (u < 1) { hopper.position.x = dir * lerp(-.5, .5, u); hopper.position.y = .06 + Math.sin(u * Math.PI) * .4; hopper.rotation.y = dir * Math.PI / 2; } else { hopper.position.x = dir * .5; hopper.position.y = .06; }
      for (const c of pool) if (c.life < 9) { c.life += e.dt; const k = c.life; c.m.position.set(-.12 + Math.sin(k * .8 + c.ph) * .5, .4 + k * .45, -7.3 + k * .12); c.m.rotation.set(k * .9, k * .5, 0); c.m.scale.setScalar(smooth(0, .3, k) * (1 - smooth(7.5, 9, k))); if (c.life >= 9) c.m.visible = false; }
    } };
}
night.spec = { label: '7', line: 'One machine, still open.', sky: [0x0b1030, 0x1c2c62, 0x0a0f24], fog: [0x0c1434, .02], hemi: [0x3a4c98, 0x0b1224, 1.5], sun: [0x8fa8ff, 1.2, [.5, .8, .4], 13],
  accent: [0xd6e8ff, 9, [0, 2.2, -5.6], 14], exposure: 1.12, drone: { f: 4300, am: 13, g: .012, type: 'sine', lp: 9000 }, amb: { type: 'highpass', f: 3000, q: .5, g: .02 } };

// ---------------------------------------------------------------- 13: the moon is parked outside
export function moon() {
  const g = new THREE.Group();
  const geo = ball(1, 180, 120), p = geo.attributes.position, col = new Float32Array(p.count * 3);
  const cr = Array.from({ length: 52 }, () => ({ c: new THREE.Vector3(rr(-1, 1), rr(-.55, .55), rr(-1, 1)).normalize(), r: rr(.05, .24) }));
  for (let i = 0; i < p.count; i++) {
    V.fromBufferAttribute(p, i).normalize(); let h = .012 * Math.sin(V.x * 9 + 1) * Math.sin(V.y * 11) * Math.sin(V.z * 7 + 2), shade = 0;
    for (const k of cr) { const d = V.angleTo(k.c) / k.r; if (d < 1.6) { if (d < 1) { h -= k.r * .2 * (1 - d * d); shade += .09 * (1 - d * d); } h += k.r * .085 * Math.exp(-(((d - 1) / .16) ** 2)); } }
    const mare = smooth(.1, .6, Math.sin(V.x * 2.3 + .4) * Math.cos(V.y * 1.9 - .3) + .35 * Math.sin(V.z * 4.1)), c = lerp(.7, .4, mare) - shade;
    col.set([c, c, c * 1.04], i * 3); V.multiplyScalar(1 + h); p.setXYZ(i, V.x, V.y, V.z);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const Y0 = 1.5, orb = put(g, geo, mat(0xffffff, { vertexColors: true, roughness: 1 }), [.4, Y0, -9.6], { s: 3.2, cast: false, receive: false }); orb.rotation.z = .3;
  const earthTex = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#1f5fd0'; c.fillRect(0, 0, w, h); c.fillStyle = '#3f9a55'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(rand() * w, 20 + rand() * 90, 10 + rand() * 26, 8 + rand() * 16, rand() * 3, 0, TAU); c.fill(); } c.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 16; i++) { c.beginPath(); c.ellipse(rand() * w, rand() * h, 12 + rand() * 30, 3 + rand() * 5, rand() - .5, 0, TAU); c.fill(); } });
  const earth = put(g, ball(.62, 36, 24), mat(0xffffff, { map: earthTex, roughness: .7, emissive: 0x1a3a7a, emissiveIntensity: .35 }), [-4.7, 4.3, -14], { cast: false, receive: false });
  const stars = specks(g, 700, (i, v) => { const a = rr(-1.2, 1.2), el = rr(-.75, .6); v.set(Math.sin(a) * Math.cos(el), Math.sin(el), -Math.cos(a) * Math.cos(el)).multiplyScalar(190); }, { size: 1.8, world: false });
  for (let i = 0; i < stars.n; i++) { const b = rr(.2, 1) ** 2 + .15; stars.col.set([b, b, b * 1.12], i * 3); } stars.tint();
  // the way across, and the sign
  put(g, box(1, .05, 6.9), M.steel, [0, -.03, -3.5]);
  for (const s of [-1, 1]) { rod(g, [s * .47, .95, -.25], [s * .47, .95, -6.4], .02, M.steel); for (let z = -.25; z > -6.5; z -= 1.23) rod(g, [s * .47, 0, z], [s * .47, .95, z], .016, M.steel); }
  const sign = canvasTex(256, 256, (c) => { c.fillStyle = '#1c4fd6'; c.beginPath(); c.roundRect(8, 8, 240, 240, 30); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 10; c.stroke(); c.fillStyle = '#fff'; c.font = '900 190px Arial, Helvetica, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P', 128, 140); });
  rod(g, [.93, 0, -.5], [.93, 2.05, -.5], .025, M.steel); put(g, box(.46, .46, .02), lit(0xffffff, .95, { map: sign }), [.93, 1.82, -.47], { cast: false, receive: false });
  rod(g, [-.95, .03, -.14], [-1.4, .9, -6.9], .012, mat(0xd9c9a0, { roughness: 1 }), { cast: false });
  let y = 0, vy = 0;
  return { group: g,
    poke(e) { vy += .9; e.tone(98, 82, 1.4, 'sine', .22); },
    update(e) { orb.rotation.y += e.dt * .035; earth.rotation.y += e.dt * .08; vy += (-y * 9 - vy * 1.6) * e.dt; y += vy * e.dt; orb.position.y = Y0 + y + Math.sin(e.t * .4) * .06; } };
}
moon.spec = { label: '13', line: 'The moon is parked outside.', sky: [0x000004, 0x000004, 0x000004], fog: [0x000000, 0], hemi: [0x2a3550, 0x06070a, .3], sun: [0xffffff, 2.5, [-.8, .3, .42], 10],
  exposure: 1.05, amb: { type: 'lowpass', f: 90, q: .7, g: .25 } };

// ---------------------------------------------------------------- R: breakfast, and you are very small
export function breakfast() {
  const g = new THREE.Group();
  const cloth = canvasTex(128, 128, (c) => { c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, 128, 128); c.fillStyle = 'rgba(214,44,44,.55)'; c.fillRect(0, 0, 64, 128); c.fillRect(0, 0, 128, 64); });
  cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping; cloth.repeat.set(90, 70);
  put(g, ground(180, 140, 1, 1), mat(0xffffff, { map: cloth, roughness: .95 }), [0, -.02, 0], { cast: false });
  put(g, new THREE.PlaneGeometry(500, 200), mat(0x9fd0c2, { roughness: 1 }), [0, 70, -146], { cast: false, receive: false });
  put(g, new THREE.PlaneGeometry(50, 32), lit(0xfff7dc, 1.15), [-10, 24, -145], { cast: false, receive: false });
  const frame = mat(0xfdfdf8, { roughness: .6 }); put(g, box(1.4, 32, .6), frame, [-10, 24, -144.6], { cast: false }); put(g, box(50, 1.4, .6), frame, [-10, 24, -144.6], { cast: false });
  const china = mat(0xf7f3ea, { roughness: .22, side: THREE.DoubleSide }), sugar = mat(0xfcfcf8, { roughness: .95 });
  // cup and saucer
  const cup = group(g, [4.6, 0, -16]);
  put(cup, lathe([[0, 0], [3.3, 0], [5.3, .45], [5.4, .6], [3.3, .26], [0, .26]], 56), china);
  put(cup, lathe([[0, .26], [1.6, .26], [1.8, .5], [2.6, 2.4], [3.2, 4.4], [3.4, 5.6], [3.25, 5.6], [3.05, 4.4], [2.45, 2.5], [1.6, .8], [0, .8]], 56), china);
  { const tea = new THREE.CircleGeometry(3.12, 48); tea.rotateX(-Math.PI / 2); put(cup, tea, mat(0x9a4a12, { roughness: .06 }), [0, 5.0, 0], { cast: false }); }
  put(cup, new THREE.TorusGeometry(1.4, .3, 16, 36), china, [-3.85, 3.2, 0]);
  const steam = Array.from({ length: 8 }, (_, i) => ({ m: put(g, ball(1, 16, 12), lit(0xffffff, 1, { transparent: true, opacity: .1, depthWrite: false }), [4.6, 6, -16], { cast: false, receive: false }), ph: i / 8, x: rr(-1.4, 1.4) }));
  // plate and egg
  put(g, lathe([[0, 0], [3.2, 0], [4.7, .32], [4.9, .45], [3.2, .15], [0, .15]], 56), china, [-5, 0, -13.5]);
  put(g, blob(3.1, .13, 3), mat(0xfffdf6, { roughness: .3 }), [-5, .22, -13.5], { s: [1, .07, .92] });
  const yolk = put(g, ball(1, 36, 24), mat(0xffb000, { roughness: .18, emissive: 0xff8a00, emissiveIntensity: .3 }), [-5.4, .4, -13.1], { s: [1.2, .8, 1.2] });
  // a glass of juice, with a straw
  put(g, cyl(2.4, 1.95, 9.8, 44), mat(0xff9d1c, { transparent: true, opacity: .9, roughness: .06 }), [-.6, 4.9, -29]); rod(g, [-1.6, 3, -29], [.9, 14.5, -28.4], .24, mat(0xf04a4a, { roughness: .5 }));
  // sugar, a spoon
  put(g, box(1.15, 1.15, 1.15), sugar, [-3.7, .575, -4.6], { r: [0, .3, 0] }); put(g, box(1.15, 1.15, 1.15), sugar, [-5.1, .575, -6.2], { r: [0, .95, 0] }); put(g, box(1.15, 1.15, 1.15), sugar, [-4.4, 1.725, -5.5], { r: [0, .6, 0] });
  put(g, ball(1, 28, 18), M.steel, [2.6, .24, -8.6], { s: [.85, .2, 1.25] }); put(g, box(.32, .1, 4.8), M.steel, [2.45, .3, -5.2], { r: [.04, .03, 0] });
  // an ant, carrying a crumb
  const ant = group(g, [0, 0, -2.7]), am = mat(0x3a2418, { roughness: .35 }), legs = [];
  put(ant, ball(.2, 18, 12), am, [-.36, .34, 0], { s: [1.25, 1, 1] }); put(ant, ball(.12, 14, 10), am, [0, .32, 0]); put(ant, ball(.14, 14, 10), am, [.27, .36, 0]);
  for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, k = i % 3 - 1, L = group(ant, [k * .11, .3, s * .08]); rod(L, [0, 0, 0], [k * .12, .08, s * .3], .014, am); rod(L, [k * .12, .08, s * .3], [k * .2, -.3, s * .46], .012, am); legs.push(L); }
  for (const s of [-1, 1]) rod(ant, [.37, .44, s * .05], [.62, .62, s * .15], .008, am);
  put(ant, box(.24, .2, .2), sugar, [.44, .66, 0], { r: [.3, .5, .2] });
  let jig = 9;
  return { group: g,
    poke(e) { jig = 0; e.tone(280, 520, .2, 'sine', .1); },
    update(e) {
      const u = (e.t * .42) % 13; ant.position.x = -5 + u; ant.position.y = Math.abs(Math.sin(e.t * 9)) * .012; legs.forEach((L, i) => { L.rotation.y = Math.sin(e.t * 9 + (i % 2 ? Math.PI : 0)) * .35; });
      jig += e.dt; const j = Math.sin(jig * 17) * Math.exp(-jig * 2.6) * .28; yolk.scale.set(1.2 * (1 - j * .5), .8 * (1 + j), 1.2 * (1 - j * .5));
      for (const s of steam) { const k = (e.t * .11 + s.ph) % 1; s.m.position.set(4.6 + s.x * (1 - k * .4) + Math.sin(k * 6 + s.ph * 9) * .6, 5.4 + k * 7, -16); s.m.scale.setScalar(.9 + k * 2); s.m.material.opacity = .13 * Math.sin(k * Math.PI); }
    } };
}
breakfast.spec = { label: 'R', line: 'Breakfast. You are very small.', sky: [0xa7d6c8, 0x9fd0c2, 0xe9d9bd], fog: [0xdfeede, .002], hemi: [0xfff3e0, 0xe7b78a, 1.35], sun: [0xfff0d0, 2.8, [-.5, .5, -.7], 26],
  exposure: 1, amb: { type: 'lowpass', f: 1400, q: .5, g: .05 } };

// ---------------------------------------------------------------- ∞: shh
export function cat() {
  const g = new THREE.Group(), all = group(g);
  const fur = canvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#e8923a'; c.fillRect(0, 0, w, h);
    c.save(); c.translate(256, 300); c.scale(1, .85); const gr = c.createRadialGradient(0, 0, 8, 0, 0, 84); gr.addColorStop(0, '#fff4e2'); gr.addColorStop(.65, '#fbe3c2'); gr.addColorStop(1, 'rgba(251,227,194,0)'); c.fillStyle = gr; c.fillRect(-120, -120, 240, 280); c.restore();
    c.strokeStyle = '#b55f1c'; c.lineCap = 'round';
    for (let i = -3; i <= 3; i++) { c.lineWidth = 15 - Math.abs(i) * 2; c.beginPath(); c.moveTo(256 + i * 24, 16); c.quadraticCurveTo(256 + i * 30, 90, 256 + i * 19, 176 - Math.abs(i) * 14); c.stroke(); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { c.lineWidth = 12; c.beginPath(); c.moveTo(256 + s * 196, 228 + i * 34); c.quadraticCurveTo(256 + s * 154, 240 + i * 34, 256 + s * 116, 234 + i * 36); c.stroke(); }
    for (let x = 520; x < 1024; x += 46) { c.lineWidth = 14; c.beginPath(); c.moveTo(x, 40); c.lineTo(x + 10, 470); c.stroke(); }
  });
  const coat = mat(0xffffff, { map: fur, roughness: .95 }), orange = mat(0xdf8833, { roughness: .95 }), cream = mat(0xfdebd0, { roughness: .9 }), ink = mat(0x4a2410, { roughness: .6 });
  const HZ = -5.7, zs = (x, y) => HZ + 2.2 * Math.sqrt(Math.max(0, 1 - (x / 2.6) ** 2 - ((y - 1) / 2.2) ** 2));
  put(g, ground(60, 40, 1, 1), mat(0x5a1f24, { roughness: 1 }), [0, -.02, 0], { cast: false });
  put(all, ball(1, 32, 20), orange, [1.8, -.4, -10], { s: [6.5, 3.4, 4] });
  put(all, ball(1, 72, 48), coat, [0, 1, HZ], { s: [2.6, 2.2, 2.2] });
  const ears = [-1, 1].map(s => { const e = group(all, [s * 1.6, 2.55, HZ + .1]); e.rotation.z = -s * .32; put(e, new THREE.ConeGeometry(.95, 1.7, 30), orange, [0, .75, 0]); put(e, new THREE.ConeGeometry(.6, 1.15, 24), mat(0xf2a9a4, { roughness: .8 }), [0, .62, .42], { cast: false }); return e; });
  for (const s of [-1, 1]) put(all, ball(.5, 24, 16), cream, [s * .38, .62, zs(.38, .62) - .2], { s: [1, .8, .7] });
  put(all, ball(.34, 20, 14), cream, [0, .2, zs(0, .2) - .16]);
  put(all, ball(1, 22, 14), mat(0xe8788a, { roughness: .35 }), [0, .94, zs(0, .94) + .03], { s: [.2, .14, .14] });
  { const arc = new THREE.TorusGeometry(.2, .024, 8, 22, Math.PI); for (const s of [-1, 1]) put(all, arc, ink, [s * .2, .74, zs(.2, .7) + .17], { r: [0, 0, Math.PI], cast: false }); }
  const zf = zs(.75, .6) + .2; for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) rod(all, [s * .72, .62 + i * .07, zf], [s * 2.45, .66 + i * .36, zf - .3], .011, mat(0xfffaf0, { roughness: .5 }), { cast: false });
  const lid = new THREE.TorusGeometry(.38, .036, 8, 26, Math.PI), EX = .96, EY = 1.56, shut = [-1, 1].map(s => put(all, lid, ink, [s * EX, EY + .12, zs(EX, EY) + .04], { r: [0, s * .36, Math.PI], cast: false }));
  const eye = group(all, [-EX, EY, zs(EX, EY) + .02]); eye.rotation.y = -.36;
  put(eye, ball(1, 28, 18), ink, [0, 0, 0], { s: [.47, .37, .1], cast: false }); put(eye, ball(1, 28, 18), mat(0xa8e45c, { roughness: .2, emissive: 0x86d43a, emissiveIntensity: .7 }), [0, 0, .035], { s: [.41, .31, .1], cast: false });
  const pupil = put(eye, ball(1, 20, 14), lit(0x060606), [0, 0, .09], { s: [.075, .28, .07], cast: false, receive: false }); put(eye, ball(.035, 10, 8), lit(0xffffff, 1.6), [.12, .12, .14], { cast: false, receive: false });
  let open = 0, awake = 0;
  return { group: g,
    poke(e) { awake = 4.5; e.tone(620, 930, .16, 'triangle', .08); },
    update(e) {
      awake -= e.dt; open = lerp(open, awake > 0 ? 1 : 0, 1 - Math.exp(-e.dt * (awake > 0 ? 9 : 2.2)));
      eye.scale.set(1, Math.max(open, .02), 1); eye.visible = open > .04; shut[0].visible = open < .3;
      pupil.position.x = clamp(e.px, -1, 1) * .16; pupil.position.y = clamp(-e.py, -1, 1) * .05; 
      all.scale.y = 1 + Math.sin(e.t * 1.25) * .012; ears[0].rotation.x = Math.max(0, Math.sin(e.t * .9) - .93) * 3; ears[1].rotation.x = awake > 4 ? .25 : 0;
    } };
}
cat.spec = { label: '∞', line: 'Shh.', sky: [0x2c1a12, 0x24140d, 0x140a07], fog: [0x1c100a, 0], hemi: [0xffd9b0, 0x5a2a16, 1.25], sun: [0xffe2b8, 2.6, [-.75, .55, .4], 9],
  accent: [0xffd2a0, 14, [0, 1.9, -.9], 10], exposure: 1, drone: { f: 52, am: 23, g: .2, type: 'sawtooth', lp: 260 }, amb: { type: 'lowpass', f: 200, q: .5, g: .06 } };
