import { ASSEMBLE_S, LEAVE_S } from "./assembly";
import { voxelise, type Cell, type Recipe } from "./recipe";

/**
 * What stands on the Workshop's plinth, as a small listener store (like gold/progress.ts): the panel changes it with
 * think / show / stand / stopThinking, and BuildModel.tsx advances it every frame with tickModel and draws it.
 */

/** Where a model came from: the AI just now, the ready-made shelf, or the visitor's own earlier objects. */
export type Source = "ai" | "shelf" | "mine";
/**
 * `thinking`: the AI is working (a model already standing stays); `leaving`: the old model lifts and fades before
 * `assembling` the new one, which is then `standing`.
 */
export type ModelPhase = "empty" | "thinking" | "assembling" | "standing" | "leaving";
/**
 * The plinth's state. While `leaving`, recipe, cells, name, source and words are already the model that comes next.
 * `since` is when the phase began, on tickModel's clock (seconds).
 */
export interface ModelState {
  phase: ModelPhase;
  words: string;
  name: string;
  source: Source | null;
  recipe: Recipe | null;
  cells: Cell[];
  since: number;
}

type Listener = () => void;
const listeners = new Set<Listener>();
const EMPTY: ModelState = { phase: "empty", words: "", name: "", source: null, recipe: null, cells: [], since: 0 };
let state = EMPTY;
/** The last time tickModel was given: a change made between frames starts its phase then. */
let clock = 0;
/** The words that built the model on the plinth, for the board when thinking about other words stops. */
let builtWords = "";

function set(next: ModelState): void {
  state = next;
  for (const l of listeners) l();
}

/** The current state: a new object on every change, so it can be compared by identity (useSyncExternalStore). */
export function modelState(): ModelState {
  return state;
}

export function subscribeModel(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The AI is working on `words`; a model already on the plinth stays there meanwhile. */
export function think(words: string): void {
  set({ ...state, phase: "thinking", words, since: clock });
}

/** Builds `recipe` with the fly-in: a model on the plinth leaves first (one already leaving keeps going), then this assembles. */
export function show(recipe: Recipe, source: Source, words: string): void {
  const onPlinth = state.recipe !== null && state.phase !== "empty";
  const phase = onPlinth ? "leaving" : "assembling";
  // built first: a recipe that cannot be built throws here, leaving the board with the standing model's own words
  const { cells } = voxelise(recipe);
  builtWords = words;
  set({ phase, words, name: recipe.name, source, recipe, cells, since: state.phase === "leaving" ? state.since : clock });
}

/** Puts `recipe` on the plinth at once, with no animation (after a reload). */
export function stand(recipe: Recipe, source: Source, words: string): void {
  const { cells } = voxelise(recipe);
  builtWords = words;
  set({ phase: "standing", words, name: recipe.name, source, recipe, cells, since: clock });
}

/** The AI gave up or was cancelled: back to the model that stands there (with its own words), or to the empty plinth. */
export function stopThinking(): void {
  if (state.phase !== "thinking") return;
  set(state.recipe ? { ...state, phase: "standing", words: builtWords, since: clock } : { ...EMPTY, since: clock });
}

/** Moves leaving → assembling → standing once each phase's time is up; `now` is the caller's clock in seconds. */
export function tickModel(now: number): void {
  clock = now;
  let next = state;
  // each phase ends at since + its length, compared as sums so a clock read as that same sum is exactly on time
  if (next.phase === "leaving" && now >= next.since + LEAVE_S) next = { ...next, phase: "assembling", since: next.since + LEAVE_S };
  if (next.phase === "assembling" && now >= next.since + ASSEMBLE_S) next = { ...next, phase: "standing", since: next.since + ASSEMBLE_S };
  if (next !== state) set(next);
}

/**
 * What the chalkboard writes: the words in capitals, cut to 24 characters with an ellipsis, while a model is thinking,
 * coming or standing; null for an empty plinth, where the board keeps its own lines.
 */
export function chalkWords(s: ModelState): string | null {
  if (s.phase === "empty") return null;
  const words = s.words.trim().replace(/\s+/g, " ").toUpperCase();
  if (!words) return null;
  return words.length > 24 ? `${words.slice(0, 23).trimEnd()}…` : words;
}

/** Tests: an empty plinth, the clock at 0, and no listeners. */
export function resetModel(): void {
  state = EMPTY;
  clock = 0;
  builtWords = "";
  listeners.clear();
}
