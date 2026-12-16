import { afterEach, describe, expect, it, vi } from "vitest";
import { createHandler } from "./index.js";
import { createGtidProxy } from "../server/gtidProxy.js";
import { BuildLedger } from "./ledger/index.js";
import { memoryStorage } from "../server/buildLedger.js";

const PRICE = { buy: 78500, sell: 77000, buyBgl: 7850000, sellBgl: 7700000, updatedAt: "2026-10-19T08:00:00Z" };

function upstream(payload = PRICE) {
  return vi.fn(async () => new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } }));
}

function env() {
  return { ASSETS: { fetch: vi.fn(async (req) => new Response(`asset ${new URL(req.url).pathname}`, { status: 200 })) } };
}

function ctx() {
  const pending = [];
  return { waitUntil: vi.fn((p) => pending.push(p)), pending };
}

const get = (path) => new Request(`https://beta.ezrabrilliant.com${path}`);

describe("worker: /api/gtid/* (was server.js)", () => {
  it("answers the gtid.pro price through the proxy as JSON, never cached by the browser", async () => {
    const fetchImpl = upstream();
    const handle = createHandler(createGtidProxy({ fetchImpl }));
    const e = env();
    const res = await handle(get("/api/gtid/price"), e, ctx());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body.data.buy).toBe(78500);
    expect(body.stale).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(e.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("an unknown gtid source and an unknown /api route are JSON 404s, not the page", async () => {
    const handle = createHandler(createGtidProxy({ fetchImpl: upstream() }));
    for (const path of ["/api/gtid/nope", "/api/whatever"]) {
      const res = await handle(get(path), env(), ctx());
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toContain("application/json");
    }
  });

  it("gtid.pro down with nothing cached: 503 JSON (the board keeps its bundled snapshot)", async () => {
    const fetchImpl = vi.fn(async () => new Response("down", { status: 502 }));
    const handle = createHandler(createGtidProxy({ fetchImpl }));
    const res = await handle(get("/api/gtid/mods"), env(), ctx());
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/unavailable/);
  });

  it("a refresh past the TTL runs in the background, kept alive with ctx.waitUntil", async () => {
    let t = 0;
    const fetchImpl = upstream();
    const handle = createHandler(createGtidProxy({ fetchImpl, now: () => t }));
    await handle(get("/api/gtid/price"), env(), ctx());
    t = 31_000; // past the 30 s price TTL
    const c = ctx();
    const res = await handle(get("/api/gtid/price"), env(), c);
    expect(res.status).toBe(200);
    expect(c.waitUntil).toHaveBeenCalledTimes(1);
    await Promise.all(c.pending);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("everything else is the site's own files", async () => {
    const handle = createHandler(createGtidProxy({ fetchImpl: upstream() }));
    const e = env();
    const res = await handle(get("/assets/index.js"), e, ctx());
    expect(await res.text()).toBe("asset /assets/index.js");
    expect(e.ASSETS.fetch).toHaveBeenCalledTimes(1);
  });
});

describe("worker: /api/build (the Workshop)", () => {
  const KEY = "test-key";
  const LEAK = "UPSTREAM-SECRET-TEXT"; // planted in Google's answer to prove none of it reaches a visitor
  const GOOGLE = "https://generativelanguage.googleapis.com/";
  const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
  const RECIPE = { name: "cat", features: ["ears"], parts: [{ label: "body", s: "box", min: [0, 0, 0], size: [4, 4, 4], c: "red" }] };
  const USAGE = { promptTokenCount: 2000, candidatesTokenCount: 600, thoughtsTokenCount: 1900 };
  const gemini = () =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(RECIPE) }] }, finishReason: "STOP" }], usageMetadata: USAGE }), {
      status: 200,
    });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Google, faked as the global fetch the build proxy uses (it is made per request, so it picks this up). */
  function stubGoogle(answer = gemini) {
    const f = vi.fn(async () => answer());
    vi.stubGlobal("fetch", f);
    return f;
  }

  /** env with the key and a BUILD_LEDGER namespace whose one object is the real BuildLedger over memory. */
  function buildEnv() {
    const ledger = new BuildLedger({ storage: memoryStorage() }, {});
    const BUILD_LEDGER = {
      idFromName: vi.fn((name) => ({ name })),
      get: vi.fn(() => ({ fetch: (input, init) => ledger.fetch(new Request(input, init)) })),
    };
    return { ...env(), GEMINI_API_KEY: KEY, BUILD_LEDGER };
  }

  const handler = () => createHandler(createGtidProxy({ fetchImpl: upstream() }));
  const send = (path, { method = "POST", body, ip = "203.0.113.7", headers = {} } = {}) =>
    new Request(`https://beta.ezrabrilliant.com${path}`, {
      method,
      headers: { "content-type": "application/json", "cf-connecting-ip": ip, ...headers },
      body,
    });
  const ask = (prompt, ip) => send("/api/build", { body: JSON.stringify({ prompt }), ip });
  const answer = async (res) => ({ status: res.status, body: await res.json() });

  it("with no key it is closed for the workshop and every build rests, never asking Google", async () => {
    const google = stubGoogle();
    const handle = handler();
    const e = env();
    const status = await handle(send("/api/build", { method: "GET" }), e, ctx());
    expect(status.status).toBe(200);
    expect(status.headers.get("content-type")).toContain("application/json");
    expect(status.headers.get("cache-control")).toBe("no-store");
    expect(await status.json()).toEqual({ open: false, scope: "workshop", until: expect.any(String) });
    for (const path of ["/api/build", "/api/build/improve"]) {
      const res = await handle(send(path, { body: JSON.stringify({ prompt: "a cat", recipe: RECIPE, picture: PNG }) }), e, ctx());
      expect(await answer(res), path).toEqual({ status: 429, body: { error: "resting", scope: "workshop", until: expect.any(String) } });
    }
    // a key without the ledger rests too
    expect((await handle(ask("a cat"), { ...env(), GEMINI_API_KEY: KEY }, ctx())).status).toBe(429);
    expect(google).not.toHaveBeenCalled();
    expect(e.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("with a key and the ledger: open, then builds, counting the visitor by their address", async () => {
    const google = stubGoogle();
    const handle = handler();
    const e = buildEnv();
    expect(await answer(await handle(send("/api/build", { method: "GET" }), e, ctx()))).toEqual({ status: 200, body: { open: true, left: 6 } });

    const res = await handle(ask("a cat"), e, ctx());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ recipe: RECIPE, left: 5 });
    expect(text).not.toContain(KEY);
    expect(google).toHaveBeenCalledTimes(1);
    const [url, init] = google.mock.calls[0];
    expect(url.startsWith(GOOGLE)).toBe(true);
    expect(init.headers["x-goog-api-key"]).toBe(KEY);
    expect(e.BUILD_LEDGER.idFromName).toHaveBeenCalledWith("global");

    // the same address at once is the same visitor, inside their pause; another address is someone else
    expect(await answer(await handle(ask("a cat"), e, ctx()))).toMatchObject({ status: 429, body: { error: "resting", scope: "you" } });
    expect((await handle(ask("a dog", "198.51.100.2"), e, ctx())).status).toBe(200);
    expect(google).toHaveBeenCalledTimes(2);
    expect(e.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("sends POST /api/build/improve to the improve build", async () => {
    stubGoogle();
    const handle = handler();
    const e = buildEnv();
    // a build's body is not enough for improve, which needs the first recipe and the picture
    expect(await answer(await handle(send("/api/build/improve", { body: JSON.stringify({ prompt: "a cat" }) }), e, ctx()))).toEqual({
      status: 400,
      body: { error: "bad-request" },
    });
    const body = JSON.stringify({ prompt: "a cat", recipe: RECIPE, picture: PNG });
    expect(await answer(await handle(send("/api/build/improve", { body }), e, ctx()))).toEqual({ status: 200, body: { recipe: RECIPE, left: 5 } });
  });

  it("refuses a body that is not JSON or is over 600,000 bytes with 400, before the ledger or Google", async () => {
    const google = stubGoogle();
    const handle = handler();
    const e = buildEnv();
    const bad = {
      "not JSON": send("/api/build", { body: "{ not json" }),
      empty: send("/api/build/improve", { body: "" }),
      "declared 700000 bytes": send("/api/build", { body: JSON.stringify({ prompt: "a cat" }), headers: { "content-length": "700000" } }),
      "over 600000 characters, undeclared": send("/api/build", { body: JSON.stringify({ prompt: "a cat", pad: "x".repeat(600_000) }) }),
    };
    for (const [name, req] of Object.entries(bad)) expect(await answer(await handle(req, e, ctx())), name).toEqual({ status: 400, body: { error: "bad-request" } });
    expect(e.BUILD_LEDGER.get).not.toHaveBeenCalled();
    expect(google).not.toHaveBeenCalled();
  });

  it("any other method on these paths is the JSON 404", async () => {
    const google = stubGoogle();
    const handle = handler();
    const e = buildEnv();
    const others = [["PUT", "/api/build"], ["DELETE", "/api/build"], ["GET", "/api/build/improve"], ["PUT", "/api/build/improve"], ["POST", "/api/build/other"]];
    for (const [method, path] of others) {
      const res = await handle(send(path, { method, body: method === "GET" ? undefined : JSON.stringify({ prompt: "a cat" }) }), e, ctx());
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(res.headers.get("content-type")).toContain("application/json");
    }
    expect(google).not.toHaveBeenCalled();
    expect(e.BUILD_LEDGER.get).not.toHaveBeenCalled();
    expect(e.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("no answer carries the key or what Google said, even when Google fails", async () => {
    stubGoogle(() => new Response(JSON.stringify({ error: { message: `API key not valid: ${KEY} ${LEAK}` } }), { status: 400 }));
    const res = await handler()(ask("a cat"), buildEnv(), ctx());
    const text = await res.text();
    expect(res.status).toBe(502);
    expect(JSON.parse(text)).toEqual({ error: "failed" });
    expect(text).not.toContain(KEY);
    expect(text).not.toContain(LEAK);
  });
});
