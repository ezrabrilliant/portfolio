import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { playSfx } from "@/world/engine/audio/sfx";
import { runtime } from "@/world/state/runtime";
import { useWorld } from "@/world/state/store";
import { tilt } from "@/world/state/tilt";
import { bakeBoxes } from "@/world/scene/shared/bake";
import { paintMat } from "@/world/scene/crossings/materials";
import { worldOf } from "@/world/scene/islands/shared/local";
import { createBall, kickBall, stepBall } from "./ball";

/** A blocky ball: a cube with its edges cut back, white with two orange bands, half a block across. */
const BALL_GEO = bakeBoxes(
  [
    [0.5, 0.36, 0.36, 0, 0, 0, "#f4f1e8"],
    [0.36, 0.5, 0.36, 0, 0, 0, "#f4f1e8"],
    [0.36, 0.36, 0.5, 0, 0, 0, "#f4f1e8"],
    [0.52, 0.1, 0.38, 0, 0, 0, "#f08a4b"],
    [0.38, 0.1, 0.52, 0, 0, 0, "#f08a4b"],
  ],
  "an island ball",
);

/**
 * A ball on island `island`, waiting at `at` (island-local) and coming back there after a fall (ball.ts): kick it by
 * running into it, and a tilted phone rolls it downhill (feature #21). It joins `tilt.balls` as it mounts, before the
 * phone's scene can float anything, so a float always finds it at rest.
 */
export function IslandBall({ island, at }: { island: string; at: { x: number; z: number } }) {
  const ref = useRef<THREE.Mesh>(null);
  const home = useMemo(() => worldOf(runtime.islandById(island), at.x, 0.25, at.z), [island, at.x, at.z]);
  const ball = useMemo(() => createBall(home), [home]);
  const st = useMemo(() => ({ axis: new THREE.Vector3(1, 0, 0), q: new THREE.Quaternion(), lastKick: 0 }), []);
  useEffect(() => {
    const entry = { ball, home };
    tilt.balls.push(entry);
    return () => {
      const i = tilt.balls.indexOf(entry);
      if (i >= 0) tilt.balls.splice(i, 1);
    };
  }, [ball, home]);
  useFrame(({ clock }, dt) => {
    const mesh = ref.current;
    const built = runtime.built;
    if (!mesh || !built) return;
    const t = clock.elapsedTime;
    const p = runtime.player;
    if (useWorld.getState().mode === "play" && !runtime.travel && t - st.lastKick > 0.25 && kickBall(ball, p.pos, p.vel)) {
      st.lastKick = t;
      playSfx("kick", { at: ball.pos, volume: Math.min(1.2, 0.6 + Math.hypot(p.vel.x, p.vel.z) / 12) });
      runtime.particles.burst({ x: ball.pos.x, y: ball.pos.y - 0.2, z: ball.pos.z }, "grass", { count: 4 });
    }
    const before = { x: ball.pos.x, z: ball.pos.z };
    const v0 = { x: ball.vel.x, y: ball.vel.y, z: ball.vel.z };
    if (stepBall(ball, { isSolid: built.grid.isSolid, props: built.props, ramps: built.ramps, killY: runtime.killY, slope: tilt }, dt) === "fell") {
      Object.assign(ball, createBall(home));
      runtime.particles.burst({ x: home.x, y: home.y + 0.3, z: home.z }, "dust", { count: 10 });
      playSfx("poof", { at: home });
    } else {
      // it hit something: the ground (falling, now not) or a wall (a sideways speed turned back), as hard as it hit
      const ground = v0.y < -1.5 && ball.vel.y >= 0 ? -v0.y : 0;
      const wall = Math.max(v0.x * ball.vel.x < 0 ? Math.abs(v0.x) : 0, v0.z * ball.vel.z < 0 ? Math.abs(v0.z) : 0);
      const hit = Math.max(ground, wall);
      if (hit > 1.2) playSfx("thud", { at: ball.pos, volume: Math.min(1, hit / 8), rate: 0.9 + Math.min(0.3, hit / 30) });
    }
    // roll: turn about the axis across its travel by the distance it went
    const mx = ball.pos.x - before.x, mz = ball.pos.z - before.z;
    const d = Math.hypot(mx, mz);
    if (d > 1e-5) {
      st.axis.set(mz / d, 0, -mx / d);
      st.q.setFromAxisAngle(st.axis, d / 0.25);
      mesh.quaternion.premultiply(st.q);
    }
    mesh.position.set(ball.pos.x, ball.pos.y, ball.pos.z);
  });
  return <mesh ref={ref} geometry={BALL_GEO} material={paintMat} castShadow />;
}
