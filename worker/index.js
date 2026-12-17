// The site on Cloudflare Workers (wrangler.jsonc): the built files in dist/ are the Worker's static assets, and this
// script answers only /api/*, / and /plain (assets.run_worker_first). /api/* is what server.js answered on the old VPS:
// today the GTID island's /api/gtid/* proxy and the Workshop's /api/build routes, and any other /api route is a JSON 404
// rather than the page. / and /plain are the terminal card (worker/terminal.js): `curl ezrabrilliant.com` gets it,
// everyone else gets the site as before.

import { createGtidProxy } from "../server/gtidProxy.js";
import { createBuildProxy } from "../server/buildProxy.js";
import { visitorId } from "../server/buildLedger.js";
import { ledgerClient } from "./ledgerClient.js";
import { cardFrames, isTerminal, plainCard } from "./terminal.js";

const JSON_TYPE = "application/json; charset=utf-8";
/** The largest build request read. An Improve it request (a picture of at most 400,000 characters) fits. */
const MAX_BODY = 600_000;
/** What readJson answers for a body it refuses (null is valid JSON, so it cannot be that). */
const REFUSED = Symbol("refused");
// no-store: the card is a performance that takes seven seconds to send, not a file, so nothing should keep a copy of it.
// vary: the same URL, /, is the card for a terminal and the site for a browser, so a shared cache must not hand one to
// the other.
const CARD_HEADERS = {
  "content-type": "text/plain; charset=utf-8",
  "cache-control": "no-store",
  vary: "user-agent",
  "x-content-type-options": "nosniff",
};

function json(body, status) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": JSON_TYPE, "cache-control": "no-store" } });
}

function card(body) {
  return new Response(body, { status: 200, headers: CARD_HEADERS });
}

/** Which Workshop route a request is: "status", "build", "improve", or null for anything else (a JSON 404). */
function buildRoute(method, pathname) {
  if (pathname === "/api/build") return method === "GET" ? "status" : method === "POST" ? "build" : null;
  return pathname === "/api/build/improve" && method === "POST" ? "improve" : null;
}

/** The body parsed as JSON, or REFUSED when it says or turns out to be over MAX_BODY, or is not JSON. */
async function readJson(request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY) return REFUSED;
  try {
    const text = await request.text();
    return text.length > MAX_BODY ? REFUSED : JSON.parse(text);
  } catch {
    return REFUSED;
  }
}

/**
 * Answers one Workshop request. The proxy is made per request because the key and the ledger binding come from `env`,
 * which only a request brings; it holds nothing between requests (the ledger keeps the counts). A visitor is their
 * address hashed with today's date, so no address is stored.
 */
async function answerBuild(route, request, env) {
  const proxy = createBuildProxy({ key: env.GEMINI_API_KEY, ledger: ledgerClient(env.BUILD_LEDGER) });
  const visitor = () => visitorId(request.headers.get("cf-connecting-ip") ?? "unknown", new Date().toISOString().slice(0, 10));
  if (route === "status") {
    const r = await proxy.status(await visitor());
    return json(r.body, r.status);
  }
  // refused before the ledger or Google hear of it
  const body = await readJson(request);
  if (body === REFUSED) return json({ error: "bad-request" }, 400);
  const r = await proxy.handle(route, body, await visitor());
  return json(r.body, r.status);
}

/**
 * The animated card as a stream: for each frame, wait its time, then send it, so the picture builds up on the visitor's
 * terminal over about seven seconds. Waiting is not CPU time. A frame is made only when the client has taken the last
 * one (pull), and one whose client has gone (cancel, as Ctrl-C does) stops the stream instead of writing to nobody.
 * @param {(ms: number) => Promise<void>} sleep
 * @returns {ReadableStream<Uint8Array>}
 */
function cardStream(sleep) {
  const frames = cardFrames();
  const encoder = new TextEncoder();
  let next = 0;
  let gone = false;
  return new ReadableStream({
    async pull(controller) {
      if (next === frames.length) return controller.close();
      const { wait, data } = frames[next++];
      await sleep(wait);
      if (!gone) controller.enqueue(encoder.encode(data));
    },
    cancel() {
      gone = true;
    },
  });
}

const timer = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The fetch handler around one GTID proxy. The proxy's cache lives as long as the isolate (as it lived in the Node
 * process); a refresh it starts in the background is kept alive with ctx.waitUntil, since a Worker may stop work once it
 * answers. The Workshop's routes need no proxy passed in: theirs is made from `env` per request. `sleep` is how the card
 * waits between frames: the clock in production, an instant one in tests.
 *
 * It answers in this order: the GTID routes, the Workshop's /api/build routes, a JSON 404 for any other /api route, then
 * the card (/plain for every client, / for a terminal), and the site's own files for everything else.
 */
export function createHandler(proxy, { sleep = timer } = {}) {
  return async (request, env, ctx) => {
    const { pathname } = new URL(request.url);
    const gtid = /^\/api\/gtid\/([^/]+)$/.exec(pathname);
    if (gtid && request.method === "GET") {
      try {
        return json(await proxy.get(gtid[1], { background: (p) => ctx.waitUntil(p) }), 200);
      } catch (e) {
        return json({ error: e.message }, e.status || 500);
      }
    }
    const build = buildRoute(request.method, pathname);
    if (build) {
      try {
        return await answerBuild(build, request, env);
      } catch {
        // the build proxy never throws; should anything else here, the visitor still sees only this, never a stack trace
        return json({ error: "failed" }, 502);
      }
    }
    if (pathname.startsWith("/api/")) return json({ error: "not found" }, 404);
    // Only GET gets the card: `curl -I` (HEAD) and everything else get what they got before. /plain is for every client,
    // browsers included; / is the card only for a terminal, and a browser's / is the site.
    if (request.method === "GET") {
      if (pathname === "/plain") return card(plainCard());
      if (pathname === "/" && isTerminal(request.headers.get("user-agent"))) return card(cardStream(sleep));
    }
    return env.ASSETS.fetch(request);
  };
}

const handle = createHandler(createGtidProxy());

export default {
  fetch: (request, env, ctx) => handle(request, env, ctx),
};
