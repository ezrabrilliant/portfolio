// The Workshop's ledger as its own Worker, "portfolio-ledger" (worker/ledger/wrangler.jsonc). It holds one Durable Object,
// BuildLedger, named "global": the single place every build is counted, so the caps hold even when visitors arrive
// together. The rules are server/buildLedger.js; this file only carries them over HTTP from the site's Worker, which
// reaches it through its BUILD_LEDGER binding (worker/ledgerClient.js).
//
// Why a Worker of its own: Cloudflare does not generate per-version preview URLs for a Worker that implements a Durable
// Object, and the site's Worker keeps those on. So the class lives here and the site binds to it with `script_name`.
//
// A plain class with a fetch handler (no `cloudflare:workers` import), so that Vitest can load it as it is.

import { createLedger, limitsFromEnv } from "../../server/buildLedger.js";

const JSON_TYPE = "application/json; charset=utf-8";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": JSON_TYPE } });
}

const isVisitor = (v) => typeof v === "string" && v.length > 0;
const ROUTES = new Map([
  ["/take", "take"],
  ["/peek", "peek"],
  ["/settle", "settle"],
]);

/**
 * The Durable Object. Each method is one POST with a JSON body, answered with what the ledger answered:
 *   /take {visitor}, /peek {visitor} -> the ledger's answer; /settle {ticket, usd, counted} -> { ok: true }.
 * `usd` null means the cost is unknown, and the ledger keeps the call's reservation.
 */
export class BuildLedger {
  /**
   * @param {{ storage: { get(key: string): Promise<any>, put(key: string, value: any): Promise<void> } }} state
   * @param {Record<string, unknown>} env The ledger Worker's variables: BUILD_PER_VISITOR_DAY, BUILD_PER_DAY, BUILD_MONTH_USD.
   */
  constructor(state, env) {
    this.ledger = createLedger({ storage: state.storage, limits: limitsFromEnv(env) });
  }

  /** @param {Request} request */
  async fetch(request) {
    const route = request.method === "POST" ? ROUTES.get(new URL(request.url).pathname) : undefined;
    if (!route) return json({ error: "not found" }, 404);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "bad-request" }, 400);
    }
    if (route === "settle") {
      // JSON has no undefined: a missing cost is read as unknown, as null is
      await this.ledger.settle(String(body?.ticket), { usd: body?.usd ?? null, counted: body?.counted });
      return json({ ok: true });
    }
    if (!isVisitor(body?.visitor)) return json({ error: "bad-request" }, 400);
    return json(await this.ledger[route](body.visitor));
  }
}

export default {
  /** Nothing outside Cloudflare reaches the ledger: the site talks to the Durable Object through its binding. */
  fetch: () => json({ error: "not found" }, 404),
};
