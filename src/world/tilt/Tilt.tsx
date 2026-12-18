import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useFrame, useThree } from "@react-three/fiber";
import type { RootState } from "@react-three/fiber";
import * as THREE from "three";
import type { Vec3 } from "@/world/engine/types";
import { runtime } from "@/world/state/runtime";
import { useWorld } from "@/world/state/store";
import { tilt } from "@/world/state/tilt";
import type { TiltKind, TiltSignal } from "@/world/state/tilt";
import { HERO } from "@/world/scene/islands/layouts";
import { worldOf } from "@/world/scene/islands/shared/local";
import { checkFlip } from "./sensor";
import { createTiltState, resetSignal, stepTilt, viewAxes } from "./motion";
import type { TiltState, ViewAxes } from "./motion";
import { CHIP_COPY, browserPhoneEnv, chipShown, createPhone } from "./phone";
import type { Phone, PhoneState } from "./phone";
import "./tilt.css";

/**
 * The one phone, shared by the scene and the chip: made on first use, and dropped when the scene unmounts, so a scene
 * mounted again (React's strict mode does it at once) starts a fresh one.
 */
let shared: Phone | null = null;
function getPhone(kind: TiltKind): Phone {
  return (shared ??= createPhone(kind, browserPhoneEnv()));
}

/** Reused every frame: the camera's forward and its ground-plane axes. */
const forward = new THREE.Vector3();
const axes: ViewAxes = { rx: 1, rz: 0, fx: 0, fz: -1 };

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
 * signal along the camera's view. A closeup, the map, the bot or the Workshop panel calms it. On unmount the sensors
 * stop and the signal goes back to still.
 */
export default function TiltScene({ kind }: { kind: TiltKind }): null {
  const get = useThree((s) => s.get);
  const live = useRef<{ phone: Phone; st: TiltState } | null>(null);

  useEffect(() => {
    const phone = getPhone(kind);
    live.current = { phone, st: createTiltState() };
    phone.start();
    const host = window as Window & { __tilt?: TiltProbe };
    const probe = new URLSearchParams(window.location.search).has("tiltprobe") ? makeProbe(phone, get) : null;
    if (probe) host.__tilt = probe;
    return () => {
      live.current = null;
      phone.dispose();
      if (shared === phone) shared = null;
      resetSignal(tilt);
      if (probe && host.__tilt === probe) delete host.__tilt;
    };
  }, [kind, get]);

  useFrame(({ camera }, dt) => {
    const l = live.current;
    if (!l) return;
    checkFlip(l.phone.sensor, performance.now());
    viewAxes(camera.getWorldDirection(forward), axes);
    const w = useWorld.getState();
    const calm = !!w.closeupId || w.mapOpen || w.botOpen || w.workshopOpen;
    stepTilt(l.st, tilt, l.phone.sensor, axes, calm, dt, Math.random);
  }, -1);

  return null;
}

/**
 * The iPhone's chip: Apple shares motion only after a tap on its own popup, so this offers the tap. It shows while the
 * phone is asking and nothing else is open; × turns tilt off for good.
 */
export function TiltChip() {
  const phone = getPhone("ask");
  const state = useSyncExternalStore(phone.subscribe, () => phone.state);
  const shown = useWorld((s) => chipShown(state, s));
  if (!shown) return null;
  return createPortal(
    <div className="tilt-chip">
      <button type="button" className="hud-chip" onClick={() => void phone.allow()}>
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
        {CHIP_COPY.text}
      </button>
      <button type="button" className="hud-icon" aria-label={CHIP_COPY.close} title={CHIP_COPY.close} onClick={phone.dismiss}>
        ×
      </button>
    </div>,
    document.body,
  );
}
