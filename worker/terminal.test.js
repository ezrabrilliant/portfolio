import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cardFrames, isTerminal, plainCard } from "./terminal.js";

const ESC = "\x1b";
const CURSOR_HIDE = `${ESC}[?25l`;
const CURSOR_SHOW = `${ESC}[?25h`;

// Every escape sequence the card uses is CSI: ESC [ params letter (colours, cursor up, clear line, ?25h/l).
const CSI = /\x1b\[[0-9;?]*[A-Za-z]/g;

/** The columns each line of a chunk takes once the escape codes are gone: ▀ and ▄ are one column each. */
function visibleWidths(chunk) {
  return chunk.replace(CSI, "").split(/[\r\n]/).map((line) => [...line].length);
}

/**
 * The preview's own generator (docs/previews/15-14/index.html, module CURL), cut out of the page and run. The Worker's
 * copy is a port, so this is what it is held to: it has no other source of truth. hexRgb is the one helper the
 * preview's 24-bit branch calls and the 256-colour path never reaches.
 */
function previewCurl() {
  const html = readFileSync(fileURLToPath(new URL("../docs/previews/15-14/index.html", import.meta.url)), "utf8");
  const open = "const CURL = (() => {";
  const close = "\n})();";
  const start = html.indexOf(open);
  const end = html.indexOf(close, start);
  expect(start, "the CURL module is in the preview").toBeGreaterThan(-1);
  expect(end, "and ends with })();").toBeGreaterThan(start);
  const source = html.slice(start, end + close.length);
  return new Function("hexRgb", `${source}\nreturn CURL;`)(() => [0, 0, 0]);
}

describe("isTerminal", () => {
  it("recognises curl, Wget, HTTPie and xh by the start of the User-Agent", () => {
    for (const ua of ["curl/8.4.0", "Wget/1.21.4", "HTTPie/3.2.2", "xh/0.22.0"]) expect(isTerminal(ua), ua).toBe(true);
  });

  it("ignores case", () => {
    for (const ua of ["CURL/8.4.0", "wget/1.21.4", "httpie/3.2.2", "XH/0.22.0"]) expect(isTerminal(ua), ua).toBe(true);
  });

  it("is false for browsers, other tools, and a missing or empty User-Agent", () => {
    const browsers = [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
      "Googlebot/2.1 (+http://www.google.com/bot.html)",
      "python-requests/2.31.0",
    ];
    for (const ua of [...browsers, "", " curl/8.4.0", null, undefined]) expect(isTerminal(ua), String(ua)).toBe(false);
  });

  it("wants the slash: a name that merely begins with the tool's does not count", () => {
    for (const ua of ["curlbot/1.0", "curl", "xhr/1", "Wgetter/2", "Mozilla/5.0 curl/8.4.0"]) expect(isTerminal(ua), ua).toBe(false);
  });
});

describe("cardFrames", () => {
  const frames = cardFrames();

  it("is built once: every call hands back the same frames", () => {
    expect(cardFrames()).toBe(frames);
  });

  it("is a few dozen frames of { wait, data }, the first one at once", () => {
    expect(frames.length).toBeGreaterThan(60);
    expect(frames.length).toBeLessThan(120);
    for (const f of frames) {
      expect(Object.keys(f).sort()).toEqual(["data", "wait"]);
      expect(Number.isInteger(f.wait) && f.wait >= 0).toBe(true);
      expect(typeof f.data).toBe("string");
      expect(f.data.length).toBeGreaterThan(0);
    }
    expect(frames[0].wait).toBe(0);
  });

  it("never hides the cursor: a visitor who presses Ctrl-C mid-stream is not left without one", () => {
    const all = frames.map((f) => f.data).join("");
    expect(all).not.toContain(CURSOR_HIDE);
    expect(all).not.toContain(CURSOR_SHOW);
    expect(all).not.toMatch(/\x1b\[\?/);
  });

  it("uses 256-colour codes only, never 24-bit", () => {
    const all = frames.map((f) => f.data).join("");
    expect(all).toContain(`${ESC}[38;5;`);
    expect(all).not.toMatch(/\x1b\[[0-9;]*[34]8;2;/);
  });

  it("every frame ends with a newline, so a line-buffered terminal shows it at once", () => {
    for (const f of frames) expect(f.data.endsWith("\n")).toBe(true);
  });

  it("keeps the picture and the text inside 62 columns", () => {
    const widest = Math.max(...frames.flatMap((f) => visibleWidths(f.data)));
    expect(widest).toBeLessThanOrEqual(62);
    expect(widest).toBeGreaterThan(50); // it measured something
  });

  it("is a few dozen kilobytes in about seven seconds", () => {
    const bytes = new TextEncoder().encode(frames.map((f) => f.data).join("")).length;
    const wait = frames.reduce((n, f) => n + f.wait, 0);
    expect(bytes).toBeGreaterThan(20_000);
    expect(bytes).toBeLessThan(64_000);
    expect(wait).toBeGreaterThan(5_000);
    expect(wait).toBeLessThan(9_000);
  });

  it("is the preview generator's output, frame for frame, apart from the two cursor codes", () => {
    const preview = previewCurl().stream({ depth: 256 });
    const stripped = (s) => s.replaceAll(CURSOR_HIDE, "").replaceAll(CURSOR_SHOW, "");

    // the whole stream: the same bytes and the same total wait
    expect(frames.map((f) => f.data).join("")).toBe(stripped(preview.map((f) => f.data).join("")));
    expect(frames.reduce((n, f) => n + f.wait, 0)).toBe(preview.reduce((n, f) => n + f.wait, 0));

    // and frame by frame, so a wait cannot move from one frame to another unseen. The preview's last frame is only the
    // cursor-show code: it is the one frame the Worker does not send.
    const sent = preview.filter((f) => f.tag !== "end");
    expect(preview.at(-1).tag).toBe("end");
    expect(preview.at(-1).wait).toBe(0);
    expect(frames.length).toBe(sent.length);
    sent.forEach((f, i) => {
      expect(frames[i].wait, `wait of frame ${i}`).toBe(f.wait);
      expect(frames[i].data, `data of frame ${i}`).toBe(stripped(f.data));
    });
  });

  it("ends with the text: name, introduction, then the five links, one line per frame", () => {
    const lines = frames.slice(-10).map((f) => f.data.replace(CSI, "").replace(/\n$/, ""));
    expect(lines).toEqual([
      "",
      "  Ezra Brilliant · Surabaya, Indonesia",
      "  I build bots, games and web tools that people use every day.",
      "",
      "  github     https://github.com/ezrabrilliant",
      "  linkedin   https://linkedin.com/in/ezrabrilliant",
      "  instagram  https://instagram.com/ezrabrilliant",
      "  gtid       https://gtid.pro",
      "  web        https://ezrabrilliant.com  ← open it in a browser",
      "",
    ]);
  });
});

describe("plainCard", () => {
  const card = plainCard();

  it("has no escape byte at all", () => {
    expect(card).not.toContain(ESC);
    expect(card).not.toMatch(/[\x00-\x08\x0b-\x1f\x7f]/); // newline is the only control character
  });

  it("fits an 80-column terminal and ends with a newline", () => {
    expect(card.endsWith("\n")).toBe(true);
    for (const line of card.split("\n")) expect([...line].length).toBeLessThanOrEqual(80);
  });

  it("has Ezra, the introduction and the links", () => {
    expect(card).toContain("Ezra Brilliant - Surabaya, Indonesia");
    expect(card).toContain("I build bots, games and web tools that people use every day.");
    for (const url of ["https://github.com/ezrabrilliant", "https://linkedin.com/in/ezrabrilliant", "https://instagram.com/ezrabrilliant", "https://gtid.pro", "https://ezrabrilliant.com"]) {
      expect(card).toContain(url);
    }
    expect(card).not.toMatch(/\w@\w/); // the email address is not in the link list (the art has @ in it)
  });

  it("is the preview's plain() exactly", () => {
    expect(card).toBe(previewCurl().plain());
  });
});
