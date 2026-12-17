import { describe, expect, it, vi } from "vitest";
import type { BuildResult, Status } from "./buildApi";
import { duck, rocket } from "./fixtures";
import type { Mine } from "./mine";
import type { ModelPhase } from "./model";
import { createPanelRuntime, type PanelDeps } from "./panelRuntime";
import type { Cell, Recipe } from "./recipe";

const UNTIL = "2026-12-18T00:00:00.000Z";

/** A promise the test settles by hand: an answer from the server that has not come yet. */
function later<T>() {
  let settle!: (v: T) => void;
  let fail!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    settle = res;
    fail = rej;
  });
  return { promise, settle, fail };
}

/** Lets every pending promise callback run. */
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * A runtime over fakes: requests wait until the test answers them, and the model is a tiny store the test moves on. The
 * fake show() starts a fly-in, as the real one does; the test says when it is over with `phase("standing")`.
 */
function setup(over: Partial<PanelDeps> = {}) {
  const builds: ReturnType<typeof later<BuildResult>>[] = [];
  const improves: ReturnType<typeof later<BuildResult>>[] = [];
  const model = { phase: "empty" as ModelPhase, recipe: null as Recipe | null, cells: [] as Cell[] };
  const modelListeners = new Set<() => void>();
  const phase = (p: ModelPhase) => {
    model.phase = p;
    for (const l of modelListeners) l();
  };
  let stored: Mine[] = [];
  const deps: PanelDeps = {
    requestBuild: vi.fn(() => {
      const answer = later<BuildResult>();
      builds.push(answer);
      return answer.promise;
    }),
    requestImprove: vi.fn(() => {
      const answer = later<BuildResult>();
      improves.push(answer);
      return answer.promise;
    }),
    requestStatus: vi.fn(async (): Promise<Status | null> => ({ open: true, left: 6 })),
    model: () => model,
    subscribeModel: (l) => {
      modelListeners.add(l);
      return () => {
        modelListeners.delete(l);
      };
    },
    think: vi.fn(() => phase("thinking")),
    show: vi.fn((recipe: Recipe) => {
      model.recipe = recipe;
      model.cells = [{ x: 0, y: 0, z: 0, c: "#c0392b" }];
      phase("assembling");
    }),
    stopThinking: vi.fn(() => phase(model.recipe ? "standing" : "empty")),
    loadMine: vi.fn(() => stored),
    // as mine.ts does: newest first, and the entry it replaces (if any) gone
    addMine: vi.fn((m: Mine, replaces?: Pick<Mine, "at" | "words">) => (stored = [m, ...stored.filter((k) => !(replaces && k.at === replaces.at && k.words === replaces.words))])),
    picture: vi.fn(() => "PNG-BASE64"),
    now: () => 1234,
    date: () => 42,
    ...over,
  };
  const rt = createPanelRuntime(deps);
  return { rt, deps, builds, improves, model, phase };
}

const built = (recipe: Recipe = duck, left = 4): BuildResult => ({ kind: "built", recipe, left });

/** An AI build of "a sailboat" that has landed and stands: Improve it is on offer. */
async function standingAiBuild(over: Partial<PanelDeps> = {}) {
  const t = setup(over);
  t.rt.dispatch({ type: "submit", words: "a sailboat" });
  t.builds[0].settle(built());
  await flush();
  t.phase("standing");
  expect(t.rt.state()).toMatchObject({ view: "done", source: "ai", improved: false });
  return t;
}

describe("panel runtime: one request at a time (Review Focus 1)", () => {
  it("two quick submits make one request", () => {
    const { rt, deps } = setup();
    expect(rt.dispatch({ type: "submit", words: "  a   sailboat " })).toBe(true);
    expect(rt.dispatch({ type: "submit", words: "a red dragon" })).toBe(false);
    expect(deps.requestBuild).toHaveBeenCalledTimes(1);
    expect(deps.requestBuild).toHaveBeenCalledWith("a sailboat");
    expect(deps.think).toHaveBeenCalledTimes(1);
    expect(deps.think).toHaveBeenCalledWith("a sailboat");
    expect(rt.state()).toMatchObject({ view: "asking", words: "a sailboat" });
  });

  it("a submit then Improve it while asking makes one request", () => {
    const { rt, deps } = setup();
    rt.dispatch({ type: "submit", words: "a sailboat" });
    expect(rt.dispatch({ type: "improve" })).toBe(false);
    expect(deps.requestBuild).toHaveBeenCalledTimes(1);
    expect(deps.requestImprove).not.toHaveBeenCalled();
  });

  it("invalid words start nothing", () => {
    const { rt, deps } = setup();
    expect(rt.dispatch({ type: "submit", words: "ab" })).toBe(false);
    expect(deps.requestBuild).not.toHaveBeenCalled();
    expect(deps.think).not.toHaveBeenCalled();
  });

  it("a shelf pick or an own object while a request is out does nothing", () => {
    const { rt, deps } = setup();
    rt.dispatch({ type: "submit", words: "a sailboat" });
    rt.pick("shelf", rocket, "Rocket");
    rt.pick("mine", duck, "a duck");
    expect(deps.show).not.toHaveBeenCalled();
    expect(rt.state().view).toBe("asking");
  });

  it("notes when the request went out, for the progress bar", () => {
    const { rt } = setup();
    expect(rt.askedAt()).toBe(0);
    rt.dispatch({ type: "submit", words: "a sailboat" });
    expect(rt.askedAt()).toBe(1234);
  });
});

describe("panel runtime: answers", () => {
  it("a build that answers after the panel closed still lands: show, kept as the visitor's own, assembling then done", async () => {
    const { rt, deps, builds, phase } = setup();
    const panelListener = vi.fn();
    const close = rt.subscribe(panelListener);
    rt.dispatch({ type: "submit", words: "a sailboat" });
    close(); // the panel is closed: its component is gone, the request is not
    const calls = panelListener.mock.calls.length;

    builds[0].settle(built(duck, 4));
    await flush();
    expect(deps.show).toHaveBeenCalledWith(duck, "ai", "a sailboat");
    expect(deps.addMine).toHaveBeenCalledWith({ words: "a sailboat", recipe: duck, at: 42 }, undefined); // a new build replaces nothing
    expect(rt.mine()[0]).toEqual({ words: "a sailboat", recipe: duck, at: 42 });
    expect(rt.state()).toMatchObject({ view: "assembling", left: 4, source: "ai", improved: false });
    expect(deps.stopThinking).not.toHaveBeenCalled();

    phase("standing");
    expect(rt.state().view).toBe("done");
    expect(panelListener).toHaveBeenCalledTimes(calls);
  });

  const others: [BuildResult, string][] = [
    [{ kind: "declined" }, "declined"],
    [{ kind: "failed" }, "failed"],
    [{ kind: "resting", scope: "you", until: UNTIL }, "resting"],
    [{ kind: "bad" }, "failed"],
  ];
  for (const [result, view] of others) {
    it(`${result.kind} stops the thinking and leaves the plinth alone (view: ${view})`, async () => {
      const { rt, deps, builds } = setup();
      rt.dispatch({ type: "submit", words: "a sailboat" });
      builds[0].settle(result);
      await flush();
      expect(deps.stopThinking).toHaveBeenCalledTimes(1);
      expect(deps.show).not.toHaveBeenCalled();
      expect(deps.addMine).not.toHaveBeenCalled();
      expect(rt.state().view).toBe(view);
    });
  }

  it("a request that throws anyway ends as failed, never stuck asking", async () => {
    const { rt, deps, builds } = setup();
    rt.dispatch({ type: "submit", words: "a sailboat" });
    builds[0].fail(new Error("network"));
    await flush();
    expect(rt.state().view).toBe("failed");
    expect(deps.stopThinking).toHaveBeenCalled();
  });

  it("show() throwing on an odd recipe ends the build as failed instead of leaving the panel asking (finding 3)", async () => {
    const { rt, deps, builds } = setup({
      show: vi.fn(() => {
        throw new Error("odd recipe");
      }),
    });
    rt.dispatch({ type: "submit", words: "a sailboat" });
    builds[0].settle(built());
    await flush();
    expect(rt.state().view).toBe("failed");
    expect(deps.stopThinking).toHaveBeenCalled();
    expect(deps.addMine).not.toHaveBeenCalled();
    // and the panel is free again
    expect(rt.dispatch({ type: "submit", words: "a red dragon" })).toBe(true);
  });

  it("refreshStatus reads how things stand into the panel", async () => {
    const { rt, deps } = setup();
    await rt.refreshStatus();
    expect(deps.requestStatus).toHaveBeenCalledTimes(1);
    expect(rt.state()).toMatchObject({ view: "idle", left: 6 });
  });

  it("a status answer while asking keeps the view, and the build still lands (Review Focus 2)", async () => {
    const { rt, builds } = setup();
    rt.dispatch({ type: "submit", words: "a sailboat" });
    await rt.refreshStatus();
    expect(rt.state()).toMatchObject({ view: "asking", left: 6 });
    builds[0].settle(built(duck, 5));
    await flush();
    expect(rt.state()).toMatchObject({ view: "assembling", left: 5 });
  });
});

describe("panel runtime: Improve it", () => {
  it("sends the words, the recipe on the plinth and its picture", async () => {
    const { rt, deps, model } = await standingAiBuild();
    expect(rt.dispatch({ type: "improve" })).toBe(true);
    expect(deps.picture).toHaveBeenCalledWith(model.cells);
    expect(deps.think).toHaveBeenLastCalledWith("a sailboat");
    expect(deps.requestImprove).toHaveBeenCalledWith("a sailboat", duck, "PNG-BASE64");
    expect(rt.state().view).toBe("improving");
  });

  it("a better build flies in, takes the first one's place under Yours, and Improve it is spent", async () => {
    let clock = 100;
    const { rt, deps, improves, phase } = await standingAiBuild({ date: () => ++clock });
    const first = { words: "a sailboat", recipe: duck, at: 101 };
    expect(rt.mine()).toEqual([first]);
    rt.dispatch({ type: "improve" });
    improves[0].settle(built(rocket, 3));
    await flush();
    expect(deps.show).toHaveBeenLastCalledWith(rocket, "ai", "a sailboat");
    const better = { words: "a sailboat", recipe: rocket, at: 102 };
    expect(deps.addMine).toHaveBeenLastCalledWith(better, first);
    expect(rt.mine()).toEqual([better]);
    expect(rt.state()).toMatchObject({ view: "assembling", left: 3, improved: true });
    phase("standing");
    expect(rt.state()).toMatchObject({ view: "done", improved: true });
  });

  it("a new build after an improved one is kept beside it, replacing nothing", async () => {
    let clock = 100;
    const { rt, deps, builds, improves, phase } = await standingAiBuild({ date: () => ++clock });
    rt.dispatch({ type: "improve" });
    improves[0].settle(built(rocket, 3));
    await flush();
    phase("standing");
    rt.dispatch({ type: "again" });
    rt.dispatch({ type: "submit", words: "a lighthouse" });
    builds[1].settle(built(duck, 2));
    await flush();
    expect(deps.addMine).toHaveBeenLastCalledWith({ words: "a lighthouse", recipe: duck, at: 103 }, undefined);
    expect(rt.mine().map((m) => m.words)).toEqual(["a lighthouse", "a sailboat"]);
  });

  it("an Improve it the server would not take yet is on offer again, and replaces the first build when it lands", async () => {
    let clock = 100;
    const { rt, deps, improves } = await standingAiBuild({ date: () => ++clock });
    rt.dispatch({ type: "improve" });
    improves[0].settle({ kind: "resting", scope: "you", until: UNTIL });
    await flush();
    expect(rt.state()).toMatchObject({ view: "done", improved: false });
    expect(rt.dispatch({ type: "improve" })).toBe(true);
    improves[1].settle(built(rocket, 3));
    await flush();
    expect(deps.addMine).toHaveBeenLastCalledWith({ words: "a sailboat", recipe: rocket, at: 102 }, { words: "a sailboat", recipe: duck, at: 101 });
    expect(rt.mine()).toHaveLength(1);
  });

  it("a failed Improve it returns to done with the model untouched", async () => {
    const { rt, deps, improves, model } = await standingAiBuild();
    rt.dispatch({ type: "improve" });
    improves[0].settle({ kind: "failed" });
    await flush();
    expect(rt.state()).toMatchObject({ view: "done", improved: true, source: "ai" });
    expect(deps.show).toHaveBeenCalledTimes(1); // only the first build
    expect(deps.addMine).toHaveBeenCalledTimes(1);
    expect(deps.stopThinking).toHaveBeenCalledTimes(1);
    expect(model).toMatchObject({ phase: "standing", recipe: duck });
  });

  it("a picture that cannot be painted ends Improve it at once, with no request and no thinking", async () => {
    const { rt, deps } = await standingAiBuild({ picture: vi.fn(() => null) });
    vi.mocked(deps.think).mockClear();
    rt.dispatch({ type: "improve" });
    await flush();
    expect(deps.requestImprove).not.toHaveBeenCalled();
    expect(deps.think).not.toHaveBeenCalled();
    expect(rt.state()).toMatchObject({ view: "done", improved: true });
  });

  it("show() throwing on the improved recipe leaves the first build and Improve it spent", async () => {
    const { rt, deps, improves, model } = await standingAiBuild();
    vi.mocked(deps.show).mockImplementation(() => {
      throw new Error("odd recipe");
    });
    rt.dispatch({ type: "improve" });
    improves[0].settle(built(rocket));
    await flush();
    expect(rt.state()).toMatchObject({ view: "done", improved: true });
    expect(deps.addMine).toHaveBeenCalledTimes(1);
    expect(deps.stopThinking).toHaveBeenCalled();
    expect(model).toMatchObject({ phase: "standing", recipe: duck });
  });
});

describe("panel runtime: shelf, own objects and the end of the fly-in", () => {
  it("a shelf pick shows its recipe at once, with no request", () => {
    const { rt, deps } = setup();
    rt.pick("shelf", rocket, "Rocket");
    expect(deps.show).toHaveBeenCalledWith(rocket, "shelf", "Rocket");
    expect(deps.requestBuild).not.toHaveBeenCalled();
    expect(rt.state()).toMatchObject({ view: "assembling", source: "shelf" });
  });

  it("a pick whose recipe show() cannot take leaves the panel as it was, free to pick again", () => {
    const { rt, deps } = setup();
    vi.mocked(deps.show).mockImplementationOnce(() => {
      throw new Error("odd recipe");
    });
    const before = rt.state();
    rt.pick("mine", duck, "a duck");
    expect(rt.state()).toBe(before);
    rt.pick("shelf", rocket, "Rocket");
    expect(rt.state()).toMatchObject({ view: "assembling", source: "shelf" });
  });

  it("assembled fires once, when the model reaches standing", () => {
    const { rt, phase } = setup();
    rt.pick("mine", duck, "a duck");
    const panelListener = vi.fn();
    rt.subscribe(panelListener);
    phase("assembling");
    expect(rt.state().view).toBe("assembling");
    phase("standing");
    expect(rt.state()).toMatchObject({ view: "done", source: "mine" });
    phase("standing");
    expect(panelListener).toHaveBeenCalledTimes(1);
  });

  it("a model standing while the panel is not waiting for one changes nothing", () => {
    const { rt, phase } = setup();
    const before = rt.state();
    phase("standing");
    expect(rt.state()).toBe(before);
  });

  it("reads the visitor's own objects once, on first use", () => {
    const stored: Mine[] = [{ words: "a duck", recipe: duck, at: 1 }];
    const { rt, deps } = setup({ loadMine: vi.fn(() => stored) });
    expect(rt.mine()).toBe(stored);
    expect(rt.mine()).toBe(stored);
    expect(deps.loadMine).toHaveBeenCalledTimes(1);
  });
});
