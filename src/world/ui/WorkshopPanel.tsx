import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { playSfx } from "@/world/engine/audio/sfx";
import { sharedKeyboard } from "@/world/input/keyboard";
import { resetTouch } from "@/world/input/touch";
import { useWorld } from "@/world/state/store";
import { requestBuild, requestImprove, requestStatus, type BuildResult } from "@/world/scene/islands/workshop/buildApi";
import { initialPanel, panelStep, restingLine, validWords, type PanelEvent, type PanelState } from "@/world/scene/islands/workshop/flow";
import { addMine, loadMine, type Mine } from "@/world/scene/islands/workshop/mine";
import { modelState, show, stopThinking, subscribeModel, think, type Source } from "@/world/scene/islands/workshop/model";
import { PAIR, paintPair } from "@/world/scene/islands/workshop/picture";
import type { Cell, Recipe } from "@/world/scene/islands/workshop/recipe";
import { SHELF } from "@/world/scene/islands/workshop/shelf";

// The panel's state and its requests live here, outside the component, for the page's life: closing the panel mid-request
// loses nothing (the answer still lands on the plinth), and reopening it shows where things are.
let panel: PanelState = initialPanel;
/** The visitor's own objects, read from storage on first use and replaced by what addMine returns. */
let mine: Mine[] | null = null;
/** When the current request went out (performance.now()), so a reopened panel's progress bar carries on where it was. */
let askedAt = 0;
const listeners = new Set<() => void>();

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const panelNow = () => panel;
const mineNow = () => (mine ??= loadMine());
const modelName = () => modelState().name;

/**
 * Applies one event to the panel and performs what its transition asks for. Returns whether anything changed, so a caller
 * acts only on a transition it caused: a request starts only on entering `asking` or `improving`, so a double submit (or
 * a submit then Improve it) can only ever make one.
 */
function dispatch(e: PanelEvent): boolean {
  const prev = panel;
  const next = panelStep(prev, e);
  if (next === prev) return false;
  const asks = next.view === "asking" && prev.view !== "asking";
  const improves = next.view === "improving" && prev.view !== "improving";
  if (asks || improves) askedAt = performance.now();
  panel = next;
  for (const l of listeners) l();
  if (asks) void ask(next.words);
  if (improves) void improve(next.words);
  return true;
}

// The model store tells us when the fly-in is over, whether or not the panel is open.
subscribeModel(() => {
  if (panel.view === "assembling" && modelState().phase === "standing") dispatch({ type: "assembled" });
});

/** Asks how things stand (builds left, or resting); it counts nothing on the server. */
function refreshStatus(): void {
  void requestStatus().then((status) => dispatch({ type: "status", status }));
}

/** An AI answer lands: a recipe flies in and is kept as one of the visitor's own; anything else lets the plinth be. */
function land(result: BuildResult, words: string): void {
  if (result.kind === "built") {
    show(result.recipe, "ai", words);
    mine = addMine({ words, recipe: result.recipe, at: Date.now() });
  } else {
    stopThinking();
  }
  dispatch({ type: "result", result });
}

/** `asking`: the ghosts circle and the board shows the words while the AI works. */
async function ask(words: string): Promise<void> {
  think(words);
  land(await requestBuild(words), words);
}

/** The model as the AI sees it for Improve it: paintPair's two views, a PNG in base64 without its `data:` prefix. */
function pictureOf(cells: readonly Cell[]): string | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = PAIR.w;
    canvas.height = PAIR.h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    paintPair(ctx, cells);
    const url = canvas.toDataURL("image/png");
    const prefix = "data:image/png;base64,";
    return url.startsWith(prefix) ? url.slice(prefix.length) : null;
  } catch {
    return null;
  }
}

/** `improving`: the AI is shown a picture of what stands on the plinth (which stays while it works) and builds it again. */
async function improve(words: string): Promise<void> {
  const { recipe, cells } = modelState();
  const picture = recipe ? pictureOf(cells) : null;
  if (!recipe || !picture) {
    dispatch({ type: "result", result: { kind: "failed" } });
    return;
  }
  think(words);
  land(await requestImprove(words, recipe, picture), words);
}

/** A shelf item or one of the visitor's own objects: built at once from its stored recipe, with no request. */
function build(source: "shelf" | "mine", recipe: Recipe, words: string): void {
  if (dispatch({ type: "pick", source })) show(recipe, source, words);
}

const SOURCE_LABEL: Record<Source, string> = { ai: "built just now", shelf: "from the shelf", mine: "built earlier" };
const leftLine = (n: number) => (n === 0 ? "No builds left today" : `${n} ${n === 1 ? "build" : "builds"} left today`);
/** A mouse or trackpad: focusing the input is welcome. On a phone it would pop the keyboard over the world unasked. */
const finePointer = () => window.matchMedia("(pointer: fine)").matches;

/**
 * The quiet bar while the AI works: it fills over 10 s, then waits. Its start is read once, when it appears, from when the
 * request went out, so a panel reopened mid-request picks the bar up where it was (and a re-render never moves it).
 */
function Progress() {
  const [delay] = useState(() => -Math.round(performance.now() - askedAt));
  return (
    <div className="workshop-progress" aria-hidden="true">
      <span style={{ animationDelay: `${delay}ms` }} />
    </div>
  );
}

/**
 * The Workshop's build panel (spec §3), opened from the lectern: type a few words and the AI builds them on the plinth,
 * or take a ready-made object from the shelf or one of your own. Not a modal: the world stays visible and live, the panel
 * sits bottom-left (a bottom sheet on phones) clear of the plinth, and keys are swallowed only while the focus is inside
 * it, so a Play visitor can click the world and walk around the model. Esc or × closes it; a request goes on regardless.
 */
export function WorkshopPanel() {
  const open = useWorld((s) => s.workshopOpen);
  const setOpen = useWorld((s) => s.setWorkshopOpen);
  const state = useSyncExternalStore(subscribe, panelNow);
  const kept = useSyncExternalStore(subscribe, mineNow);
  const name = useSyncExternalStore(subscribeModel, modelName);
  const [draft, setDraft] = useState("");
  const root = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // the panel sweeps open and, mirrored, closed (as the bot chat)
  useEffect(() => {
    if (!open) return;
    playSfx("uiOpen");
    return () => playSfx("uiClose");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    sharedKeyboard.release();
    resetTouch();
    refreshStatus();
    if (finePointer()) input.current?.focus({ preventScroll: true });
    // keys typed in the panel stay in it (the world's listeners, window and bubble, never see them); keys elsewhere still
    // walk Ezra. Esc closes it from anywhere, unless the map or the bot chat is open over it and takes that Esc
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        const s = useWorld.getState();
        if (s.mapOpen || s.botOpen) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        return;
      }
      if (e.target instanceof Node && root.current?.contains(e.target)) e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, setOpen]);

  // a view change can take away the focused control (the form, once a build lands): keep the focus in the panel, so the
  // next keys still belong to it instead of starting Play or walking Ezra off
  useLayoutEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    (input.current && finePointer() ? input.current : root.current)?.focus({ preventScroll: true });
  }, [open, state.view]);

  // a short rest (the seconds between one visitor's builds) ends by itself: ask again once it is over
  const until = state.view === "resting" ? state.resting?.until : undefined;
  useEffect(() => {
    if (!open || !until) return;
    const wait = Date.parse(until) - Date.now();
    if (!(wait < 60_000)) return;
    const id = window.setTimeout(refreshStatus, Math.max(0, wait) + 300);
    return () => window.clearTimeout(id);
  }, [open, until]);

  if (!open) return null;

  const { view } = state;
  const thinking = view === "asking" || view === "improving";
  const typing = thinking || view === "idle" || view === "declined" || view === "failed";
  const choosing = view === "idle" || view === "declined" || view === "failed" || view === "resting";
  const words = thinking ? state.words : draft;
  const valid = validWords(draft) !== null;
  const again = () => {
    if (!dispatch({ type: "again" })) return;
    setDraft("");
    refreshStatus();
  };

  return (
    <section ref={root} className="workshop-panel" role="dialog" aria-label="Workshop" tabIndex={-1}>
      <header className="workshop-head">
        <span className="workshop-title">Workshop</span>
        <button type="button" className="workshop-close" onClick={() => setOpen(false)} aria-label="Close the workshop">
          ×
        </button>
      </header>
      <div className="workshop-body">
        <div aria-live="polite">
          {view === "idle" && <p className="workshop-lead">Type a thing. The world builds it.</p>}
          {thinking && <p className="workshop-lead">Thinking about {state.words}…</p>}
          {(view === "assembling" || view === "done") && <p className="workshop-lead workshop-name">{name}</p>}
          {view === "done" && state.source && <p className="workshop-tag">{SOURCE_LABEL[state.source]}</p>}
          {view === "declined" && <p className="workshop-lead">I'd rather not build that one. Try something else.</p>}
          {view === "failed" && <p className="workshop-lead">That one fell apart. Try again?</p>}
          {view === "resting" && (
            <>
              <p className="workshop-lead">The workshop is resting.</p>
              {state.resting && <p className="workshop-tag">{restingLine(state.resting.until, Date.now())}</p>}
            </>
          )}
        </div>
        {thinking && <Progress />}
        {typing && (
          <form
            className="workshop-ask"
            onSubmit={(e) => {
              e.preventDefault();
              dispatch({ type: "submit", words: draft });
            }}
          >
            <input
              ref={input}
              id="workshop-words"
              value={words}
              readOnly={thinking}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="a red dragon"
              aria-label="What should the world build?"
              autoComplete="off"
              maxLength={60}
              enterKeyHint="go"
            />
            <button type="submit" className="workshop-btn workshop-btn--go" disabled={thinking || !valid}>
              Build
            </button>
          </form>
        )}
        {typing && !thinking && draft.trim() !== "" && !valid && <p className="workshop-hint">3 to 60 letters, numbers and simple punctuation.</p>}
        {view === "done" && (
          <div className="workshop-actions">
            {state.source === "ai" && !state.improved && (
              <button type="button" className="workshop-btn workshop-btn--go" onClick={() => dispatch({ type: "improve" })}>
                Improve it
              </button>
            )}
            <button type="button" className="workshop-btn" onClick={again}>
              Build another
            </button>
          </div>
        )}
        {choosing && (
          <div className="workshop-group">
            <span className="workshop-label">From the shelf:</span>
            <div className="workshop-chips">
              {SHELF.map((item) => (
                <button key={item.id} type="button" className="workshop-chip" onClick={() => build("shelf", item.recipe, item.label)}>
                  <span className="workshop-swatch" style={{ background: item.chip }} aria-hidden="true" />
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {choosing && kept.length > 0 && (
          <div className="workshop-group">
            <span className="workshop-label">Yours:</span>
            <div className="workshop-chips">
              {kept.map((m, i) => (
                <button key={`${m.at}-${i}`} type="button" className="workshop-chip workshop-chip--mine" onClick={() => build("mine", m.recipe, m.words)}>
                  {m.words}
                </button>
              ))}
            </div>
          </div>
        )}
        {typing && <p className="workshop-note">Your words go to Google's Gemini to design the object. Nothing private.</p>}
        {state.left !== null && view !== "resting" && <p className="workshop-left">{leftLine(state.left)}</p>}
      </div>
    </section>
  );
}
