// The site on Cloudflare Workers (wrangler.jsonc): the built files in dist/ are the Worker's static assets, and this
// script answers only /api/*, / and /plain (assets.run_worker_first). /api/* is what server.js answered on the old VPS:
// today the GTID island's /api/gtid/* proxy, and any other /api route is a JSON 404 rather than the page. / and /plain
// are the terminal card (worker/terminal.js): `curl ezrabrilliant.com` gets it, everyone else gets the site as before.

import { createGtidProxy } from "../server/gtidProxy.js";
import { cardFrames, isTerminal, plainCard } from "./terminal.js";

const JSON_TYPE = "application/json; charset=utf-8";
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
 * The fetch handler around one proxy. The proxy's cache lives as long as the isolate (as it lived in the Node process);
 * a refresh it starts in the background is kept alive with ctx.waitUntil, since a Worker may stop work once it answers.
 * `sleep` is how the card waits between frames: the clock in production, an instant one in tests.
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
