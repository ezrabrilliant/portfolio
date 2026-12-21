import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { playSfx } from "@/world/engine/audio/sfx";
import type { IslandPlacement } from "@/world/engine/gen/layout";
import { runtime } from "@/world/state/runtime";
import { useWorld } from "@/world/state/store";
import { tilt } from "@/world/state/tilt";
import { glowMaterials } from "@/world/scene/daylight";
import { islandFrame } from "@/world/scene/islands/shared/local";
import { VIEW_F, VIEW_R } from "@/world/scene/islands/types";
import { CRACK, FX_TIME, SNOW, burstAmount, crackGap, look } from "./look";
import type { ShakeKind } from "./look";

/* ---------- shared bits ---------- */

/** A soft round dot, for flakes, stars and fireflies. */
function dotTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.35, "rgba(255,255,255,0.9)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The island the visitor is looking at: the tour's stop, or the one nearest Ezra in Play. */
function focusIsland(): IslandPlacement {
  const w = useWorld.getState();
  if (w.mode !== "play") return runtime.islandById(w.activeIsland);
  const p = runtime.player.pos;
  let best = runtime.layout.islands[0], d = Infinity;
  for (const i of runtime.layout.islands) {
    const e = Math.hypot(i.origin.x + 0.5 - p.x, i.origin.z + 0.5 - p.z);
    if (e < d) { d = e; best = i; }
  }
  return best;
}

/** The island's walkable surface centre. */
function surface(i: IslandPlacement, out: THREE.Vector3): THREE.Vector3 {
  const [x, y, z] = islandFrame(i);
  return out.set(x, y, z);
}

/* ---------- day and night ---------- */

const c = (hex: string) => new THREE.Color(hex);

/** The two ends of the side tilt. Today's light (daylight.ts) is the middle. */
const NIGHT = {
  skyTop: c("#050b22"), skyHorizon: c("#1b2a55"),
  sun: c("#7d95ff"), sunI: 0.55,
  hemiSky: c("#2c3a6e"), hemiGround: c("#0d1226"), hemiI: 0.5,
  cloud: c("#1d2750"), cloudI: 0.3,
  /** The room light's share at full night. */
  env: 0.25,
  /** Lanterns glow up to this many times brighter. */
  glow: 5,
} as const;
const MORNING = {
  skyTop: c("#6f9fdc"), skyHorizon: c("#ffb8a0"),
  sun: c("#ffc79a"), sunI: 3.3,
  hemiSky: c("#ffe0d6"), hemiGround: c("#a88f7a"), hemiI: 1.3,
  cloud: c("#ffc9c0"), cloudI: 0.32,
  env: 1,
  glow: 0,
} as const;

interface LookTargets {
  skyTop: THREE.Color | null;
  skyHorizon: THREE.Color | null;
  suns: THREE.DirectionalLight[];
  hemis: THREE.HemisphereLight[];
  clouds: THREE.MeshStandardMaterial | null;
  cloudBase: { color: THREE.Color; i: number } | null;
  /** The cloud sea, drawn first among the world (so stars and the moon can go on top of it), and its own order. */
  cloudMesh: THREE.Object3D | null;
  cloudOrder: number;
  envI: number;
}

/** Finds what the sky and the lights draw with. Sky.tsx and Lights.tsx rewrite these every frame; this runs after them. */
function findLook(scene: THREE.Scene): LookTargets {
  const t: LookTargets = { skyTop: null, skyHorizon: null, suns: [], hemis: [], clouds: null, cloudBase: null, cloudMesh: null, cloudOrder: 0, envI: scene.environmentIntensity };
  scene.traverse((o) => {
    if ((o as THREE.DirectionalLight).isDirectionalLight) t.suns.push(o as THREE.DirectionalLight);
    else if ((o as THREE.HemisphereLight).isHemisphereLight) t.hemis.push(o as THREE.HemisphereLight);
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (!m || Array.isArray(m)) return;
    const u = (m as THREE.ShaderMaterial).uniforms;
    if (u?.uSkyTop && u.uSkyHorizon && !t.skyTop) {
      t.skyTop = u.uSkyTop.value as THREE.Color;
      t.skyHorizon = u.uSkyHorizon.value as THREE.Color;
    }
    if ((o as THREE.InstancedMesh).isInstancedMesh && m.customProgramCacheKey() === "voxel-cloud-sea") {
      t.clouds = m as THREE.MeshStandardMaterial;
      t.cloudBase = { color: t.clouds.emissive.clone(), i: t.clouds.emissiveIntensity };
      t.cloudMesh = o;
      t.cloudOrder = o.renderOrder;
    }
  });
  return t;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Stars on a shell round the camera: dense in the band the tour looks at, sparse everywhere else. */
function makeStars(map: THREE.Texture, count: number, size: number, dense: boolean): THREE.Points {
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const heading = Math.atan2(VIEW_F.x, VIEW_F.z);
  for (let i = 0; i < count; i++) {
    const az = dense ? heading + rand(-1.2, 1.2) : rand(0, Math.PI * 2);
    const el = dense ? rand(-0.75, 0.8) : Math.asin(rand(-1, 1));
    const r = 190;
    pos[i * 3] = Math.sin(az) * Math.cos(el) * r;
    pos[i * 3 + 1] = Math.sin(el) * r;
    pos[i * 3 + 2] = Math.cos(az) * Math.cos(el) * r;
    const b = rand(0.55, 1), warm = Math.random() < 0.2;
    col[i * 3] = b;
    col[i * 3 + 1] = b * (warm ? 0.9 : 0.97);
    col[i * 3 + 2] = b * (warm ? 0.75 : 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const m = new THREE.PointsMaterial({ size, sizeAttenuation: false, map, vertexColors: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, opacity: 0, blending: THREE.AdditiveBlending });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.visible = false;
  p.renderOrder = SKY_ORDER;
  p.userData.noSeeThrough = true;
  return p;
}

/**
 * Stars and the moon are drawn after the sky and the cloud sea but before the islands (opaque, additive, no depth
 * test), so they show over the clouds and every island still covers them.
 */
const SKY_ORDER = -0.4;
const CLOUD_ORDER = -0.5;

/** A big full moon with a soft halo, kept in the upper part of the view. */
function makeMoon(map: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(5.5, 40),
    new THREE.MeshBasicMaterial({ color: "#fff6d8", depthTest: false, depthWrite: false, fog: false, toneMapped: false, opacity: 0, blending: THREE.AdditiveBlending }),
  );
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshBasicMaterial({ color: "#9fb4ff", map, depthTest: false, depthWrite: false, fog: false, toneMapped: false, opacity: 0, blending: THREE.AdditiveBlending }),
  );
  halo.renderOrder = SKY_ORDER;
  disc.renderOrder = SKY_ORDER + 0.01;
  g.add(halo, disc);
  g.visible = false;
  g.userData.noSeeThrough = true;
  return g;
}

/** Fireflies over the island at night. */
const FLIES = 70;
function makeFlies(map: THREE.Texture): { points: THREE.Points; seeds: Float32Array } {
  const pos = new Float32Array(FLIES * 3), seeds = new Float32Array(FLIES * 4);
  for (let i = 0; i < FLIES; i++) {
    seeds[i * 4] = Math.random() * Math.PI * 2; // angle
    seeds[i * 4 + 1] = Math.random(); // radius share
    seeds[i * 4 + 2] = rand(0.4, 4.5); // height
    seeds[i * 4 + 3] = rand(0.3, 1); // speed
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ size: 0.38, color: "#ffd75e", map, transparent: true, depthWrite: false, toneMapped: false, opacity: 0, blending: THREE.AdditiveBlending });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.visible = false;
  p.userData.noSeeThrough = true;
  return { points: p, seeds };
}

const moonDir = new THREE.Vector3();
/** The moon while DayNight is mounted, placed by `placeMoon` once the camera has its final pose. */
let moonNow: THREE.Group | null = null;

/** Keeps the moon up and a little right of the middle of the view. Tilt.tsx calls it after the diorama swing. */
export function placeMoon(camera: THREE.Camera): void {
  if (!moonNow?.visible) return;
  moonDir.set(0.09, Math.sin(0.25), -Math.cos(0.25)).normalize().applyQuaternion(camera.quaternion);
  moonNow.position.copy(camera.position).addScaledVector(moonDir, 150);
  moonNow.quaternion.copy(camera.quaternion);
}
const flyAt = new THREE.Vector3();

/**
 * Day and night on the side tilt: tilt right and the sky turns to night (stars, a moon, fireflies, lanterns glowing),
 * tilt left for a pink morning, hold level for today's light. It works on top of what Sky and Lights wrote this frame.
 */
function DayNight() {
  const scene = useThree((s) => s.scene);
  const parts = useMemo(() => {
    const map = dotTexture();
    return { map, faint: makeStars(map, 1400, 2.4, true), bright: makeStars(map, 160, 4.2, true), all: makeStars(map, 700, 2.2, false), moon: makeMoon(map), flies: makeFlies(map) };
  }, []);
  const targets = useRef<LookTargets | null>(null);

  useEffect(() => {
    const found = (targets.current = findLook(scene));
    moonNow = parts.moon;
    if (found.cloudMesh) found.cloudMesh.renderOrder = CLOUD_ORDER;
    return () => {
      if (moonNow === parts.moon) moonNow = null;
      const t = targets.current;
      if (t?.cloudMesh) t.cloudMesh.renderOrder = t.cloudOrder;
      if (t) scene.environmentIntensity = t.envI;
      if (t?.clouds && t.cloudBase) {
        t.clouds.emissive.copy(t.cloudBase.color);
        t.clouds.emissiveIntensity = t.cloudBase.i;
      }
      for (const p of [parts.faint, parts.bright, parts.all, parts.flies.points]) {
        p.geometry.dispose();
        (p.material as THREE.Material).dispose();
      }
      parts.moon.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      });
      parts.map.dispose();
    };
  }, [scene, parts]);

  useFrame(({ camera, clock }) => {
    const t = targets.current;
    if (!t) return;
    const dn = look.dn;
    const night = Math.max(0, dn);
    const P = dn >= 0 ? NIGHT : MORNING, k = Math.abs(dn);
    if (t.clouds && t.cloudBase) {
      t.clouds.emissive.copy(t.cloudBase.color).lerp(P.cloud, k);
      t.clouds.emissiveIntensity = t.cloudBase.i + (P.cloudI - t.cloudBase.i) * k;
    }
    const starsOn = night > 0.02;
    if (k < 1e-3) scene.environmentIntensity = t.envI;
    parts.faint.visible = parts.bright.visible = parts.all.visible = parts.moon.visible = parts.flies.points.visible = starsOn;
    if (k < 1e-3) return;
    if (t.skyTop && t.skyHorizon) {
      t.skyTop.lerp(P.skyTop, k);
      t.skyHorizon.lerp(P.skyHorizon, k);
      if (scene.background instanceof THREE.Color) scene.background.copy(t.skyHorizon);
      if (scene.fog) scene.fog.color.copy(t.skyHorizon);
    }
    for (const s of t.suns) {
      s.color.lerp(P.sun, k);
      s.intensity += (P.sunI - s.intensity) * k;
    }
    for (const h of t.hemis) {
      h.color.lerp(P.hemiSky, k);
      h.groundColor.lerp(P.hemiGround, k);
      h.intensity += (P.hemiI - h.intensity) * k;
    }
    if (night > 0) for (const m of glowMaterials) m.emissiveIntensity *= 1 + NIGHT.glow * night;
    scene.environmentIntensity = t.envI * (1 + (P.env - 1) * k);
    if (!starsOn) return;

    const a = night * night * (3 - 2 * night);
    for (const p of [parts.faint, parts.bright, parts.all]) {
      p.position.copy(camera.position);
      (p.material as THREE.PointsMaterial).opacity = a;
    }
    // the moon fades with the night; placeMoon puts it in the view
    const [halo, disc] = parts.moon.children as THREE.Mesh[];
    (disc.material as THREE.MeshBasicMaterial).opacity = a;
    (halo.material as THREE.MeshBasicMaterial).opacity = 0.7 * a;

    // fireflies wander over the island in view
    const isl = focusIsland();
    surface(isl, flyAt);
    const pos = parts.flies.points.geometry.attributes.position as THREE.BufferAttribute;
    const s = parts.flies.seeds, now = clock.elapsedTime, R = isl.radius + 2;
    for (let i = 0; i < FLIES; i++) {
      const ang = s[i * 4] + now * 0.25 * s[i * 4 + 3];
      const r = R * Math.sqrt(s[i * 4 + 1]) + Math.sin(now * 1.3 + i) * 0.6;
      pos.setXYZ(i, flyAt.x + Math.cos(ang) * r, flyAt.y + s[i * 4 + 2] + Math.sin(now * 2.1 + i * 1.7) * 0.5, flyAt.z + Math.sin(ang) * r);
    }
    pos.needsUpdate = true;
    const blink = 0.75 + 0.25 * Math.sin(now * 5);
    (parts.flies.points.material as THREE.PointsMaterial).opacity = a * blink;
  });

  return (
    <>
      <primitive object={parts.all} />
      <primitive object={parts.faint} />
      <primitive object={parts.bright} />
      <primitive object={parts.moon} />
      <primitive object={parts.flies.points} />
    </>
  );
}

/* ---------- shake: snow globe, crack, break apart ---------- */

/** Asked for by Tilt.tsx on a shake; the effect starts in this frame's last pass. */
export const shakeFx: { pending: ShakeKind | null } = { pending: null };

/**
 * The terrain's look for a crack or a break-apart: the island's own blocks (its instance matrices and colours, shared)
 * with each block moved on the GPU. A burst throws every block outward, spinning, by `uAmt`; a crack pushes the blocks
 * either side of a jagged line apart by `uGap` and lets the far edges sag.
 */
function fxMaterial(u: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uCenter; uniform vec3 uN; uniform float uAmt; uniform float uGap; uniform float uSeed;
        varying float vFxGlow;
        float fxHash( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) + uSeed ) * 43758.5453 ); }
        mat3 fxRot( vec3 a, float g ) {
          a = normalize( a ); float s = sin( g ), c = cos( g ), o = 1.0 - c;
          return mat3( o*a.x*a.x + c, o*a.x*a.y + a.z*s, o*a.z*a.x - a.y*s,
                       o*a.x*a.y - a.z*s, o*a.y*a.y + c, o*a.y*a.z + a.x*s,
                       o*a.z*a.x + a.y*s, o*a.y*a.z - a.x*s, o*a.z*a.z + c );
        }`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
        vec3 fxO = instanceMatrix[3].xyz;
        float fxH = fxHash( fxO ), fxH2 = fract( fxH * 7.13 ), fxH3 = fract( fxH * 3.71 );
        mat3 fxR = fxRot( vec3( fxH - 0.5, fxH2 - 0.5, fxH3 - 0.5 ) + 0.01, uAmt * ( 2.0 + fxH * 7.0 ) );
        objectNormal = fxR * objectNormal;
        vec3 fxD = fxO - uCenter;
        vec3 fxOut = normalize( vec3( fxD.x, 0.0, fxD.z ) + vec3( fxH - 0.5, 0.0, fxH2 - 0.5 ) * 2.5 + vec3( 0.0, 0.8 + fxH3 * 1.6, 0.0 ) );
        vec3 fxOffset = fxOut * uAmt * ( 6.0 + length( fxD.xz ) * 1.1 + fxH * 10.0 );
        vec3 fxL = vec3( -uN.z, 0.0, uN.x );
        float fxSide = dot( fxD, uN ) + 1.2 * sin( dot( fxD, fxL ) * 0.6 + uSeed );
        float fxS = fxSide >= 0.0 ? 1.0 : -1.0;
        fxOffset += uN * fxS * uGap;
        fxOffset.y -= 0.12 * uGap * abs( fxSide );
        vFxGlow = ( 1.0 - smoothstep( 0.2, 1.3, abs( fxSide ) ) ) * clamp( uGap, 0.0, 1.0 );`,
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = fxR * transformed;")
      .replace(
        "#include <project_vertex>",
        `vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition.xyz += fxOffset;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vFxGlow;")
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3( 1.0, 0.28, 0.02 ) * vFxGlow * 1.5;",
      );
  };
  m.customProgramCacheKey = () => "tilt-island-fx";
  return m;
}

/** The island's terrain mesh: the block mesh whose middle is nearest the island. */
function findTerrain(scene: THREE.Scene, i: IslandPlacement, at: THREE.Vector3): THREE.InstancedMesh | null {
  let best: THREE.InstancedMesh | null = null, d = (i.radius + 6) ** 2;
  scene.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isInstancedMesh || !m.userData.seeSolid || !m.boundingSphere) return;
    const e = m.boundingSphere.center.distanceToSquared(at);
    if (e < d) { d = e; best = m; }
  });
  return best;
}

/** The island's props (signs, flag, title, its creature): each child of the groups placed at the island's frame. */
function findProps(scene: THREE.Scene, i: IslandPlacement): THREE.Object3D[] {
  const [x, y, z] = islandFrame(i);
  const out: THREE.Object3D[] = [];
  for (const root of scene.children) {
    if (root.position.x !== x || root.position.y !== y || root.position.z !== z) continue;
    for (const ch of root.children) out.push(ch);
  }
  return out;
}

interface Piece {
  o: THREE.Object3D;
  /** Where it flies (unit) and how far at full burst, how it spins, and which side of a crack it is on. */
  dir: THREE.Vector3;
  dist: number;
  spinX: number;
  spinZ: number;
  side: number;
  /** What this effect put on it this frame, taken off first thing next frame. */
  moved: THREE.Vector3;
  rx: number;
  rz: number;
}

interface Run {
  kind: ShakeKind;
  t: number;
  island: IslandPlacement;
  at: THREE.Vector3;
  terrain: THREE.InstancedMesh | null;
  fx: THREE.InstancedMesh | null;
  pieces: Piece[];
  /** Snow only: each flake's angle, radius, height, upward speed, spin and flutter phase. */
  flakes?: Float32Array;
}

const N = new THREE.Vector3();
const L = new THREE.Vector3();
const spot = { x: 0, y: 0, z: 0 };
const wp = new THREE.Vector3();

function ShakeEffects() {
  const scene = useThree((s) => s.scene);
  const uniforms = useMemo(
    () => ({ uCenter: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3(1, 0, 0) }, uAmt: { value: 0 }, uGap: { value: 0 }, uSeed: { value: 0 } }),
    [],
  );
  const material = useMemo(() => fxMaterial(uniforms), [uniforms]);
  const snow = useMemo(() => {
    const map = dotTexture();
    const pos = new Float32Array(SNOW.count * 3), col = new Float32Array(SNOW.count * 3);
    const tints = ["#ff7eb0", "#ff9cc4", "#ffc2d9", "#ff6f9f", "#ffd24a", "#ffe38a", "#ffffff"].map((h) => new THREE.Color(h));
    for (let i = 0; i < SNOW.count; i++) {
      const t = tints[Math.floor(Math.random() * tints.length)];
      col[i * 3] = t.r;
      col[i * 3 + 1] = t.g;
      col[i * 3 + 2] = t.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({ size: 0.85, map, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.visible = false;
    p.userData.noSeeThrough = true;
    return { map, points: p };
  }, []);
  /** The glowing crack: a ribbon of lava down the line the island splits along. */
  const lava = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.userData.noSeeThrough = true;
    return mesh;
  }, []);
  const run = useRef<Run | null>(null);

  const end = () => {
    const r = run.current;
    if (!r) return;
    for (const p of r.pieces) {
      p.o.position.sub(p.moved);
      p.o.rotation.x -= p.rx;
      p.o.rotation.z -= p.rz;
    }
    if (r.fx) scene.remove(r.fx);
    if (r.terrain) r.terrain.visible = true;
    snow.points.visible = false;
    lava.visible = false;
    look.jolt = 0;
    run.current = null;
  };

  useEffect(
    () => () => {
      end();
      material.dispose();
      snow.points.geometry.dispose();
      (snow.points.material as THREE.Material).dispose();
      snow.map.dispose();
      lava.geometry.dispose();
      (lava.material as THREE.Material).dispose();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [material, snow, lava],
  );

  // first thing each frame: take this effect's moves off the props, so their own code works from where they belong
  useFrame(() => {
    const r = run.current;
    if (!r) return;
    for (const p of r.pieces) {
      p.o.position.sub(p.moved);
      p.o.rotation.x -= p.rx;
      p.o.rotation.z -= p.rz;
      p.moved.set(0, 0, 0);
      p.rx = p.rz = 0;
    }
  }, -1);

  const start = (kind: ShakeKind, camera: THREE.Camera) => {
    end();
    const island = focusIsland();
    const at = surface(island, new THREE.Vector3());
    const r: Run = { kind, t: 0, island, at, terrain: null, fx: null, pieces: [] };
    if (kind === "snow") {
      const low = useWorld.getState().quality === "low";
      const n = low ? SNOW.countLow : SNOW.count;
      const f = new Float32Array(SNOW.count * 6);
      for (let i = 0; i < n; i++) {
        f[i * 6] = Math.random() * Math.PI * 2;
        f[i * 6 + 1] = rand(1, island.radius + 6);
        f[i * 6 + 2] = rand(-0.5, 2.5);
        f[i * 6 + 3] = rand(3, 9);
        f[i * 6 + 4] = rand(2.2, 4.5);
        f[i * 6 + 5] = Math.random() * Math.PI * 2;
      }
      r.flakes = f;
      snow.points.geometry.setDrawRange(0, n);
      snow.points.visible = true;
    } else {
      r.terrain = findTerrain(scene, island, at);
      if (r.terrain) {
        const src = r.terrain;
        const fx = new THREE.InstancedMesh(src.geometry, material, src.count);
        fx.instanceMatrix = src.instanceMatrix;
        fx.instanceColor = src.instanceColor;
        fx.frustumCulled = false;
        fx.receiveShadow = true;
        fx.userData.noSeeThrough = true;
        scene.add(fx);
        src.visible = false;
        r.fx = fx;
      }
      // a crack runs away from the camera, so its two halves part left and right on screen
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      N.set(right.x, 0, right.z);
      if (N.lengthSq() < 1e-6) N.set(VIEW_R.x, 0, VIEW_R.z);
      N.normalize();
      uniforms.uN.value.copy(N);
      uniforms.uCenter.value.copy(at);
      uniforms.uSeed.value = Math.random() * 10;
      uniforms.uAmt.value = 0;
      uniforms.uGap.value = 0;
      for (const o of findProps(scene, island)) {
        o.getWorldPosition(wp);
        const d = wp.clone().sub(at);
        d.y = 0;
        const dir = d.lengthSq() > 0.01 ? d.normalize() : new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize();
        dir.y = rand(0.9, 1.8);
        dir.normalize();
        L.set(-N.z, 0, N.x);
        const rel = wp.clone().sub(at);
        const side = rel.dot(N) + 1.2 * Math.sin(rel.dot(L) * 0.6 + uniforms.uSeed.value);
        r.pieces.push({ o, dir, dist: rand(8, 16), spinX: rand(-2.5, 2.5), spinZ: rand(-2.5, 2.5), side: side >= 0 ? 1 : -1, moved: new THREE.Vector3(), rx: 0, rz: 0 });
      }
      if (kind === "crack") buildLava(island, at, uniforms.uSeed.value);
      playSfx(kind === "burst" ? "burst" : "thud", { volume: 1 });
    }
    run.current = r;
  };

  /**
   * The lava: a molten trough along the crack's jagged line, as wide as the gap (`shapeLava` each frame): deep red at
   * the edges, white-hot in the middle, below the grass.
   */
  const LAVA_STEPS = 48;
  const lavaLine = useMemo(() => new Float32Array((LAVA_STEPS + 1) * 2), []);
  const buildLava = (island: IslandPlacement, at: THREE.Vector3, seed: number) => {
    L.set(-N.z, 0, N.x);
    const R = island.radius - 0.5;
    const col: number[] = [], idx: number[] = [];
    const hot = new THREE.Color("#fff3b0"), deep = new THREE.Color("#d8300c");
    for (let i = 0; i <= LAVA_STEPS; i++) {
      const s = -R + (2 * R * i) / LAVA_STEPS;
      const jag = -1.2 * Math.sin(s * 0.6 + seed);
      lavaLine[i * 2] = at.x + L.x * s + N.x * jag;
      lavaLine[i * 2 + 1] = at.z + L.z * s + N.z * jag;
      col.push(deep.r, deep.g, deep.b, hot.r, hot.g, hot.b, deep.r, deep.g, deep.b);
      if (i > 0) {
        const a = (i - 1) * 3, b = i * 3;
        idx.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
      }
    }
    const g = lava.geometry;
    g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((LAVA_STEPS + 1) * 9), 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
  };
  const shapeLava = (at: THREE.Vector3, gap: number) => {
    const pos = lava.geometry.attributes.position as THREE.BufferAttribute;
    const rim = at.y - 0.3, floor = at.y - 1.3;
    for (let i = 0; i <= LAVA_STEPS; i++) {
      const x = lavaLine[i * 2], z = lavaLine[i * 2 + 1];
      pos.setXYZ(i * 3, x - N.x * gap, rim, z - N.z * gap);
      pos.setXYZ(i * 3 + 1, x, floor, z);
      pos.setXYZ(i * 3 + 2, x + N.x * gap, rim, z + N.z * gap);
    }
    pos.needsUpdate = true;
  };

  // last each frame (after every prop's own animation): play the running effect
  useFrame(({ camera }, dt) => {
    if (shakeFx.pending) {
      start(shakeFx.pending, camera);
      shakeFx.pending = null;
    }
    const r = run.current;
    if (!r) return;
    r.t += Math.min(dt, 0.1);
    if (r.t >= FX_TIME[r.kind]) { end(); return; }

    if (r.kind === "snow" && r.flakes) {
      const f = r.flakes, n = snow.points.geometry.drawRange.count;
      const pos = snow.points.geometry.attributes.position as THREE.BufferAttribute;
      const swirl = Math.exp(-r.t / 1.4);
      const h = Math.min(dt, 0.1);
      for (let i = 0; i < n; i++) {
        const o = i * 6;
        f[o] += (f[o + 4] * swirl + 0.18) * h;
        f[o + 3] = Math.max(f[o + 3] - 9 * h, -1.0 - 0.4 * Math.sin(f[o + 5]));
        f[o + 2] += f[o + 3] * h;
        const rr = f[o + 1] + 0.6 * Math.sin(r.t * 1.7 + f[o + 5]);
        pos.setXYZ(i, r.at.x + Math.cos(f[o]) * rr, r.at.y + 0.5 + f[o + 2], r.at.z + Math.sin(f[o]) * rr);
      }
      pos.needsUpdate = true;
      const fade = r.t < SNOW.fadeFrom ? 1 : 1 - (r.t - SNOW.fadeFrom) / (SNOW.life - SNOW.fadeFrom);
      (snow.points.material as THREE.PointsMaterial).opacity = Math.max(0, fade);
      return;
    }

    const amt = r.kind === "burst" ? burstAmount(r.t) : 0;
    const gap = r.kind === "crack" ? crackGap(r.t) : 0;
    uniforms.uAmt.value = amt;
    uniforms.uGap.value = gap;
    for (const p of r.pieces) {
      if (r.kind === "burst") {
        p.moved.copy(p.dir).multiplyScalar(p.dist * amt);
        p.rx = p.spinX * amt;
        p.rz = p.spinZ * amt;
      } else {
        p.moved.set(N.x * p.side * gap, 0, N.z * p.side * gap);
      }
      p.o.position.add(p.moved);
      p.o.rotation.x += p.rx;
      p.o.rotation.z += p.rz;
    }

    if (r.kind === "crack") {
      lava.visible = gap > 0.05;
      if (lava.visible) shapeLava(r.at, gap);
      look.jolt = r.t < 0.9 ? CRACK.jolt * (1 - r.t / 0.9) : r.t > CRACK.hold && r.t < CRACK.hold + 0.25 ? 0.15 : 0;
      // dust out of the crack as it opens
      if (r.t - Math.min(dt, 0.1) < 0.05 && r.t >= 0.05) {
        L.set(-N.z, 0, N.x);
        for (let s = -r.island.radius; s <= r.island.radius; s += 2.5) {
          spot.x = r.at.x + L.x * s;
          spot.y = r.at.y + 0.3;
          spot.z = r.at.z + L.z * s;
          runtime.particles.burst(spot, "debris", { count: 10 });
          runtime.particles.burst(spot, "cloud", { count: 3 });
        }
      }
    } else {
      look.jolt = r.t < 0.35 ? 0.3 * (1 - r.t / 0.35) : 0;
      if (r.t - Math.min(dt, 0.1) < 0.02 && r.t >= 0.02) {
        spot.x = r.at.x;
        spot.y = r.at.y;
        spot.z = r.at.z;
        runtime.particles.burst(spot, "cloud", { count: 40 });
        runtime.particles.burst(spot, "debris", { count: 30 });
        for (const { ball } of tilt.balls) {
          if (ball.held || !ball.onGround) continue;
          ball.vel.y = 9;
          ball.onGround = false;
        }
      }
    }
  });

  return (
    <>
      <primitive object={snow.points} />
      <primitive object={lava} />
    </>
  );
}

/** Everything the redone #21 draws: day and night on the side tilt, and the three shake effects. */
export default function TiltEffects() {
  return (
    <>
      <DayNight />
      <ShakeEffects />
    </>
  );
}
