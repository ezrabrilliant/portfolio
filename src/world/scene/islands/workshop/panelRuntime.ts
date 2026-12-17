import type { BuildResult, Status } from "./buildApi";
import { initialPanel, panelStep, type PanelEvent, type PanelState } from "./flow";
import type { Mine } from "./mine";
import type { ModelState, Source } from "./model";
import type { Cell, Recipe } from "./recipe";

/**
 * What the panel's runtime works with, injected so its tests need no network, canvas or storage: the build API
 * (buildApi.ts), the plinth's model store (model.ts), the visitor's own objects (mine.ts), the Improve it picture and two
 * clocks. WorkshopPanel.tsx passes the real ones.
 */
export interface PanelDeps {
  requestBuild(words: string): Promise<BuildResult>;
  requestImprove(words: string, recipe: Recipe, picture: string): Promise<BuildResult>;
  requestStatus(): Promise<Status | null>;
  model(): Pick<ModelState, "phase" | "recipe" | "cells">;
  subscribeModel(listener: () => void): () => void;
  think(words: string): void;
  show(recipe: Recipe, source: Source, words: string): void;
  stopThinking(): void;
  loadMine(): Mine[];
  /** Keeps `m`, in place of `replaces` when it is given (mine.ts addMine). */
  addMine(m: Mine, replaces: Mine | undefined): Mine[];
  /** paintPair's two views of `cells` as a PNG in base64 without its `data:` prefix, or null if it cannot be painted. */
  picture(cells: readonly Cell[]): string | null;
  /** performance.now(): when a request went out, for the progress bar. */
  now(): number;
  /** Date.now(): when an object was built, kept with it. */
  date(): number;
}

export interface PanelRuntime {
  /** The panel's state (a new object on every change, for useSyncExternalStore). */
  state(): PanelState;
  /** The visitor's own objects, newest first: read from storage on first use, then what each new build keeps. */
  mine(): Mine[];
  /** When the request now out went out (deps.now), so a reopened panel's progress bar carries on where it was. */
  askedAt(): number;
  subscribe(listener: () => void): () => void;
  /** Applies one event and performs what its transition asks for; returns whether anything changed. */
  dispatch(e: PanelEvent): boolean;
  /** Asks how things stand (builds left, or resting); it counts nothing on the server. */
  refreshStatus(): Promise<void>;
  /** A shelf item or one of the visitor's own objects: built at once from its recipe, with no request. */
  pick(source: "shelf" | "mine", recipe: Recipe, words: string): void;
}

/**
 * The Workshop panel's state and its requests, for the page's life and apart from the component: closing the panel
 * mid-request loses nothing (the answer still lands on the plinth and is kept), and reopening it shows where things are.
 * A request starts only on a transition into `asking` or `improving`, so a double submit (or a submit then Improve it)
 * can only ever make one. Whatever goes wrong while a request is out, it ends in a result: the panel is never left asking.
 */
export function createPanelRuntime(deps: PanelDeps): PanelRuntime {
  let panel: PanelState = initialPanel;
  let mine: Mine[] | null = null;
  /** The entry the last AI build kept: what an Improve it of that build replaces under "Yours". */
  let lastKept: Mine | undefined;
  let askedAt = 0;
  const listeners = new Set<() => void>();

  function dispatch(e: PanelEvent): boolean {
    const prev = panel;
    const next = panelStep(prev, e);
    if (next === prev) return false;
    const asks = next.view === "asking" && prev.view !== "asking";
    const improves = next.view === "improving" && prev.view !== "improving";
    if (asks || improves) askedAt = deps.now();
    panel = next;
    for (const l of listeners) l();
    if (asks) void ask(next.words);
    if (improves) void improve(next.words);
    return true;
  }

  /**
   * An AI answer lands: a recipe flies in and is kept as one of the visitor's own (an improved one in place of the build
   * it improves, so "Yours" does not hold both); anything else lets the plinth be.
   */
  function land(result: BuildResult, words: string, improving: boolean): void {
    if (result.kind === "built") {
      deps.show(result.recipe, "ai", words);
      const entry: Mine = { words, recipe: result.recipe, at: deps.date() };
      mine = deps.addMine(entry, improving ? lastKept : undefined);
      lastKept = entry;
    } else {
      deps.stopThinking();
    }
    dispatch({ type: "result", result });
  }

  /** Something threw on the way (a recipe show() could not take, say): the request ends as failed all the same. */
  function fail(): void {
    try {
      deps.stopThinking();
    } catch {
      // the plinth is beyond help; the panel must still move on
    }
    dispatch({ type: "result", result: { kind: "failed" } });
  }

  /** `asking`: the ghosts circle and the board shows the words while the AI works. */
  async function ask(words: string): Promise<void> {
    try {
      deps.think(words);
      land(await deps.requestBuild(words), words, false);
    } catch {
      fail();
    }
  }

  /** `improving`: the AI is shown a picture of what stands on the plinth (which stays while it works) and builds it again. */
  async function improve(words: string): Promise<void> {
    try {
      const { recipe, cells } = deps.model();
      const picture = recipe ? deps.picture(cells) : null;
      if (!recipe || !picture) {
        dispatch({ type: "result", result: { kind: "failed" } });
        return;
      }
      deps.think(words);
      land(await deps.requestImprove(words, recipe, picture), words, true);
    } catch {
      fail();
    }
  }

  // the model store says when the fly-in is over, whether or not the panel is open
  deps.subscribeModel(() => {
    if (panel.view === "assembling" && deps.model().phase === "standing") dispatch({ type: "assembled" });
  });

  return {
    state: () => panel,
    mine: () => (mine ??= deps.loadMine()),
    askedAt: () => askedAt,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch,
    async refreshStatus() {
      dispatch({ type: "status", status: await deps.requestStatus() });
    },
    pick(source, recipe, words) {
      const e: PanelEvent = { type: "pick", source };
      if (panelStep(panel, e) === panel) return; // a request is out or a model is flying in: nothing starts
      try {
        deps.show(recipe, source, words);
      } catch {
        return; // a recipe the plinth cannot take: the panel stays as it was rather than wait for a fly-in that never ends
      }
      dispatch(e);
    },
  };
}
