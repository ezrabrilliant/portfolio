import { afterEach, describe, expect, it, vi } from "vitest";
import { createHandler } from "./index.js";
import { createGtidProxy } from "../server/gtidProxy.js";
import { BuildLedger } from "./ledger/index.js";
import { memoryStorage } from "../server/buildLedger.js";
import { cardFrames, plainCard } from "./terminal.js";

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

  it("hands each build to ctx.waitUntil, so a visitor who leaves mid-build does not cancel it before the ledger hears its cost", async () => {
    stubGoogle();
    const handle = handler();
    const e = buildEnv();
    const posts = [
      ["/api/build", { prompt: "a cat" }, "203.0.113.1"],
      ["/api/build/improve", { prompt: "a cat", recipe: RECIPE, picture: PNG }, "203.0.113.2"],
    ];
    for (const [path, body, ip] of posts) {
      const c = ctx();
      const res = await handle(send(path, { body: JSON.stringify(body), ip }), e, c);
      expect(c.waitUntil, path).toHaveBeenCalledTimes(1);
      expect(c.pending[0], path).toBeInstanceOf(Promise);
      expect(await c.pending[0], path).toBe(res);
      expect(res.status, path).toBe(200);
    }
    // asking how things stand spends nothing, so it has nothing to keep alive
    const c = ctx();
    await handle(send("/api/build", { method: "GET" }), e, c);
    expect(c.waitUntil).not.toHaveBeenCalled();
  });

  it("counts the body's bytes, not its characters: 300,000 two-byte letters are over 600,000 and refused", async () => {
    const google = stubGoogle();
    const e = buildEnv();
    const res = await handler()(send("/api/build", { body: JSON.stringify({ prompt: "a cat", pad: "é".repeat(300_000) }) }), e, ctx());
    expect(await answer(res)).toEqual({ status: 400, body: { error: "bad-request" } });
    expect(e.BUILD_LEDGER.get).not.toHaveBeenCalled();
    expect(google).not.toHaveBeenCalled();
  });

  it("stops reading a body with no content-length once it passes 600,000 bytes, instead of reading it all", async () => {
    const google = stubGoogle();
    const e = buildEnv();
    const CHUNK = 70_000;
    const CHUNKS = 20; // 1.4 MB in all
    let pulled = 0;
    let cancelled = false;
    const body = new ReadableStream({
      pull(controller) {
        if (pulled === CHUNKS) return controller.close();
        pulled++;
        controller.enqueue(new Uint8Array(CHUNK).fill(0x20));
      },
      cancel() {
        cancelled = true;
      },
    });
    const req = new Request("https://beta.ezrabrilliant.com/api/build", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.7" },
      body,
      duplex: "half",
    });
    expect(req.headers.get("content-length")).toBeNull();
    expect(await answer(await handler()(req, e, ctx()))).toEqual({ status: 400, body: { error: "bad-request" } });
    expect(pulled).toBeLessThan(CHUNKS);
    expect(cancelled).toBe(true);
    expect(e.BUILD_LEDGER.get).not.toHaveBeenCalled();
    expect(google).not.toHaveBeenCalled();
  });

  it("refuses a build POST that is not sent as JSON, or comes from another site, before the ledger or Google", async () => {
    const google = stubGoogle();
    const handle = handler();
    const e = buildEnv();
    const json = JSON.stringify({ prompt: "a cat" });
    const refused = {
      "text/plain (a form or a fetch from any page, with no preflight)": send("/api/build", { body: json, headers: { "content-type": "text/plain" } }),
      "a form's urlencoded body": send("/api/build", { body: json, headers: { "content-type": "application/x-www-form-urlencoded" } }),
      "a look-alike type": send("/api/build", { body: json, headers: { "content-type": "application/json-patch+json" } }),
      "no content-type at all": new Request("https://beta.ezrabrilliant.com/api/build", {
        method: "POST",
        headers: { "cf-connecting-ip": "203.0.113.7" },
        body: new TextEncoder().encode(json),
      }),
      "cross-site": send("/api/build", { body: json, headers: { "sec-fetch-site": "cross-site" } }),
      "improve, cross-site": send("/api/build/improve", { body: JSON.stringify({ prompt: "a cat", recipe: RECIPE, picture: PNG }), headers: { "sec-fetch-site": "cross-site" } }),
    };
    for (const [name, req] of Object.entries(refused)) expect(await answer(await handle(req, e, ctx())), name).toEqual({ status: 400, body: { error: "bad-request" } });
    expect(e.BUILD_LEDGER.get).not.toHaveBeenCalled();
    expect(google).not.toHaveBeenCalled();
  });

  it("takes JSON with parameters or in capitals, from the site itself or with no sec-fetch-site", async () => {
    stubGoogle();
    const handle = handler();
    const e = buildEnv();
    const json = JSON.stringify({ prompt: "a cat" });
    const taken = [
      ["application/json; charset=utf-8", "same-origin"],
      ["Application/JSON", "same-site"],
      ["application/json", "none"],
      ["application/json", undefined],
    ];
    for (const [i, [type, site]] of taken.entries()) {
      const headers = { "content-type": type, ...(site && { "sec-fetch-site": site }) };
      const res = await handle(send("/api/build", { body: json, ip: `198.51.100.${i + 1}`, headers }), e, ctx());
      expect(res.status, `${type} ${site}`).toBe(200);
    }
  });

  describe("who a visitor is", () => {
    /** Two builds in a row with these headers: the second is refused for "you" exactly when both are the same visitor. */
    async function sameVisitor(first, second) {
      stubGoogle();
      const handle = handler();
      const e = buildEnv();
      const post = (headers) =>
        new Request("https://beta.ezrabrilliant.com/api/build", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ prompt: "a cat" }) });
      expect((await handle(post(first), e, ctx())).status).toBe(200);
      const again = await answer(await handle(post(second), e, ctx()));
      if (again.status === 200) return false;
      expect(again).toMatchObject({ status: 429, body: { scope: "you" } });
      return true;
    }

    it("is cf-connecting-ip alone: x-forwarded-for and x-real-ip, which a visitor can set, are ignored", async () => {
      const ip = "203.0.113.7";
      expect(await sameVisitor({ "cf-connecting-ip": ip, "x-forwarded-for": "1.1.1.1" }, { "cf-connecting-ip": ip, "x-forwarded-for": "2.2.2.2", "x-real-ip": "3.3.3.3" })).toBe(true);
      expect(await sameVisitor({ "cf-connecting-ip": ip, "x-real-ip": "9.9.9.9" }, { "cf-connecting-ip": "203.0.113.8", "x-real-ip": "9.9.9.9" })).toBe(false);
    });

    it("is the one shared visitor \"unknown\" when cf-connecting-ip is missing", async () => {
      expect(await sameVisitor({ "x-forwarded-for": "1.1.1.1" }, { "x-forwarded-for": "2.2.2.2" })).toBe(true);
    });

    it("is an IPv6 address's /64, so a visitor cannot get new builds by moving inside their own network", async () => {
      expect(await sameVisitor({ "cf-connecting-ip": "2001:db8:aa:bb::1" }, { "cf-connecting-ip": "2001:db8:aa:bb:ffff:1:2:3" })).toBe(true);
      expect(await sameVisitor({ "cf-connecting-ip": "2001:db8:aa:bb::1" }, { "cf-connecting-ip": "2001:db8:aa:bc::1" })).toBe(false);
    });

    it("is an IPv4 address as it is", async () => {
      expect(await sameVisitor({ "cf-connecting-ip": "203.0.113.7" }, { "cf-connecting-ip": "203.0.113.8" })).toBe(false);
    });
  });
});

const CURL = { "user-agent": "curl/8.4.0" };
const CHROME = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" };
const from = (path, headers = {}, method = "GET") => new Request(`https://ezrabrilliant.com${path}`, { method, headers });
const instant = () => vi.fn(async () => {});
const handler = (opts) => createHandler(createGtidProxy({ fetchImpl: upstream() }), opts);
const CARD_HEADERS = {
  "content-type": "text/plain; charset=utf-8",
  "cache-control": "no-store",
  vary: "user-agent",
  "x-content-type-options": "nosniff",
};

function expectCardHeaders(res) {
  for (const [name, value] of Object.entries(CARD_HEADERS)) expect(res.headers.get(name), name).toBe(value);
}

describe("worker: the terminal card at / (curl ezrabrilliant.com)", () => {
  it("answers curl at / with the frames, in order, after a wait before each", async () => {
    const sleep = instant();
    const e = env();
    const res = await handler({ sleep })(from("/", CURL), e, ctx());
    expect(res.status).toBe(200);
    expectCardHeaders(res);
    const frames = cardFrames();
    expect(await res.text()).toBe(frames.map((f) => f.data).join(""));
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual(frames.map((f) => f.wait));
    expect(e.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("sends each frame as it is due, not all at the end", async () => {
    const gates = [];
    const sleep = vi.fn((ms) => (ms === 0 ? Promise.resolve() : new Promise((open) => gates.push(open))));
    const res = await handler({ sleep })(from("/", CURL), env(), ctx());
    const frames = cardFrames();
    const reader = res.body.getReader();
    const decoder = new TextDecoder();

    const first = await reader.read(); // frame 0 waits 0: it is out at once
    expect(decoder.decode(first.value)).toBe(frames[0].data);

    let second = null;
    const pending = reader.read().then((r) => (second = r));
    await new Promise((r) => setTimeout(r, 10));
    expect(second, "frame 1 is held back until its wait is over").toBeNull();
    expect(sleep).toHaveBeenLastCalledWith(frames[1].wait);

    gates.shift()();
    await pending;
    expect(decoder.decode(second.value)).toBe(frames[1].data);
    await reader.cancel();
  });

  it("waits with the real clock when no sleep is given", async () => {
    vi.useFakeTimers();
    try {
      const res = await createHandler(createGtidProxy({ fetchImpl: upstream() }))(from("/", CURL), env(), ctx());
      const frames = cardFrames();
      const reader = res.body.getReader();
      let got = [];
      const pump = (async () => {
        for (let i = 0; i < 2; i++) got.push((await reader.read()).value);
      })();
      await vi.advanceTimersByTimeAsync(0);
      expect(got.length, "frame 0 needs no time").toBe(1);
      await vi.advanceTimersByTimeAsync(frames[1].wait - 1);
      expect(got.length, "frame 1 is not due yet").toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      await pump;
      expect(got.length).toBe(2);
      await reader.cancel();
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops when the client goes away (Ctrl-C): no frame is waited for or made after the cancel", async () => {
    const gates = [];
    const sleep = vi.fn((ms) => (ms === 0 ? Promise.resolve() : new Promise((open) => gates.push(open))));
    const res = await handler({ sleep })(from("/", CURL), env(), ctx());
    const reader = res.body.getReader();
    await reader.read(); // frame 0
    const waiting = reader.read().catch(() => null); // frame 1 is asleep
    await new Promise((r) => setTimeout(r, 10));
    const calls = sleep.mock.calls.length;

    await reader.cancel(); // Ctrl-C at the other end
    gates.shift()(); // the sleep that was in flight ends after the client is gone
    await new Promise((r) => setTimeout(r, 10));
    await waiting;
    expect(sleep.mock.calls.length, "nothing was scheduled after the cancel").toBe(calls);
  });

  it("gives a browser at / the site, untouched", async () => {
    const e = env();
    const req = from("/", CHROME);
    const res = await handler({ sleep: instant() })(req, e, ctx());
    expect(await res.text()).toBe("asset /");
    expect(e.ASSETS.fetch).toHaveBeenCalledTimes(1);
    expect(e.ASSETS.fetch).toHaveBeenCalledWith(req);
  });

  it("gives a request with no User-Agent the site too", async () => {
    const e = env();
    const res = await handler({ sleep: instant() })(from("/"), e, ctx());
    expect(await res.text()).toBe("asset /");
  });

  it("gives curl only the card at /: any other path, and any other method, is the site as before", async () => {
    const sleep = instant();
    const h = handler({ sleep });
    for (const [path, method] of [["/", "HEAD"], ["/", "POST"], ["/index.html", "GET"], ["/assets/index.js", "GET"], ["/plain", "HEAD"], ["/plain/", "GET"]]) {
      const e = env();
      const res = await h(from(path, CURL, method), e, ctx());
      expect(e.ASSETS.fetch, `${method} ${path}`).toHaveBeenCalledTimes(1);
      expect(res.headers.get("content-type") ?? "", `${method} ${path}`).not.toContain("text/plain; charset=utf-8");
    }
    expect(sleep).not.toHaveBeenCalled();
  });

  it("keeps the query string out of it: curl at /?x=1 is still the card", async () => {
    const res = await handler({ sleep: instant() })(from("/?x=1", CURL), env(), ctx());
    expect((await res.text()).startsWith(cardFrames()[0].data)).toBe(true);
  });

  it("leaves /api alone for curl: the JSON 404 and the gtid proxy", async () => {
    const h = handler({ sleep: instant() });
    const nope = await h(from("/api/nope", CURL), env(), ctx());
    expect(nope.status).toBe(404);
    expect(nope.headers.get("content-type")).toContain("application/json");
    const price = await h(from("/api/gtid/price", CURL), env(), ctx());
    expect(price.status).toBe(200);
    expect((await price.json()).data.buy).toBe(78500);
  });
});

describe("worker: old links to the world at /", () => {
  const BROWSER = { headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36" } };
  const at = (path) => new Request(`https://ezrabrilliant.com${path}`, BROWSER);

  it("sends a deep link made before the move to /world/, with its query kept", async () => {
    const handle = createHandler(createGtidProxy({ fetchImpl: upstream() }));
    for (const q of ["?stop=4", "?window&place=900,50,800,700", "?play", "?build=lighthouse"]) {
      const e = env();
      const res = await handle(at("/" + q), e, ctx());
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe("https://ezrabrilliant.com/world/" + q);
      expect(e.ASSETS.fetch).not.toHaveBeenCalled();
    }
  });

  it("leaves the home page alone, with no query or with one the world does not read", async () => {
    const handle = createHandler(createGtidProxy({ fetchImpl: upstream() }));
    for (const path of ["/", "/?utm_source=x", "/?v=123"]) {
      const e = env();
      const res = await handle(at(path), e, ctx());
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("asset /");
    }
  });

  it("does not redirect the world's own address or the written pages", async () => {
    const handle = createHandler(createGtidProxy({ fetchImpl: upstream() }));
    for (const path of ["/world/?stop=4", "/work/gtid/?stop=4"]) {
      const res = await handle(at(path), env(), ctx());
      expect(res.status).toBe(200);
    }
  });
});

describe("worker: /plain (the card with no escape codes)", () => {
  it("answers every client with the plain card, browsers included", async () => {
    for (const headers of [CURL, CHROME, {}]) {
      const e = env();
      const res = await handler({ sleep: instant() })(from("/plain", headers), e, ctx());
      expect(res.status).toBe(200);
      expectCardHeaders(res);
      const body = await res.text();
      expect(body).toBe(plainCard());
      expect(body).not.toContain("\x1b");
      expect(e.ASSETS.fetch).not.toHaveBeenCalled();
    }
  });

  it("needs no sleep: it is one answer, not a stream", async () => {
    const sleep = instant();
    await (await handler({ sleep })(from("/plain", CURL), env(), ctx())).text();
    expect(sleep).not.toHaveBeenCalled();
  });
});
