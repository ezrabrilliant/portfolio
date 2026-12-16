// The site Worker's side of the Workshop's ledger: it turns the Durable Object binding env.BUILD_LEDGER (declared in
// wrangler.jsonc, implemented by the portfolio-ledger Worker in worker/ledger/) into the { take, peek, settle } ledger that
// server/buildProxy.js expects. Each call is one POST with a JSON body to the single object named "global".

/** A Durable Object stub needs a well-formed URL; only its path means anything to the ledger. */
const ORIGIN = "https://ledger";

/**
 * @param {{ idFromName(name: string): unknown, get(id: unknown): { fetch(input: string, init?: RequestInit): Promise<Response> } } | undefined} namespace
 *   env.BUILD_LEDGER, or undefined when the binding is missing (then so is the ledger, and the workshop rests).
 * @returns {{ take(visitor: string): Promise<object>, peek(visitor: string): Promise<object>,
 *   settle(ticket: string, outcome: { usd: number | null, counted: boolean }): Promise<void> } | undefined}
 *   Every method rejects when the ledger cannot be reached or does not answer 200; buildProxy treats that as resting.
 */
export function ledgerClient(namespace) {
  if (!namespace) return undefined;

  async function call(path, payload) {
    // A fresh stub per call: a stub that has seen an exception may stay broken, and making one costs nothing.
    const stub = namespace.get(namespace.idFromName("global"));
    const res = await stub.fetch(`${ORIGIN}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.status !== 200) {
      await res.body?.cancel();
      throw new Error(`ledger ${path}: HTTP ${res.status}`);
    }
    return res.json();
  }

  return {
    take: (visitor) => call("/take", { visitor }),
    peek: (visitor) => call("/peek", { visitor }),
    settle: async (ticket, outcome) => {
      // JSON.stringify drops an undefined field; an unknown cost must cross as null, which the ledger reads as unknown
      await call("/settle", { ticket, usd: outcome?.usd ?? null, counted: outcome?.counted });
    },
  };
}
