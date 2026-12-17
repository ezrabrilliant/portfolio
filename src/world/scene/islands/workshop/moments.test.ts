import { describe, expect, it, vi } from "vitest";
import { popRate } from "@/world/engine/audio/sfx";
import { WORKSHOP_ID } from "@/world/engine/gen/layout";
import { INTRO_TIME } from "@/world/scene/tour/tourMotion";
import { ASSEMBLE_S, planAssembly } from "./assembly";
import { duck } from "./fixtures";
import { createBuildMoments, WAVE_S, type MomentDeps } from "./moments";
import type { ModelPhase, ModelState } from "./model";
import { exposed, voxelise } from "./recipe";

const cells = exposed(voxelise(duck).cells);
const plan = planAssembly(cells, 7);
const state = (phase: ModelPhase, since = 0): ModelState => ({ phase, words: "duck", name: "duck", source: "shelf", recipe: duck, cells, since });

function setup(world: Partial<ReturnType<MomentDeps["world"]>> = {}) {
  const deps: MomentDeps = {
    play: vi.fn(),
    wave: vi.fn(),
    world: () => ({ mode: "play", activeIsland: WORKSHOP_ID, reducedMotion: false, ...world }),
  };
  const m = createBuildMoments(deps);
  const plays = () => vi.mocked(deps.play).mock.calls.map(([name, o]) => ({ name, rate: o.rate }));
  return { m, deps, plays };
}

/** The whole fly-in as BuildModel sees it: the store says assembling, a frame every 60th of a second, then standing. */
function flyIn(m: ReturnType<typeof createBuildMoments>, from: ModelPhase = "empty") {
  m.changed(state(from));
  const assembling = state("assembling", 10);
  m.changed(assembling);
  for (let t = 0; t < ASSEMBLE_S; t += 1 / 60) m.frame(assembling, plan, t);
  m.changed(state("standing", 10 + ASSEMBLE_S));
}

describe("the model's moments", () => {
  it("pops once per landed layer, each a step higher, then plays the finish once as it stands", () => {
    const { m, deps, plays } = setup();
    flyIn(m);
    const pops = plays().filter((p) => p.name === "blockPop");
    expect(plan.layers).toBeGreaterThan(12); // the duck is tall enough to climb past the gold's scale
    expect(pops).toHaveLength(plan.layers);
    expect(pops.map((p) => p.rate)).toEqual(Array.from({ length: plan.layers }, (_, k) => popRate(k + 1)));
    expect(plays().filter((p) => p.name === "buildDone")).toHaveLength(1);
    expect(plays().at(-1)?.name).toBe("buildDone");
    expect(deps.wave).toHaveBeenCalledTimes(1);
  });

  it("is heard in full at the Workshop's tour stop too, on any screen (the phone's tour camera stands ~50 away)", () => {
    const { m, deps, plays } = setup({ mode: "tour" });
    flyIn(m);
    expect(plays()).toHaveLength(plan.layers + 1);
    // not placed in the world, so distance does not quieten them
    for (const [, o] of vi.mocked(deps.play).mock.calls) expect(o).not.toHaveProperty("at");
  });

  it("is silent once the visitor has left the Workshop (a build that lands after they walked or scrolled away)", () => {
    const { m, deps } = setup({ activeIsland: "pedulipasal" });
    flyIn(m);
    expect(deps.play).not.toHaveBeenCalled();
    expect(deps.wave).not.toHaveBeenCalled();
  });

  it("pops at most once a frame: a frame that skips layers plays the newest one only", () => {
    const { m, plays } = setup();
    const assembling = state("assembling");
    m.changed(assembling);
    m.frame(assembling, plan, ASSEMBLE_S - 0.001);
    expect(plays()).toEqual([{ name: "blockPop", rate: popRate(plan.layers - 1) }]);
    m.frame(assembling, plan, ASSEMBLE_S - 0.0005);
    expect(plays()).toHaveLength(1);
  });

  it("still pops the top layer and finishes when no frame saw the fly-in (a hidden tab, a slow frame)", () => {
    const { m, deps, plays } = setup();
    m.changed(state("assembling"));
    m.changed(state("standing", ASSEMBLE_S));
    expect(plays()).toEqual([
      { name: "blockPop", rate: popRate(plan.layers) },
      { name: "buildDone", rate: undefined },
    ]);
    expect(deps.wave).toHaveBeenCalledTimes(1);
  });

  it("also after an old model left first", () => {
    const { m, plays } = setup();
    m.changed(state("standing"));
    m.changed(state("leaving", 3));
    m.changed(state("standing", 3 + ASSEMBLE_S));
    expect(plays().map((p) => p.name)).toEqual(["blockPop", "buildDone"]);
  });

  it("is silent for a model stood at once (a reload) or one the AI gave up over", () => {
    const { m, deps } = setup();
    m.changed(state("empty"));
    m.changed(state("standing"));
    m.changed(state("thinking"));
    m.changed(state("standing"));
    m.changed(state("standing"));
    expect(deps.play).not.toHaveBeenCalled();
    expect(deps.wave).not.toHaveBeenCalled();
  });

  it("finishes once, however often the store repeats standing", () => {
    const { m, plays } = setup();
    flyIn(m);
    m.changed(state("standing", 99));
    expect(plays().filter((p) => p.name === "buildDone")).toHaveLength(1);
  });

  it("starts counting afresh for the next model", () => {
    const { m, plays } = setup();
    flyIn(m);
    flyIn(m, "standing");
    const rates = plays().flatMap((p) => (p.name === "blockPop" ? [p.rate] : []));
    expect(rates).toHaveLength(2 * plan.layers);
    expect(rates[plan.layers]).toBe(popRate(1));
  });
});

describe("Ezra's wave when a model stands", () => {
  it("lasts as long as his wave in the opening, so it fades in and out the same way", () => {
    expect(WAVE_S).toBe(INTRO_TIME + 0.8);
  });

  it("waves in Play on the Workshop", () => {
    const { m, deps } = setup();
    flyIn(m);
    expect(deps.wave).toHaveBeenCalledTimes(1);
    expect(deps.wave).toHaveBeenCalledWith(WAVE_S);
  });

  it("does not wave in the tour (he sits on the first island) or with reduced motion", () => {
    for (const world of [{ mode: "tour" as const }, { reducedMotion: true }]) {
      const { m, deps, plays } = setup(world);
      flyIn(m);
      expect(deps.wave, JSON.stringify(world)).not.toHaveBeenCalled();
      // the sounds play all the same
      expect(plays().filter((p) => p.name === "buildDone")).toHaveLength(1);
    }
  });
});
