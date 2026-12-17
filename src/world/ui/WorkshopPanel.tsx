import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { playSfx } from "@/world/engine/audio/sfx";
import { sharedKeyboard } from "@/world/input/keyboard";
import { resetTouch } from "@/world/input/touch";
import { useWorld } from "@/world/state/store";
import { requestBuild, requestImprove, requestStatus } from "@/world/scene/islands/workshop/buildApi";
import { canImprove, restingLine, restRecheck, validWords } from "@/world/scene/islands/workshop/flow";
import { addMine, loadMine } from "@/world/scene/islands/workshop/mine";
import { modelState, show, stopThinking, subscribeModel, think, type Source } from "@/world/scene/islands/workshop/model";
import { createPanelRuntime } from "@/world/scene/islands/workshop/panelRuntime";
import { PAIR, PORTRAIT, paintPair, paintPortrait, pictureFileName } from "@/world/scene/islands/workshop/picture";
import type { Cell, Recipe } from "@/world/scene/islands/workshop/recipe";
import { keyboardInset, sheetToggled, sheetTucked } from "@/world/scene/islands/workshop/sheet";
import { SHELF } from "@/world/scene/islands/workshop/shelf";
import { loadCanvasFonts } from "@/world/scene/islands/shared/canvasFonts";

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

/**
 * Save picture: the model on the plinth as paintPortrait's 1024 × 1024 PNG, downloaded as `my-voxel-<name>.png`. The fonts
 * come first: a canvas draws the site's mark in its own font only once that is loaded, and in a system font before.
 */
async function savePicture(): Promise<void> {
  const { cells, name } = modelState();
  if (!cells.length) return;
  await loadCanvasFonts();
  const canvas = document.createElement("canvas");
  canvas.width = PORTRAIT.w;
  canvas.height = PORTRAIT.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  paintPortrait(ctx, cells);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = pictureFileName(name);
  document.body.append(link);
  link.click();
  link.remove();
  // the download has the bytes by then; a while later, so a slow browser is not cut off
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// The panel's state and requests (panelRuntime.ts) live for the page's life, apart from this component: closing the panel
// mid-request loses nothing, and reopening it shows where things are.
const panel = createPanelRuntime({
  requestBuild: (words) => requestBuild(words),
  requestImprove: (words, recipe, picture) => requestImprove(words, recipe, picture),
  requestStatus: () => requestStatus(),
  model: modelState,
  subscribeModel,
  think,
  show,
  stopThinking,
  loadMine,
  addMine,
  picture: pictureOf,
  now: () => performance.now(),
  date: () => Date.now(),
});
const refreshStatus = () => void panel.refreshStatus();
const modelName = () => modelState().name;

const SOURCE_LABEL: Record<Source, string> = { ai: "built just now", shelf: "from the shelf", mine: "built earlier" };
const leftLine = (n: number) => (n === 0 ? "No builds left today" : `${n} ${n === 1 ? "build" : "builds"} left today`);
/** A mouse or trackpad: focusing the input is welcome. On a phone it would pop the keyboard over the world unasked. */
const finePointer = () => window.matchMedia("(pointer: fine)").matches;
/** A finger: MobileControls puts the stick and Jump on screen, so in Play the panel tucks out of their way (sheet.ts). */
const coarsePointer = () => window.matchMedia("(pointer: coarse)").matches;

/**
 * The quiet bar while the AI works: it fills over 10 s, then waits. Its start is read once, when it appears, from when the
 * request went out, so a panel reopened mid-request picks the bar up where it was (and a re-render never moves it).
 */
function Progress() {
  const [delay] = useState(() => -Math.round(performance.now() - panel.askedAt()));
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
 * it, so a Play visitor can click the world and walk around the model. On a touch screen in Play it tucks down to its
 * title and status line above the stick and Jump until tapped or typed in (sheet.ts), and on any phone it rides above the
 * on-screen keyboard. Esc or × closes it, and so does leaving the Workshop (store closesWorkshop); a request goes on
 * regardless.
 */
export function WorkshopPanel() {
  const open = useWorld((s) => s.workshopOpen);
  const setOpen = useWorld((s) => s.setWorkshopOpen);
  const mode = useWorld((s) => s.mode);
  const state = useSyncExternalStore(panel.subscribe, panel.state);
  const kept = useSyncExternalStore(panel.subscribe, panel.mine);
  const name = useSyncExternalStore(subscribeModel, modelName);
  const [draft, setDraft] = useState("");
  const [touch] = useState(coarsePointer);
  /** The words field has the focus (an on-screen keyboard is up). */
  const [wordsFocused, setWordsFocused] = useState(false);
  /** The visitor tapped the tucked panel open; a build starting (or the panel closing) tucks it again. */
  const [opened, setOpened] = useState(false);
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
    // a touch that starts on the panel is the visitor using it (the phone sheet's chips scroll sideways): the tour's swipe
    // (useTourNav, on window) never sees it. Its scrolls stay in it too: the panel is an overscroll-contained scroller (CSS)
    const el = root.current;
    const keep = (e: TouchEvent) => e.stopPropagation();
    el?.addEventListener("touchstart", keep, { passive: true });
    el?.addEventListener("touchend", keep, { passive: true });
    // an on-screen keyboard shrinks the visible part of the page, not the window the panel is fixed to: lift the panel by
    // what the keyboard covers (CSS reads --workshop-kb), so the words field stays in view while typing
    const viewport = window.visualViewport;
    const lift = () => el?.style.setProperty("--workshop-kb", `${keyboardInset(window.innerHeight, viewport)}px`);
    lift();
    viewport?.addEventListener("resize", lift);
    viewport?.addEventListener("scroll", lift);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      el?.removeEventListener("touchstart", keep);
      el?.removeEventListener("touchend", keep);
      viewport?.removeEventListener("resize", lift);
      viewport?.removeEventListener("scroll", lift);
      setOpened(false);
      // closing takes the field with it, and WebKit fires no blur for that: a reopened panel starts with no focus
      setWordsFocused(false);
      // a reopened panel asks how things stand afresh, however many reads failed before (flow.ts restRecheck)
      panel.dispatch({ type: "closed" });
    };
  }, [open, setOpen]);

  // a view change can take away the focused control (the form, once a build lands): keep the focus in the panel, so the
  // next keys still belong to it instead of starting Play or walking Ezra off
  useLayoutEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    (input.current && finePointer() ? input.current : root.current)?.focus({ preventScroll: true });
  }, [open, state.view]);

  // a short rest (the seconds between one visitor's builds) ends by itself: ask again once it is over. Keyed on the resting
  // object, not its time: a server still saying "resting" with the same time (this clock runs ahead of its) is a new
  // object, so the timer re-arms instead of leaving the visitor on a panel with no input. A read that fails counts a miss,
  // which re-arms it too, later each time, until it stops after five (restRecheck)
  const resting = state.view === "resting" ? state.resting : null;
  const { misses } = state;
  useEffect(() => {
    if (!open || !resting) return;
    const delay = restRecheck(resting.until, Date.now(), misses);
    if (delay === null) return;
    const id = window.setTimeout(refreshStatus, delay);
    return () => window.clearTimeout(id);
  }, [open, resting, misses]);

  if (!open) return null;

  const { view } = state;
  const thinking = view === "asking" || view === "improving";
  const typing = thinking || view === "idle" || view === "declined" || view === "failed";
  const choosing = view === "idle" || view === "declined" || view === "failed" || view === "resting";
  const words = thinking ? state.words : draft;
  const valid = validWords(draft) !== null;
  const again = () => {
    if (!panel.dispatch({ type: "again" })) return;
    setDraft("");
    refreshStatus();
  };
  // Play on a touch screen: the panel tucks out of the stick's and Jump's way (sheet.ts); a build starting tucks it again
  const busy = thinking || view === "assembling";
  const tucked = sheetTucked({ play: mode === "play", touch, view, typing: wordsFocused, opened });
  const toggles = mode === "play" && touch && !busy;
  const pick = (source: "shelf" | "mine", recipe: Recipe, label: string) => {
    setOpened(false);
    panel.pick(source, recipe, label);
  };

  return (
    <section
      ref={root}
      className={tucked ? "workshop-panel workshop-panel--tucked" : "workshop-panel"}
      role="dialog"
      aria-label="Workshop"
      tabIndex={-1}
      onClick={(e) => {
        // tucked, a tap anywhere on it but × opens it
        if (tucked && toggles && e.target instanceof Element && !e.target.closest(".workshop-close")) setOpened(true);
      }}
    >
      <header className="workshop-head">
        <span className="workshop-title">Workshop</span>
        {toggles && (
          <button
            type="button"
            className="workshop-btn workshop-toggle"
            aria-expanded={!tucked}
            onClick={(e) => {
              e.stopPropagation();
              // hiding lets the keyboard go too (Safari keeps the field focused when a button is tapped); the blur may
              // fire nothing to clear the focus flag (WebKit, or a field already gone), so sheetToggled clears it
              if (!tucked) input.current?.blur();
              const next = sheetToggled(tucked);
              setOpened(next.opened);
              setWordsFocused(next.typing);
            }}
          >
            {tucked ? "Show" : "Hide"}
          </button>
        )}
        <button type="button" className="workshop-close" onClick={() => setOpen(false)} aria-label="Close the workshop">
          ×
        </button>
      </header>
      <div className="workshop-body">
        <div className="workshop-status" aria-live="polite">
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
              if (panel.dispatch({ type: "submit", words: draft })) setOpened(false);
            }}
          >
            <input
              ref={input}
              id="workshop-words"
              value={words}
              readOnly={thinking}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={() => setWordsFocused(true)}
              onBlur={() => setWordsFocused(false)}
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
            {canImprove(state) && (
              <button
                type="button"
                className="workshop-btn workshop-btn--go"
                onClick={() => {
                  if (panel.dispatch({ type: "improve" })) setOpened(false);
                }}
              >
                Improve it
              </button>
            )}
            <button type="button" className="workshop-btn" onClick={again}>
              Build another
            </button>
            <button type="button" className="workshop-btn" onClick={() => void savePicture().catch(() => undefined)}>
              Save picture
            </button>
          </div>
        )}
        {choosing && (
          <div className="workshop-group">
            <span className="workshop-label">From the shelf:</span>
            <div className="workshop-chips">
              {SHELF.map((item) => (
                <button key={item.id} type="button" className="workshop-chip" onClick={() => pick("shelf", item.recipe, item.label)}>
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
                <button key={`${m.at}-${i}`} type="button" className="workshop-chip workshop-chip--mine" onClick={() => pick("mine", m.recipe, m.words)}>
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
