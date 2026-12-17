import { popRate, type SfxOptions } from "@/world/engine/audio/sfx";
import { WORKSHOP_ID } from "@/world/engine/gen/layout";
import type { Mode } from "@/world/state/store";
import { INTRO_TIME } from "@/world/scene/tour/tourMotion";
import { layersLanded, type Assembly } from "./assembly";
import type { ModelPhase, ModelState } from "./model";

/**
 * How long Ezra waves when a model stands: as long as his wave in the opening (TourCamera sets it, Ezra.tsx's INTRO_WAVE),
 * because Ezra.tsx times the wave's fade in from that length.
 */
export const WAVE_S = INTRO_TIME + 0.8;

/** What the model's moments act on, injected so the tests need no audio, store or scene. */
export interface MomentDeps {
  /** Plays one of the model's sounds (playSfx: silent while the sound is off). */
  play(name: "blockPop" | "buildDone", o: SfxOptions): void;
  /** Ezra waves for `seconds` (runtime.waveFor). */
  wave(seconds: number): void;
  /** The world as the model lands: whether a visitor plays, where they are, and with reduced motion. */
  world(): { mode: Mode; activeIsland: string; reducedMotion: boolean };
}

export interface BuildMoments {
  /** The model store changed (subscribeModel): a model that flew in and now stands is finished. */
  changed(s: ModelState): void;
  /** One frame of a fly-in: `plan` is what is drawn, `t` the seconds since the phase began. */
  frame(s: ModelState, plan: Assembly | null, t: number): void;
}

/** A model's layers: its distinct rows (every row has a block with a face showing, so the plan has the same count). */
const layersOf = (s: ModelState) => new Set(s.cells.map((c) => c.y)).size;
/** The phases a model flies in from: a model standing after one of these has just been built. */
const flying = (p: ModelPhase | undefined) => p === "assembling" || p === "leaving";

/**
 * The model's moments as it is built (spec §6 and Claude's call 6): one pop each time a layer has landed, each a step up
 * the scale (popRate); the finish chime as it stands; and in Play, Ezra waves. A model stood at once (a reload) or left
 * standing when the AI gives up makes none of them, and nothing happens for a visitor who has left the Workshop.
 *
 * The sounds are not placed in the world: the tour frames the Workshop from ~19 away on a desktop but ~50 on a phone, so
 * any falloff that sounds right on one is silent on the other. Being on the Workshop decides instead. The end is read from
 * the store's changes rather than from frames, so a hidden tab or a slow frame that skips the whole fly-in still finishes
 * it; the pops, which need the time, come from frames, at most one a frame (the newest layer's), and the top layer pops
 * as the model stands.
 */
export function createBuildMoments(deps: MomentDeps): BuildMoments {
  let before: ModelPhase | undefined;
  let popped = 0;
  const here = () => deps.world().activeIsland === WORKSHOP_ID;
  return {
    changed(s) {
      const was = before;
      before = s.phase;
      // a new model is on its way: its count starts afresh
      if (s.phase === "leaving" || (s.phase === "assembling" && was !== "assembling")) popped = 0;
      if (s.phase !== "standing" || !flying(was)) return;
      const layers = layersOf(s);
      const missed = popped < layers;
      popped = layers;
      const w = deps.world();
      if (w.activeIsland !== WORKSHOP_ID) return;
      // the top layer lands at the very moment the model stands, so no frame of the fly-in pops it
      if (missed) deps.play("blockPop", { rate: popRate(layers) });
      deps.play("buildDone", { delay: 0.1 });
      // the tour seats him on the first island, far away; reduced motion stills him
      if (w.mode === "play" && !w.reducedMotion) deps.wave(WAVE_S);
    },
    frame(s, plan, t) {
      if (s.phase !== "assembling" || !plan) return;
      const landed = layersLanded(plan, t);
      if (landed <= popped) return;
      popped = landed;
      if (here()) deps.play("blockPop", { rate: popRate(landed) });
    },
  };
}
