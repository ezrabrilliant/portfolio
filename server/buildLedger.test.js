import { describe, expect, it } from "vitest";
import { addressKey, createLedger, DEFAULT_LIMITS, GAP_MS, limitsFromEnv, memoryStorage, RESERVE_USD, visitorId } from "./buildLedger.js";

const T0 = Date.parse("2026-12-16T10:00:00.000Z");
const MIDNIGHT = "2026-12-17T00:00:00.000Z";
const NEXT_MONTH = "2027-01-01T00:00:00.000Z";
const SEC = 1000;
const DAY = 86_400_000;

/** A ledger over fresh memory storage, with a clock the test moves by hand. */
function setup(limits = {}) {
  const clock = { t: T0 };
  const storage = memoryStorage();
  const ledger = createLedger({ storage, now: () => clock.t, limits: { ...DEFAULT_LIMITS, ...limits } });
  return { ledger, storage, clock };
}

/** Moves the clock on, takes a call for `visitor` and settles it as the proxy would. Returns the take's answer. */
async function takeAndSettle(s, visitor, outcome, afterMs = 0) {
  s.clock.t += afterMs;
  const taken = await s.ledger.take(visitor);
  if (taken.ok) await s.ledger.settle(taken.ticket, outcome);
  return taken;
}

describe("constants", () => {
  it("holds the numbers the spec fixes", () => {
    expect(DEFAULT_LIMITS).toEqual({ perVisitorDay: 6, perDay: 25, monthUsd: 0.8 });
    expect(GAP_MS).toBe(8000);
    expect(RESERVE_USD).toBe(0.025);
  });
});

describe("per visitor", () => {
  it("allows six takes 9 s apart (left 5..0) and refuses the seventh until the next UTC midnight", async () => {
    const s = setup();
    const lefts = [];
    for (let i = 0; i < 6; i++) {
      const r = await takeAndSettle(s, "v", { usd: 0.005, counted: true }, i === 0 ? 0 : 9 * SEC);
      expect(r.ok).toBe(true);
      lefts.push(r.left);
    }
    expect(lefts).toEqual([5, 4, 3, 2, 1, 0]);
    s.clock.t += 9 * SEC;
    expect(await s.ledger.take("v")).toEqual({ ok: false, scope: "you", until: MIDNIGHT });
  });

  it("refuses a second take 1 s later until the first plus 8 s, but lets another visitor in at that moment", async () => {
    const s = setup();
    expect((await s.ledger.take("a")).ok).toBe(true);
    s.clock.t += 1 * SEC;
    expect(await s.ledger.take("a")).toEqual({ ok: false, scope: "you", until: new Date(T0 + GAP_MS).toISOString() });
    expect((await s.ledger.take("b")).ok).toBe(true);
  });

  it("allows the next take exactly 8 s after the last", async () => {
    const s = setup();
    await s.ledger.take("a");
    s.clock.t += GAP_MS - 1;
    expect((await s.ledger.take("a")).ok).toBe(false);
    s.clock.t += 1;
    expect((await s.ledger.take("a")).ok).toBe(true);
  });

  it("gives every take its own ticket", async () => {
    const s = setup();
    const a = await s.ledger.take("a");
    const b = await s.ledger.take("b");
    expect(a.ticket).toBeTruthy();
    expect(b.ticket).toBeTruthy();
    expect(a.ticket).not.toBe(b.ticket);
  });
});

describe("everyone", () => {
  it("refuses the 26th visitor of the day with scope workshop until the next midnight", async () => {
    const s = setup();
    for (let i = 0; i < 25; i++) {
      const r = await takeAndSettle(s, `v${i}`, { usd: 0.005, counted: true });
      expect(r.ok).toBe(true);
    }
    expect(await s.ledger.take("v25")).toEqual({ ok: false, scope: "workshop", until: MIDNIGHT });
  });

  it("answers the workshop's refusal before the visitor's own, when both apply", async () => {
    const s = setup({ perVisitorDay: 1, perDay: 1 });
    await s.ledger.take("a");
    s.clock.t += 20 * SEC;
    expect(await s.ledger.take("a")).toMatchObject({ ok: false, scope: "workshop" });
  });
});

describe("peek", () => {
  it("says 6 left before any take, then the same refusal take gives after six takes", async () => {
    const s = setup();
    expect(await s.ledger.peek("v")).toEqual({ ok: true, left: 6 });
    for (let i = 0; i < 6; i++) await takeAndSettle(s, "v", { usd: 0.005, counted: true }, 9 * SEC);
    s.clock.t += 9 * SEC;
    const peeked = await s.ledger.peek("v");
    expect(peeked).toEqual({ ok: false, scope: "you", until: MIDNIGHT });
    expect(await s.ledger.take("v")).toEqual(peeked);
  });

  it("reports what is left after a take, and the gap's refusal while it lasts", async () => {
    const s = setup();
    await s.ledger.take("v");
    expect(await s.ledger.peek("v")).toEqual({ ok: false, scope: "you", until: new Date(T0 + GAP_MS).toISOString() });
    s.clock.t += GAP_MS;
    expect(await s.ledger.peek("v")).toEqual({ ok: true, left: 5 });
  });

  it("changes nothing: a hundred peeks write no storage and leave every later answer as it was", async () => {
    const s = setup();
    let puts = 0;
    const put = s.storage.put;
    s.storage.put = async (...a) => {
      puts++;
      return put(...a);
    };
    for (let i = 0; i < 100; i++) await s.ledger.peek("v");
    expect(puts).toBe(0);
    const lefts = [];
    for (let i = 0; i < 6; i++) lefts.push((await takeAndSettle(s, "v", { usd: 0.005, counted: true }, i === 0 ? 0 : 9 * SEC)).left);
    expect(lefts).toEqual([5, 4, 3, 2, 1, 0]);
  });

  it("refuses for the month's cap just as take does", async () => {
    const s = setup({ monthUsd: 0.03 });
    await takeAndSettle(s, "a", { usd: 0.01, counted: true });
    expect(await s.ledger.peek("b")).toEqual({ ok: false, scope: "workshop", until: NEXT_MONTH });
  });
});

describe("the month's money", () => {
  it("refuses when settled spend plus the reserve would pass the cap, until the first of next month", async () => {
    const s = setup({ monthUsd: 0.05 });
    expect((await takeAndSettle(s, "a", { usd: 0.02, counted: true })).ok).toBe(true);
    expect((await takeAndSettle(s, "b", { usd: 0.02, counted: true })).ok).toBe(true);
    expect(await s.ledger.take("c")).toEqual({ ok: false, scope: "workshop", until: NEXT_MONTH });
  });

  it("lets a spend land exactly on the cap, no float drift (0.8 in 32 reservations of 0.025)", async () => {
    const s = setup({ perDay: 1000, perVisitorDay: 1000, monthUsd: 0.8 });
    for (let i = 0; i < 32; i++) expect((await s.ledger.take(`v${i}`)).ok).toBe(true);
    expect(await s.ledger.take("v32")).toEqual({ ok: false, scope: "workshop", until: NEXT_MONTH });
  });

  it("keeps a take that is never settled reserved at 0.025", async () => {
    const s = setup({ monthUsd: 0.05 });
    expect((await s.ledger.take("a")).ok).toBe(true);
    expect((await s.ledger.take("b")).ok).toBe(true); // 0.025 + 0.025 reserved: exactly the cap
    expect(await s.ledger.take("c")).toMatchObject({ ok: false, scope: "workshop" });
  });

  it("counts an unknown cost (usd null) as the reserved 0.025", async () => {
    const s = setup({ monthUsd: 0.05 });
    expect((await takeAndSettle(s, "a", { usd: null, counted: false })).ok).toBe(true);
    expect((await takeAndSettle(s, "b", { usd: null, counted: false })).ok).toBe(true);
    expect(await s.ledger.take("c")).toMatchObject({ ok: false, scope: "workshop" });
  });

  it.each([["NaN", NaN], ["negative", -0.01], ["Infinity", Infinity], ["undefined", undefined], ["a string", "0.01"]])(
    "treats a cost that is %s as unknown and keeps the reservation",
    async (_name, usd) => {
      const s = setup({ monthUsd: 0.05 });
      await takeAndSettle(s, "a", { usd, counted: true });
      await takeAndSettle(s, "b", { usd, counted: true });
      expect(await s.ledger.take("c")).toMatchObject({ ok: false, scope: "workshop" });
    },
  );

  it("replaces the reservation with the real, smaller cost", async () => {
    const s = setup({ monthUsd: 0.05 });
    await takeAndSettle(s, "a", { usd: 0, counted: true });
    await takeAndSettle(s, "b", { usd: 0, counted: true });
    // spend is 0, so two more reservations fit
    expect((await takeAndSettle(s, "c", { usd: null, counted: true })).ok).toBe(true);
    expect((await s.ledger.take("d")).ok).toBe(true);
    expect((await s.ledger.take("e")).ok).toBe(false);
  });

  it("settling a ticket twice changes nothing the second time", async () => {
    const s = setup({ monthUsd: 0.05 });
    const a = await s.ledger.take("a");
    await s.ledger.settle(a.ticket, { usd: 0.001, counted: true });
    await s.ledger.settle(a.ticket, { usd: 0, counted: false }); // ignored: neither the cost nor the refund
    s.clock.t += 9 * SEC;
    expect(await s.ledger.peek("a")).toEqual({ ok: true, left: 5 }); // a's call was not given back the second time
    expect((await s.ledger.take("b")).ok).toBe(true); // 0.001 settled + 0.025 reserved
    expect(await s.ledger.take("c")).toMatchObject({ ok: false, scope: "workshop" }); // 0.001 + 0.025 + 0.025 > 0.05
  });

  it("ignores a ticket it never gave", async () => {
    const s = setup({ monthUsd: 0.05 });
    await s.ledger.take("a");
    await s.ledger.settle("nonsense", { usd: 0, counted: false });
    await s.ledger.settle(undefined, { usd: 0, counted: false });
    await s.ledger.settle(null);
    expect((await s.ledger.take("b")).ok).toBe(true);
    expect((await s.ledger.take("c")).ok).toBe(false); // a's reservation is still held
  });

  it("cannot be pushed past the cap by ten requests arriving together", async () => {
    const s = setup({ monthUsd: 0.1, perDay: 100 });
    const answers = await Promise.all(Array.from({ length: 10 }, (_, i) => s.ledger.take(`v${i}`)));
    expect(answers.filter((r) => r.ok)).toHaveLength(4);
  });

  it("lets one visitor through only once when two requests arrive together", async () => {
    const s = setup();
    const answers = await Promise.all([s.ledger.take("v"), s.ledger.take("v")]);
    expect(answers.filter((r) => r.ok)).toHaveLength(1);
  });
});

describe("a call that is not counted", () => {
  it("gives the visitor's call back but keeps its cost in the month", async () => {
    const s = setup({ monthUsd: 0.07 });
    const first = await takeAndSettle(s, "v", { usd: 0.03, counted: false });
    expect(first.left).toBe(5);
    const second = await takeAndSettle(s, "v", { usd: 0.03, counted: true }, 9 * SEC);
    expect(second.left).toBe(5); // the first call was given back
    // 0.03 + 0.03 settled: the first call's cost still counts
    expect(await takeAndSettle(s, "w", { usd: 0, counted: true })).toMatchObject({ ok: false, scope: "workshop" });
  });

  it("gives the day's call back too", async () => {
    const s = setup({ perDay: 2 });
    await takeAndSettle(s, "a", { usd: 0.001, counted: false });
    expect((await takeAndSettle(s, "b", { usd: 0.001, counted: true })).ok).toBe(true);
    expect((await takeAndSettle(s, "c", { usd: 0.001, counted: true })).ok).toBe(true);
    expect(await s.ledger.take("d")).toMatchObject({ ok: false, scope: "workshop" });
  });

  it("still makes the visitor wait 8 s", async () => {
    const s = setup();
    await takeAndSettle(s, "v", { usd: 0.001, counted: false });
    s.clock.t += 1 * SEC;
    expect(await s.ledger.take("v")).toEqual({ ok: false, scope: "you", until: new Date(T0 + GAP_MS).toISOString() });
  });

  it("gives a visitor's calls back only up to three times their daily builds: the 19th attempt is refused until midnight", async () => {
    const s = setup();
    for (let i = 0; i < 18; i++) {
      const r = await takeAndSettle(s, "v", { usd: 0.002, counted: false }, i === 0 ? 0 : 9 * SEC);
      expect(r, `attempt ${i + 1}`).toMatchObject({ ok: true, left: 5 });
    }
    s.clock.t += 9 * SEC;
    const refused = { ok: false, scope: "you", until: MIDNIGHT };
    expect(await s.ledger.peek("v")).toEqual(refused);
    expect(await s.ledger.take("v")).toEqual(refused);
    // someone else is not affected, and the next day the visitor starts afresh
    expect((await s.ledger.take("w")).ok).toBe(true);
    s.clock.t = Date.parse(MIDNIGHT);
    expect(await s.ledger.take("v")).toMatchObject({ ok: true, left: 5 });
  });

  it("gives the day's calls back only up to three times the day's builds: the 76th attempt is refused for everyone until midnight", async () => {
    const s = setup();
    for (let i = 0; i < 75; i++) expect((await takeAndSettle(s, `v${i}`, { usd: 0.001, counted: false })).ok, `attempt ${i + 1}`).toBe(true);
    expect(await s.ledger.take("v75")).toEqual({ ok: false, scope: "workshop", until: MIDNIGHT });
    s.clock.t = Date.parse(MIDNIGHT);
    expect((await s.ledger.take("v75")).ok).toBe(true);
  });

  it("counts a counted build as an attempt too, so an honest visitor still gets their six builds after twelve declined ones", async () => {
    const s = setup();
    for (let i = 0; i < 12; i++) expect((await takeAndSettle(s, "v", { usd: 0.002, counted: false }, 9 * SEC)).ok).toBe(true);
    const lefts = [];
    for (let i = 0; i < 6; i++) lefts.push((await takeAndSettle(s, "v", { usd: 0.005, counted: true }, 9 * SEC)).left);
    expect(lefts).toEqual([5, 4, 3, 2, 1, 0]);
    s.clock.t += 9 * SEC;
    expect(await s.ledger.take("v")).toEqual({ ok: false, scope: "you", until: MIDNIGHT });
  });

  it("reads a record stored before attempts were counted as no attempts yet, and still stops the 19th", async () => {
    const s = setup();
    // today's record as the ledger wrote it before `tries`: one visitor and the day's total, no attempt counts
    await s.storage.put("ledger", {
      month: "2026-12",
      settled: 0,
      seq: 1,
      reserved: new Map(),
      day: "2026-12-16",
      total: 1,
      visitors: new Map([["v", { count: 1, last: T0 - 60 * SEC }]]),
    });
    for (let i = 0; i < 18; i++) expect((await takeAndSettle(s, "v", { usd: 0.002, counted: false }, i === 0 ? 0 : 9 * SEC)).ok, `attempt ${i + 1}`).toBe(true);
    s.clock.t += 9 * SEC;
    expect(await s.ledger.take("v")).toEqual({ ok: false, scope: "you", until: MIDNIGHT });
  });

  it("does not refund a later day's counts when a call from an earlier day is settled after midnight", async () => {
    const s = setup();
    s.clock.t = Date.parse("2026-12-16T23:59:55.000Z");
    const late = await s.ledger.take("v");
    s.clock.t += 10 * SEC; // five seconds into 17 December
    expect((await s.ledger.take("v")).left).toBe(5);
    await s.ledger.settle(late.ticket, { usd: 0.001, counted: false });
    s.clock.t += 9 * SEC;
    expect((await s.ledger.take("v")).left).toBe(4);
  });
});

describe("days and months", () => {
  it("clears the visitor's and the day's counts on a new day", async () => {
    const s = setup({ perVisitorDay: 1, perDay: 1 });
    expect((await takeAndSettle(s, "v", { usd: 0.001, counted: true })).left).toBe(0);
    expect(await s.ledger.take("v")).toMatchObject({ ok: false, scope: "workshop" });
    s.clock.t = Date.parse(MIDNIGHT);
    expect(await s.ledger.peek("v")).toEqual({ ok: true, left: 1 });
    expect((await s.ledger.take("v")).ok).toBe(true);
  });

  it("keeps the month's spend across a new day within the month", async () => {
    const s = setup({ perVisitorDay: 1, perDay: 1, monthUsd: 0.06 });
    s.clock.t = Date.parse("2026-12-10T12:00:00.000Z");
    await takeAndSettle(s, "a", { usd: 0.02, counted: true });
    await takeAndSettle(s, "b", { usd: 0.02, counted: true }, DAY); // 11 December: the day's limit of 1 was cleared; 0.04 settled
    expect(await takeAndSettle(s, "c", { usd: 0.02, counted: true }, DAY)).toEqual({ ok: false, scope: "workshop", until: NEXT_MONTH }); // 0.04 + 0.025 > 0.06
  });

  it("clears the month's spend on a new month", async () => {
    const s = setup({ monthUsd: 0.05, perDay: 100 });
    s.clock.t = Date.parse("2026-12-31T12:00:00.000Z");
    await takeAndSettle(s, "a", { usd: 0.03, counted: true });
    expect(await s.ledger.take("b")).toMatchObject({ ok: false, scope: "workshop" });
    s.clock.t = Date.parse("2027-01-01T00:00:00.000Z");
    expect((await s.ledger.take("b")).ok).toBe(true);
  });

  it("clears the month's spend, and its unsettled reservations, on a new month", async () => {
    const s = setup({ monthUsd: 0.05, perDay: 100 });
    s.clock.t = Date.parse("2026-12-31T12:00:00.000Z");
    await s.ledger.take("a"); // never settled
    s.clock.t += 9 * SEC;
    await s.ledger.take("b"); // never settled: the month is full
    s.clock.t += 9 * SEC;
    expect((await s.ledger.take("c")).ok).toBe(false);
    s.clock.t = Date.parse("2027-01-01T00:00:00.000Z");
    expect((await s.ledger.take("c")).ok).toBe(true);
  });

  it("ignores a ticket from an earlier month, so it cannot release a new month's reservation", async () => {
    const s = setup({ monthUsd: 0.05, perDay: 100 });
    s.clock.t = Date.parse("2026-12-31T23:59:59.000Z");
    const old = await s.ledger.take("a");
    s.clock.t = Date.parse("2027-01-01T00:00:10.000Z");
    expect((await s.ledger.take("b")).ok).toBe(true); // 0.025 reserved
    await s.ledger.settle(old.ticket, { usd: 0, counted: false });
    expect((await s.ledger.take("c")).ok).toBe(true); // 0.05 reserved: the cap
    expect((await s.ledger.take("d")).ok).toBe(false);
  });

  it("holds no state of its own: a second ledger over the same storage sees the first one's calls", async () => {
    const s = setup();
    const other = createLedger({ storage: s.storage, now: () => s.clock.t });
    const a = await s.ledger.take("v");
    s.clock.t += 9 * SEC;
    expect(await other.peek("v")).toEqual({ ok: true, left: 5 });
    await other.settle(a.ticket, { usd: 0.01, counted: false });
    expect(await s.ledger.peek("v")).toEqual({ ok: true, left: 6 });
  });
});

describe("limitsFromEnv", () => {
  it("overrides only what is set", () => {
    expect(limitsFromEnv({ BUILD_PER_DAY: "10" })).toEqual({ perVisitorDay: 6, perDay: 10, monthUsd: 0.8 });
    expect(limitsFromEnv({ BUILD_PER_VISITOR_DAY: "3", BUILD_PER_DAY: "12", BUILD_MONTH_USD: "1.5" })).toEqual({
      perVisitorDay: 3,
      perDay: 12,
      monthUsd: 1.5,
    });
  });

  it("uses the defaults for nothing at all", () => {
    expect(limitsFromEnv({})).toEqual({ perVisitorDay: 6, perDay: 25, monthUsd: 0.8 });
    expect(limitsFromEnv(undefined)).toEqual({ perVisitorDay: 6, perDay: 25, monthUsd: 0.8 });
  });

  it.each(["abc", "-1", "", "  ", "1e3", "0x10", "2.5", "NaN", "Infinity"])("falls back to the default for %j", (bad) => {
    expect(limitsFromEnv({ BUILD_PER_VISITOR_DAY: bad, BUILD_PER_DAY: bad })).toEqual({ perVisitorDay: 6, perDay: 25, monthUsd: 0.8 });
  });

  it.each(["abc", "-1", "", "1e3", "Infinity", "NaN"])("falls back to the default month cap for %j", (bad) => {
    expect(limitsFromEnv({ BUILD_MONTH_USD: bad }).monthUsd).toBe(0.8);
  });

  it("takes a plain number from the environment too, and 0 as a real switch-off", () => {
    expect(limitsFromEnv({ BUILD_PER_DAY: 40, BUILD_MONTH_USD: 2 })).toEqual({ perVisitorDay: 6, perDay: 40, monthUsd: 2 });
    expect(limitsFromEnv({ BUILD_PER_DAY: "0" }).perDay).toBe(0);
  });

  it("a limit of 0 refuses every take", async () => {
    const s = setup(limitsFromEnv({ BUILD_PER_DAY: "0" }));
    expect(await s.ledger.take("v")).toMatchObject({ ok: false, scope: "workshop" });
  });
});

describe("createLedger with only some limits given", () => {
  // a missing limit must never mean no limit: each one left out is its default
  const ledgerWith = (limits) => createLedger({ storage: memoryStorage(), now: () => T0, limits });

  it("keeps the default day's cap", async () => {
    const ledger = ledgerWith({ perVisitorDay: 100 });
    for (let i = 0; i < 25; i++) expect((await ledger.take(`v${i}`)).ok).toBe(true);
    expect(await ledger.take("v25")).toEqual({ ok: false, scope: "workshop", until: MIDNIGHT });
  });

  it("keeps the default month's cap", async () => {
    const ledger = ledgerWith({ perVisitorDay: 1000, perDay: 1000 });
    for (let i = 0; i < 32; i++) expect((await ledger.take(`v${i}`)).ok).toBe(true);
    expect(await ledger.take("v32")).toEqual({ ok: false, scope: "workshop", until: NEXT_MONTH });
  });

  it("keeps the default visitor's cap", async () => {
    const clock = { t: T0 };
    const ledger = createLedger({ storage: memoryStorage(), now: () => clock.t, limits: { perDay: 1000 } });
    for (let i = 0; i < 6; i++) {
      clock.t += 9 * SEC;
      expect((await ledger.take("v")).ok).toBe(true);
    }
    clock.t += 9 * SEC;
    expect(await ledger.take("v")).toEqual({ ok: false, scope: "you", until: MIDNIGHT });
  });
});

describe("visitorId", () => {
  it("is 16 hex characters, stable, and differs for another day or address", async () => {
    const a = await visitorId("1.2.3.4", "2026-12-16");
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(await visitorId("1.2.3.4", "2026-12-16")).toBe(a);
    expect(await visitorId("1.2.3.4", "2026-12-17")).not.toBe(a);
    expect(await visitorId("1.2.3.5", "2026-12-16")).not.toBe(a);
  });

  it("is the first 8 bytes of SHA-256 of `day|ip`", async () => {
    // sha256("2026-12-16|1.2.3.4"), computed independently with the platform's digest
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("2026-12-16|1.2.3.4")));
    const expected = [...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
    expect(await visitorId("1.2.3.4", "2026-12-16")).toBe(expected);
  });
});

describe("addressKey (what part of an address is the visitor)", () => {
  it("is an IPv4 address as it is, and anything that is not IPv6 too", () => {
    for (const ip of ["203.0.113.7", "1.2.3.4", "unknown", "", "::ffff:203.0.113.7"]) expect(addressKey(ip), ip).toBe(ip);
  });

  it("is an IPv6 address's first four groups, its /64, written one way", () => {
    expect(addressKey("2001:db8:aa:bb:cc:dd:ee:ff")).toBe("2001:db8:aa:bb::/64");
    expect(addressKey("2001:db8:aa:bb::1")).toBe("2001:db8:aa:bb::/64");
    expect(addressKey("2001:0DB8:00aa:00BB:ffff::")).toBe("2001:db8:aa:bb::/64");
    expect(addressKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(addressKey("2001:db8::aa:bb:cc:dd:ee")).toBe("2001:db8:0:aa::/64");
    expect(addressKey("::1")).toBe("0:0:0:0::/64");
    expect(addressKey("::")).toBe("0:0:0:0::/64");
  });

  it("makes two addresses in one /64 one key, and two /64s two", () => {
    expect(addressKey("2001:db8:aa:bb::1")).toBe(addressKey("2001:db8:aa:bb:9:8:7:6"));
    expect(addressKey("2001:db8:aa:bb::1")).not.toBe(addressKey("2001:db8:aa:bc::1"));
  });

  it("leaves anything that is not a well-formed IPv6 address as it is", () => {
    for (const ip of ["1:2:3", "1::2::3", "1:2:3:4:5:6:7:8:9", "2001:db8:gg::1", "12345::1", "1:2:3:4:5:6:7::8"]) expect(addressKey(ip), ip).toBe(ip);
  });
});

describe("memoryStorage", () => {
  it("answers undefined for a key never put, and hands out copies", async () => {
    const m = memoryStorage();
    expect(await m.get("k")).toBeUndefined();
    const value = { n: 1, list: new Map([["a", { x: 1 }]]) };
    await m.put("k", value);
    value.n = 2;
    const read = await m.get("k");
    expect(read.n).toBe(1);
    read.list.get("a").x = 9;
    expect((await m.get("k")).list.get("a").x).toBe(1);
  });
});
