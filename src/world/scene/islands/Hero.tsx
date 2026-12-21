import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { IslandPlacement } from "@/world/engine/gen/layout";
import { worldCopy } from "@/config/portfolio";
import { useWorld } from "@/world/state/store";
import { HERO } from "./layouts";
import { VoxelTitle } from "./VoxelTitle";
import { InfoBoard } from "./shared/InfoBoard";
import { MapBoard } from "./shared/MapBoard";
import { PropBlocks } from "./shared/PropBlocks";
import { islandFrame } from "./shared/local";
import { POLE_H, CLOTH_W, CLOTH_H, FLOWERS, POLE } from "./hero/blocks";
import { FALL, HERO_KEEP, ISLETS, WATER, canopyBlocks, groundCover, isletBlocks, pathBlocks, undersideBlocks, waterBlocks, type IsletSpec } from "./hero/scenery";
import { PALETTE, treeBlocks } from "./shared/props";
import { generateIsland } from "@/world/engine/gen/islandGen";
import { runtime } from "@/world/state/runtime";


/** Cloth on the flag pole; waves in place (normals from the wave's slope, nothing allocated per frame). */
function FlagCloth() {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, 12, 2);
    g.translate(CLOTH_W / 2, 0, 0); // left edge on the pole
    return g;
  }, []);
  const base = useMemo(() => Float32Array.from(geometry.attributes.position.array as ArrayLike<number>), [geometry]);

  useFrame(({ clock }) => {
    if (useWorld.getState().reducedMotion) return;
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    const nor = geometry.attributes.normal as THREE.BufferAttribute;
    const t = clock.elapsedTime;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const phase = bx * 4 - t * 3.2;
      const amp = 0.08 * bx; // pinned at the pole, freer toward the tip
      pos.setZ(i, Math.sin(phase) * amp);
      pos.setY(i, base[i * 3 + 1] + Math.sin(bx * 3 - t * 2.4) * 0.02 * bx);
      // the surface is z = f(x): its normal is (-f'(x), 0, 1), normalised
      const slope = 0.08 * Math.sin(phase) + amp * 4 * Math.cos(phase);
      const len = Math.sqrt(slope * slope + 1);
      nor.setXYZ(i, -slope / len, 0, 1 / len);
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  });

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <group position={[HERO.flag.x, 0, HERO.flag.z]} rotation={[0, HERO.flag.ry, 0]}>
      <mesh geometry={geometry} position={[0.05, POLE_H - CLOTH_H / 2 - 0.01, 0]} castShadow>
        {/* muted terracotta: a cream cloth vanished against the clouds behind it */}
        <meshStandardMaterial color={PALETTE.roof[0]} side={THREE.DoubleSide} roughness={0.9} />
      </mesh>
    </group>
  );
}

const FOAM_N = 16;
const foamGeometry = new THREE.BoxGeometry(1, 1, 1);
const foamMaterial = new THREE.MeshBasicMaterial({ color: "#f2fbff", toneMapped: false });
const sheetMaterial = new THREE.MeshStandardMaterial({ color: WATER[0], roughness: 0.35, emissive: WATER[0], emissiveIntensity: 0.25 });

/**
 * The waterfall off the front rim (hero/scenery.ts FALL): a sheet of water down into the cloud sea, with streaks of foam
 * sliding down it. Reduced motion holds the foam still.
 */
function Waterfall() {
  const foam = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const lanes = useMemo(() => Array.from({ length: FOAM_N }, (_, i) => ({ x: ((i * 0.37) % 1) - 0.5, phase: (i * 0.618) % 1, len: 0.5 + ((i * 0.29) % 1) * 0.9, speed: 0.8 + ((i * 0.53) % 1) * 0.5 })), []);
  useFrame(({ clock }) => {
    const mesh = foam.current;
    if (!mesh) return;
    const t = useWorld.getState().reducedMotion ? 0 : clock.elapsedTime;
    lanes.forEach((l, i) => {
      const k = (l.phase + (t * l.speed * 5) / FALL.length) % 1;
      m.makeScale(0.09, l.len, 0.05).setPosition(FALL.x + l.x * (FALL.w - 0.12), FALL.top - k * FALL.length, FALL.z + 0.1);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <mesh position={[FALL.x, FALL.top - FALL.length / 2, FALL.z]} material={sheetMaterial} scale={[FALL.w, FALL.length, 0.14]} geometry={foamGeometry} />
      <instancedMesh ref={foam} args={[foamGeometry, foamMaterial, FOAM_N]} frustumCulled={false} />
    </>
  );
}

/** A small island adrift near the hero's (hero/scenery.ts ISLETS), bobbing slowly on its own beat. */
function Islet({ spec }: { spec: IsletSpec }) {
  const group = useRef<THREE.Group>(null);
  const blocks = useMemo(() => isletBlocks(spec), [spec]);
  useFrame(({ clock }) => {
    if (!group.current || useWorld.getState().reducedMotion) return;
    group.current.position.y = spec.y + Math.sin(clock.elapsedTime * 0.5 + spec.seed) * 0.22;
  });
  return (
    <group ref={group} position={[spec.x, spec.y, spec.z]}>
      <PropBlocks blocks={blocks} seed={spec.seed} />
    </group>
  );
}

/**
 * The first stop: Ezra's name in punchable voxel letters at the back, a board with where he is and what he builds at
 * the front right, a tree and a flag. The front rim stays clear: Ezra sits there (Ezra.tsx, runtime.seat).
 */
export function HeroIsland({ placement }: { placement: IslandPlacement }) {
  const blocks = useMemo(() => {
    const shape = generateIsland({ radius: placement.radius, depth: placement.depth, seed: placement.seed });
    // Ezra's seat on the rim (World's build found it before this renders): nothing grows where he sits
    const [fx, , fz] = islandFrame(placement);
    const seat = runtime.seat ? [{ x: runtime.seat.pos.x - fx, z: runtime.seat.pos.z - fz, r: 1.1 }] : [];
    return [
      ...treeBlocks(HERO.tree.x, HERO.tree.z, HERO.tree.h, HERO.tree.seed),
      ...canopyBlocks(),
      ...FLOWERS,
      ...POLE,
      ...waterBlocks(),
      ...pathBlocks(),
      ...groundCover(shape, [...HERO_KEEP, ...seat]),
      ...undersideBlocks(shape),
    ];
  }, [placement]);
  return (
    <>
      <group position={islandFrame(placement)}>
        <PropBlocks blocks={blocks} seed={101} />
        <FlagCloth />
        <Waterfall />
        {ISLETS.map((spec) => (
          <Islet key={spec.seed} spec={spec} />
        ))}
      </group>
      <InfoBoard placement={placement} at={HERO.info} rotationY={HERO.info.ry} title={worldCopy.location} lines={[worldCopy.heroLine]} />
      <VoxelTitle id="hero-title" placement={placement} at={HERO.title} lines={HERO.title.lines} cell={HERO.title.cell} color="#4a3626" quake />
      <MapBoard placement={placement} at={HERO.map} />
    </>
  );
}
