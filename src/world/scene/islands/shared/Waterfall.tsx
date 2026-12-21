import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWorld } from "@/world/state/store";
import { WATER, type Fall } from "./scenery";

const box = new THREE.BoxGeometry(1, 1, 1);
const foamMaterial = new THREE.MeshBasicMaterial({ color: "#f2fbff", toneMapped: false });
const sheetMaterial = new THREE.MeshStandardMaterial({ color: WATER[0], roughness: 0.35, emissive: WATER[0], emissiveIntensity: 0.25 });
const TOP = 0.05;

/**
 * A waterfall off an island's front rim (scenery.ts Fall), inside the island's frame: a sheet of water down into the
 * cloud sea, with streaks of foam sliding down it. Two draw calls. Reduced motion holds the foam still.
 */
export function Waterfall({ fall }: { fall: Fall }) {
  const foam = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const n = Math.round(fall.length * 0.9);
  const lanes = useMemo(
    () => Array.from({ length: n }, (_, i) => ({ x: ((i * 0.37) % 1) - 0.5, phase: (i * 0.618) % 1, len: 0.5 + ((i * 0.29) % 1) * 0.9, speed: 0.8 + ((i * 0.53) % 1) * 0.5 })),
    [n],
  );
  const z = fall.z + 0.56;
  useFrame(({ clock }) => {
    const mesh = foam.current;
    if (!mesh) return;
    const t = useWorld.getState().reducedMotion ? 0 : clock.elapsedTime;
    lanes.forEach((l, i) => {
      const k = (l.phase + (t * l.speed * 5) / fall.length) % 1;
      m.makeScale(0.09, l.len, 0.05).setPosition(fall.x + l.x * (fall.w - 0.12), TOP - k * fall.length, z + 0.1);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <mesh position={[fall.x, TOP - fall.length / 2, z]} material={sheetMaterial} scale={[fall.w, fall.length, 0.14]} geometry={box} />
      <instancedMesh key={n} ref={foam} args={[box, foamMaterial, n]} frustumCulled={false} />
    </>
  );
}
