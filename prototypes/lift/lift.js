// Lift: you stand in a lift and never move. The buttons open the doors onto floors that should not be there.
// No build step. The camera is fixed: it only leans a few centimetres with the pointer.
import { THREE, clamp, lerp, ease, put, lit, carMaterials, buildCar, CAR } from './kit.js';
import { sea, desert, half, unbuilt } from './floors-a.js';
import { night, moon, breakfast, cat } from './floors-b.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FLOORS = [sea, desert, half, unbuilt, night, moon, breakfast, cat];   // bottom to top
const $ = id => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
const Q = new URLSearchParams(location.search);

// ---------------------------------------------------------------- renderer
const canvas = $('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { document.body.classList.add('failed'); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .08, 520);
scene.fog = new THREE.FogExp2(0x000000, 0);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Q.has('msaa') ? +Q.get('msaa') : small ? 0 : 2 }));
composer.addPass(new RenderPass(scene, camera));
if (!Q.has('nobloom')) composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), .3, .5, 1.3));
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- sky and lights, shared by every floor
const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform vec3 top, mid, bot; varying vec3 vD; void main(){ float y = normalize(vD).y; vec3 c = y > 0. ? mix(mid, top, smoothstep(0., .45, y)) : mix(mid, bot, smoothstep(0., -.3, y)); gl_FragColor = vec4(c, 1.); }' }));
sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, .6), sun = new THREE.DirectionalLight(0xffffff, 0), lamp = new THREE.PointLight(0xffe6c2, 6, 8, 2), accent = new THREE.PointLight(0xffffff, 0, 8, 2);
sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03;
lamp.position.set(0, CAR.H - .3, 2.3);
scene.add(hemi, sun, sun.target, lamp, accent);
const wantHemi = { sky: new THREE.Color(0xfff0dc), gnd: new THREE.Color(0x3a332a), i: .5, exp: 1 }; let accentI = 0;
const V = new THREE.Vector3();
function light(f) {
  const s = f.spec; skyU.top.value.set(s.sky[0]); skyU.mid.value.set(s.sky[1]); skyU.bot.value.set(s.sky[2]);
  scene.fog.color.set(s.fog[0]); scene.fog.density = s.fog[1];
  sun.color.set(s.sun[0]); sun.intensity = s.sun[1]; sun.target.position.set(0, 0, -2); sun.position.copy(sun.target.position).addScaledVector(V.set(...s.sun[2]).normalize(), 70);
  const c = sun.shadow.camera, r = s.sun[3] || 9; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 1; c.far = 160; c.updateProjectionMatrix();
  if (s.accent) { accent.color.set(s.accent[0]); accentI = s.accent[1]; accent.position.set(...s.accent[2]); accent.distance = s.accent[3]; } else accentI = 0;
  wantHemi.sky.set(s.hemi[0]); wantHemi.gnd.set(s.hemi[1]); wantHemi.i = s.hemi[2]; wantHemi.exp = s.exposure || 1;
}

// ---------------------------------------------------------------- the car you stand in
carMaterials(new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture);
const car = buildCar(); scene.add(car);
const sign = document.createElement('canvas'); sign.width = 320; sign.height = 96;
const signTex = new THREE.CanvasTexture(sign); signTex.colorSpace = THREE.SRGBColorSpace;
put(car, new THREE.BoxGeometry(.62, .2, .02), new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: .4 }), [0, CAR.DH + .2, .065]);
put(car, new THREE.PlaneGeometry(.56, .168), lit(0xffffff, 1.7, { map: signTex }), [0, CAR.DH + .2, .077], { cast: false, receive: false });
let signText = '';
function showSign(text) {
  if (text === signText) return; signText = text; const c = sign.getContext('2d');
  c.fillStyle = '#0d0703'; c.fillRect(0, 0, 320, 96); c.fillStyle = '#ffb03a'; c.shadowColor = '#ff8a1a'; c.shadowBlur = 14;
  c.font = '800 68px "Big Shoulders Display", "Arial Narrow", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 160, 52); signTex.needsUpdate = true;
}

// ---------------------------------------------------------------- sound: off until asked for
let AC, master, ambF, ambG, droneO, droneF, droneG, droneOut, lfo, humG, ambLevel = 0, droneLevel = 0, soundWanted = false;
function soundOn() {
  if (!AC) {
    AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 0; master.connect(AC.destination);
    const buf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * .96 + (Math.random() * 2 - 1) * .2; d[i] = b; }
    const n = AC.createBufferSource(); n.buffer = buf; n.loop = true; ambF = AC.createBiquadFilter(); ambG = AC.createGain(); ambG.gain.value = 0; n.connect(ambF).connect(ambG).connect(master); n.start();
    droneO = AC.createOscillator(); droneF = AC.createBiquadFilter(); droneF.type = 'lowpass'; droneG = AC.createGain(); droneG.gain.value = .5; droneOut = AC.createGain(); droneOut.gain.value = 0;
    lfo = AC.createOscillator(); const lg = AC.createGain(); lg.gain.value = .5; lfo.connect(lg).connect(droneG.gain); droneO.connect(droneF).connect(droneG).connect(droneOut).connect(master); droneO.start(); lfo.start();
    const h = AC.createOscillator(), h2 = AC.createOscillator(); h.frequency.value = 55; h2.frequency.value = 82.5; humG = AC.createGain(); humG.gain.value = 0; h.connect(humG); h2.connect(humG); humG.connect(master); h.start(); h2.start();
    if (cur >= 0) tune(FLOORS[cur].spec);
  }
  AC.resume(); master.gain.setTargetAtTime(.9, AC.currentTime, .2);
}
function tune(s) {
  if (!AC) return; const a = s.amb || { type: 'lowpass', f: 300, q: .7, g: 0 }; ambF.type = a.type; ambF.frequency.value = a.f; ambF.Q.value = a.q; ambLevel = a.g;
  const d = s.drone; droneLevel = d ? d.g : 0; if (d) { droneO.type = d.type; droneO.frequency.value = d.f; droneF.frequency.value = d.lp; lfo.frequency.value = d.am; }
}
function tone(f0, f1, dur, type = 'sine', gain = .08, at = 0) {
  if (!AC || AC.state !== 'running' || !soundWanted) return; const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + Math.min(.03, dur * .2)); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + .05);
}
const ding = () => { tone(1318, 1318, .9, 'sine', .09); tone(1046, 1046, 1.3, 'sine', .08, .28); };
function slide() {
  if (!AC || AC.state !== 'running' || !soundWanted) return; const t = AC.currentTime, n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(), buf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; n.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1300, t + .9);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.05, t + .12); g.gain.linearRampToValueAtTime(.0001, t + .95); n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + 1);
}

// ---------------------------------------------------------------- the lift itself
const built = [], seen = new Set();
let cur = -1, want = 0, from = 0, phase = 'moving', timer = .7, moveLen = .7, door = 0, t = 0, tw = 0, paused = false, px = 0, py = 0, sx = 0, sy = 0;
const env = { t: 0, dt: 0, px: 0, py: 0, door: 0, tone, reduce };
const travel = (a, b) => clamp(.8 + .38 * Math.abs(a - b), 1.2, 3.2);
function arrive(i) {
  if (cur >= 0) built[cur].group.visible = false;
  if (!built[i]) { built[i] = FLOORS[i](); scene.add(built[i].group); }
  cur = i; rest = 50; built[i].group.visible = true; light(FLOORS[i]); tune(FLOORS[i].spec); ding();
}
function press(i) {
  if (i === want) { if (phase === 'open') poke(); return; }
  want = i; marks(); document.body.classList.add('knows');
}
function poke() { if (phase === 'open' && cur >= 0 && built[cur].poke) built[cur].poke(env); }
function caption(on) {
  const s = FLOORS[cur].spec; document.body.classList.toggle('named', on); if (!on) return;
  $('floor').textContent = s.label; $('line').textContent = s.line; seen.add(cur); marks();
  $('count').textContent = seen.size === FLOORS.length ? 'Every floor seen.' : `${seen.size} of ${FLOORS.length} floors seen`;
}
function step(dt) {
  if (phase === 'closing') { door = Math.max(0, door - dt / .95); if (door === 0) { if (want === cur) { phase = 'opening'; slide(); caption(true); } else { phase = 'moving'; from = cur; timer = moveLen = travel(cur, want); } } }
  else if (phase === 'moving') { timer -= dt; if (timer <= 0) { arrive(want); phase = 'settle'; timer = .55; } }
  else if (phase === 'settle') { timer -= dt; if (timer <= 0) { if (want !== cur) { phase = 'moving'; from = cur; timer = moveLen = travel(cur, want); } else { phase = 'opening'; slide(); caption(true); built[cur].enter?.(env); } } }
  else if (phase === 'opening') { door = Math.min(1, door + dt / 1.3); if (want !== cur) { phase = 'closing'; caption(false); slide(); } else if (door === 1) phase = 'open'; }
  else if (phase === 'open' && want !== cur) { phase = 'closing'; caption(false); slide(); }
  if (phase === 'moving') { const k = 1 - timer / moveLen, i = clamp(Math.round(lerp(from, want, k)), 0, FLOORS.length - 1); showSign(from === want ? FLOORS[want].spec.label : `${FLOORS[i].spec.label} ${want > from ? '▲' : '▼'}`); }
  else if (cur >= 0) showSign(FLOORS[cur].spec.label);
}

// ---------------------------------------------------------------- page
function marks() { document.querySelectorAll('.plate button').forEach(b => { const i = +b.dataset.f; b.classList.toggle('on', i === want); b.classList.toggle('seen', seen.has(i)); b.setAttribute('aria-pressed', i === want ? 'true' : 'false'); }); }
function wire() {
  const plate = $('plate');
  if (matchMedia('(pointer: coarse)').matches) $('hint').textContent = 'Press a floor. Tap the view to poke it.';
  for (let i = FLOORS.length - 1; i >= 0; i--) { const b = document.createElement('button'); b.type = 'button'; b.dataset.f = i; b.textContent = FLOORS[i].spec.label; b.setAttribute('aria-label', `Floor ${FLOORS[i].spec.label}`); b.addEventListener('click', () => press(i)); plate.append(b); }
  addEventListener('pointermove', e => { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; });
  canvas.addEventListener('pointerdown', () => { poke(); if (phase === 'open') document.body.classList.add('knows'); });
  addEventListener('keydown', e => { if (e.target instanceof HTMLButtonElement) return; const n = '12345678'.indexOf(e.key); if (n >= 0) press(n); else if (e.code === 'Space') { poke(); e.preventDefault(); } });
  $('b-sound').addEventListener('click', () => { soundWanted = !soundWanted; try { if (soundWanted) soundOn(); else if (AC) master.gain.setTargetAtTime(0, AC.currentTime, .1); } catch { soundWanted = false; } $('b-sound').textContent = soundWanted ? 'Turn sound off' : 'Turn sound on'; });
  $('b-pause').addEventListener('click', () => { paused = !paused; $('b-pause').textContent = paused ? 'Resume' : 'Pause'; });
  addEventListener('resize', resize); resize(); marks();
  document.fonts?.ready.then(() => { const s = signText; signText = ''; showSign(s); });
}
const EYE = new THREE.Vector3(), LOOK = new THREE.Vector3();
function resize() {
  const w = innerWidth, h = innerHeight, a = w / h; renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); camera.aspect = a;
  if (a >= 1.15) { EYE.set(0, 1.55, 2.3); LOOK.set(0, 1.3, 0); camera.fov = 66; }
  else { EYE.set(0, 1.55, 3.1); LOOK.set(0, .6, 0); camera.fov = clamp(2 * Math.atan(Math.tan(Math.atan(1.3 / 3.1)) / a) * 180 / Math.PI, 50, 96); }   // a tall screen: stand back so the whole doorway fits
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- run
let last = performance.now(), frames = 0, acc = 0, accN = 0, rest = 50;   // rest: frames after a floor is built, when a slow frame says nothing about the machine
const PR_MAX = renderer.getPixelRatio();
function pace(raw) {             // every half second: too slow, render fewer pixels; comfortably fast, give some back
  acc += raw; if (++accN < 30) return; const avg = acc / accN, pr = renderer.getPixelRatio(); acc = accN = 0; let next = pr;
  if (avg > 1 / 48) next = Math.max(.6, pr * .86); else if (avg < 1 / 57 && pr < PR_MAX) next = Math.min(PR_MAX, pr * 1.06);
  if (Math.abs(next - pr) > .01) { renderer.setPixelRatio(next); resize(); }
}
function frame(ms) {
  requestAnimationFrame(frame);
  const raw = (ms - last) / 1000, dt = Math.min(raw, .05); last = ms; if (rest > 0) { rest--; acc = accN = 0; } else if (!paused && raw < .5 && !Q.has('fixed')) pace(raw);
  if (paused && frames > 2) return;
  frames++; t += dt; step(dt);
  car.userData.setOpen(ease(door));
  const k = 1 - Math.exp(-dt * 6); hemi.color.lerp(wantHemi.sky, k); hemi.groundColor.lerp(wantHemi.gnd, k); hemi.intensity = lerp(hemi.intensity, wantHemi.i, k);
  renderer.toneMappingExposure = lerp(renderer.toneMappingExposure, wantHemi.exp, k); accent.intensity = accentI * ease(door);
  lamp.intensity = phase === 'moving' && !reduce ? 6 + Math.sin(t * 31) * .25 : 6;
  const calm = reduce ? .4 : 1; tw += dt * calm; env.t = tw; env.dt = dt * calm; env.px = px; env.py = py; env.door = door; if (cur >= 0) built[cur].update(env);
  // the only camera movement there is: a few centimetres of lean
  const kk = 1 - Math.exp(-dt * 3); sx = lerp(sx, reduce ? 0 : px, kk); sy = lerp(sy, reduce ? 0 : py, kk);
  camera.position.set(EYE.x + sx * .09, EYE.y - sy * .04, EYE.z); camera.lookAt(LOOK.x + sx * .02, LOOK.y, LOOK.z); sky.position.copy(camera.position);
  if (AC) { const now = AC.currentTime, o = .1 + .9 * ease(door); ambG.gain.setTargetAtTime(ambLevel * o, now, .15); droneOut.gain.setTargetAtTime(droneLevel * o, now, .15); humG.gain.setTargetAtTime(phase === 'moving' ? .035 : 0, now, .12); }
  composer.render();
}
function start(saved = {}) {
  if (Array.isArray(saved.seen)) saved.seen.forEach(i => FLOORS[i] && seen.add(i));
  if (Number.isInteger(saved.at) && FLOORS[saved.at]) want = saved.at;
  if (Q.has('floor')) want = clamp(+Q.get('floor') | 0, 0, FLOORS.length - 1);
  from = want; wire(); showSign(FLOORS[want].spec.label);
  window.claude?.hot?.snapshot?.(() => ({ seen: [...seen], at: want }));
  // for looking at the lift from a script
  window.__lift = { press, poke, state: () => ({ cur, want, phase, door: +door.toFixed(2), seen: seen.size, pr: +renderer.getPixelRatio().toFixed(2) }),
    jump(i) { want = i; arrive(i); door = 1; phase = 'open'; caption(true); built[i].enter?.(env); hemi.intensity = wantHemi.i; hemi.color.copy(wantHemi.sky); hemi.groundColor.copy(wantHemi.gnd); renderer.toneMappingExposure = wantHemi.exp; }, calls: () => renderer.info.render.calls };
  requestAnimationFrame(ms => { last = ms; frame(ms); });
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
