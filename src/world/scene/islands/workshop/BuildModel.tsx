import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { playSfx } from "@/world/engine/audio/sfx";
import { hexToRgb } from "@/world/engine/color";
import { hashString, mulberry32 } from "@/world/engine/gen/rng";
import { JITTER } from "@/world/engine/voxel/mesher";
import { blockGeometry } from "@/world/scene/blockGeometry";
import { runtime } from "@/world/state/runtime";
import { useWorld, type Quality } from "@/world/state/store";
import { WORKSHOP_MODEL_ORIGIN } from "../layouts";
import { BLOCK, LEAVE_S, planAssembly, sampleAssembly, type Assembly } from "./assembly";
import { createBuildMoments } from "./moments";
import { modelState, show, subscribeModel, tickModel, type ModelState } from "./model";
import { COLOURS, exposed, type Cell } from "./recipe";
import { SHELF } from "./shelf";

/**
 * Instances in the one mesh: a whole 16 cube's worth. A model's blocks with a face showing stay well under it (a solid
 * cube shows 1,352), which leaves room for the ghosts after them.
 */
const CAPACITY = 4096;
const GHOSTS = 6;
/**
 * The blocks circling while the AI thinks, the only sign of it in the world: their colours, how far from the plinth's
 * middle and how high over its top they ride (and how far they bob), their size, how solid they look (they are ghosts),
 * and how fast they turn (radians a second). They ride outside any shelf model (the octopus reaches 3.04 from the middle,
 * low down) and over the plinth's edge, so a model standing while Improve it works never swallows them.
 */
const GHOST = {
  // strong colours, none of them the grass, the stone or the sky they pass over
  colours: [COLOURS.red, COLOURS.yellow, COLOURS.teal, COLOURS.blue, COLOURS.orange, COLOURS.purple],
  radius: 3.4,
  y: 2.4,
  bob: 0.25,
  size: BLOCK * 2,
  // at 0.55 the dither left them grey wire cubes against the sky, their colours lost; at 0.75 still faint from the tour
  solid: 0.9,
  turn: 0.9,
} as const;
/** How high a leaving model has lifted by the time it has faded out. */
const LIFT = 1.2;
/** Everything the mesh may draw, from the model origin: the model and every flight's start (≤ ~10 out, ≤ ~12 up). */
const BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 5, 0), 13);

/** How solid each block is (0..1), one per instance: drawn as an ordered dither, as the see-through props are, so it needs no sorting. */
const FADE = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1).setUsage(THREE.DynamicDrawUsage);

const geometries: Partial<Record<Quality, THREE.BufferGeometry>> = {};
/** The terrain's block (its very buffers, not a copy) with the fade beside them; kept for the page's life, as the terrain's. */
function modelGeometry(q: Quality): THREE.BufferGeometry {
  const hit = geometries[q];
  if (hit) return hit;
  const base = blockGeometry(q);
  const g = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute);
  g.setIndex(base.index);
  g.setAttribute("aFade", FADE);
  return (geometries[q] = g);
}

const MATERIAL = (() => {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = "attribute float aFade;\nvarying float vFade;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vFade = aFade;");
    shader.fragmentShader =
      "varying float vFade;\n" +
      shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
  {
    // the see-through capsule's 4 x 4 ordered dither: at 0.5 every other pixel of the block is kept
    vec2 q = mod(floor(gl_FragCoord.xy), 4.0);
    float k = q.x + q.y * 4.0;
    if (vFade < (mod(k * 7.0 + floor(k / 4.0) * 3.0, 16.0) + 0.5) / 16.0) discard;
  }`,
      );
  };
  m.customProgramCacheKey = () => "workshop-model";
  return m;
})();

const m4 = new THREE.Matrix4();
const size = new THREE.Vector3();
const colour = new THREE.Color();
const block = { x: 0, y: 0, z: 0, s: 0, o: 0 };
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** What the mesh holds: the state it last took in, its blocks (instance order) and the cells they came from, their plan. */
interface Drawn {
  state: ModelState | null;
  from: Cell[] | null;
  cells: Cell[];
  plan: Assembly | null;
}

/** Instance i at (x, y, z) from the model origin, `edge` wide, turned `turn` about y; an unseen one is not drawn at all. */
function put(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, edge: number, solid: number, turn = 0): void {
  const e = solid > 0 ? edge : 0;
  mesh.setMatrixAt(i, m4.makeRotationY(turn).scale(size.set(e, e, e)).setPosition(x, y, z));
  FADE.setX(i, solid);
}

/** Uploads only instances first..first + count - 1 of an attribute (the whole 4,096 would be ~260 KB a frame). */
function mark(attribute: THREE.BufferAttribute, first: number, count: number): void {
  if (count <= 0) return;
  attribute.addUpdateRange(first * attribute.itemSize, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

/** Colours from `first` on, each with the terrain's ±4% jitter. */
function paint(mesh: THREE.InstancedMesh, first: number, hexes: readonly string[], seed: number): void {
  const r = mulberry32(seed);
  hexes.forEach((hex, n) => {
    const [cr, cg, cb] = hexToRgb(hex);
    const k = 1 + (r() - 0.5) * JITTER;
    mesh.setColorAt(first + n, colour.setRGB(clamp01(cr * k), clamp01(cg * k), clamp01(cb * k), THREE.SRGBColorSpace));
  });
  if (mesh.instanceColor) mark(mesh.instanceColor, first, hexes.length);
}

/** Every block of the drawn model at home, whole and solid. */
function rest(mesh: THREE.InstancedMesh, d: Drawn): void {
  const n = d.cells.length;
  if (!d.plan || !n) return;
  const { home } = d.plan;
  for (let i = 0; i < n; i++) put(mesh, i, home[i * 3], home[i * 3 + 1], home[i * 3 + 2], BLOCK, 1);
  mark(mesh.instanceMatrix, 0, n);
  mark(FADE, 0, n);
}

/** Takes in a new state: swaps the blocks for its model when that changed (a leaving model keeps the old ones). */
function adopt(mesh: THREE.InstancedMesh, d: Drawn, s: ModelState): void {
  d.state = s;
  if (s.phase !== "leaving") {
    const target = s.phase === "empty" ? null : s.cells;
    if (target !== d.from) {
      const seed = hashString(`${s.name}|${s.words}`);
      d.from = target;
      d.cells = target ? exposed(target).slice(0, CAPACITY - GHOSTS) : [];
      d.plan = planAssembly(d.cells, seed);
      paint(mesh, 0, d.cells.map((c) => c.c), seed);
    }
    if (s.phase !== "assembling") rest(mesh, d);
  }
  const n = d.cells.length;
  if (s.phase === "thinking") paint(mesh, n, GHOST.colours, 23);
  mesh.count = n + (s.phase === "thinking" ? GHOSTS : 0);
}

/**
 * The model on the Workshop's plinth (spec §2): one instanced mesh of the terrain's rounded blocks, each BLOCK wide in its
 * cell's colour, drawing only the blocks with a face showing. Every frame it advances the model store (model.ts) and
 * draws its phase: the fly-in (assembly.ts), the old model lifting and fading, or ghosts circling while the AI thinks.
 * Reduced motion keeps every block at home and fades instead, the ghosts still. Its moments (moments.ts) pop each landed
 * layer, chime when it stands and, in Play, have Ezra wave. `?build=<shelf id>` shows that shelf item once the world is
 * ready (screenshots and review).
 */
export function BuildModel() {
  const quality = useWorld((s) => s.quality);
  const geometry = useMemo(() => modelGeometry(quality), [quality]);
  const ref = useRef<THREE.InstancedMesh>(null);
  const drawn = useRef<Drawn>({ state: null, from: null, cells: [], plan: null });
  const moments = useMemo(
    () =>
      createBuildMoments({
        play: playSfx,
        wave: (seconds) => {
          runtime.waveFor = seconds;
        },
        world: () => useWorld.getState(),
      }),
    [],
  );

  // the store's every change, so a fly-in that no frame saw (a hidden tab) still ends with its chime
  useEffect(() => {
    moments.changed(modelState());
    return subscribeModel(() => moments.changed(modelState()));
  }, [moments]);

  // a new mesh (first mount, or the quality tier swapped the geometry): it starts empty and takes in the state afresh
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // made up front, so the program is compiled with instance colours once instead of again on the first model
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere = BOUNDS;
    mesh.count = 0;
    drawn.current = { state: null, from: null, cells: [], plan: null };
    return () => mesh.dispose(); // its instance buffers; the geometry and the material live for the page
  }, [geometry]);

  useEffect(() => {
    const item = SHELF.find((s) => s.id === new URLSearchParams(window.location.search).get("build"));
    if (!item) return;
    let raf = 0;
    const go = () => {
      if (useWorld.getState().ready) show(item.recipe, "shelf", item.label);
      else raf = requestAnimationFrame(go);
    };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  }, []);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const now = clock.elapsedTime;
    tickModel(now);
    const s = modelState();
    const d = drawn.current;
    if (s !== d.state) adopt(mesh, d, s);
    const reduced = useWorld.getState().reducedMotion;
    const n = d.cells.length;
    const t = now - s.since;
    if (s.phase === "assembling" && d.plan && n) {
      for (let i = 0; i < n; i++) {
        sampleAssembly(d.plan, i, t, reduced, block);
        put(mesh, i, block.x, block.y, block.z, block.s * BLOCK, block.o);
      }
      mark(mesh.instanceMatrix, 0, n);
      mark(FADE, 0, n);
      moments.frame(s, d.plan, t);
    } else if (s.phase === "leaving" && d.plan && n) {
      const k = Math.min(1, t / LEAVE_S);
      const lift = reduced ? 0 : LIFT * k * k;
      const { home } = d.plan;
      for (let i = 0; i < n; i++) put(mesh, i, home[i * 3], home[i * 3 + 1] + lift, home[i * 3 + 2], BLOCK, 1 - k);
      mark(mesh.instanceMatrix, 0, n);
      mark(FADE, 0, n);
    } else if (s.phase === "thinking") {
      // still under reduced motion: no turn, no bob, no spin; either way they fade in
      const moving = reduced ? 0 : t;
      const solid = GHOST.solid * Math.min(1, t / 0.3);
      for (let g = 0; g < GHOSTS; g++) {
        const a = (g / GHOSTS) * 2 * Math.PI + moving * GHOST.turn;
        const bob = reduced ? 0 : GHOST.bob * Math.sin(2 * t + g);
        put(mesh, n + g, Math.cos(a) * GHOST.radius, GHOST.y + bob, Math.sin(a) * GHOST.radius, GHOST.size, solid, g + moving * 1.3);
      }
      mark(mesh.instanceMatrix, n, GHOSTS);
      mark(FADE, n, GHOSTS);
    }
  });

  return (
    <group position={[...WORKSHOP_MODEL_ORIGIN]}>
      <instancedMesh ref={ref} args={[geometry, MATERIAL, CAPACITY]} castShadow receiveShadow dispose={null} />
    </group>
  );
}
