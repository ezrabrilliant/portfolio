import { afterEach, describe, expect, it, vi } from "vitest";
import { requestBuild, requestImprove, requestStatus } from "./buildApi";
import { duck } from "./fixtures";
import { cleanRecipe } from "./recipe";

const UNTIL = "2026-12-18T00:00:00.000Z";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** A fetch that answers every call with a fresh copy of `body` (JSON unless it is a string) and `status`. */
function answering(body: unknown, status = 200) {
  return vi.fn<Fetch>(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
}
const failing = () =>
  vi.fn<Fetch>(async () => {
    throw new TypeError("Failed to fetch");
  });
const asFetch = (f: ReturnType<typeof vi.fn>) => f as unknown as typeof fetch;

describe("requestStatus", () => {
  it("reads an open workshop and the builds left", async () => {
    expect(await requestStatus(asFetch(answering({ open: true, left: 5 })))).toEqual({ open: true, left: 5 });
  });

  it("reads a closed workshop, who it is closed for and until when", async () => {
    expect(await requestStatus(asFetch(answering({ open: false, scope: "you", until: UNTIL })))).toEqual({ open: false, scope: "you", until: UNTIL });
    expect(await requestStatus(asFetch(answering({ open: false, scope: "workshop", until: UNTIL })))).toEqual({ open: false, scope: "workshop", until: UNTIL });
  });

  it("is null when the answer cannot be read: a 500, an HTML page, a strange shape or no network", async () => {
    expect(await requestStatus(asFetch(answering({ open: true, left: 5 }, 500)))).toBeNull();
    expect(await requestStatus(asFetch(answering("<html>")))).toBeNull();
    expect(await requestStatus(asFetch(answering({ open: true })))).toBeNull();
    expect(await requestStatus(asFetch(answering({ open: false, scope: "everyone", until: UNTIL })))).toBeNull();
    expect(await requestStatus(asFetch(answering({ open: false, scope: "you", until: "soon" })))).toBeNull();
    expect(await requestStatus(asFetch(failing()))).toBeNull();
  });

  it("asks GET /api/build", async () => {
    const f = answering({ open: true, left: 5 });
    await requestStatus(asFetch(f));
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0][0]).toBe("/api/build");
    expect(f.mock.calls[0][1]?.method ?? "GET").toBe("GET");
  });
});

describe("requestBuild and requestImprove", () => {
  it("a 200 with a usable recipe is built, with the recipe cleaned and the builds left", async () => {
    const sent = { ...duck, extra: "dropped", parts: [...duck.parts, { s: "blob", c: "red" }] };
    expect(await requestBuild("a duck", asFetch(answering({ recipe: sent, left: 4 })))).toEqual({ kind: "built", recipe: cleanRecipe(duck), left: 4 });
  });

  it("maps each answer to its kind: 422 declined, 400 bad, 429 resting, 502 and 500 failed", async () => {
    expect(await requestBuild("a duck", asFetch(answering({ error: "declined" }, 422)))).toEqual({ kind: "declined" });
    expect(await requestBuild("a duck", asFetch(answering({ error: "bad-request" }, 400)))).toEqual({ kind: "bad" });
    expect(await requestBuild("a duck", asFetch(answering({ error: "resting", scope: "you", until: UNTIL }, 429)))).toEqual({ kind: "resting", scope: "you", until: UNTIL });
    expect(await requestBuild("a duck", asFetch(answering({ error: "resting", scope: "workshop", until: UNTIL }, 429)))).toEqual({ kind: "resting", scope: "workshop", until: UNTIL });
    expect(await requestBuild("a duck", asFetch(answering({ error: "failed" }, 502)))).toEqual({ kind: "failed" });
    expect(await requestBuild("a duck", asFetch(answering({ error: "failed" }, 500)))).toEqual({ kind: "failed" });
  });

  it("anything it cannot read is failed: an HTML 200, no usable part, no builds left, a 429 page, no network", async () => {
    expect(await requestBuild("a duck", asFetch(answering("<html>")))).toEqual({ kind: "failed" });
    expect(await requestBuild("a duck", asFetch(answering({ recipe: { name: "x", features: [], parts: [] }, left: 3 })))).toEqual({ kind: "failed" });
    expect(await requestBuild("a duck", asFetch(answering({ recipe: duck })))).toEqual({ kind: "failed" });
    expect(await requestBuild("a duck", asFetch(answering("<html>", 429)))).toEqual({ kind: "failed" });
    expect(await requestBuild("a duck", asFetch(answering({ error: "resting", scope: "you" }, 429)))).toEqual({ kind: "failed" });
    expect(await requestBuild("a duck", asFetch(failing()))).toEqual({ kind: "failed" });
    expect(await requestImprove("a duck", duck, "iVBORw0KGgo", asFetch(failing()))).toEqual({ kind: "failed" });
  });

  it("posts exactly { prompt } to /api/build, as JSON, with a deadline", async () => {
    const f = answering({ recipe: duck, left: 4 });
    await requestBuild("a duck", asFetch(f));
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/build");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toStrictEqual({ prompt: "a duck" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("posts exactly { prompt, recipe, picture } to /api/build/improve", async () => {
    const f = answering({ recipe: duck, left: 3 });
    expect(await requestImprove("a duck", duck, "iVBORw0KGgo", asFetch(f))).toEqual({ kind: "built", recipe: duck, left: 3 });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/build/improve");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toStrictEqual({ prompt: "a duck", recipe: duck, picture: "iVBORw0KGgo" });
  });
});

describe("the deadline, with and without AbortSignal.timeout (Safari before 16 has none)", () => {
  const original = Object.getOwnPropertyDescriptor(AbortSignal, "timeout");
  afterEach(() => {
    if (original) Object.defineProperty(AbortSignal, "timeout", original);
    vi.useRealTimers();
  });
  const withoutTimeout = () => Object.defineProperty(AbortSignal, "timeout", { value: undefined, configurable: true, writable: true });
  // only the timers the fallback uses are faked: the Response bodies are read on the real event loop
  const fakeTimers = () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  /** A fetch that never answers, and fails as a real one does when its signal aborts. */
  const hanging = () =>
    vi.fn<Fetch>(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );

  it("uses AbortSignal.timeout where there is one: 40 s for a build, 10 s for the status", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    await requestBuild("a duck", asFetch(answering({ recipe: duck, left: 4 })));
    await requestStatus(asFetch(answering({ open: true, left: 5 })));
    expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([40_000, 10_000]);
    timeout.mockRestore();
  });

  it("without it, still builds, improves and reads the status, each with a signal, and leaves no timer behind", async () => {
    withoutTimeout();
    fakeTimers();
    const build = answering({ recipe: duck, left: 4 });
    expect(await requestBuild("a duck", asFetch(build))).toEqual({ kind: "built", recipe: duck, left: 4 });
    expect(build.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    expect(await requestImprove("a duck", duck, "iVBORw0KGgo", asFetch(answering({ recipe: duck, left: 3 })))).toEqual({ kind: "built", recipe: duck, left: 3 });
    const status = answering({ open: true, left: 5 });
    expect(await requestStatus(asFetch(status))).toEqual({ open: true, left: 5 });
    expect(status.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    expect(await requestBuild("a duck", asFetch(failing()))).toEqual({ kind: "failed" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("without it, a build that does not answer is given up after 40 s, and a status after 10 s", async () => {
    withoutTimeout();
    fakeTimers();
    let build: unknown = "pending";
    void requestBuild("a duck", asFetch(hanging())).then((r) => (build = r));
    let status: unknown = "pending";
    void requestStatus(asFetch(hanging())).then((r) => (status = r));
    await vi.advanceTimersByTimeAsync(9_999);
    expect(status).toBe("pending");
    await vi.advanceTimersByTimeAsync(1);
    expect(status).toBeNull();
    await vi.advanceTimersByTimeAsync(40_000 - 10_000 - 1);
    expect(build).toBe("pending");
    await vi.advanceTimersByTimeAsync(1);
    expect(build).toEqual({ kind: "failed" });
    expect(vi.getTimerCount()).toBe(0);
  });
});
