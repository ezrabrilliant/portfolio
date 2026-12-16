import { describe, expect, it, vi } from "vitest";
import { ledgerClient } from "./ledgerClient.js";
import { BuildLedger } from "./ledger/index.js";
import { memoryStorage } from "../server/buildLedger.js";

/**
 * A Durable Object namespace like env.BUILD_LEDGER, whose one stub records each request and answers with `answer`.
 * Each request is rebuilt as a Request, as the runtime would, so the test sees exactly what crossed the hop.
 */
function fakeNamespace(answer = () => new Response(JSON.stringify({ ok: true, left: 3 }), { status: 200 })) {
  const sent = [];
  const stub = {
    fetch: vi.fn(async (input, init) => {
      const req = new Request(input, init);
      const body = await req.json();
      sent.push({ method: req.method, path: new URL(req.url).pathname, body });
      return answer(req, body);
    }),
  };
  return { sent, stub, idFromName: vi.fn((name) => ({ name })), get: vi.fn(() => stub) };
}

/** A namespace whose stub is the real BuildLedger, so the whole JSON hop is exercised. */
function realNamespace(env = {}) {
  const ledger = new BuildLedger({ storage: memoryStorage() }, env);
  return { idFromName: (name) => ({ name }), get: () => ({ fetch: (input, init) => ledger.fetch(new Request(input, init)) }) };
}

describe("ledgerClient", () => {
  it("is undefined without a namespace, so the workshop rests", () => {
    expect(ledgerClient(undefined)).toBeUndefined();
    expect(ledgerClient(null)).toBeUndefined();
  });

  it("asks the one ledger named 'global', POSTing JSON and answering the parsed reply", async () => {
    const ns = fakeNamespace();
    const ledger = ledgerClient(ns);
    expect(await ledger.take("v1")).toEqual({ ok: true, left: 3 });
    expect(await ledger.peek("v2")).toEqual({ ok: true, left: 3 });
    expect(ns.idFromName).toHaveBeenCalledWith("global");
    expect(ns.idFromName.mock.calls.every(([name]) => name === "global")).toBe(true);
    expect(ns.get).toHaveBeenCalledWith({ name: "global" });
    expect(ns.sent).toEqual([
      { method: "POST", path: "/take", body: { visitor: "v1" } },
      { method: "POST", path: "/peek", body: { visitor: "v2" } },
    ]);
  });

  it("settles with the ticket, the cost and whether it counted; an unknown cost crosses as null, not as a missing field", async () => {
    const ns = fakeNamespace(() => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const ledger = ledgerClient(ns);
    expect(await ledger.settle("2026-12.1", { usd: 0.0068, counted: true })).toBeUndefined();
    await ledger.settle("2026-12.2", { usd: null, counted: false });
    await ledger.settle("2026-12.3", { usd: undefined, counted: false });
    expect(ns.sent.map((s) => s.body)).toEqual([
      { ticket: "2026-12.1", usd: 0.0068, counted: true },
      { ticket: "2026-12.2", usd: null, counted: false },
      { ticket: "2026-12.3", usd: null, counted: false },
    ]);
    expect(ns.sent.every((s) => s.path === "/settle" && s.method === "POST")).toBe(true);
  });

  it("rejects when the ledger answers anything but 200, or cannot be reached", async () => {
    for (const status of [400, 404, 500]) {
      const ledger = ledgerClient(fakeNamespace(() => new Response(JSON.stringify({ ok: true, left: 9 }), { status })));
      await expect(ledger.take("v"), String(status)).rejects.toThrow();
      await expect(ledger.settle("t", { usd: 0, counted: true }), String(status)).rejects.toThrow();
    }
    const ns = fakeNamespace();
    ns.stub.fetch.mockRejectedValueOnce(new Error("Durable Object reset"));
    await expect(ledgerClient(ns).peek("v")).rejects.toThrow();
  });

  it("works against the real BuildLedger: an unknown cost keeps its reservation on the far side", async () => {
    const ledger = ledgerClient(realNamespace({ BUILD_MONTH_USD: "0.06" }));
    expect(await ledger.peek("a")).toEqual({ ok: true, left: 6 });
    const first = await ledger.take("a");
    const second = await ledger.take("b");
    expect(first).toMatchObject({ ok: true, left: 5 });
    expect(await ledger.take("c")).toMatchObject({ ok: false, scope: "workshop" });
    await ledger.settle(first.ticket, { usd: null, counted: false });
    expect(await ledger.take("c")).toMatchObject({ ok: false, scope: "workshop" });
    await ledger.settle(second.ticket, { usd: 0.001, counted: true });
    expect(await ledger.take("c")).toMatchObject({ ok: true });
  });
});
