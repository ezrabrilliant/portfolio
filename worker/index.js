// The site on Cloudflare Workers (wrangler.jsonc): the built files in dist/ are the Worker's static assets, and this
// script answers only /api/* (assets.run_worker_first), what server.js answered on the old VPS. Today that is the GTID
// island's /api/gtid/* proxy and the Workshop's /api/build routes; any other /api route is a JSON 404 rather than the page.

import { createGtidProxy } from "../server/gtidProxy.js";
import { createBuildProxy } from "../server/buildProxy.js";
import { visitorId } from "../server/buildLedger.js";
import { ledgerClient } from "./ledgerClient.js";

const JSON_TYPE = "application/json; charset=utf-8";
/** The largest build request read. An Improve it request (a picture of at most 400,000 characters) fits. */
const MAX_BODY = 600_000;
/** What readJson answers for a body it refuses (null is valid JSON, so it cannot be that). */
const REFUSED = Symbol("refused");

function json(body, status) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": JSON_TYPE, "cache-control": "no-store" } });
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
 * The fetch handler around one GTID proxy. The proxy's cache lives as long as the isolate (as it lived in the Node
 * process); a refresh it starts in the background is kept alive with ctx.waitUntil, since a Worker may stop work once it
 * answers. The Workshop's routes need no proxy passed in: theirs is made from `env` per request.
 */
export function createHandler(proxy) {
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
    return env.ASSETS.fetch(request);
  };
}

const handle = createHandler(createGtidProxy());

export default {
  fetch: (request, env, ctx) => handle(request, env, ctx),
};
