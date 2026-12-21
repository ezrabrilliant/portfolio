import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { useWorld } from "@/world/state/store";
import { PropBlocks } from "./PropBlocks";
import { isletBlocks, type IsletSpec, type SceneryTheme } from "./scenery";

/**
 * An island's islets (scenery.ts planIslets), inside the island's frame: all of them one draw call, bobbing slowly
 * together. Reduced motion holds them still.
 */
export function Islets({ specs, theme, seed }: { specs: readonly IsletSpec[]; theme: SceneryTheme; seed: number }) {
  const group = useRef<THREE.Group>(null);
  const blocks = useMemo(() => specs.flatMap((s) => isletBlocks(s, theme).map((b) => ({ ...b, x: b.x + s.x, y: b.y + s.y, z: b.z + s.z }))), [specs, theme]);
  useFrame(({ clock }) => {
    if (!group.current || useWorld.getState().reducedMotion) return;
    group.current.position.y = Math.sin(clock.elapsedTime * 0.5 + seed) * 0.22;
  });
  if (blocks.length === 0) return null;
  return (
    <group ref={group}>
      <PropBlocks blocks={blocks} seed={seed} />
    </group>
  );
}
