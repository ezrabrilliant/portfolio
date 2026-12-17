import { describe, expect, it } from "vitest";
import type { BuildResult } from "./buildApi";
import { duck } from "./fixtures";
import { canImprove, initialPanel, panelStep, restingLine, restRecheck, validWords, type PanelEvent, type PanelState, type View } from "./flow";

const UNTIL = "2026-12-18T00:00:00.000Z";
const built: BuildResult = { kind: "built", recipe: duck, left: 4 };
const result = (r: BuildResult): PanelEvent => ({ type: "result", result: r });
const submit = (words = "a red dragon"): PanelEvent => ({ type: "submit", words });
const IMPROVE: PanelEvent = { type: "improve" };

/** The state after each event in turn, from `from`. */
const run = (from: PanelState, ...events: PanelEvent[]) => events.reduce(panelStep, from);
const at = (view: View, over: Partial<PanelState> = {}): PanelState => ({ ...initialPanel, view, ...over });
/** An AI build that has landed: Improve it is on offer. */
const doneAi = run(initialPanel, submit(), result(built), { type: "assembled" });

describe("validWords (the server's rule: trimmed, single spaces, 3 to 60 letters, digits, spaces and basic punctuation)", () => {
  it("tidies the words", () => {
    expect(validWords("  a   red  dragon ")).toBe("a red dragon");
    expect(validWords("a\tred\ndragon")).toBe("a red dragon");
  });

  it("refuses too short, too long and anything else", () => {
    for (const bad of ["ab", "  ab  ", "   ", "x".repeat(61), "<b>", `say "hi"`, "a;b", "dragon \u{1F409}"]) expect(validWords(bad), bad).toBeNull();
  });

  it("accepts 3 and 60 characters, basic punctuation, and any script", () => {
    for (const good of ["abc", "x".repeat(60), "Bob's red & blue (big) car, no. 2 - ok?!", "naïve café", "龍の置物"]) expect(validWords(good), good).toBe(good);
  });
});

describe("restingLine", () => {
  const now = Date.parse("2026-12-17T10:30:00.000Z");
  it("counts seconds for a short wait", () => {
    expect(restingLine(new Date(now + 8_000).toISOString(), now)).toBe("Back in 8 seconds");
    expect(restingLine(new Date(now + 7_200).toISOString(), now)).toBe("Back in 8 seconds");
    expect(restingLine(new Date(now + 1_000).toISOString(), now)).toBe("Back in 1 second");
  });

  it("counts minutes for a wait under an hour (a daily reset close at hand)", () => {
    expect(restingLine(new Date(now + 20 * 60_000).toISOString(), now)).toBe("Back in 20 minutes");
    expect(restingLine(new Date(now + 60_000).toISOString(), now)).toBe("Back in 1 minute");
  });

  it("says tomorrow for the next day's reset, and next month for the month's", () => {
    expect(restingLine(UNTIL, now)).toBe("Back tomorrow");
    expect(restingLine("2027-01-01T00:00:00.000Z", now)).toBe("Back next month");
  });

  it("says try again now once the time has passed, or when it cannot be read", () => {
    expect(restingLine(new Date(now - 1).toISOString(), now)).toBe("Try again now");
    expect(restingLine(new Date(now).toISOString(), now)).toBe("Try again now");
    expect(restingLine("soon", now)).toBe("Try again now");
  });
});

describe("restRecheck (when a short rest is over, the panel asks again)", () => {
  const now = Date.parse("2026-12-17T10:30:00.000Z");
  const ahead = (ms: number) => new Date(now + ms).toISOString();

  it("asks just after a short wait ends", () => {
    expect(restRecheck(ahead(8_000), now)).toBe(8_300);
    expect(restRecheck(ahead(59_000), now)).toBe(59_300);
  });

  it("waits at least a second, so a clock running ahead of the server's polls gently instead of at once", () => {
    expect(restRecheck(ahead(200), now)).toBe(1_000);
    expect(restRecheck(ahead(-5_000), now)).toBe(1_000);
  });

  it("does not poll through a daily or monthly rest, or an unreadable time", () => {
    expect(restRecheck(ahead(60_000), now)).toBeNull();
    expect(restRecheck(UNTIL, now)).toBeNull();
    expect(restRecheck("soon", now)).toBeNull();
  });

  it("each closed answer is a new resting object, even with the same time, so the panel's timer re-arms (finding 4)", () => {
    const closed: PanelEvent = { type: "status", status: { open: false, scope: "you", until: UNTIL } };
    const first = panelStep(initialPanel, closed);
    const second = panelStep(first, closed);
    expect(second.view).toBe("resting");
    expect(second.resting).toEqual(first.resting);
    expect(second.resting).not.toBe(first.resting);
  });

  it("a status that could not be read while resting is counted, a new state, so the timer tries again", () => {
    const resting = at("resting", { resting: { scope: "you", until: UNTIL } });
    const after = panelStep(resting, { type: "status", status: null });
    expect(after).not.toBe(resting);
    expect(after).toEqual({ ...resting, misses: 1 });
    // with nothing to wait out there is nothing to re-arm
    const bare = at("resting");
    expect(panelStep(bare, { type: "status", status: null })).toBe(bare);
  });

  it("backs off while status cannot be read: its five reads wait at least 1, 2, 4, 8 and 16 s, then it stops (M-9)", () => {
    const over = ahead(-5_000); // the rest is over by this clock; the server cannot be asked
    expect([0, 1, 2, 3, 4, 5, 6].map((misses) => restRecheck(over, now, misses))).toEqual([1_000, 2_000, 4_000, 8_000, 16_000, null, null]);
    // a rest that still has longer to run waits that out first
    expect(restRecheck(ahead(8_000), now, 2)).toBe(8_300);
    expect(restRecheck(ahead(8_000), now, 5)).toBeNull();
  });

  it("counts failed reads in a row; a read that works, a new rest or closing the panel starts the count again (M-9)", () => {
    const failed: PanelEvent = { type: "status", status: null };
    const resting = at("resting", { resting: { scope: "you", until: UNTIL } });
    const five = run(resting, failed, failed, failed, failed, failed);
    expect(five.misses).toBe(5);
    expect(panelStep(five, { type: "status", status: { open: false, scope: "you", until: UNTIL } })).toMatchObject({ view: "resting", misses: 0 });
    expect(panelStep(five, { type: "status", status: { open: true, left: 3 } })).toMatchObject({ view: "idle", misses: 0 });
    expect(panelStep(five, { type: "closed" })).toEqual({ ...five, misses: 0 });
    // a fresh rest from a build starts afresh too
    const asking = panelStep(at("idle", { misses: 3 }), submit());
    expect(panelStep(asking, result({ kind: "resting", scope: "you", until: UNTIL }))).toMatchObject({ view: "resting", misses: 0 });
    // closing with nothing counted changes nothing
    const idle = at("idle");
    expect(panelStep(idle, { type: "closed" })).toBe(idle);
  });
});

describe("panelStep", () => {
  it("starts idle, with nothing known", () => {
    expect(initialPanel).toEqual({ view: "idle", words: "", left: null, improved: false, source: null, resting: null, misses: 0 });
  });

  it("asks with valid words from idle, done, declined and failed, and keeps the tidied words", () => {
    for (const view of ["idle", "done", "declined", "failed"] as const) expect(panelStep(at(view), submit("  a  red dragon ")), view).toMatchObject({ view: "asking", words: "a red dragon" });
  });

  it("ignores words that are not valid, and a submit while resting", () => {
    const idle = at("idle");
    expect(panelStep(idle, submit("ab"))).toBe(idle);
    const resting = at("resting", { resting: { scope: "workshop", until: UNTIL } });
    expect(panelStep(resting, submit())).toBe(resting);
  });

  it("Review Focus 1: a second submit, or Improve it, while a request is out changes nothing (so starts no second request)", () => {
    const asking = panelStep(at("idle"), submit());
    expect(panelStep(asking, submit("a blue whale"))).toBe(asking);
    expect(panelStep(asking, IMPROVE)).toBe(asking);
    const improving = panelStep(doneAi, IMPROVE);
    expect(improving.view).toBe("improving");
    expect(panelStep(improving, IMPROVE)).toBe(improving);
    expect(panelStep(improving, submit())).toBe(improving);
    const assembling = panelStep(asking, result(built));
    expect(panelStep(assembling, submit())).toBe(assembling);
    expect(panelStep(assembling, IMPROVE)).toBe(assembling);
  });

  it("Review Focus 1: shelf chips and own objects do nothing while asking, improving or assembling", () => {
    for (const s of [panelStep(at("idle"), submit()), panelStep(doneAi, IMPROVE), at("assembling", { source: "shelf" })]) {
      expect(panelStep(s, { type: "pick", source: "shelf" }), s.view).toBe(s);
      expect(panelStep(s, { type: "pick", source: "mine" }), s.view).toBe(s);
      expect(panelStep(s, { type: "again" }), s.view).toBe(s);
    }
  });

  it("assembles a built recipe from the AI, with the builds left, then is done", () => {
    const assembling = run(at("idle", { left: 5 }), submit(), result(built));
    expect(assembling).toEqual({ view: "assembling", words: "a red dragon", left: 4, improved: false, source: "ai", resting: null, misses: 0 });
    expect(panelStep(assembling, { type: "assembled" })).toMatchObject({ view: "done", source: "ai", improved: false });
  });

  it("shows declined, failed and resting answers; a bad request counts as failed", () => {
    const asking = panelStep(at("idle", { left: 5 }), submit());
    expect(panelStep(asking, result({ kind: "declined" }))).toMatchObject({ view: "declined", left: 5 });
    expect(panelStep(asking, result({ kind: "failed" }))).toMatchObject({ view: "failed", left: 5 });
    expect(panelStep(asking, result({ kind: "bad" }))).toMatchObject({ view: "failed" });
    expect(panelStep(asking, result({ kind: "resting", scope: "you", until: UNTIL }))).toMatchObject({ view: "resting", resting: { scope: "you", until: UNTIL } });
  });

  it("Improve it: once, only for an AI build; it assembles the new one, and afterwards is gone", () => {
    const improving = panelStep(doneAi, IMPROVE);
    expect(improving).toMatchObject({ view: "improving", words: "a red dragon", source: "ai", improved: false });
    const assembling = panelStep(improving, result({ ...built, left: 3 }));
    expect(assembling).toMatchObject({ view: "assembling", source: "ai", improved: true, left: 3 });
    const done = panelStep(assembling, { type: "assembled" });
    expect(done).toMatchObject({ view: "done", improved: true });
    expect(panelStep(done, IMPROVE)).toBe(done);
    for (const source of ["shelf", "mine"] as const) {
      const shelfDone = at("done", { source });
      expect(panelStep(shelfDone, IMPROVE)).toBe(shelfDone);
    }
    for (const view of ["idle", "declined", "failed", "resting"] as const) {
      const s = at(view, { source: "ai" });
      expect(panelStep(s, IMPROVE)).toBe(s);
    }
  });

  it("an Improve it that does not build leaves the model standing: done, with Improve it gone", () => {
    const improving = panelStep(doneAi, IMPROVE);
    const outcomes: BuildResult[] = [{ kind: "declined" }, { kind: "failed" }, { kind: "bad" }];
    for (const r of outcomes) expect(panelStep(improving, result(r)), r.kind).toMatchObject({ view: "done", source: "ai", improved: true });
  });

  it("an Improve it refused for a rest is not spent: done, with Improve it still on offer to try after the wait (M-8)", () => {
    const improving = panelStep(doneAi, IMPROVE);
    const back = panelStep(improving, result({ kind: "resting", scope: "you", until: UNTIL }));
    expect(back).toMatchObject({ view: "done", source: "ai", improved: false });
    expect(canImprove(back)).toBe(true);
    expect(panelStep(back, IMPROVE).view).toBe("improving");
  });

  it("Improve it is not on offer with no builds left today, and pressing it anyway starts nothing (M-8)", () => {
    expect(canImprove(doneAi)).toBe(true);
    const spent = run(initialPanel, submit(), result({ ...built, left: 0 }), { type: "assembled" });
    expect(spent).toMatchObject({ view: "done", source: "ai", improved: false, left: 0 });
    expect(canImprove(spent)).toBe(false);
    expect(panelStep(spent, IMPROVE)).toBe(spent);
    // not known yet is not none
    expect(canImprove({ ...doneAi, left: null })).toBe(true);
    for (const s of [at("done", { source: "shelf" }), { ...doneAi, improved: true }, at("idle", { source: "ai" })]) expect(canImprove(s)).toBe(false);
  });

  it("ignores a result when no request is out", () => {
    for (const view of ["idle", "assembling", "done", "declined", "failed", "resting"] as const) {
      const s = at(view);
      expect(panelStep(s, result(built)), view).toBe(s);
    }
  });

  it("builds from the shelf or the visitor's own objects with no request, also while resting", () => {
    expect(panelStep(at("idle"), { type: "pick", source: "shelf" })).toMatchObject({ view: "assembling", source: "shelf", improved: false });
    expect(panelStep(doneAi, { type: "pick", source: "mine" })).toMatchObject({ view: "assembling", source: "mine", improved: false });
    expect(panelStep(at("resting", { resting: { scope: "workshop", until: UNTIL } }), { type: "pick", source: "shelf" })).toMatchObject({ view: "assembling", source: "shelf" });
  });

  it("is done only once assembling, and Build another goes back to idle", () => {
    const idle = at("idle");
    expect(panelStep(idle, { type: "assembled" })).toBe(idle);
    for (const view of ["done", "declined", "failed"] as const) expect(panelStep(at(view), { type: "again" }).view, view).toBe("idle");
  });

  it("status: open or closed decides idle or resting; null changes nothing outside a rest", () => {
    const idle = at("idle");
    expect(panelStep(idle, { type: "status", status: { open: true, left: 5 } })).toEqual({ ...idle, left: 5 });
    expect(panelStep(idle, { type: "status", status: { open: false, scope: "workshop", until: UNTIL } })).toMatchObject({ view: "resting", resting: { scope: "workshop", until: UNTIL } });
    const resting = at("resting", { resting: { scope: "you", until: UNTIL } });
    expect(panelStep(resting, { type: "status", status: { open: true, left: 2 } })).toEqual({ ...resting, view: "idle", left: 2, resting: null });
    expect(panelStep(idle, { type: "status", status: null })).toBe(idle);
    for (const s of [panelStep(at("idle"), submit()), doneAi, at("failed")]) expect(panelStep(s, { type: "status", status: null }), s.view).toBe(s);
  });

  it("status in any other view only updates the builds left", () => {
    for (const s of [panelStep(at("idle"), submit()), panelStep(doneAi, IMPROVE), at("assembling"), doneAi, at("declined"), at("failed")]) {
      expect(panelStep(s, { type: "status", status: { open: true, left: 1 } }), s.view).toEqual({ ...s, left: 1 });
      expect(panelStep(s, { type: "status", status: { open: false, scope: "you", until: UNTIL } }).view, s.view).toBe(s.view);
    }
  });

  it("Review Focus 2: closed and reopened mid-request, the panel still asks, and the answer still lands", () => {
    // closing only clears the count of failed status reads; reopening asks for the status, and neither may end the request
    const asking = run(at("idle", { left: 5 }), submit());
    expect(panelStep(asking, { type: "closed" })).toBe(asking);
    const reopened = panelStep(asking, { type: "status", status: { open: true, left: 5 } });
    expect(reopened).toMatchObject({ view: "asking", words: "a red dragon" });
    const landed = run(reopened, result(built), { type: "assembled" });
    expect(landed).toMatchObject({ view: "done", source: "ai", left: 4 });
    // the same for Improve it
    const improving = panelStep(doneAi, IMPROVE);
    const back = panelStep(improving, { type: "status", status: { open: false, scope: "you", until: UNTIL } });
    expect(back).toMatchObject({ view: "improving" });
    expect(run(back, result(built), { type: "assembled" })).toMatchObject({ view: "done", improved: true });
  });
});
