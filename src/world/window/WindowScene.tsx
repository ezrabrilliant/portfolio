import { useLayoutEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";
import type { Vec3 } from "@/world/engine/types";
import type { BuiltWorld } from "@/world/engine/worldBuild";
import { runtime } from "@/world/state/runtime";
import type { Ride, WindowFrame } from "@/world/state/runtime";
import { useWorld } from "@/world/state/store";
import { readDebug } from "./debug";
import type { WindowDebug } from "./debug";
import { driveEzra, restoreEzra, snapshotEzra } from "./drive";
import { resetFeed, windowFeed } from "./feed";
import { applyFit, fitMonitor, frontHeading, restoreCamera, snapshotCamera, toMonitor, windowForward } from "./fit";
import type { Fit } from "./fit";
import { windowFrameFor } from "./frame";
import { switchFrameloop } from "./frameloop";
import { buildJourney, restPose, sampleJourney } from "./journey";
import type { Journey } from "./journey";
import { easeRect, readView, sampleWindow } from "./measure";
import type { Rect } from "./measure";

/** Ezra's head, above his feet, for the marker and the map: where a visitor looks for him. */
const HEAD = 1.9;
/** An island's reach on the map, in radii (the generator wobbles rims out to 1.2 radii). */
const REACH = 1.25;

/** Ezra's head on the monitor, in px, with his feet at `p`; nowhere before the first fit. */
function headOn(fit: Fit | null, p: Vec3): { x: number; y: number } {
  return fit ? toMonitor(fit, { x: p.x, y: p.y + HEAD, z: p.z }) : { x: NaN, y: NaN };
}

/** What the headless checks (scripts/window-shots.mjs) read: where the journey puts Ezra's head, and where he is drawn. */
interface Probe { duration: number; ezraAt(t: number): { x: number; y: number }; ezraNow(): { x: number; y: number } }

/** The journey, built once per world (about 40 ms): opening Window view again, or in a second window, reuses it. */
const journeys = new WeakMap<BuiltWorld, Journey>();
function journeyFor(built: BuiltWorld): Journey {
  let j = journeys.get(built);
  if (!j) journeys.set(built, (j = buildJourney(built, runtime.layout, frontHeading(runtime.layout))));
  return j;
}

/** Each island's middle and reach on the monitor, for the screen map. */
function islandsOn(fit: Fit): typeof windowFeed.islands {
  const f = windowForward(runtime.layout);
  // the camera's right, level: a length across it shows at its full size on the monitor
  const rx = -f.z, rz = f.x;
  return runtime.layout.islands.map((island) => {
    const c = { x: island.origin.x + 0.5, y: island.origin.y + 1, z: island.origin.z + 0.5 };
    const m = toMonitor(fit, c);
    const reach = REACH * island.radius;
    const edge = toMonitor(fit, { x: c.x + rx * reach, y: c.y, z: c.z + rz * reach });
    return { id: island.id, x: m.x, y: m.y, r: Math.hypot(edge.x - m.x, edge.y - m.y) };
  });
}

/**
 * Window view's scene: it renders nothing of its own. Each frame, before anything else (priority −1, which does not
 * take over rendering), it points the one camera at this window's rectangle of the monitor's picture, drives Ezra from
 * the wall clock, sets the backdrop for Sky and Lights, and publishes what it sees for the panel (feed.ts). The tour and
 * Play cameras and input are paused by their own switches meanwhile; on unmount the camera and Ezra go back as they were.
 * It stops rendering while the page is hidden.
 */
export function WindowScene() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const get = useThree((s) => s.get);
  const st = useMemo(
    () => ({
      j: null as Journey | null,
      fit: null as Fit | null,
      shown: { x: 0, y: 0, w: 0, h: 0 } as Rect,
      watch: { known: false },
      debug: { at: null, screen: null, t: null, bare: false } as WindowDebug,
      rides: new Map<number, Ride>(),
      frame: undefined as WindowFrame | undefined,
    }),
    [],
  );

  useLayoutEffect(() => {
    const cam = snapshotCamera(camera);
    const ezra = snapshotEzra(runtime);
    st.j = runtime.built ? journeyFor(runtime.built) : null;
    st.fit = null;
    st.watch = { known: false };
    st.debug = readDebug(window.location.search);
    st.rides.clear();
    st.frame = undefined;
    // with the debug rectangle only: the checks find the moment Ezra crosses a seam, and where he stands, from the maths
    // rather than from pixels
    const host = window as Window & { __windowView?: Probe };
    const j = st.j;
    const probe: Probe | null =
      st.debug.at && j
        ? {
            duration: j.duration,
            ezraAt: (t) => headOn(st.fit, sampleJourney(j, t).pos),
            ezraNow: () => headOn(st.fit, runtime.player.pos),
          }
        : null;
    if (probe) host.__windowView = probe;
    // a hidden page draws nothing (browsers also slow a hidden page's frames, but a minimised window may keep them). The
    // switch keeps R3F's clock, which its own setFrameloop would put back to 0 (frameloop.ts)
    const onVisibility = () => switchFrameloop(get(), document.hidden ? "never" : "always");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (probe && host.__windowView === probe) delete host.__windowView;
      document.removeEventListener("visibilitychange", onVisibility);
      const { size } = get();
      // the canvas's aspect, not the monitor's: the window may have been resized meanwhile
      restoreCamera(camera, cam, size.width / Math.max(1, size.height));
      restoreEzra(runtime, ezra);
      runtime.windowFrame = null;
      resetFeed();
      // back to drawing only if the page was hidden; otherwise the loop and its clock are left as they are
      switchFrameloop(get(), "always");
    };
  }, [camera, get, st]);

  useFrame((_, dt) => {
    const j = st.j;
    if (!j) return;
    const reduced = useWorld.getState().reducedMotion;
    const now = st.debug.t ?? Date.now() / 1000;
    const view = readView(sampleWindow(window), st.watch, st.debug);
    // a window of no size (minimised, or mid-resize) has nothing to fit, and a fit to it would divide by zero
    if (!(view.mon.w > 0 && view.mon.h > 0 && view.rect.w > 0 && view.rect.h > 0)) return;
    let fit = st.fit;
    if (!fit || fit.mon.key !== view.mon.key) {
      // a new monitor (or the first frame): fit the world to it, and show the window where it is, without an ease
      fit = st.fit = fitMonitor(view.mon, runtime.layout);
      st.shown = { ...view.rect };
      windowFeed.islands = islandsOn(fit);
    } else easeRect(st.shown, view.rect, dt, reduced);
    // every frame: R3F puts the canvas's own aspect back on a resize
    applyFit(camera, fit, st.shown);
    runtime.cameraPos.x = fit.position.x;
    runtime.cameraPos.y = fit.position.y;
    runtime.cameraPos.z = fit.position.z;

    driveEzra(runtime, j, reduced ? restPose(j) : sampleJourney(j, now), st.rides);
    runtime.windowFrame = st.frame = windowFrameFor(fit, now, st.frame);

    const feed = windowFeed;
    feed.mon = view.mon;
    feed.target = view.rect;
    feed.shown = st.shown;
    feed.posKnown = view.posKnown;
    feed.zoomOff = view.zoomOff;
    feed.fills = view.fills;
    const head = headOn(fit, runtime.player.pos);
    feed.ezra.x = head.x;
    feed.ezra.y = head.y;
    feed.live = true;
  }, -1);

  return null;
}

export default WindowScene;
