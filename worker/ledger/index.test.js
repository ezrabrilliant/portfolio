import { describe, expect, it } from "vitest";
import ledgerWorker, { BuildLedger } from "./index.js";
import { memoryStorage } from "../../server/buildLedger.js";

const post = (path, body) =>
  new Request(`https://ledger${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** One request to the Durable Object, answered as { status, body }. */
async function ask(ledger, path, body) {
  const res = await ledger.fetch(post(path, body));
  return { status: res.status, body: await res.json() };
}

describe("ledger Worker: BuildLedger (the Durable Object)", () => {
  it("peeks, takes and settles over HTTP, keeping its record in state.storage rather than in the instance", async () => {
    const storage = memoryStorage();
    const ledger = new BuildLedger({ storage }, {});
    expect(await ask(ledger, "/peek", { visitor: "a" })).toEqual({ status: 200, body: { ok: true, left: 6 } });

    const took = await ask(ledger, "/take", { visitor: "a" });
    expect(took).toEqual({ status: 200, body: { ok: true, ticket: expect.any(String), left: 5 } });
    // the visitor's pause between calls now applies to them, and to nobody else
    expect((await ask(ledger, "/peek", { visitor: "a" })).body).toMatchObject({ ok: false, scope: "you", until: expect.any(String) });
    expect((await ask(ledger, "/peek", { visitor: "b" })).body).toEqual({ ok: true, left: 6 });

    expect(await ask(ledger, "/settle", { ticket: took.body.ticket, usd: 0.004, counted: true })).toEqual({ status: 200, body: { ok: true } });
    // settling twice is harmless
    expect((await ask(ledger, "/settle", { ticket: took.body.ticket, usd: 0.004, counted: true })).status).toBe(200);

    // Cloudflare may start a new instance at any time: it reads the same record
    const again = new BuildLedger({ storage }, {});
    expect((await ask(again, "/peek", { visitor: "a" })).body).toMatchObject({ ok: false, scope: "you" });
    expect((await ask(again, "/take", { visitor: "b" })).body).toMatchObject({ ok: true, left: 5 });
  });

  it("reads its limits from its own env, and keeps the reservation of a call settled with an unknown cost", async () => {
    // $0.06 a month: two reservations of $0.025 fit, a third does not
    const ledger = new BuildLedger({ storage: memoryStorage() }, { BUILD_PER_VISITOR_DAY: "2", BUILD_MONTH_USD: "0.06" });
    expect((await ask(ledger, "/peek", { visitor: "a" })).body).toEqual({ ok: true, left: 2 });
    const first = (await ask(ledger, "/take", { visitor: "a" })).body;
    const second = (await ask(ledger, "/take", { visitor: "b" })).body;
    expect(first).toMatchObject({ ok: true, left: 1 });
    expect(second).toMatchObject({ ok: true, left: 1 });
    expect((await ask(ledger, "/take", { visitor: "c" })).body).toMatchObject({ ok: false, scope: "workshop" });

    await ask(ledger, "/settle", { ticket: first.ticket, usd: null, counted: false });
    expect((await ask(ledger, "/take", { visitor: "c" })).body, "null keeps the $0.025").toMatchObject({ ok: false, scope: "workshop" });

    await ask(ledger, "/settle", { ticket: second.ticket, usd: 0.001, counted: true });
    expect((await ask(ledger, "/take", { visitor: "c" })).body, "a known cost frees the rest").toMatchObject({ ok: true });
  });

  it("answers 404 to an unknown path or a method other than POST, and 400 to a body that is not JSON", async () => {
    const ledger = new BuildLedger({ storage: memoryStorage() }, {});
    expect((await ask(ledger, "/reset", { visitor: "a" })).status).toBe(404);
    expect((await ledger.fetch(new Request("https://ledger/peek"))).status).toBe(404);
    const garbled = new Request("https://ledger/take", { method: "POST", body: "{ not json" });
    expect((await ledger.fetch(garbled)).status).toBe(400);
    for (const visitor of [undefined, 42, ""]) expect((await ask(ledger, "/take", { visitor })).status, String(visitor)).toBe(400);
  });

  it("the Worker itself has no public surface", async () => {
    for (const path of ["/", "/take", "/peek"]) {
      const res = await ledgerWorker.fetch(post(path, { visitor: "a" }), {}, {});
      expect(res.status, path).toBe(404);
    }
  });
});
