// The Workshop's ledger: it decides whether one more call to Gemini is allowed, so the site's AI bill can never pass the
// owner's budget. Every call asks `take` first. It refuses in a fixed order (the month's money, the day's total, the
// visitor's own day, the visitor's pause between calls), and otherwise counts the call and reserves $0.025 against the
// month. When the call returns, `settle` swaps that reservation for what it really cost.
//
// A declined or failed call gives its build back, but not its attempt: the day and each visitor also count every call
// taken, and stop at three times their builds. Without that, calls a visitor can have declined at will (and their real
// cost still lands on the month) would never meet a daily cap, and one visitor could spend the month in one sitting.
//
// This file is only the rules. Where the numbers are kept is `storage`, which in production is a Cloudflare Durable
// Object's `state.storage` (async get/put of structured-cloned values) and in development and tests `memoryStorage()`.
// Nothing is held between calls: each one reads the whole record, changes it and writes it back, so the same code works
// whichever instance of the Durable Object wakes up.
//
// Money is counted in whole millionths of a dollar. Decimal dollars drift when added (0.1 + 0.2), and a cap that can drift
// is a cap that can be passed.

/** Limits used when the environment does not set them. `monthUsd` is in dollars. */
export const DEFAULT_LIMITS = Object.freeze({ perVisitorDay: 6, perDay: 25, monthUsd: 0.8 });
/** The shortest pause between one visitor's calls. */
export const GAP_MS = 8000;
/** What `take` sets aside for a call until `settle` learns the real cost. A call can cost at most about $0.022. */
export const RESERVE_USD = 0.025;

/** How many calls the day and each visitor may take, given back or not, as a multiple of their builds. */
const TRIES_PER_BUILD = 3;

const DAY_MS = 86_400_000;
const MICRO = 1_000_000;
const toMicro = (usd) => Math.round(usd * MICRO);
const RESERVE_MICRO = toMicro(RESERVE_USD);
/** The one key the whole record lives under, so that every change is a single atomic write. */
const KEY = "ledger";

const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
const monthOf = (t) => new Date(t).toISOString().slice(0, 7);
const nextMidnight = (t) => new Date((Math.floor(t / DAY_MS) + 1) * DAY_MS).toISOString();
/** Date.UTC rolls month 12 over into January of the next year. */
const nextMonthStart = (t) => {
  const d = new Date(t);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString();
};

/**
 * Reads a limit from an environment value. Only plain digits count: `Number()` would take "" as 0 and "1e3" as 1000,
 * and a typo must never quietly change how much money may be spent. Zero is allowed, as a way to switch the workshop off.
 * @param {unknown} raw A string, or a number (wrangler variables may be either).
 * @param {RegExp} pattern What the text must look like.
 * @param {number} fallback
 */
function limit(raw, pattern, fallback) {
  if (typeof raw !== "string" && typeof raw !== "number") return fallback;
  const text = String(raw).trim();
  if (!pattern.test(text)) return fallback;
  const n = Number(text);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * The limits for this deployment: `BUILD_PER_VISITOR_DAY`, `BUILD_PER_DAY` (whole numbers) and `BUILD_MONTH_USD` (dollars).
 * Anything missing or not a plain non-negative number falls back to its default.
 * @param {Record<string, unknown> | undefined} env
 * @returns {{ perVisitorDay: number, perDay: number, monthUsd: number }}
 */
export function limitsFromEnv(env) {
  const e = env ?? {};
  const count = /^\d{1,9}$/;
  return {
    perVisitorDay: limit(e.BUILD_PER_VISITOR_DAY, count, DEFAULT_LIMITS.perVisitorDay),
    perDay: limit(e.BUILD_PER_DAY, count, DEFAULT_LIMITS.perDay),
    monthUsd: limit(e.BUILD_MONTH_USD, /^\d+(\.\d+)?$/, DEFAULT_LIMITS.monthUsd),
  };
}

/**
 * Who a visitor is, without keeping their address: the first 16 hex characters of SHA-256 of the day and the address.
 * The day is part of it, so the same person is a stranger again tomorrow and nothing links one day to the next.
 * @param {string} ip
 * @param {string} day Today in UTC, "YYYY-MM-DD".
 * @returns {Promise<string>}
 */
export async function visitorId(ip, day) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${day}|${ip}`));
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

const HEX_GROUP = /^[0-9a-f]{1,4}$/i;

/**
 * The part of an address that is one visitor. An IPv6 visitor is given a whole /64 (their own network), and can take any
 * address in it at will, so for IPv6 that is the /64: its first four groups, `::` expanded, written one way. Anything else
 * (IPv4, an IPv4 address written in IPv6 form, "unknown", or a value that is not well-formed) is used as it is.
 * @param {string} ip
 * @returns {string}
 */
export function addressKey(ip) {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const halves = ip.split("::");
  if (halves.length > 2) return ip;
  const part = (s) => (s === "" ? [] : s.split(":"));
  const head = part(halves[0]);
  const tail = halves.length === 2 ? part(halves[1]) : [];
  const missing = 8 - head.length - tail.length;
  // without `::` there must be eight groups; with it, `::` stands for at least one
  if (halves.length === 1 ? missing !== 0 : missing < 1) return ip;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (!groups.every((g) => HEX_GROUP.test(g))) return ip;
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/**
 * A Map-backed storage for development and tests. It copies values in and out, as a Durable Object's storage does, so a
 * test cannot pass by sharing an object the real storage would have cloned.
 * @returns {{ get(key: string): Promise<any>, put(key: string, value: any): Promise<void> }}
 */
export function memoryStorage() {
  const map = new Map();
  return {
    async get(key) {
      return map.has(key) ? structuredClone(map.get(key)) : undefined;
    },
    async put(key, value) {
      map.set(key, structuredClone(value));
    },
  };
}

/**
 * The record as it stands at time `t`: the month's figures are dropped when the month has changed, and the day's when the
 * day has. The record is
 *   month, settled (micro-dollars spent), seq (tickets given this month), reserved: Map<ticket, { micro, visitor, day }>
 *   day, total (calls counted today), tries (calls taken today), visitors: Map<id, { count, last, tries }>
 * Reservations live with the month, not the day, because their money counts until they are settled, midnight or not.
 * A record written before attempts were counted has no `tries`: read it as none yet (`?? 0` wherever it is read), never
 * as NaN, which no comparison would ever stop.
 */
function current(stored, t) {
  let s = stored ?? {};
  const month = monthOf(t);
  const day = dayOf(t);
  if (s.month !== month) s = { ...s, month, settled: 0, seq: 0, reserved: new Map() };
  if (s.day !== day) s = { ...s, day, total: 0, tries: 0, visitors: new Map() };
  return s;
}

/**
 * The first of the four checks that fails, as the refusal to hand back, or null when the call may go ahead. The day and
 * the visitor each stop at their builds counted, or at three times that in calls taken (given back or not).
 */
function refusal(s, visitor, t, limits) {
  let spent = s.settled;
  for (const r of s.reserved.values()) spent += r.micro;
  if (spent + RESERVE_MICRO > toMicro(limits.monthUsd)) return { ok: false, scope: "workshop", until: nextMonthStart(t) };
  if (s.total >= limits.perDay || (s.tries ?? 0) >= limits.perDay * TRIES_PER_BUILD) return { ok: false, scope: "workshop", until: nextMidnight(t) };
  const v = s.visitors.get(visitor);
  if ((v?.count ?? 0) >= limits.perVisitorDay || (v?.tries ?? 0) >= limits.perVisitorDay * TRIES_PER_BUILD) {
    return { ok: false, scope: "you", until: nextMidnight(t) };
  }
  if (v && t - v.last < GAP_MS) return { ok: false, scope: "you", until: new Date(v.last + GAP_MS).toISOString() };
  return null;
}

/**
 * @param {object} deps
 * @param {{ get(key: string): Promise<any>, put(key: string, value: any): Promise<void> }} deps.storage
 * @param {() => number} [deps.now]
 * @param {Partial<{ perVisitorDay: number, perDay: number, monthUsd: number }>} [deps.limits] Any left out is its default.
 * @returns {{
 *   take(visitor: string): Promise<{ ok: true, ticket: string, left: number } | { ok: false, scope: "you" | "workshop", until: string }>,
 *   peek(visitor: string): Promise<{ ok: true, left: number } | { ok: false, scope: "you" | "workshop", until: string }>,
 *   settle(ticket: string, outcome: { usd: number | null, counted: boolean }): Promise<void>,
 * }}
 */
export function createLedger({ storage, now = Date.now, limits = DEFAULT_LIMITS }) {
  // a limit left out would compare as undefined (or NaN), and no comparison with that ever refuses: it is its default
  limits = { ...DEFAULT_LIMITS, ...limits };
  // A Durable Object runs one request at a time, but the development server does not: two requests could both read the
  // record before either writes it back, and the cap would be passed. This queue makes the three methods take turns. It
  // holds no data, only the order.
  let queue = Promise.resolve();
  const inTurn = (job) => {
    const run = queue.then(job);
    queue = run.catch(() => {});
    return run;
  };

  return {
    /**
     * Asks permission for one call. If it is given, the call is counted (as a build and as an attempt) and $0.025 is
     * reserved until `settle`. `left` is the visitor's remaining calls today after this one. A reservation never settled
     * stays counted.
     * @param {string} visitor
     */
    take: (visitor) =>
      inTurn(async () => {
        const t = now();
        const s = current(await storage.get(KEY), t);
        const no = refusal(s, visitor, t, limits);
        if (no) return no;
        const ticket = `${s.month}.${s.seq + 1}`; // the month is in it, so a ticket of last month can never match this month's
        const was = s.visitors.get(visitor);
        const count = (was?.count ?? 0) + 1;
        s.seq += 1;
        s.total += 1;
        s.tries = (s.tries ?? 0) + 1;
        s.visitors.set(visitor, { count, last: t, tries: (was?.tries ?? 0) + 1 });
        s.reserved.set(ticket, { micro: RESERVE_MICRO, visitor, day: s.day });
        await storage.put(KEY, s);
        return { ok: true, ticket, left: limits.perVisitorDay - count };
      }),

    /**
     * What `take` would answer right now, without counting or reserving anything.
     * @param {string} visitor
     */
    peek: (visitor) =>
      inTurn(async () => {
        const t = now();
        const s = current(await storage.get(KEY), t);
        return refusal(s, visitor, t, limits) ?? { ok: true, left: limits.perVisitorDay - (s.visitors.get(visitor)?.count ?? 0) };
      }),

    /**
     * Ends a take. The ticket's reservation is replaced by `usd`, or kept as spent when `usd` is null or not a usable
     * number (the cost is unknown, and Google may still bill it). When `counted` is false the visitor's call and the day's
     * call are given back; the pause between the visitor's calls still applies, and the attempt stays counted. A ticket
     * that is unknown, already settled or from an earlier month is ignored.
     * @param {string} ticket
     * @param {{ usd: number | null, counted: boolean }} outcome
     */
    settle: (ticket, outcome) =>
      inTurn(async () => {
        const s = current(await storage.get(KEY), now());
        const r = s.reserved.get(ticket);
        if (!r) return;
        s.reserved.delete(ticket);
        const usd = outcome?.usd;
        s.settled += typeof usd === "number" && Number.isFinite(usd) && usd >= 0 ? toMicro(usd) : r.micro;
        // Only today's own calls can be given back: a call from before midnight was counted on a day already cleared.
        if (outcome?.counted === false && r.day === s.day) {
          const v = s.visitors.get(r.visitor);
          if (v) v.count = Math.max(0, v.count - 1);
          s.total = Math.max(0, s.total - 1);
        }
        await storage.put(KEY, s);
      }),
  };
}
