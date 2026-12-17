import { cleanRecipe, type Recipe } from "./recipe";

// The browser's side of the Workshop's three routes (server/buildProxy.js): one build, one Improve it, and how things
// stand. Every answer is read defensively and reduced to a small result the panel's reducer (flow.ts) understands, so
// nothing here ever throws and nothing the server sends reaches the page except a recipe rebuilt by cleanRecipe.

/** What one build or Improve it came to. `bad` is the server refusing the request itself (the panel treats it as failed). */
export type BuildResult =
  | { kind: "built"; recipe: Recipe; left: number }
  | { kind: "declined" }
  | { kind: "failed" }
  | { kind: "bad" }
  | { kind: "resting"; scope: "you" | "workshop"; until: string };

/** Whether the workshop takes builds now: open with the visitor's builds left today, or closed for them or for everyone until a time. */
export type Status = { open: true; left: number } | { open: false; scope: "you" | "workshop"; until: string };

/** Longer than the server's own 25 s AI deadline plus its ledger round trips, so the server's answer normally comes first. */
const BUILD_TIMEOUT_MS = 40_000;
/** Asking how things stand counts nothing and calls no AI: a status that takes longer than this is not coming. */
const STATUS_TIMEOUT_MS = 10_000;

const FAILED: BuildResult = { kind: "failed" };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const isScope = (v: unknown): v is "you" | "workshop" => v === "you" || v === "workshop";
const isTime = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));

/**
 * A signal that aborts after `ms`, and `done` to call once the request and its body are over. AbortSignal.timeout where
 * the browser has it; where it has not (Safari before 16), calling it would throw and every build would fail, so an
 * AbortController and a timer stand in, the timer cleared by `done` so it does not outlive the request.
 */
function deadline(ms: number): { signal: AbortSignal; done(): void } {
  if (typeof AbortSignal.timeout === "function") return { signal: AbortSignal.timeout(ms), done: () => {} };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

/** The body as JSON, or undefined when it is not (an HTML error page from a proxy, a cut-off answer). */
async function bodyOf(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

/** One POST to a build route, its answer reduced to a BuildResult. Never throws: a network error or timeout is `failed`. */
async function post(url: string, payload: object, fetchImpl: typeof fetch): Promise<BuildResult> {
  let limit: ReturnType<typeof deadline> | undefined;
  try {
    limit = deadline(BUILD_TIMEOUT_MS);
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: limit.signal,
    });
    if (res.status === 422) return { kind: "declined" };
    if (res.status === 400) return { kind: "bad" };
    if (res.status !== 200 && res.status !== 429) return FAILED;
    const body = await bodyOf(res);
    if (!isRecord(body)) return FAILED;
    if (res.status === 429) return isScope(body.scope) && isTime(body.until) ? { kind: "resting", scope: body.scope, until: body.until } : FAILED;
    const recipe = cleanRecipe(body.recipe);
    return recipe && isCount(body.left) ? { kind: "built", recipe, left: body.left } : FAILED;
  } catch {
    return FAILED;
  } finally {
    limit?.done();
  }
}

/** Asks the AI to build `prompt` (already checked with validWords). */
export function requestBuild(prompt: string, fetchImpl: typeof fetch = fetch): Promise<BuildResult> {
  return post("/api/build", { prompt }, fetchImpl);
}

/**
 * Asks the AI to look at its own result and build it again: `recipe` is what it built for `prompt`, `picture` a PNG of
 * that model in base64 without the `data:` prefix (picture.ts paintPair).
 */
export function requestImprove(prompt: string, recipe: Recipe, picture: string, fetchImpl: typeof fetch = fetch): Promise<BuildResult> {
  return post("/api/build/improve", { prompt, recipe, picture }, fetchImpl);
}

/** How things stand for this visitor, or null when that cannot be read (the panel then simply does not say). */
export async function requestStatus(fetchImpl: typeof fetch = fetch): Promise<Status | null> {
  let limit: ReturnType<typeof deadline> | undefined;
  try {
    limit = deadline(STATUS_TIMEOUT_MS);
    const res = await fetchImpl("/api/build", { method: "GET", signal: limit.signal });
    if (res.status !== 200) return null;
    const body = await bodyOf(res);
    if (!isRecord(body)) return null;
    if (body.open === true) return isCount(body.left) ? { open: true, left: body.left } : null;
    if (body.open === false) return isScope(body.scope) && isTime(body.until) ? { open: false, scope: body.scope, until: body.until } : null;
    return null;
  } catch {
    return null;
  } finally {
    limit?.done();
  }
}
