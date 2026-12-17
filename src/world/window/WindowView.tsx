import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { setMuted } from "@/world/engine/audio/core";
import { isTypingTarget } from "@/world/input/keyboard";
import { useWorld } from "@/world/state/store";
import { COPY, countLine, leadLine } from "./copy";
import { readDebug } from "./debug";
import { windowFeed } from "./feed";
import { MARKER_MARGIN, placeMarker } from "./marker";
import type { MarkerPlace } from "./marker";
import { monitorOf, sampleWindow } from "./measure";
import type { Rect } from "./measure";
import { HEARTBEAT_MS, openChannel, outgoing, prune, receive } from "./peers";
import type { PeerTable } from "./peers";
import { POPUP_PREFIX, isWindowPopup, placeSecond, popupFeatures, popupUrl, readPlace } from "./popup";
// with its extension: on a case-insensitive disk (Windows, macOS) "./ScreenMap" would find screenMap.ts first
import { ScreenMap } from "./ScreenMap.tsx";
import type { MapHandle } from "./screenMap";
import "./window.css";

/** This window's name on the channel, and its popups' (a short random id). */
const newId = () => Math.random().toString(36).slice(2, 10);

/** Write a text only when it changes: the frame loop runs every frame, the text changes rarely. */
const setText = (el: Element | null, text: string) => {
  if (el && el.textContent !== text) el.textContent = text;
};
/** The same for `hidden`. */
const setHidden = (el: HTMLElement | SVGElement | null, hidden: boolean) => {
  if (el && el.hasAttribute("hidden") !== hidden) el.toggleAttribute("hidden", hidden);
};

const leave = () => useWorld.getState().setWindowView(false);

/**
 * A popup opened beside its opener moves and sizes itself to the place in its address, for browsers that ignore
 * `window.open`'s position (a few px off is left alone: the frames of the two windows differ that much).
 */
function takePlace(): void {
  const p = readPlace(window.location.search);
  if (!p) return;
  try {
    if (Math.abs(window.screenX - p.left) > 8 || Math.abs(window.screenY - p.top) > 8) window.moveTo(p.left, p.top);
    if (Math.abs(window.outerWidth - p.width) > 8 || Math.abs(window.outerHeight - p.height) > 8) window.resizeTo(p.width, p.height);
  } catch {
    // a browser that refuses: the window stays where it opened
  }
}

/**
 * Window view's own interface, over the world: the panel at the top left (title, lead line, how many windows are open,
 * the "Your screen" map, one note line, "Open a second window" and the way back), which folds to a pill; and the tag that
 * points at Ezra while he is outside this window. One frame loop writes all of it through refs from what WindowScene
 * publishes (feed.ts), and tells the other windows where this one is (peers.ts). Esc leaves. A window the button opened
 * starts folded, keeps quiet, and closes when Window view is left by any route.
 */
export default function WindowView() {
  const [popup] = useState(isWindowPopup);
  const [folded, setFolded] = useState(popup);
  const [id] = useState(newId);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const fold = useRef<HTMLButtonElement>(null);
  const lead = useRef<HTMLParagraphElement>(null);
  const count = useRef<HTMLParagraphElement>(null);
  const note = useRef<HTMLParagraphElement>(null);
  const map = useRef<MapHandle>(null);
  const tag = useRef<HTMLDivElement>(null);
  const tagText = useRef<HTMLSpanElement>(null);
  const arrow = useRef<SVGSVGElement>(null);
  // what the clicks hand the frame loop: the note after "Open a second window", and a focus to move after a fold
  const st = useRef({ note: null as string | null, refocus: false }).current;

  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("world-window");
    if (readDebug(window.location.search).bare) html.classList.add("world-window-bare");
    if (popup) {
      // this window only: the visitor's saved choice stays as it was for the window that opened it
      setMuted(true, false);
      takePlace();
    }

    const peers: PeerTable = new Map();
    let last: { rect: Rect; at: number } | null = null;
    /** Tell the others where this window is, in absolute screen px: when it changed, or at once when `force`d. */
    const send = (now: number, force: boolean) => {
      const f = windowFeed;
      // a hidden window has said goodbye, and is not counted until it shows again
      if (!f.live || document.hidden) return;
      const rect = { x: f.mon.x + f.target.x, y: f.mon.y + f.target.y, w: f.target.w, h: f.target.h };
      if (!force && !outgoing(last, rect, now)) return;
      channel.post({ kind: "rect", id, mon: f.mon.key, rect });
      last = { rect, at: now };
    };
    // a window not heard from before is answered at once, so it learns of this one without waiting for a heartbeat
    const channel = openChannel((m) => {
      if (receive(peers, m, performance.now(), id)) send(performance.now(), true);
    });
    const bye = () => channel.post({ kind: "bye", id });
    const onVisibility = () => (document.hidden ? bye() : send(performance.now(), true));
    const onKey = (e: KeyboardEvent) => {
      // the map owns Esc while it is open (it closes itself), and a text field keeps its own keys
      if (e.code !== "Escape" || useWorld.getState().mapOpen || isTypingTarget(e.target)) return;
      leave();
    };
    window.addEventListener("pagehide", bye);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keydown", onKey);
    // the frame loop slows or stops in a window the browser throttles; the heartbeat keeps this one counted meanwhile
    const beat = window.setInterval(() => send(performance.now(), true), HEARTBEAT_MS);

    const tools = document.querySelector(".hud-tools");
    const tagState = { text: "", size: { w: 0, h: 0 } };
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const f = windowFeed;
      if (!f.live || !root.current) return;
      setHidden(root.current, false);
      const now = performance.now();
      prune(peers, now);
      send(now, false);

      // read the boxes first, while the layout is still clean from the last frame, then write
      const avoid: Array<{ left: number; top: number; right: number; bottom: number }> = [];
      for (const el of [panel.current ?? pill.current, tools]) {
        const r = el?.getBoundingClientRect();
        if (r && r.width > 0) avoid.push(r);
      }

      setText(lead.current, leadLine(f));
      setText(count.current, countLine(peers.size + 1));
      const noteText = st.note ?? (f.zoomOff ? COPY.zoom : "");
      setText(note.current, noteText);
      setHidden(note.current, !noteText);
      if (st.refocus) {
        st.refocus = false;
        (pill.current ?? fold.current)?.focus();
      }

      // the other windows on this monitor, from its corner (a window on another monitor is counted, not drawn)
      const others: Rect[] = [];
      for (const p of peers.values())
        if (p.mon === f.mon.key) others.push({ x: p.rect.x - f.mon.x, y: p.rect.y - f.mon.y, w: p.rect.w, h: p.rect.h });
      map.current?.draw({ mon: f.mon, islands: f.islands, self: f.target, peers: others, ezra: f.ezra });

      // the tag, in this window's px: the picture shows the eased rectangle, so everything is taken from `shown`
      const el = tag.current;
      if (!el) return;
      const view = { w: window.innerWidth, h: window.innerHeight };
      const ezra = { x: f.ezra.x - f.shown.x, y: f.ezra.y - f.shown.y };
      const inWindow = others.map((r) => ({ x: r.x - f.shown.x, y: r.y - f.shown.y, w: r.w, h: r.h }));
      // placeMarker has no answer for a view smaller than the tag and its margins, or for Ezra nowhere
      const place = (): MarkerPlace =>
        Number.isFinite(ezra.x) && Number.isFinite(ezra.y) && view.w >= tagState.size.w + 2 * MARKER_MARGIN && view.h >= tagState.size.h + 2 * MARKER_MARGIN
          ? placeMarker({ ezra, view, size: tagState.size, others: inWindow, avoid })
          : { shown: false };
      let m = place();
      if (m.shown && (m.text !== tagState.text || el.hidden)) {
        // its size is measured only as it appears or its text changes, not every frame
        setText(tagText.current, m.text);
        tagState.text = m.text;
        setHidden(el, false);
        tagState.size = { w: el.offsetWidth, h: el.offsetHeight };
        m = place();
      }
      setHidden(el, !m.shown);
      if (!m.shown) return;
      el.style.transform = `translate(${Math.round(m.x)}px, ${Math.round(m.y)}px)`;
      if (arrow.current) arrow.current.style.transform = `rotate(${m.angle}rad)`;
    };
    let raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(beat);
      window.removeEventListener("pagehide", bye);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKey);
      bye();
      channel.close();
      html.classList.remove("world-window", "world-window-bare");
      // leaving by any route (the button, Esc, the panel, a map pick) closes a popup. Only when Window view is really
      // off: React's development double mount runs this cleanup with it still on
      if (popup && !useWorld.getState().windowView) window.close();
    };
  }, [id, popup, st]);

  const openSecond = () => {
    const f = windowFeed;
    // while the position is unknown the feed's monitor is this window itself: place it on the real screen instead
    const mon = f.live && f.posKnown ? f.mon : monitorOf(sampleWindow(window));
    const p = placeSecond({ left: window.screenX, top: window.screenY, width: window.outerWidth, height: window.outerHeight }, mon);
    const frame = { dw: window.outerWidth - window.innerWidth, dh: window.outerHeight - window.innerHeight };
    let opened: Window | null = null;
    try {
      opened = window.open(popupUrl(window.location.href, p), POPUP_PREFIX + id, popupFeatures(p, frame));
    } catch {
      opened = null;
    }
    st.note = !opened ? COPY.blocked : p.squeezed ? COPY.squeezed : null;
  };
  const setFold = (v: boolean) => {
    st.refocus = true;
    setFolded(v);
  };

  return createPortal(
    <div className="wv" ref={root} hidden>
      {folded ? (
        <button type="button" className="wv-pill" ref={pill} onClick={() => setFold(false)} title="Unfold" aria-expanded="false">
          {COPY.title}
        </button>
      ) : (
        <section className="wv-panel" ref={panel} aria-labelledby="wv-title">
          <header className="wv-head">
            <span className="wv-title" id="wv-title">
              {COPY.title}
            </span>
            <button type="button" className="wv-fold" ref={fold} onClick={() => setFold(true)} title="Fold" aria-label="Fold" aria-expanded="true">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M6 12h12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </button>
          </header>
          {/* the frame loop writes these */}
          <p className="wv-lead" ref={lead} />
          <p className="wv-count" ref={count} aria-live="polite" />
          <ScreenMap ref={map} />
          <p className="wv-note" ref={note} hidden />
          <div className="wv-actions">
            <button type="button" className="wv-btn wv-btn--go" onClick={openSecond}>
              {COPY.openSecond}
            </button>
            <button type="button" className="wv-btn" onClick={leave}>
              {popup ? COPY.close : COPY.back}
            </button>
          </div>
        </section>
      )}
      <div className="wv-marker" ref={tag} hidden aria-hidden="true">
        <svg className="wv-arrow" ref={arrow} viewBox="0 0 12 12" width="12" height="12">
          <path d="M1.5 6h8.5M6.5 2.5 10 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span ref={tagText} />
      </div>
    </div>,
    document.body,
  );
}
