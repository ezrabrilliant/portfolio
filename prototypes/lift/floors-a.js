// Lift: the lower four floors. Each one is built with the doorway at z = 0 and everything else at z < 0.
// A floor gives back { group, update(e), poke(e), enter(e) }; e = { t, dt, px, py, door, tone }.
import { THREE, TAU, clamp, lerp, smooth, ease, rand, rr, mat, lit, put, group, box, ball, cyl, lathe, rod, specks, fishGeo, buildCar, CAR, M } from './kit.js';

const V = new THREE.Vector3(), C = new THREE.Color(), C2 = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), dummy = new THREE.Object3D();
export function paint(geo, fn) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); fn(V, C); c.set([C.r, C.g, C.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}
export function blob(r, bump = .18, ph = 0) {
  const g = ball(r, 30, 20), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); V.multiplyScalar(1 + bump * (Math.sin(V.x * 2.1 / r + ph) * Math.cos(V.y * 2.7 / r + ph * 1.7) + .5 * Math.sin(V.z * 4.3 / r + ph * .6))); p.setXYZ(i, V.x, V.y, V.z); }
  g.computeVertexNormals(); return g;
}
export function ground(w, d, nx, nz, hAt) {      // a sheet of land that ends at the doorway
  const g = new THREE.PlaneGeometry(w, d, nx, nz); g.rotateX(-Math.PI / 2); g.translate(0, 0, -d / 2);
  if (hAt) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, hAt(p.getX(i), p.getZ(i))); g.computeVertexNormals(); }
  return g;
}
export function bar(parent, a, b, w, material) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), m = put(parent, box(w, d.length(), w), material, A.clone().add(B).multiplyScalar(.5).toArray());
  m.quaternion.setFromUnitVectors(UP, d.normalize()); return m;
}

// ---------------------------------------------------------------- -3: the sea
export function sea() {
  const g = new THREE.Group();
  put(g, ground(140, 90, 90, 60, (x, z) => -3.3 + Math.sin(x * .33) * .3 + Math.cos(z * .27 + x * .1) * .4 + Math.sin(x * .9 + z * .7) * .07 + smooth(10, 50, -z) * 2), mat(0x9bb8a0, { roughness: 1 }), [0, 0, 0], { cast: false });
  const stone = mat(0x4f706c, { roughness: .9 });
  put(g, blob(2.0, .16, 1), stone, [-3.4, -1.9, -3.8]); put(g, blob(1.5, .2, 2.2), stone, [3.6, -2.4, -4.8]); put(g, blob(3.4, .15, 4), stone, [-9, -2.6, -13]); put(g, blob(2.6, .2, 5), stone, [8.5, -2.6, -11]);
  const coral = [mat(0xff7a8c, { roughness: .6 }), mat(0xffa24a, { roughness: .6 }), mat(0xf3e6c8, { roughness: .6 })];
  for (let i = 0; i < 16; i++) { const a = rand() * TAU, r = rr(.2, 1.3), x = -3.4 + Math.cos(a) * r, z = -3.6 + Math.sin(a) * r * .8, y = -.15 - r * r * .35; if (i % 3) put(g, ball(rr(.14, .3), 16, 12), coral[i % 3], [x, y, z]); else rod(g, [x, y - .2, z], [x + rr(-.2, .2), y + rr(.4, .8), z + rr(-.2, .2)], .06, coral[1]); }
  const kelp = [];
  for (let i = 0; i < 14; i++) { const h = rr(4, 9), k = cyl(.03, .1, h, 8); k.translate(0, h / 2, 0); k.scale(1, 1, .35); kelp.push([put(g, k, mat(0x2f8f5a, { roughness: .6 }), [(i % 2 ? -1 : 1) * rr(2.2, 9), -3.3, rr(-4, -17)], { cast: false }), rand() * 6]); }

  // the whale
  const whale = group(g), skin = mat(0x3b6d91, { roughness: .5 });
  const body = lathe([[.02, -5], [.22, -4.5], [.5, -3.4], [1.0, -1.8], [1.42, -.2], [1.6, 1.4], [1.52, 2.7], [1.2, 3.6], [.66, 4.12], [.02, 4.3]], 44); body.rotateZ(-Math.PI / 2); body.scale(1, 1, .92);
  put(whale, paint(body, (v, c) => c.set(0x3b6d91).lerp(C2.set(0xdcecf1), smooth(-.2, -1.05, v.y))), mat(0xffffff, { vertexColors: true, roughness: .5 }));
  const tail = group(whale, [-4.85, 0, 0]);
  for (const s of [-1, 1]) {
    put(tail, ball(1, 22, 14), skin, [-.55, 0, s * .78], { s: [1, .1, .62], r: [0, s * -.5, 0] });
    put(whale, ball(1, 22, 14), skin, [1.5, -1.0, s * 1.38], { s: [.95, .09, .42], r: [s * .5, s * -.3, 0] });
    put(whale, ball(.09, 14, 10), mat(0x0a0f14, { roughness: .15 }), [3.22, .02, s * .96], { cast: false });
  }
  let wt = 0;

  // a school turning in front of the door
  const N = 60, fish = new THREE.InstancedMesh(fishGeo(), mat(0xffffff, { roughness: .45 }), N); fish.frustumCulled = false; g.add(fish);
  const F = Array.from({ length: N }, () => ({ a: rand() * TAU, r: rr(1.4, 3.6), y: rr(-.7, 1), sp: rr(.26, .46), s: rr(.24, .42), ph: rand() * 6 }));
  F.forEach((f, i) => fish.setColorAt(i, C.set([0xff8a2a, 0xffc93a, 0xff6a4a, 0xf6f4ee][i % 4])));
  let scare = 0;

  const bub = specks(g, 110, (i, v) => v.set(rr(-6, 6), rr(-3, 6), rr(-1, -13)), { size: .07, opacity: .5 });
  const shafts = []; for (let i = 0; i < 7; i++) shafts.push(put(g, new THREE.ConeGeometry(1.9, 24, 20, 1, true), lit(0xaeeaff, 1, { transparent: true, opacity: .028, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), [rr(-11, 11), 8.5, rr(-5, -20)], { cast: false, receive: false, r: [0, 0, rr(-.25, .25)] }));
  const jelly = [[1.7, 1.5, -2.4, .27], [-3.2, 2.3, -6.5, .42], [4.6, .6, -8, .34]].map(([x, y, z, s]) => {
    const j = group(g, [x, y, z]); j.scale.setScalar(s);
    put(j, new THREE.SphereGeometry(1, 26, 12, 0, TAU, 0, Math.PI / 2), mat(0xff9ad5, { emissive: 0xff4fb0, emissiveIntensity: .9, transparent: true, opacity: .84, side: THREE.DoubleSide }), [0, 0, 0], { cast: false });
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; rod(j, [Math.cos(a) * .55, 0, Math.sin(a) * .55], [Math.cos(a) * .7, -2.3, Math.sin(a) * .7], .04, mat(0xffc2e6, { emissive: 0xff7fc8, emissiveIntensity: .8 }), { cast: false }); }
    return { j, y, s, ph: rand() * 6 };
  });
  put(g, new THREE.PlaneGeometry(CAR.DW, CAR.DH), lit(0x7fd8ff, 1, { transparent: true, opacity: .06, depthWrite: false }), [0, CAR.DH / 2, -.1], { cast: false, receive: false });

  return { group: g,
    enter() { wt = 15 / 1.05; },
    poke(e) { scare = 1; for (let i = 0; i < bub.n; i += 2) bub.pos.set([rr(-1.4, 1.4), rr(-.5, .6), rr(-.5, -2.5)], i * 3); e.tone(170, 430, 1.7, 'sine', .13); },
    update(e) {
      wt += e.dt; whale.position.set(-26 + (wt * 1.05) % 52, 1.75 + Math.sin(wt * .35) * .5, -8.8); whale.rotation.z = Math.sin(wt * .35 + 1.2) * .05; tail.rotation.z = Math.sin(wt * 1.5) * .22;
      scare = Math.max(0, scare - e.dt * .45);
      F.forEach((f, i) => { const a = f.a + e.t * f.sp, r = f.r * (1 + scare * .5); dummy.position.set(Math.cos(a) * r * 1.3, 1.35 + f.y + Math.sin(e.t * .9 + f.ph) * .12, -5 + Math.sin(a) * r * .78);
        dummy.rotation.set(0, Math.atan2(-Math.cos(a) * .78, -Math.sin(a) * 1.3), Math.sin(e.t * 6 + f.ph) * .06); dummy.scale.setScalar(f.s); dummy.updateMatrix(); fish.setMatrixAt(i, dummy.matrix); });
      fish.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < bub.n; i++) { const o = i * 3 + 1; bub.pos[o] += e.dt * (.45 + (i % 5) * .12); if (bub.pos[o] > 6.5) bub.pos[o] = -3.2; } bub.dirty();
      for (const [m, ph] of kelp) m.rotation.z = Math.sin(e.t * .55 + ph) * .13;
      shafts.forEach((m, i) => { m.rotation.z = Math.sin(e.t * .2 + i) * .2; });
      for (const q of jelly) { const k = Math.sin(e.t * 1.6 + q.ph); q.j.position.y = q.y + Math.sin(e.t * .5 + q.ph) * .35; q.j.scale.set(q.s * (1 + k * .09), q.s * (1 - k * .12), q.s * (1 + k * .09)); }
    } };
}
sea.spec = { label: '−3', line: 'The sea got here first.', sky: [0x3aa6c9, 0x10638a, 0x052a45], fog: [0x0a5f8c, .05], hemi: [0x86d8f2, 0x0b3d58, 1.2], sun: [0xc6f1ff, 2.0, [-.3, 1, -.4], 13],
  accent: [0xff6fc0, 1.2, [1.6, 1.4, -2.2], 5], exposure: 1.05, amb: { type: 'lowpass', f: 320, q: .7, g: .5 } };

// ---------------------------------------------------------------- B: the desert
export function desert() {
  const g = new THREE.Group();
  const hAt = (x, z) => -.03 + smooth(1.5, 14, Math.hypot(x, z)) * (1.5 * Math.cos(x * .085 + Math.sin(z * .05) * 1.6) + 1.1 * Math.sin(z * .12 + x * .035 + 2.9) + .1 * Math.sin(x * .9 + z * .3)) + smooth(24, 110, -z) * 7 * (.55 + .45 * Math.sin(x * .03 + 1));
  put(g, ground(300, 220, 150, 110, hAt), mat(0xf0a850, { roughness: 1 }), [0, 0, 0], { cast: false });
  const green = mat(0x3f9160, { roughness: .7 }), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 16);
  for (const [x, z, s] of [[-3.1, -6.2, 1], [4.2, -9.5, .8], [-7, -19, 1.5], [9, -24, 1.7], [-2.5, -33, 2]]) {
    const c = group(g, [x, hAt(x, z) - .1, z]); c.scale.setScalar(s); c.rotation.y = rand() * 3;
    put(c, cap(.3, 1.9), green, [0, 1.25, 0]); put(c, cap(.17, .7), green, [.66, 1.6, 0]); put(c, cap(.17, .36), green, [.42, 1.22, 0], { r: [0, 0, Math.PI / 2] });
    put(c, cap(.16, .55), green, [-.6, 1.25, 0]); put(c, cap(.16, .3), green, [-.38, .95, 0], { r: [0, 0, Math.PI / 2] });
  }
  // a lift standing alone on the next dune
  const fx = 1.3, fz = -11.5, fd = group(g, [fx, hAt(fx, fz) - .05, fz]); fd.rotation.y = -.1;
  for (const s of [-1, 1]) { put(fd, box(.95, 2.62, .14), M.wall, [s * 1.3, 1.31, 0]); put(fd, box(.07, 2.3, .2), M.brass, [s * .79, 1.15, 0]); }
  put(fd, box(1.66, .32, .14), M.wall, [0, 2.46, 0]); put(fd, box(1.66, .06, .2), M.brass, [0, 2.33, 0]);
  put(fd, new THREE.PlaneGeometry(1.52, 2.3), lit(0x35c4ee, 1.7), [0, 1.15, -.16], { cast: false, receive: false });
  const leaves = [-1, 1].map(s => put(fd, box(.76, 2.3, .04), M.steel, [s * .38, 1.15, -.1]));
  const N = 12, fish = new THREE.InstancedMesh(fishGeo(), mat(0xffffff, { roughness: .45 }), N); fish.frustumCulled = false; g.add(fish);
  for (let i = 0; i < N; i++) fish.setColorAt(i, C.set([0xff8a2a, 0xffc93a, 0xff6a4a][i % 3]));
  const A = new THREE.Vector3(fx, hAt(fx, fz) + 1.2, fz + .1), B = new THREE.Vector3(-3.4, 2.1, -.7), yaw = Math.atan2(-(B.z - A.z), B.x - A.x);
  let ct = 0, rung = false;
  return { group: g,
    enter() { ct = -1.6; rung = false; },
    poke() { if (ct % 16 > 8) { ct = 0; rung = false; } },
    update(e) {
      ct += e.dt; const ph = (ct % 16 + 16) % 16, o = ct < 0 ? 0 : ease(smooth(.4, 1.5, ph) * (1 - smooth(8.6, 9.7, ph)));
      if (ct >= 0 && ph < .4) rung = false; if (ct >= 0 && ph > .4 && !rung) { rung = true; e.tone(1320, 1320, .5, 'sine', .05); }
      leaves.forEach((l, i) => { l.position.x = (i ? 1 : -1) * (.38 + o * .74); });
      for (let i = 0; i < N; i++) {
        const u = ct < 0 ? -1 : (ph - 1.3 - i * .3) / 5.2, on = u > 0 && u < 1;
        dummy.position.lerpVectors(A, B, clamp(u, 0, 1)); dummy.position.y += Math.sin(u * 8 + i) * .28 + Math.sin(u * Math.PI) * .5; dummy.position.x += Math.cos(u * 6 + i * 2) * .3;
        dummy.rotation.set(0, yaw, Math.sin(e.t * 7 + i) * .1); dummy.scale.setScalar(on ? .36 * smooth(0, .06, u) * (1 - smooth(.94, 1, u)) : 0); dummy.updateMatrix(); fish.setMatrixAt(i, dummy.matrix);
      }
      fish.instanceMatrix.needsUpdate = true;
    } };
}
desert.spec = { label: 'B', line: 'The basement is a desert. The fish are lost.', sky: [0x1f6fd0, 0x7fc0f0, 0xf3dfb5], fog: [0xf0d9ae, .006], hemi: [0xc4dcff, 0xe2a85c, 1.3], sun: [0xfff1d6, 3.2, [-.62, .5, -.5], 13],
  exposure: 1, amb: { type: 'bandpass', f: 520, q: .5, g: .16 } };

// ---------------------------------------------------------------- ½: lifts, all the way down
export function half() {
  const g = new THREE.Group(), cars = [], K = .76; let parent = g;
  for (let k = 0; k < 6; k++) { const c = buildCar({ back: false, rail: k < 2 }); c.scale.setScalar(K); c.position.set(0, 0, -(.13 + (CAR.D + .05) * K)); parent.add(c); cars.push(c); parent = c; }
  put(parent, new THREE.PlaneGeometry(8, 6), lit(0x86cdff, 1.5), [0, 1.3, -1.6], { cast: false, receive: false });
  for (const [x, y, s] of [[-.5, 1.5, .34], [-.1, 1.62, .42], [.35, 1.5, .3], [.9, 1.0, .22]]) put(parent, ball(1, 16, 12), lit(0xffffff, 1.8), [x, y, -1.4], { s: [s, s * .7, .1], cast: false, receive: false });
  let st = 9, rung = 0;
  return { group: g,
    enter() { st = 0; rung = 0; },
    poke() { if (st > 5) { st = 0; rung = 0; } },
    update(e) {
      st += e.dt;
      cars.forEach((c, k) => { const u = (st - 1.1 - k * .62) / 1.1; c.userData.setOpen(ease(clamp(u, 0, 1))); if (u > 0 && rung <= k) { rung = k + 1; e.tone(660 * Math.pow(2, k / 6), 660 * Math.pow(2, k / 6), .45, 'sine', .07); } });
    } };
}
half.spec = { label: '½', line: 'Lifts, all the way down.', sky: [0x0c0e10, 0x0c0e10, 0x050607], fog: [0x0c0e10, .0], hemi: [0xffe9c8, 0x4a3f30, 1.9], sun: [0xffffff, 0, [0, 1, -.2], 9],
  accent: [0xffd9a0, 5, [0, 1.7, -1.3], 9], exposure: 1, amb: { type: 'lowpass', f: 160, q: .7, g: .12 } };

// ---------------------------------------------------------------- 4: nobody built this floor
export function unbuilt() {
  const g = new THREE.Group(), red = mat(0xb8432c, { roughness: .6 });
  bar(g, [0, -.17, -.14], [0, -.17, -22], .34, red);
  for (const z of [-4, -13, -22]) {
    for (const s of [-1, 1]) bar(g, [s * 2.3, -60, z], [s * 2.3, 30, z], .36, red);
    bar(g, [-2.3, -.17, z], [2.3, -.17, z], .3, red); bar(g, [-2.3, 3.05, z], [2.3, 3.05, z], .3, red);
  }
  for (const s of [-1, 1]) { bar(g, [s * 2.3, 3.05, -4], [s * 2.3, 3.05, -22], .3, red); bar(g, [s * 2.3, -.17, -4], [s * 2.3, -.17, -22], .3, red); }
  bar(g, [-2.3, -.17, -13], [2.3, 3.05, -13], .18, red); bar(g, [2.3, -.17, -22], [-2.3, 3.05, -22], .18, red);
  const puff = mat(0xffffff, { roughness: 1 }), clouds = [];
  const cloud = (x, y, z, s) => { const c = group(g, [x, y, z]); c.scale.setScalar(s); const n = 5 + (rand() * 3 | 0); for (let i = 0; i < n; i++) put(c, ball(rr(.8, 1.5), 20, 14), puff, [(i - n / 2) * 1.1 + rr(-.3, .3), rr(-.25, .45), rr(-.6, .6)], { s: [1, .72, 1], cast: false, receive: false }); clouds.push([c, rr(.12, .4)]); };
  for (let i = 0; i < 30; i++) cloud(rr(-70, 70), rr(-18, -5), rr(-12, -120), rr(1.8, 4.6));
  for (let i = 0; i < 10; i++) cloud(rr(-60, 60), rr(1, 13), rr(-50, -130), rr(2, 5));
  // a sofa on a crane
  const pend = group(g, [1.1, 15, -8.2]), pink = mat(0xf2789c, { roughness: .9 }), wire = mat(0x24282c, { roughness: .5 });
  rod(pend, [0, 30, 0], [0, -12.4, 0], .02, wire); for (const s of [-1, 1]) rod(pend, [0, -12.4, 0], [s * .92, -13.25, 0], .014, wire);
  put(pend, new THREE.TorusGeometry(.09, .025, 10, 20), M.steel, [0, -12.4, 0]);
  put(pend, box(1.9, .36, .85), pink, [0, -13.9, 0]); put(pend, box(1.9, .78, .24), pink, [0, -13.4, -.33]); for (const s of [-1, 1]) put(pend, box(.26, .6, .85), pink, [s * .95, -13.62, 0]);
  put(pend, ball(1, 18, 12), mat(0xffd34a, { roughness: .9 }), [-.5, -13.55, .05], { s: [.3, .26, .14], r: [0, 0, .3] });
  // things someone left on the beam
  put(g, new THREE.SphereGeometry(.14, 22, 12, 0, TAU, 0, Math.PI / 2), mat(0xffc928, { roughness: .4 }), [-.04, 0, -1.3]); put(g, cyl(.175, .175, .014, 24), mat(0xffc928, { roughness: .4 }), [-.04, .008, -1.27]);
  put(g, box(.27, .16, .17), mat(0x2f7fd6, { roughness: .5 }), [.02, .08, -4.9], { r: [0, .3, 0] }); put(g, cyl(.04, .04, .25, 14), M.steel, [-.09, .125, -5.2]);
  // the pigeon
  const bird = group(g, [.05, 0, -2.7]), grey = mat(0x8c98a9, { roughness: .8 });
  put(bird, ball(1, 18, 12), grey, [0, .13, 0], { s: [.1, .1, .17] }); put(bird, ball(1, 14, 10), mat(0x6d7b90, { roughness: .8 }), [0, .1, -.17], { s: [.06, .025, .1] });
  const head = group(bird, [0, .2, .1]); put(head, ball(.055, 14, 10), mat(0x5f8a7a, { roughness: .5 }), [0, .05, .02]); put(head, new THREE.ConeGeometry(.016, .06, 8), mat(0xf2a23a), [0, .045, .09], { r: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) put(head, ball(.012, 8, 6), mat(0x111111, { roughness: .2 }), [s * .045, .065, .045], { cast: false });
  const spots = [-2.7, -3.9, -2.0, -6.2]; let spot = 0, hop = 1, z0 = spots[0];
  return { group: g,
    poke(e) { z0 = bird.position.z; spot = (spot + 1) % spots.length; hop = 0; e.tone(560, 430, .22, 'sine', .08); },
    update(e) {
      for (const [c, v] of clouds) { c.position.x += e.dt * v; if (c.position.x > 75) c.position.x = -75; }
      pend.rotation.z = Math.sin(e.t * .5) * .035; pend.rotation.x = Math.sin(e.t * .37 + 1) * .02;
      if (hop < 1) { hop = Math.min(1, hop + e.dt / .55); bird.position.z = lerp(z0, spots[spot], ease(hop)); bird.position.y = Math.sin(hop * Math.PI) * .45; bird.rotation.y = spots[spot] < z0 ? Math.PI * ease(Math.min(1, hop * 2)) : Math.PI * (1 - ease(Math.min(1, hop * 2))); }
      else { bird.rotation.y = spot % 2 ? Math.PI * .85 : .25; head.rotation.x = Math.max(0, Math.sin(e.t * 3.1)) > .86 ? .9 : Math.sin(e.t * .7) * .1; head.rotation.y = Math.sin(e.t * .9) * .5; }
    } };
}
unbuilt.spec = { label: '4', line: 'Nobody built this floor.', sky: [0x2a7be0, 0x74b8f4, 0xdff0ff], fog: [0xbfe0ff, .0045], hemi: [0xcfe6ff, 0xf2f6ff, 1.4], sun: [0xfff4de, 3.1, [-.45, .8, -.5], 11],
  exposure: 1, amb: { type: 'bandpass', f: 900, q: .4, g: .22 } };
