import { cleanRecipe, type Recipe } from "./recipe";

/**
 * The visitor's own objects (spec, Claude's call 1): what the AI built for them, kept on their device only, newest first,
 * so they can rebuild one with no request and the plinth shows the newest after a reload. Storage may be missing,
 * blocked or full (like gold/progress.ts): then nothing is kept beyond what the caller holds.
 */
export interface Mine {
  /** The words the visitor typed (the chip shows them). */
  words: string;
  recipe: Recipe;
  /** When it was built, ms since the epoch. */
  at: number;
}

const KEY = "voxel.workshop.v1";
/** How many objects are kept (spec §3). */
const MAX = 8;

/** The browser's localStorage, or null where there is none or touching it throws (some blocked-storage settings). */
function storage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" && localStorage ? localStorage : null;
  } catch {
    return null;
  }
}

/** One stored entry rebuilt from its parts, or null when it cannot be used (storage can hold anything: old versions, edits). */
function cleanMine(raw: unknown): Mine | null {
  if (typeof raw !== "object" || raw === null) return null;
  const m = raw as Record<string, unknown>;
  const words = typeof m.words === "string" ? m.words.trim().slice(0, 60) : "";
  const recipe = cleanRecipe(m.recipe);
  const at = typeof m.at === "number" && Number.isFinite(m.at) ? m.at : null;
  return words && recipe && at !== null ? { words, recipe, at } : null;
}

/** The kept objects, newest first; an empty list when there are none or the stored value cannot be read. */
export function loadMine(): Mine[] {
  try {
    const raw = storage()?.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(list)) return [];
    const out: Mine[] = [];
    for (const entry of list) {
      const m = cleanMine(entry);
      if (m) out.push(m);
      if (out.length >= MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Keeps `m` as the newest object (the oldest beyond eight is dropped) and returns the list now kept, newest first.
 * `replaces` is the entry `m` takes the place of: Improve it's first attempt, which would otherwise stand beside its better
 * version under the same words and use a second of the eight places. It is found by its words and when it was built.
 */
export function addMine(m: Mine, replaces?: Pick<Mine, "at" | "words">): Mine[] {
  const kept = loadMine().filter((k) => !(replaces && k.at === replaces.at && k.words === replaces.words));
  const next = [m, ...kept].slice(0, MAX);
  try {
    storage()?.setItem(KEY, JSON.stringify(next));
  } catch {
    // a private window, blocked or full storage: the object still stands, it just will not be there after a reload
  }
  return next;
}
