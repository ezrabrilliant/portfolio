import { describe, expect, it, vi } from "vitest";
import { createHandler } from "./index.js";
import { createGtidProxy } from "../server/gtidProxy.js";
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
