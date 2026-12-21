import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useFrame, useThree } from "@react-three/fiber";
import type { RootState } from "@react-three/fiber";
import * as THREE from "three";
import { playSfx } from "@/world/engine/audio/sfx";
import type { Vec3 } from "@/world/engine/types";
import { runtime } from "@/world/state/runtime";
import { useWorld } from "@/world/state/store";
import { tilt } from "@/world/state/tilt";
import type { TiltKind, TiltSignal } from "@/world/state/tilt";
import { HERO } from "@/world/scene/islands/layouts";
import { worldOf } from "@/world/scene/islands/shared/local";
import { leafTrees } from "@/world/scene/critters/places";
import type { Ball } from "@/world/scene/ball/ball";
import { checkFlip } from "./sensor";
import { createBallLift, releaseBalls, stepBallLift } from "./float";
import type { BallLift } from "./float";
import { VIEW, createTiltState, resetSignal, stepTilt, tremble, viewAxes, viewSwing } from "./motion";
import type { TiltState, ViewAxes, ViewSwing } from "./motion";
import { CHIP_COPY, chipShown } from "./phone";
import type { Phone, PhoneState } from "./phone";
import { getPhone, phoneHost } from "./phoneHost";
import "./tilt.css";

/**
 * Reused every frame: the camera's forward and its ground-plane axes, where a leaf starts, the camera's pose before this
 * scene swung and shook it (`base`, `baseQ`, put back first thing next frame), and the scratch the swing works in.
 */
const forward = new THREE.Vector3();
const axes: ViewAxes = { rx: 1, rz: 0, fx: 0, fz: -1 };
const spot: Vec3 = { x: 0, y: 0, z: 0 };
const base = new THREE.Vector3();
const baseQ = new THREE.Quaternion();
const shake = new THREE.Vector3();
const pivot = new THREE.Vector3();
const side = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const turn = new THREE.Quaternion();
const tip = new THREE.Quaternion();
const swing: ViewSwing = { yaw: 0, pitch: 0, roll: 0 };
let moved = false;

/** Puts the camera back where the world's cameras left it, if this scene moved it. */
function restoreCamera(camera: THREE.Camera): void {
  if (!moved) return;
  camera.position.copy(base);
  camera.quaternion.copy(baseQ);
  moved = false;
}

/** The swing turns round the point this far along the view at most, and at least, when the view meets the ground. */
const PIVOT = { near: 8, far: 80, flat: 30 } as const;

/**
 * Leaves off the trees within `near` blocks of the camera: `quake` from each crown in a quake (`quakeLow` on the low
 * tier), one floating up (`floatGravity`) every `floatEvery` seconds while things float (high tier only), and `fall`
 * from `fallFrom` blocks above each crown when they come down.
 */
const LEAVES = { quake: 16, quakeLow: 7, near: 45, floatEvery: 0.3, floatGravity: -3, fall: 3, fallFrom: 3 } as const;
/** A quake's hop for a ball at rest: its upward speed, and a sideways speed in a random direction (blocks/s). */
const HOP = { up: 5.5, side: 2.2 } as const;

/** `count` leaves (at `gravity`, or the preset's own) from each tree near `cam`, `up` blocks above its crown and up to a block off it. */
function shed(trees: readonly Vec3[], cam: Vec3, count: number, up: number, gravity?: number): void {
  for (const t of trees) {
    if (Math.hypot(cam.x - t.x, cam.y - t.y, cam.z - t.z) > LEAVES.near) continue;
    spot.x = t.x + (Math.random() - 0.5) * 2;
    spot.y = t.y + up;
    spot.z = t.z + (Math.random() - 0.5) * 2;
    runtime.particles.burst(spot, "leaves", { count, gravity });
  }
}

/** What the scene carries while mounted: the phone, the motion state, the trees, each ball's float, and the last quake. */
interface Live {
  phone: Phone;
  st: TiltState;
  trees: Vec3[];
  lifts: WeakMap<Ball, BallLift>;
  /** Clock time of the last quake, for the camera's tremble. */
  quakeAt: number;
  /** Seconds until the next floating leaf. */
  leafIn: number;
  wasLifting: boolean;
}

/** What the headless checks read, with `?tiltprobe` only. */
interface TiltProbe {
  sensor(): { state: PhoneState; listening: boolean; tx: number; ty: number; flip: boolean; events: number };
  signal(): Omit<TiltSignal, "balls">;
  balls(): Array<{ held: boolean; pos: Vec3; home: Vec3 }>;
  /** A world point in CSS pixels on the canvas. */
  screen(p: Vec3): { x: number; y: number };
  /** The middle of the hero's title. */
  title: Vec3;
}

function makeProbe(phone: Phone, get: () => RootState): TiltProbe {
  return {
    sensor: () => {
      const s = phone.sensor;
      return { state: phone.state, listening: phone.listening, tx: s.tx, ty: s.ty, flip: s.flip, events: s.events };
    },
    signal: () => ({ x: tilt.x, z: tilt.z, leanX: tilt.leanX, leanZ: tilt.leanZ, lift: tilt.lift, lifting: tilt.lifting, quakes: tilt.quakes }),
    balls: () => tilt.balls.map(({ ball, home }) => ({ held: ball.held, pos: { ...ball.pos }, home: { ...home } })),
    screen: (p) => {
      const { camera, size } = get();
      const v = new THREE.Vector3(p.x, p.y, p.z).project(camera);
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
    },
    title: worldOf(runtime.islandById("hero"), HERO.title.x, 0.6, HERO.title.z),
  };
}

/**
 * The phone's tilt in the world (feature #21). It renders nothing: it starts the phone's sensors and, each frame before
 * anything reads it (priority −1, which does not take over rendering), turns the latest readings into the shared tilt
 * signal along the camera's view. A closeup, the map, the bot or the Workshop panel calms it.
 *
 * The camera swings round the spot it looks at as the phone tilts (the diorama), and a quake thumps, shakes leaves off
 * the nearby trees, hops the balls at rest and shakes the camera. Swing and shake are put on after every camera (a
 * second frame callback, at priority 0, last because the slot is the world's last child) and the camera's own pose is
 * put back first thing next frame, so no camera ever works from a swung or shaken position. An upside-down phone
 * floats the balls (one float each) and lets leaves drift up; when it comes back, they come down.
 *
 * On unmount the sensors stop, the signal goes back to still, the camera loses its swing and shake and a carried ball is put
 * back home, so nothing is left shaken or floating.
 */
export default function TiltScene({ kind }: { kind: TiltKind }): null {
  const get = useThree((s) => s.get);
  const live = useRef<Live | null>(null);

  useEffect(() => {
    const phone = getPhone(kind);
    live.current = { phone, st: createTiltState(), trees: leafTrees(), lifts: new WeakMap(), quakeAt: -Infinity, leafIn: 0, wasLifting: false };
    phone.start();
    const host = window as Window & { __tilt?: TiltProbe };
    const probe = new URLSearchParams(window.location.search).has("tiltprobe") ? makeProbe(phone, get) : null;
    if (probe) host.__tilt = probe;
    return () => {
      live.current = null;
      phone.dispose();
      phoneHost.drop(phone);
      resetSignal(tilt);
      restoreCamera(get().camera);
      releaseBalls(tilt.balls);
      if (probe && host.__tilt === probe) delete host.__tilt;
    };
  }, [kind, get]);

  useFrame(({ camera, clock }, dt) => {
    const l = live.current;
    if (!l) return;
    restoreCamera(camera);
    checkFlip(l.phone.sensor, performance.now());
    viewAxes(camera.getWorldDirection(forward), axes);
    const w = useWorld.getState();
    const calm = !!w.closeupId || w.mapOpen || w.botOpen || w.workshopOpen;
    if (stepTilt(l.st, tilt, l.phone.sensor, axes, calm, dt, Math.random)) {
      l.quakeAt = clock.elapsedTime;
      playSfx("whump", { volume: 0.8 });
      shed(l.trees, camera.position, w.quality === "low" ? LEAVES.quakeLow : LEAVES.quake, 0);
      for (const { ball } of tilt.balls) {
        if (ball.held || !ball.onGround) continue;
        const a = Math.random() * Math.PI * 2;
        ball.vel.x += Math.cos(a) * HOP.side;
        ball.vel.y = HOP.up;
        ball.vel.z += Math.sin(a) * HOP.side;
        ball.onGround = false;
      }
    }
    for (const { ball, home } of tilt.balls) {
      let f = l.lifts.get(ball);
      if (!f) l.lifts.set(ball, (f = createBallLift()));
      stepBallLift(f, ball, home, tilt.lift, tilt.lifting);
    }
    if (tilt.lifting) {
      l.leafIn -= dt;
      if (l.leafIn <= 0 && w.quality === "high") {
        l.leafIn = LEAVES.floatEvery;
        shed(l.trees, camera.position, 1, 0, LEAVES.floatGravity);
      }
    } else {
      if (l.wasLifting) shed(l.trees, camera.position, LEAVES.fall, LEAVES.fallFrom);
      l.leafIn = 0; // the next float starts with a leaf at once
    }
    l.wasLifting = tilt.lifting;
  }, -1);

  useFrame(({ camera, clock }) => {
    const l = live.current;
    if (!l) return;
    base.copy(camera.position);
    baseQ.copy(camera.quaternion);
    moved = true;
    const w = useWorld.getState();
    const open = !!w.closeupId || w.mapOpen || w.botOpen || w.workshopOpen || w.windowView;
    viewSwing(l.st, tilt.lift, open ? 0 : w.mode === "play" ? VIEW.play : 1, swing);
    if (swing.yaw !== 0 || swing.pitch !== 0 || swing.roll !== 0) {
      camera.getWorldDirection(forward);
      const ground = runtime.islandById("hero").origin.y;
      const reach = forward.y < -0.05 ? Math.min(PIVOT.far, Math.max(PIVOT.near, (camera.position.y - ground) / -forward.y)) : PIVOT.flat;
      pivot.copy(camera.position).addScaledVector(forward, reach);
      side.set(1, 0, 0).applyQuaternion(camera.quaternion);
      turn.setFromAxisAngle(UP, swing.yaw).multiply(tip.setFromAxisAngle(side, swing.pitch));
      camera.position.sub(pivot).applyQuaternion(turn).add(pivot);
      camera.quaternion.premultiply(turn);
      camera.rotateZ(swing.roll);
    }
    camera.position.add(tremble(clock.elapsedTime - l.quakeAt, shake));
  });

  return null;
}

/**
 * The iPhone's chip: Apple shares motion only after a tap on its own popup, so this offers the tap. It shows while the
 * phone is asking and nothing else is open; × turns tilt off for good. It follows the phone the scene starts.
 */
export function TiltChip() {
  const state = useSyncExternalStore(phoneHost.watch, phoneHost.state);
  const shown = useWorld((s) => chipShown(state, s));
  if (!shown) return null;
  return createPortal(
    <div className="tilt-chip">
      <button type="button" className="hud-chip" onClick={() => void phoneHost.current()?.allow()}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M5.5 1.5h5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 4 13V3a1.5 1.5 0 0 1 1.5-1.5zM7 12h2"
            transform="rotate(-15 8 8)"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <span>{CHIP_COPY.text}</span>
      </button>
      <button type="button" className="hud-icon" aria-label={CHIP_COPY.close} title={CHIP_COPY.close} onClick={() => phoneHost.current()?.dismiss()}>
        ×
      </button>
    </div>,
    document.body,
  );
}
