import { describe, expect, it, vi } from "vitest";
import { sunrise } from "./examples/sunrise.js";
import { bold, fg, film, HEADERS, isTerminal, play, stream } from "./index.js";
import { colour, finalScreen, makeScreen } from "./screen.js";

const E = "\x1b[";
const RESET = E + "0m";
const palette = { a: 110, b: 152, c: 234 };
/** A tiny film: 4 pixels wide, 4 tall, so two rows of text. */
const tiny = (indent = 0) => film({ width: 4, height: 4, palette, indent });
const instant = () => vi.fn(() => Promise.resolve());

describe("film: pixels to half blocks", () => {
  it("makes one text row from two pixel rows, writing a colour only where it changes", () => {
    const frames = tiny().draw(["aaaa", "bbbb", "a.a.", ".b.b"]).frames();
    const drawn = frames[1].data;
    // row 0: text colour a over background b, four upper halves
    expect(drawn).toContain(`${E}38;5;110;48;5;152m▀▀▀▀${RESET}`);
    // row 1: an upper half in a, then a lower half in b, each with no background; the colours alternate
    expect(drawn).toContain(`${E}38;5;110m▀${E}38;5;152m▄${E}38;5;110m▀${E}38;5;152m▄${RESET}`);
  });

  it("paints a cell whose two pixels match as a space on that colour", () => {
    const drawn = tiny().draw(["aaaa", "aaaa", "....", "...."]).frames()[1].data;
    expect(drawn).toContain(`${E}48;5;110m    ${RESET}`);
  });

  it("drops uncoloured spaces at the end of a row, and keeps the indent", () => {
    const drawn = tiny(2).draw(["a...", "a...", "....", "...."]).frames()[1].data;
    expect(drawn).toContain(`  ${E}48;5;110m ${E}49m${RESET}`);
    expect(drawn).not.toMatch(/ {3,}\x1b\[0m/);
  });

  it("takes rows as arrays as well as strings, with null for nothing", () => {
    const fromStrings = tiny().draw(["ab..", "ab..", "....", "...."]).frames();
    const fromArrays = tiny().draw([["a", "b", null, null], ["a", "b", null, null], [null, null, null, null], [null, null, null, null]]).frames();
    expect(fromArrays).toEqual(fromStrings);
  });

  it("writes a label over the picture in its own colour, on the picture's colour", () => {
    const drawn = tiny().draw(["aaaa", "aaaa", "....", "...."], { label: { row: 0, x: 1, text: "hi", colour: "c" } }).frames()[1].data;
    expect(drawn).toContain(`${E}48;5;110m ${E}38;5;234mhi `);
  });
});

describe("film: frames", () => {
  it("opens by making room once, then never scrolls again", () => {
    const frames = tiny().draw(["aaaa", "aaaa", "bbbb", "bbbb"]).draw(["bbbb", "bbbb", "bbbb", "bbbb"], { wait: 50 }).frames();
    // room for two rows and a blank line, back up two, remember the corner
    expect(frames[0]).toEqual({ wait: 0, data: "\n\n\n\r" + E + "2A" + "\x1b7" });
    for (const f of frames.slice(1)) {
      // every row is reached from the saved corner with "cursor down"; the one newline is written on the corner's row
      expect(f.data).toMatch(/^(\x1b8(\x1b\[\d+B)?\x1b\[0m\x1b\[2K[^\n\r]*)+\x1b8\n(\x1b\[\d+B)?$/);
      expect(f.data).not.toContain(E + "?25l");
    }
  });

  it("sends only the rows that changed", () => {
    const frames = tiny().draw(["aaaa", "aaaa", "bbbb", "bbbb"]).draw(["aaaa", "aaaa", "aaaa", "aaaa"], { wait: 50 }).frames();
    const second = frames[2].data;
    expect(second.split(E + "2K").length - 1).toBe(1); // one row cleared and rewritten
    expect(second.startsWith("\x1b8" + E + "1B")).toBe(true); // and it is row 1
  });

  it("sends nothing for a picture that changes no row, and gives its wait to the next frame", () => {
    const same = ["aaaa", "aaaa", "bbbb", "bbbb"];
    const frames = tiny().draw(same, { wait: 10 }).draw(same, { wait: 30 }).draw(same, { wait: 40 }).draw(["bbbb", "bbbb", "bbbb", "bbbb"], { wait: 5 }).frames();
    expect(frames.map((f) => f.wait)).toEqual([0, 10, 75]);
  });

  it("prints text under the picture, one frame a line", () => {
    const frames = tiny().draw(["aaaa", "aaaa", "bbbb", "bbbb"]).print(["one", "two"], { first: 300, wait: 70 }).frames();
    expect(frames.slice(2)).toEqual([
      { wait: 300, data: "\x1b8" + E + "2B" + "\r" + RESET + "one\n" },
      { wait: 70, data: "two\n" },
    ]);
  });

  it("gives back a copy, so a caller cannot change the film", () => {
    const card = tiny().draw(["aaaa", "aaaa", "bbbb", "bbbb"]);
    card.frames().length = 0;
    expect(card.frames().length).toBe(2);
  });

  it("refuses what it cannot draw", () => {
    expect(() => film({ width: 4, height: 3, palette })).toThrow(/even/);
    expect(() => film({ width: 0, height: 4, palette })).toThrow(/width/);
    expect(() => tiny().draw(["aaaa"])).toThrow(/rows/);
    expect(() => tiny().draw(["zzzz", "zzzz", "....", "...."])).toThrow(/not in the palette/);
    expect(() => tiny().print(["text"]).draw(["aaaa", "aaaa", "bbbb", "bbbb"])).toThrow(/after print/);
  });
});

describe("what the visitor ends up seeing", () => {
  it("leaves the last picture on screen, pixel for pixel, with the text under it", () => {
    const last = ["abab", "baba", "a..b", ".ab."];
    const frames = tiny(1).draw(["aaaa", "aaaa", "bbbb", "bbbb"]).draw(last, { wait: 20 }).print(["done"]).frames();
    const screen = finalScreen(frames);
    // the picture starts on row 1 (row 0 is the blank line above it), one column in
    const pixel = (x, y) => {
      const c = screen.rows[1 + (y >> 1)][1 + x];
      if (!c) return null;
      const top = c.ch === "▀" ? c.fg : c.ch === " " ? c.bg : c.bg;
      const bot = c.ch === "▄" ? c.fg : c.bg;
      return y % 2 ? bot : c.ch === "▄" ? null : top;
    };
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) expect(pixel(x, y), `pixel ${x},${y}`).toBe(last[y][x] === "." ? null : palette[last[y][x]]);
    expect(screen.rows[3].map((c) => c.ch).join("")).toBe("done");
  });

  it("the example card fits its width and uses only codes the small terminal knows", () => {
    const frames = sunrise();
    expect(frames.length).toBeGreaterThan(10);
    const screen = finalScreen(frames);
    for (const row of screen.rows.slice(1, 11)) expect(row.length).toBeLessThanOrEqual(2 + 32);
    expect(screen.rows[2].map((c) => c?.ch ?? " ").join("")).toContain("good morning");
    // nothing but colours, bold, the two cursor memory codes, up, down and clear-line
    for (const f of frames) expect(f.data.replace(/\x1b\[[0-9;]*[mABK]|\x1b[78]/g, "")).not.toContain("\x1b");
  });
});

describe("the small terminal", () => {
  it("turns an xterm colour index into a CSS colour", () => {
    expect(colour(16)).toBe("rgb(0,0,0)");
    expect(colour(110)).toBe("rgb(135,175,215)");
    expect(colour(231)).toBe("rgb(255,255,255)");
    expect(colour(232)).toBe("rgb(8,8,8)");
    expect(colour(255)).toBe("rgb(238,238,238)");
  });

  it("remembers the cursor, moves down without a newline, and clears a line", () => {
    const s = makeScreen();
    s.feed("ab\n" + "\x1b7" + "cd" + "\x1b8" + E + "1B" + "ef" + "\x1b8" + E + "2K" + "g");
    expect(s.rows.map((r) => r.map((c) => c.ch).join(""))).toEqual(["ab", "g", "ef"]);
    expect([...s.dirty].sort()).toEqual([0, 1, 2]);
  });

  it("keeps each cell's colours and weight", () => {
    const s = makeScreen();
    s.feed(bold("B") + fg(245, "d") + E + "48;5;110m" + " " + RESET + "n");
    expect(s.rows[0]).toEqual([
      { ch: "B", fg: null, bg: null, bold: true },
      { ch: "d", fg: 245, bg: null, bold: false },
      { ch: " ", fg: null, bg: 110, bold: false },
      { ch: "n", fg: null, bg: null, bold: false },
    ]);
  });
});

describe("sending", () => {
  const frames = [{ wait: 0, data: "a" }, { wait: 40, data: "b▀" }, { wait: 70, data: "c" }];
  const text = async (s) => new TextDecoder().decode(await new Response(s).arrayBuffer());

  it("streams every frame in order, waiting each frame's time first", async () => {
    const sleep = instant();
    expect(await text(stream(frames, { sleep }))).toBe("ab▀c");
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([0, 40, 70]);
  });

  it("stops when the client has gone, instead of writing to nobody", async () => {
    // frame 0 goes out at once; every later frame sleeps until its gate is opened
    const gates = [];
    const sleep = vi.fn((ms) => (ms === 0 ? Promise.resolve() : new Promise((open) => gates.push(open))));
    const reader = stream(frames, { sleep }).getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe("a");
    const waiting = reader.read().catch(() => null); // frame 1 is asleep
    await vi.waitFor(() => expect(gates.length).toBe(1));
    await reader.cancel();
    const calls = sleep.mock.calls.length;
    gates.shift()(); // the sleep that was in flight ends after the client left
    await waiting;
    await new Promise((r) => setTimeout(r, 5));
    expect(sleep.mock.calls.length).toBe(calls);
  });

  it("plays the frames one at a time for servers without web streams", async () => {
    const sleep = instant();
    const got = [];
    for await (const chunk of play(frames, { sleep })) got.push(chunk);
    expect(got).toEqual(["a", "b▀", "c"]);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([0, 40, 70]);
  });

  it("recognises a terminal client by the start of its name only", () => {
    for (const ua of ["curl/8.4.0", "Wget/1.21", "HTTPie/3.2.1", "xh/0.22.0", "CURL/7"]) expect(isTerminal(ua), ua).toBe(true);
    for (const ua of ["Mozilla/5.0 (curl/8 inside)", "PostmanRuntime/7", "", null, undefined]) expect(isTerminal(ua), String(ua)).toBe(false);
  });

  it("marks a card as plain text that no cache may keep or hand to a browser", () => {
    expect(HEADERS).toEqual({ "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", vary: "user-agent", "x-content-type-options": "nosniff" });
    expect(Object.isFrozen(HEADERS)).toBe(true);
  });
});
