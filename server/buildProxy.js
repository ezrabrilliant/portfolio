// Turns one visitor request into one HTTP answer for the Workshop: checks the request, asks the ledger for permission,
// calls Gemini, vets what comes back and reports the real cost to the ledger. The Cloudflare Worker and the Express dev
// server both route to this, passing in the key, the ledger and (in tests) a fake fetch and clock, like gtidProxy.js.
//
// It answers with `{ status, body }` and never throws. Every answer body has a fixed shape: nothing from Google (not its
// error text, not its refusal message) and nothing from an exception is ever copied into one, and the key appears only in
// the request header to Google. The one place the answer's content reaches a visitor is the recipe, rebuilt by cleanRecipe.
//
// Ledger: { take(visitor) -> { ok: true, ticket, left } | { ok: false, scope: "you" | "workshop", until },
//           peek(visitor) -> { ok: true, left } | { ok: false, scope, until }   (counts nothing),
//           settle(ticket, { usd, counted }) }   all async. Every take is settled exactly once. `usd` is null when the
//           real cost is unknown (a timeout, a network error or an answer with no token counts: Google may still bill
//           it), and the ledger keeps its reservation.

import { buildRequest, costUsd, improveRequest, MODEL } from "./buildPrompt.js";
import { cleanRecipe } from "./buildRecipe.js";
import { createLedger, memoryStorage, visitorId } from "./buildLedger.js";

const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const DAY_MS = 86_400_000;
/** Letters (any script), digits, spaces and basic punctuation: nothing that could be markup or a way to quote out of the prompt. */
const PROMPT_CHARS = /^[\p{L}\p{N} ,.'!?&()-]+$/u;
/** A PNG in base64 always starts like this (the 8-byte PNG signature). */
const PNG_BASE64 = /^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/;
/** 300 KB of PNG is 400,000 characters of base64. */
const MAX_PICTURE = 400_000;
/** The finish reasons with which Google refuses to answer (or stops an answer) on policy grounds: the visitor's "declined". */
const REFUSED_FINISH = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"]);

/** The next midnight UTC, when the day's limits reset. */
const nextUtcMidnight = (t) => new Date((Math.floor(t / DAY_MS) + 1) * DAY_MS).toISOString();

const badRequest = () => ({ status: 400, body: { error: "bad-request" } });
const declined = () => ({ status: 422, body: { error: "declined" } });
const failed = () => ({ status: 502, body: { error: "failed" } });

/** The prompt trimmed, with runs of whitespace made single spaces, or null when it is not 3 to 60 plain characters. */
function tidyPrompt(raw) {
  if (typeof raw !== "string") return null;
  const text = raw.trim().replace(/\s+/g, " ");
  return text.length >= 3 && text.length <= 60 && PROMPT_CHARS.test(text) ? text : null;
}

const isPicture = (v) => typeof v === "string" && v.length <= MAX_PICTURE && PNG_BASE64.test(v);

/** Throws away a response we will not read, so its connection is not held open. */
async function discard(res) {
  try {
    await res?.body?.cancel();
  } catch {
    // already closed
  }
}

/**
 * @param {object} deps
 * @param {string} [deps.key] Gemini API key. Without it (or without a ledger) the workshop is resting.
 * @param {object} [deps.ledger] See the header.
 * @param {typeof fetch} [deps.fetchImpl]
 * @param {number} [deps.timeoutMs] How long one visitor may wait for Google, retry included (one deadline for both attempts).
 * @param {() => number} [deps.now]
 */
export function createBuildProxy({ key, ledger, fetchImpl = globalThis.fetch, timeoutMs = 25_000, now = Date.now } = {}) {
  const ready = Boolean(key && ledger);

  /** A ledger's refusal, reduced to the two fields a visitor may see; anything unreadable counts as the workshop resting. */
  const refusal = (r) => ({
    scope: r?.scope === "you" ? "you" : "workshop",
    until: typeof r?.until === "string" ? r.until : nextUtcMidnight(now()),
  });

  const post = (request, signal) =>
    fetchImpl(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(request),
      signal,
    });

  /**
   * One call to Google, with one retry after a 500 or 503 (never after a timeout).
   * Never throws. `usd` is what the call cost, or null when that is unknown: until Google's token counts have been read, a
   * timeout, a network error, an unreadable answer or a 200 that carries no counts leave it null, because Google may still
   * bill a call we cannot price (the ledger then keeps its reservation). Any other non-200 is an answer Google gave
   * without a token count: 0.
   * @returns {Promise<{ usd: number | null, recipe?: object, error?: "declined" | "failed" }>}
   */
  async function generate(request) {
    let usd = null;
    try {
      // One deadline for the whole call, retry included, so a visitor never waits longer than timeoutMs. (It is not
      // timeoutMs per attempt: after a slow 503 the retry gets only what is left.)
      const signal = AbortSignal.timeout(timeoutMs);
      let res = await post(request, signal);
      if (res.status === 500 || res.status === 503) {
        await discard(res);
        res = await post(request, signal);
      }
      if (res.status !== 200) {
        await discard(res);
        return { usd: 0, error: "failed" };
      }
      const data = await res.json();
      // costUsd reads missing counts as 0, which for a whole answer would mean free: with none at all, the cost is unknown
      usd = data?.usageMetadata ? costUsd(data.usageMetadata) : null;
      const candidate = data?.candidates?.[0];
      if (data?.promptFeedback?.blockReason || REFUSED_FINISH.has(candidate?.finishReason)) return { usd, error: "declined" };
      const text = (candidate?.content?.parts ?? []).filter((p) => !p?.thought).map((p) => (typeof p?.text === "string" ? p.text : "")).join("");
      let answer;
      try {
        answer = JSON.parse(text);
      } catch {
        return { usd, error: "failed" };
      }
      if (Array.isArray(answer?.parts) && answer.parts.length === 0) return { usd, error: "declined" };
      const recipe = cleanRecipe(answer);
      return recipe ? { usd, recipe } : { usd, error: "failed" };
    } catch {
      return { usd, error: "failed" };
    }
  }

  /**
   * Answers one request to build ("build") or to improve an earlier build ("improve").
   * @param {"build" | "improve"} kind
   * @param {unknown} body The parsed JSON the visitor posted: { prompt } or { prompt, recipe, picture }.
   * @param {string} visitor Who is asking, as the ledger knows them.
   * @returns {Promise<{ status: number, body: object }>}
   */
  async function handle(kind, body, visitor) {
    try {
      if (!ready) return { status: 429, body: { error: "resting", scope: "workshop", until: nextUtcMidnight(now()) } };

      const prompt = tidyPrompt(body?.prompt);
      if (!prompt || (kind !== "build" && kind !== "improve")) return badRequest();
      let request;
      if (kind === "improve") {
        const recipe = cleanRecipe(body.recipe);
        if (!recipe || !isPicture(body.picture)) return badRequest();
        request = improveRequest(prompt, recipe, body.picture);
      } else {
        request = buildRequest(prompt);
      }

      let taken = null;
      try {
        taken = await ledger.take(visitor);
      } catch {
        // an unreachable ledger cannot vouch for the limits, so the workshop rests
      }
      if (!taken?.ok) return { status: 429, body: { error: "resting", ...refusal(taken) } };

      const outcome = await generate(request);
      try {
        await ledger.settle(taken.ticket, { usd: outcome.usd, counted: outcome.recipe !== undefined });
      } catch {
        // the ledger's trouble, not the visitor's: they still get their answer
      }
      if (outcome.recipe) return { status: 200, body: { recipe: outcome.recipe, left: taken.left } };
      return outcome.error === "declined" ? declined() : failed();
    } catch {
      return failed();
    }
  }

  /**
   * Whether the workshop is open for this visitor and how many builds they have left. Spends and counts nothing.
   * @param {string} visitor
   * @returns {Promise<{ status: 200, body: object }>}
   */
  async function status(visitor) {
    const closed = (r) => ({ status: 200, body: { open: false, ...refusal(r) } });
    if (!ready) return closed(null);
    try {
      const r = await ledger.peek(visitor);
      return r?.ok ? { status: 200, body: { open: true, left: r.left } } : closed(r);
    } catch {
      return closed(null);
    }
  }

  return { handle, status };
}

/**
 * The Workshop's three routes on the Express development server (server.js), over an in-memory ledger with the default
 * limits, which starts afresh with the process. server.js parses /api/build bodies with express.json first; a body it
 * refuses (not JSON, or over its limit) reaches the error handler here and is answered as the Worker answers it, a JSON 400.
 * @param {{ get: Function, post: Function, use: Function }} app
 * @param {{ key?: string }} [options] The key defaults to GEMINI_API_KEY, which server.js loads from .env.local.
 */
export function registerBuildRoutes(app, { key = process.env.GEMINI_API_KEY } = {}) {
  const proxy = createBuildProxy({ key, ledger: createLedger({ storage: memoryStorage() }) });
  const visitor = (req) => visitorId(req.ip ?? "unknown", new Date().toISOString().slice(0, 10));
  const send = (res, { status, body }) => res.set("Cache-Control", "no-store").status(status).json(body);

  app.get("/api/build", async (req, res) => send(res, await proxy.status(await visitor(req))));
  app.post("/api/build", async (req, res) => send(res, await proxy.handle("build", req.body, await visitor(req))));
  app.post("/api/build/improve", async (req, res) => send(res, await proxy.handle("improve", req.body, await visitor(req))));
  // Express knows an error handler by its four parameters, so `_next` stays. The body parser's errors carry a 4xx status;
  // anything else would be our own fault, never shown as more than "failed".
  app.use("/api/build", (err, _req, res, _next) => {
    const refused = err?.status >= 400 && err.status < 500;
    send(res, refused ? { status: 400, body: { error: "bad-request" } } : { status: 502, body: { error: "failed" } });
  });
}
