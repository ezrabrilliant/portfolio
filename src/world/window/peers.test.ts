import { describe, expect, it } from "vitest";
import type { Rect } from "./measure";
import {
  CHANNEL, HEARTBEAT_MS, MIN_GAP_MS, PEER_TIMEOUT_MS, openChannel, outgoing, prune, receive,
  type ChannelEnv, type PeerMessage, type PeerTable,
} from "./peers";

const r: Rect = { x: 0, y: 0, w: 640, h: 1080 };
const r2: Rect = { x: 640, y: 0, w: 640, h: 1080 };
const rectMsg = (id: string, rect: Rect = r): PeerMessage => ({ kind: "rect", id, mon: "0,0,1920x1080", rect });

describe("receive", () => {
  it("stores a new window and says it is new", () => {
    const table: PeerTable = new Map();
    expect(receive(table, rectMsg("b"), 1000, "a")).toBe(true);
    expect(table.get("b")).toEqual({ mon: "0,0,1920x1080", rect: r, seen: 1000 });
  });
  it("refreshes a window it knows, and says it is not new", () => {
    const table: PeerTable = new Map();
    receive(table, rectMsg("b"), 1000, "a");
    expect(receive(table, rectMsg("b", r2), 1500, "a")).toBe(false);
    expect(table.get("b")).toEqual({ mon: "0,0,1920x1080", rect: r2, seen: 1500 });
  });
  it("ignores its own messages", () => {
    const table: PeerTable = new Map();
    expect(receive(table, rectMsg("a"), 1000, "a")).toBe(false);
    expect(table.size).toBe(0);
  });
  it("forgets a window that says goodbye", () => {
    const table: PeerTable = new Map();
    receive(table, rectMsg("b"), 1000, "a");
    expect(receive(table, { kind: "bye", id: "b" }, 1100, "a")).toBe(false);
    expect(table.size).toBe(0);
  });
});

describe("prune", () => {
  it("drops a window silent for more than 2.6 s", () => {
    expect(PEER_TIMEOUT_MS).toBe(2600);
    const table: PeerTable = new Map();
    receive(table, rectMsg("b"), 1000, "a");
    expect(prune(table, 3600)).toBe(false);
    expect(table.has("b")).toBe(true);
    expect(prune(table, 3601)).toBe(true);
    expect(table.size).toBe(0);
  });
  it("keeps the others and says nothing was dropped when all are fresh", () => {
    const table: PeerTable = new Map();
    receive(table, rectMsg("b"), 1000, "a");
    receive(table, rectMsg("c"), 3000, "a");
    expect(prune(table, 3601)).toBe(true);
    expect([...table.keys()]).toEqual(["c"]);
    expect(prune(table, 3602)).toBe(false);
  });
});

describe("outgoing", () => {
  it("sends the first rectangle at once", () => {
    expect(outgoing(null, r, 0)).toBe(true);
  });
  it("repeats an unchanged rectangle once a second", () => {
    expect(HEARTBEAT_MS).toBe(1000);
    expect(outgoing({ rect: r, at: 0 }, r, 500)).toBe(false);
    expect(outgoing({ rect: r, at: 0 }, r, 1000)).toBe(true);
  });
  it("sends a changed rectangle at most every 40 ms", () => {
    expect(MIN_GAP_MS).toBe(40);
    expect(outgoing({ rect: r, at: 0 }, r2, 30)).toBe(false);
    expect(outgoing({ rect: r, at: 0 }, r2, 40)).toBe(true);
  });
  it("compares whole pixels: a move under half a pixel is not a change", () => {
    expect(outgoing({ rect: r, at: 0 }, { ...r, x: 0.3 }, 100)).toBe(false);
    expect(outgoing({ rect: r, at: 0 }, { ...r, x: 0.7 }, 100)).toBe(true);
  });
});

/** A BroadcastChannel that remembers what it was given and lets a test deliver a message to it. */
class FakeChannel {
  static all: FakeChannel[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  posted: unknown[] = [];
  closed = false;
  readonly name: string;
  constructor(name: string) { this.name = name; FakeChannel.all.push(this); }
  postMessage(m: unknown) { this.posted.push(m); }
  close() { this.closed = true; }
}

describe("openChannel over BroadcastChannel", () => {
  const env = (): ChannelEnv => {
    FakeChannel.all = [];
    return { BroadcastChannel: FakeChannel as unknown as typeof BroadcastChannel };
  };

  it("posts to the channel, takes messages from it, and closes it", () => {
    const got: PeerMessage[] = [];
    const ch = openChannel((m) => got.push(m), env());
    const bc = FakeChannel.all[0];
    expect(bc.name).toBe(CHANNEL);
    ch.post(rectMsg("a"));
    expect(bc.posted).toEqual([rectMsg("a")]);
    bc.onmessage?.({ data: rectMsg("b", r2) });
    expect(got).toEqual([rectMsg("b", r2)]);
    ch.close();
    expect(bc.closed).toBe(true);
  });
  it("does not post after it is closed", () => {
    const ch = openChannel(() => {}, env());
    ch.close();
    ch.post(rectMsg("a"));
    expect(FakeChannel.all[0].posted).toEqual([]);
  });
  it("drops what does not look like a peer message", () => {
    const got: PeerMessage[] = [];
    openChannel((m) => got.push(m), env());
    const bc = FakeChannel.all[0];
    for (const data of [null, "hi", 3, {}, { kind: "rect" }, { kind: "rect", id: "b", mon: "m", rect: { x: 0, y: 0, w: "wide", h: 1 } }, { kind: "rect", id: "b", mon: "m", rect: { x: NaN, y: 0, w: 1, h: 1 } }, { kind: "other", id: "b" }]) {
      bc.onmessage?.({ data });
    }
    expect(got).toEqual([]);
  });
  it("does not throw when the channel refuses a message, or cannot be made", () => {
    class Refusing extends FakeChannel { postMessage(): void { throw new Error("closed"); } }
    expect(() => openChannel(() => {}, { BroadcastChannel: Refusing as unknown as typeof BroadcastChannel }).post(rectMsg("a"))).not.toThrow();
    class Failing { constructor() { throw new Error("denied"); } }
    expect(() => openChannel(() => {}, { BroadcastChannel: Failing as unknown as typeof BroadcastChannel }).post(rectMsg("a"))).not.toThrow();
  });
});

// Review Focus 3: storage blocked, or no BroadcastChannel
describe("openChannel over storage events", () => {
  /** A storage that remembers its writes, and a `listen` a test can fire. */
  const setup = (setItem?: (k: string, v: string) => void) => {
    const writes: Array<[string, string]> = [];
    let handler: ((e: { key: string | null; newValue: string | null }) => void) | null = null;
    let unlistened = false;
    const env: ChannelEnv = {
      BroadcastChannel: undefined,
      storage: { setItem: setItem ?? ((k, v) => { writes.push([k, v]); }) },
      listen: (fn) => { handler = fn; return () => { unlistened = true; handler = null; }; },
    };
    return { env, writes, fire: (e: { key: string | null; newValue: string | null }) => handler?.(e), isListening: () => handler !== null, wasUnlistened: () => unlistened };
  };

  it("writes the message under the channel's key", () => {
    const s = setup();
    openChannel(() => {}, s.env).post(rectMsg("a"));
    expect(s.writes).toHaveLength(1);
    expect(s.writes[0][0]).toBe("ezra-window-view");
    expect(JSON.parse(s.writes[0][1])).toMatchObject(rectMsg("a"));
  });
  it("makes every write different, so a repeated message still fires a storage event", () => {
    const s = setup();
    const ch = openChannel(() => {}, s.env);
    ch.post(rectMsg("a"));
    ch.post(rectMsg("a"));
    expect(s.writes[0][1]).not.toBe(s.writes[1][1]);
  });
  it("hands a storage event for its key to onMessage, and stops listening when closed", () => {
    const s = setup();
    const got: PeerMessage[] = [];
    const ch = openChannel((m) => got.push(m), s.env);
    s.fire({ key: "ezra-window-view", newValue: JSON.stringify(rectMsg("b", r2)) });
    expect(got).toEqual([rectMsg("b", r2)]);
    ch.close();
    expect(s.wasUnlistened()).toBe(true);
  });
  it("reads what its own posts look like, nonce and all", () => {
    const sender = setup();
    openChannel(() => {}, sender.env).post(rectMsg("a"));
    const got: PeerMessage[] = [];
    const receiver = setup();
    openChannel((m) => got.push(m), receiver.env);
    receiver.fire({ key: "ezra-window-view", newValue: sender.writes[0][1] });
    expect(got).toEqual([rectMsg("a")]);
  });
  it("ignores other keys, removals and garbage", () => {
    const s = setup();
    const got: PeerMessage[] = [];
    openChannel((m) => got.push(m), s.env);
    s.fire({ key: "something-else", newValue: JSON.stringify(rectMsg("b")) });
    s.fire({ key: "ezra-window-view", newValue: null });
    s.fire({ key: null, newValue: null });
    s.fire({ key: "ezra-window-view", newValue: "{not json" });
    s.fire({ key: "ezra-window-view", newValue: JSON.stringify({ kind: "rect" }) });
    expect(got).toEqual([]);
  });
  it("does not throw when setItem throws", () => {
    const s = setup(() => { throw new Error("QuotaExceededError"); });
    expect(() => openChannel(() => {}, s.env).post(rectMsg("a"))).not.toThrow();
  });
  it("does not post after it is closed", () => {
    const s = setup();
    const ch = openChannel(() => {}, s.env);
    ch.close();
    ch.post(rectMsg("a"));
    expect(s.writes).toEqual([]);
  });
});

describe("openChannel with no transport", () => {
  it("returns a channel that does nothing, and does not throw", () => {
    const ch = openChannel(() => { throw new Error("nothing can arrive"); }, { BroadcastChannel: undefined, storage: undefined, listen: undefined });
    expect(() => { ch.post(rectMsg("a")); ch.close(); }).not.toThrow();
  });
  it("copes with storage but no way to listen, and with a listener but no storage", () => {
    const writes: string[] = [];
    const sendOnly = openChannel(() => {}, { storage: { setItem: (_k, v) => { writes.push(v); } } });
    sendOnly.post(rectMsg("a"));
    expect(writes).toHaveLength(1);
    let listening = false;
    const listenOnly = openChannel(() => {}, { listen: () => { listening = true; return () => { listening = false; }; } });
    expect(() => listenOnly.post(rectMsg("a"))).not.toThrow();
    listenOnly.close();
    expect(listening).toBe(false);
  });
});
