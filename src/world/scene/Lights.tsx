import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { runtime } from "@/world/state/runtime";
import { useWorld } from "@/world/state/store";
import { DAY, SUN_AXIS_X, SUN_AXIS_Y, SUN_DIR, daylight, mixColor } from "./daylight";

// The sun (daylight.ts SUN_DIR): only its direction matters; the distance just keeps the shadow camera clear.
const SUN_DISTANCE = 40;
const FOLLOW_RATE = 5;                       // 1/s; ≈ the old 0.08-per-frame lerp at 60 fps

// The shadow box: ±SHADOW_EXTENT around the followed point, perpendicular to the sun. On the ground it
// stretches to ±SHADOW_EXTENT / sin(32°) ≈ ±38 blocks along the sun, enough for the longer shadows.
const SHADOW_EXTENT = 20;
const SHADOW_MAP = 2048;
const TEXEL = (2 * SHADOW_EXTENT) / SHADOW_MAP;
// Shadow camera axes (Object3D.lookAt with up = +Y): z points from the target to the sun.
const AXIS_Z = SUN_DIR;
const AXIS_X = SUN_AXIS_X;
const AXIS_Y = SUN_AXIS_Y;

/** Sets the sun's shadow camera to ±x across, ±y up and `far` deep. */
function shadowBounds(light: THREE.DirectionalLight, x: number, y: number, far: number) {
  const cam = light.shadow.camera;
  cam.left = -x;
  cam.right = x;
  cam.top = y;
  cam.bottom = -y;
  cam.far = far;
  cam.updateProjectionMatrix();
}

export function Lights() {
  const quality = useWorld((s) => s.quality);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const scratch = useMemo(
    () => ({ focus: new THREE.Vector3(), follow: new THREE.Vector3(), island: new THREE.Vector3(), islandId: "", started: false, windowed: false }),
    [],
  );
  useFrame((_, delta) => {
    // day to golden hour (daylight.ts)
    const k = daylight.k;
    if (sun.current) {
      mixColor(sun.current.color, DAY.sun, k);
      sun.current.intensity = DAY.sunIntensity[0] + (DAY.sunIntensity[1] - DAY.sunIntensity[0]) * k;
    }
    if (hemi.current) {
      mixColor(hemi.current.color, DAY.hemiSky, k);
      mixColor(hemi.current.groundColor, DAY.hemiGround, k);
      hemi.current.intensity = DAY.hemiIntensity[0] + (DAY.hemiIntensity[1] - DAY.hemiIntensity[0]) * k;
    }
    // Window view: one fixed shadow box over the whole archipelago, the same in every window (window/frame.ts)
    const f = runtime.windowFrame;
    if (f) {
      const { centre, half, sunDistance } = f.shadow;
      target.position.set(centre.x, centre.y, centre.z);
      if (sun.current) {
        sun.current.position.copy(target.position).addScaledVector(SUN_DIR, sunDistance);
        shadowBounds(sun.current, half.x, half.y, 2 * sunDistance);
      }
      scratch.windowed = true;
      return;
    }
    if (scratch.windowed) {
      // back from Window view: the box follows the island again, snapped there at once
      if (sun.current) shadowBounds(sun.current, SHADOW_EXTENT, SHADOW_EXTENT, SUN_DISTANCE + 50);
      scratch.windowed = false;
      scratch.started = false;
    }
    const s = useWorld.getState();
    const { focus, follow, island } = scratch;
    if (s.mode === "play") {
      focus.set(runtime.player.pos.x, runtime.player.pos.y, runtime.player.pos.z);
    } else {
      if (s.activeIsland !== scratch.islandId) {
        // the island's walkable top centre (as islandTop), looked up only when the active island changes
        const o = runtime.islandById(s.activeIsland).origin;
        island.set(o.x + 0.5, o.y + 1, o.z + 0.5);
        scratch.islandId = s.activeIsland;
      }
      focus.copy(island);
    }
    if (scratch.started) follow.lerp(focus, 1 - Math.exp(-FOLLOW_RATE * delta));
    else {
      follow.copy(focus);
      scratch.started = true;
    }
    // snap the shadow camera to whole shadow-map texels across the sun so shadow edges don't shimmer
    const sx = Math.round(follow.dot(AXIS_X) / TEXEL) * TEXEL;
    const sy = Math.round(follow.dot(AXIS_Y) / TEXEL) * TEXEL;
    const sz = follow.dot(AXIS_Z);
    target.position.set(
      AXIS_X.x * sx + AXIS_Y.x * sy + AXIS_Z.x * sz,
      AXIS_X.y * sx + AXIS_Y.y * sy + AXIS_Z.y * sz,
      AXIS_X.z * sx + AXIS_Y.z * sy + AXIS_Z.z * sz,
    );
    sun.current?.position.copy(target.position).addScaledVector(SUN_DIR, SUN_DISTANCE);
  });
  const hi = quality === "high";
  return (
    <>
      <hemisphereLight ref={hemi} args={["#b9cdf2", "#a8845c", 0.85]} />
      <primitive object={target} />
      <directionalLight
        ref={sun}
        target={target}
        color="#ffcf96"
        intensity={3.4}
        castShadow={hi}
        shadow-mapSize={[SHADOW_MAP, SHADOW_MAP]}
        shadow-camera-left={-SHADOW_EXTENT}
        shadow-camera-right={SHADOW_EXTENT}
        shadow-camera-top={SHADOW_EXTENT}
        shadow-camera-bottom={-SHADOW_EXTENT}
        shadow-camera-near={1}
        shadow-camera-far={SUN_DISTANCE + 50}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  );
}
