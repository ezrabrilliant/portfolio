import type { BuildResult, Status } from "./buildApi";
import type { Source } from "./model";

// What the Workshop panel shows (spec §3, the states table), as a pure reducer: panelRuntime.ts performs the effects a
// transition asks for (a request on entering `asking` or `improving`, the model on a result) and WorkshopPanel.tsx renders
// the state. Only types are imported, so the server's tests can load this file to hold validWords to the server's rule.

/** One row of the spec's states table. */
export type View = "idle" | "asking" | "assembling" | "done" | "improving" | "declined" | "failed" | "resting";

export interface PanelState {
  view: View;
  /** The words of the last build asked for, tidied (what Improve it sends again). */
  words: string;
  /** Builds the visitor has left today, once the server has said. */
  left: number | null;
  /** The AI build on the plinth has had its Improve it (offered once per object). */
  improved: boolean;
  /** Where the model the panel last asked for came from. */
  source: Source | null;
  /** Who the workshop is resting for and until when, while it rests. */
  resting: { scope: "you" | "workshop"; until: string } | null;
}

export type PanelEvent =
  | { type: "submit"; words: string }
  | { type: "pick"; source: "shelf" | "mine" }
  | { type: "improve" }
  | { type: "result"; result: BuildResult }
  | { type: "assembled" }
  | { type: "again" }
  | { type: "status"; status: Status | null };

export const initialPanel: PanelState = { view: "idle", words: "", left: null, improved: false, source: null, resting: null };

/** Letters (any script), digits, spaces and basic punctuation: the server's rule (server/buildProxy.js PROMPT_CHARS). */
const PROMPT_CHARS = /^[\p{L}\p{N} ,.'!?&()-]+$/u;

/**
 * The words as the server will take them: trimmed, runs of whitespace made single spaces, 3 to 60 allowed characters;
 * null otherwise. The same rule as the server's, so the panel never sends what it would refuse (a parity test in
 * server/buildProxy.test.js holds the two together).
 */
export function validWords(raw: string): string | null {
  const text = raw.trim().replace(/\s+/g, " ");
  return text.length >= 3 && text.length <= 60 && PROMPT_CHARS.test(text) ? text : null;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * When a resting workshop takes builds again, from the server's `until`: seconds for the wait between a visitor's builds,
 * tomorrow for a daily limit (days are UTC, so within a day and a half), next month for the monthly one.
 */
export function restingLine(until: string, now: number): string {
  const wait = Date.parse(until) - now;
  if (!(wait > 0)) return "Try again now";
  if (wait < MINUTE) {
    const s = Math.ceil(wait / 1000);
    return `Back in ${s} ${s === 1 ? "second" : "seconds"}`;
  }
  if (wait < HOUR) {
    const m = Math.ceil(wait / MINUTE);
    return `Back in ${m} ${m === 1 ? "minute" : "minutes"}`;
  }
  return wait <= 36 * HOUR ? "Back tomorrow" : "Back next month";
}

/**
 * How long until the panel asks again whether a short rest (the seconds between one visitor's builds) is over: just after
 * it ends, and never sooner than a second, so a clock running ahead of the server's (or a status that could not be read)
 * polls gently. Null for a daily or monthly rest, or a time that cannot be read: those are not waited out with the panel
 * open.
 */
export function restRecheck(until: string, now: number): number | null {
  const wait = Date.parse(until) - now;
  if (!(wait < MINUTE)) return null;
  return Math.max(wait + 300, 1000);
}

/** A request is out or a model is flying in: nothing else may start until it lands. */
const busy = (v: View) => v === "asking" || v === "improving" || v === "assembling";

/**
 * The panel's next state. Anything a view does not take returns `s` itself, unchanged: the panel starts a request only
 * on a transition into `asking` or `improving`, so a second submit (or Improve it) while one is out starts nothing.
 */
export function panelStep(s: PanelState, e: PanelEvent): PanelState {
  switch (e.type) {
    case "submit": {
      if (s.view !== "idle" && s.view !== "done" && s.view !== "declined" && s.view !== "failed") return s;
      const words = validWords(e.words);
      return words ? { ...s, view: "asking", words } : s;
    }
    case "improve":
      return s.view === "done" && s.source === "ai" && !s.improved ? { ...s, view: "improving" } : s;
    case "result": {
      if (s.view !== "asking" && s.view !== "improving") return s; // no request is out: a stale answer
      const r = e.result;
      if (r.kind === "built") return { ...s, view: "assembling", left: r.left, source: "ai", improved: s.view === "improving", resting: null };
      // a second look that came to nothing leaves the first build standing, with Improve it spent
      if (s.view === "improving") return { ...s, view: "done", improved: true };
      if (r.kind === "resting") return { ...s, view: "resting", resting: { scope: r.scope, until: r.until } };
      return { ...s, view: r.kind === "declined" ? "declined" : "failed" };
    }
    case "pick":
      return busy(s.view) ? s : { ...s, view: "assembling", source: e.source, improved: false };
    case "assembled":
      return s.view === "assembling" ? { ...s, view: "done" } : s;
    case "again":
      return busy(s.view) || s.view === "idle" ? s : { ...s, view: "idle" };
    case "status": {
      const st = e.status;
      // not read (the network, the server): a rest stays as it was, but as a new object, so the panel's timer tries again
      if (st === null) return s.view === "resting" && s.resting ? { ...s, resting: { ...s.resting } } : s;
      if (s.view === "idle" || s.view === "resting") {
        return st.open ? { ...s, view: "idle", left: st.left, resting: null } : { ...s, view: "resting", resting: { scope: st.scope, until: st.until } };
      }
      return st.open ? { ...s, left: st.left } : s;
    }
  }
}
