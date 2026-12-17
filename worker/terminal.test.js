import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cardFrames, isTerminal, plainCard } from "./terminal.js";

const ESC = "\x1b";
const CURSOR_HIDE = `${ESC}[?25l`;
const CURSOR_SHOW = `${ESC}[?25h`;

// Every escape sequence the card uses: CSI (ESC [ params letter: colours, cursor up and down, clear line, ?25h/l) and
// the two that save and restore the cursor (ESC 7, ESC 8).
const CSI = /\x1b\[[0-9;?]*[A-Za-z]|\x1b[78]/g;

/**
 * The columns each stretch of writing takes once the escape codes are gone: ▀ and ▄ are one column each. A cursor jump
 * starts a new stretch just as a line end does.
 */
function visibleWidths(chunk) {
  return chunk.replace(CSI, "\n").split(/[\r\n]/).map((line) => [...line].length);
}

/**
 * A terminal just big enough to hold the card to account: `rows` lines tall, it understands exactly the codes the card
 * sends (and throws on any other, so a new code cannot slip past these tests). A line feed on the bottom line scrolls,
 * as in every real terminal; cursor up and down stop at the edges without scrolling. Each cell is remembered with its
 * colours, so two streams can be compared by what a visitor would see.
 */
function terminal(rows, cols = 100) {
  const blankLine = () => Array(cols).fill(" ");
  let screen = Array.from({ length: rows }, blankLine);
  const scrolledOff = [];
  let x = 0, y = 0, fg = null, bg = null, saved = { x: 0, y: 0 }, scrolls = 0;
  const sgr = (params) => {
    const p = params === "" ? [0] : params.split(";").map(Number);
    for (let i = 0; i < p.length; i++) {
      if (p[i] === 0) { fg = null; bg = null; }
      else if (p[i] === 39) fg = null;
      else if (p[i] === 49) bg = null;
      else if (p[i] === 38 && p[i + 1] === 5) { fg = p[i + 2]; i += 2; }
      else if (p[i] === 48 && p[i + 1] === 5) { bg = p[i + 2]; i += 2; }
      else if (p[i] !== 1 && p[i] !== 22) throw new Error(`unexpected colour code ${params}`);
    }
  };
  return {
    write(text) {
      for (let i = 0; i < text.length; ) {
        const ch = text[i];
        if (ch === ESC && text[i + 1] === "7") { saved = { x, y }; i += 2; }
        else if (ch === ESC && text[i + 1] === "8") { ({ x, y } = saved); i += 2; }
        else if (ch === ESC) {
          const m = /^\x1b\[([0-9;]*)([ABKm])/.exec(text.slice(i, i + 32));
          if (!m) throw new Error(`unexpected escape code at ${i}: ${JSON.stringify(text.slice(i, i + 8))}`);
          const n = Number(m[1] || 1);
          if (m[2] === "A") y = Math.max(0, y - n);
          else if (m[2] === "B") y = Math.min(rows - 1, y + n);
          else if (m[2] === "K") screen[y] = blankLine();
          else sgr(m[1]);
          i += m[0].length;
        } else if (ch === "\r") { x = 0; i++; }
        else if (ch === "\n") {
          if (y === rows - 1) { scrolledOff.push(screen.shift()); screen.push(blankLine()); scrolls++; } else y++;
          x = 0;
          i++;
        } else {
          const cp = String.fromCodePoint(text.codePointAt(i));
          if (x >= cols) throw new Error("the card wrote past the right edge");
          screen[y][x++] = cp === " " && bg === null ? " " : `${cp}/${fg}/${bg}`;
          i += cp.length;
        }
      }
    },
    /** How many times the screen has scrolled so far. */
    get scrolls() { return scrolls; },
    /** Everything a visitor could scroll back through, top to bottom, without trailing blank lines. */
    lines() {
      const all = [...scrolledOff, ...screen].map((l) => l.join("|").replace(/[ |]+$/, ""));
      while (all.length && all.at(-1) === "") all.pop();
      return all;
    },
    /** Only what is on screen now. */
    visible() { return screen.map((l) => l.join("|").replace(/[ |]+$/, "")); },
  };
}

// the card's last ten frames are its text; everything before them draws the picture
const TEXT_FRAMES = 10;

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

  it("every frame has a newline after its last drawn cell, so a line-buffered terminal shows it at once", () => {
    // curl on Unix writes to a terminal line by line: whatever follows the last newline waits for the next frame, so
    // nothing visible may come after it (cursor moves may)
    for (const f of frames) {
      expect(f.data).toContain("\n");
      expect(f.data.slice(f.data.lastIndexOf("\n") + 1).replace(CSI, "").replace(/\r/g, "")).toBe("");
    }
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

  it("shows what the preview showed, frame for frame, in a window tall enough for it", () => {
    // The cursor moves differently from the preview's (see the next test), so the bytes differ; what a visitor sees must
    // not. Both streams are played into the same 40-line terminal and compared after every frame, with the waits.
    const stripped = (s) => s.replaceAll(CURSOR_HIDE, "").replaceAll(CURSOR_SHOW, "");
    const preview = previewCurl().stream({ depth: 256 });
    // the preview's last frame is only the cursor-show code: it is the one frame the Worker does not send
    const sent = preview.filter((f) => f.tag !== "end");
    expect(preview.at(-1).tag).toBe("end");
    expect(preview.at(-1).wait).toBe(0);
    expect(frames.length).toBe(sent.length);
    expect(frames.reduce((n, f) => n + f.wait, 0)).toBe(preview.reduce((n, f) => n + f.wait, 0));

    const ours = terminal(40), theirs = terminal(40);
    sent.forEach((f, i) => {
      expect(frames[i].wait, `wait of frame ${i}`).toBe(f.wait);
      ours.write(frames[i].data);
      theirs.write(stripped(f.data));
      expect(ours.lines(), `screen after frame ${i}`).toEqual(theirs.lines());
    });
    expect(ours.lines().length).toBeGreaterThan(25); // it compared a picture and its text, not two empty screens
  });

  it("never scrolls while it draws, however short the window: the picture is cropped, not piled up", () => {
    // Seen on the live site on 17 Dec 2026: in a window shorter than the picture, the preview's "cursor up, then
    // newlines back down" scrolled on every frame and left a column of half-drawn frames.
    const full = terminal(40);
    for (const f of frames.slice(0, -TEXT_FRAMES)) full.write(f.data);
    const picture = full.lines().slice(1); // under the blank line the card starts with
    expect(picture.length).toBe(21);

    for (const rows of [30, 22, 21, 15, 10, 5]) {
      const term = terminal(rows);
      term.write(frames[0].data); // makes room: the only scrolling there is
      const before = term.scrolls;
      for (const f of frames.slice(1, -TEXT_FRAMES)) term.write(f.data);
      expect(term.scrolls - before, `scrolls while drawing in ${rows} rows`).toBe(0);
      if (rows < 22) {
        // the top of the picture, standing still; the bottom line is where the rows that do not fit all land
        expect(term.visible().slice(0, rows - 1), `the picture in ${rows} rows`).toEqual(picture.slice(0, rows - 1));
      } else {
        // all of it: from the top line when the window is exactly as tall, else under the blank line it starts with
        const top = rows === 22 ? 0 : 1;
        expect(term.visible().slice(top, top + 21), `the picture in ${rows} rows`).toEqual(picture);
      }
    }
  });

  it("is what the preview got wrong: its own frames scroll in a short window", () => {
    // keeps the test above honest: the same check fails for the stream that had the fault
    const preview = previewCurl().stream({ depth: 256 }).filter((f) => f.tag !== "start" && f.tag !== "end" && f.tag !== "text");
    const term = terminal(15);
    term.write("\n".repeat(22));
    const before = term.scrolls;
    for (const f of preview) term.write(f.data);
    expect(term.scrolls - before).toBeGreaterThan(0);
  });

  it("leaves the cursor under the picture after every frame, where Ctrl-C would put the prompt", () => {
    const term = terminal(40);
    term.write(frames[0].data); // nothing is drawn yet: the cursor waits at the picture's corner
    for (const f of frames.slice(1, -TEXT_FRAMES)) {
      term.write(f.data);
      term.write("@"); // where the next thing typed would land
      expect(term.lines().at(-1).startsWith("@"), "a mark on its own line under the picture").toBe(true);
      expect(term.lines().length).toBe(23);
      term.write("\r" + `${ESC}[2K`);
    }
  });

  it("ends with the text: name, introduction, then the five links, one line per frame", () => {
    const lines = frames.slice(-TEXT_FRAMES).map((f) => f.data.replace(CSI, "").replace(/\r/g, "").replace(/\n$/, ""));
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
