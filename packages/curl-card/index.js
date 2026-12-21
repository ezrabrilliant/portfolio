// curl-card: answer `curl yoursite.com` with a small animated picture instead of page source.
//
// A terminal draws characters, not pixels, but the half block "▀" printed with one colour as text and another as
// background is two square pixels, one above the other. This file turns pixel pictures into rows of those, strings the
// pictures into frames that redraw only what changed, and streams the frames with a wait before each, so the visitor's
// own terminal plays the animation. No dependencies, no DOM, no I/O: it runs in a Cloudflare Worker, Node, Deno or Bun.

const E = "\x1b[";
// DECSC and DECRC: remember where the cursor is, and go back there. Every terminal since the VT100 has them.
const SAVE = "\x1b7", CORNER = "\x1b8";
const RESET = E + "0m";

const empty = (cell) => cell == null || cell === " " || cell === ".";
const down = (n) => (n ? E + n + "B" : "");

/** Bold text, then back to normal weight. */
export function bold(text) {
  return E + "1m" + text + E + "22m";
}

/** Text in one of the 256 xterm colours, then back to the terminal's own text colour. */
export function fg(index, text) {
  return E + "38;5;" + index + "m" + text + E + "39m";
}

/**
 * A film: pictures drawn one after the other on the same spot, then lines of text under them.
 *
 * `width` and `height` are in pixels; two pixel rows make one row of text, so `height` must be even. `palette` names
 * the colours a picture may use, each as an xterm 256-colour index (16 to 255 look the same in every terminal).
 * `indent` is the blank columns left of the picture.
 *
 * A picture is `height` rows of `width` cells; a cell is a palette name, or null, " " or "." for nothing. A row may be
 * an array or, when every name is one character, a string.
 */
export function film({ width, height, palette, indent = 2 }) {
  if (!(Number.isInteger(width) && width > 0)) throw new Error("curl-card: width must be a whole number above 0");
  if (!(Number.isInteger(height) && height > 0 && height % 2 === 0)) throw new Error("curl-card: height must be an even whole number, two pixel rows to a text row");
  const rows = height / 2;
  const frames = [];
  const shown = Array(rows).fill("");
  // a step that changes no row is not sent, but its wait is kept and added to the next frame, so the pace is the same
  let carry = 0;
  let opened = false;
  let written = false;
  const push = (wait, data) => { frames.push({ wait: wait + carry, data }); carry = 0; };
  const code = (name, background) => {
    const index = palette[name];
    if (index === undefined) throw new Error(`curl-card: "${name}" is not in the palette`);
    return (background ? "48;5;" : "38;5;") + index;
  };

  // One text row = two pixel rows: "▀" in the top pixel's colour over the bottom pixel's colour. A colour code is
  // written only where the colour changes.
  function rowText(picture, r, label) {
    let out = " ".repeat(indent), text = null, back = null;
    for (let x = 0; x < width; x++) {
      const top = empty(picture[2 * r][x]) ? null : picture[2 * r][x];
      const bot = empty(picture[2 * r + 1][x]) ? null : picture[2 * r + 1][x];
      let ch, t = text, b;
      if (label && label.row === r && x >= label.x && x < label.x + label.text.length) { ch = label.text[x - label.x]; t = label.colour; b = top || bot; }
      else if (!top && !bot) { ch = " "; b = null; }
      else if (top && top === bot) { ch = " "; b = top; }
      else if (top && bot) { ch = "▀"; t = top; b = bot; }
      else if (top) { ch = "▀"; t = top; b = null; }
      else { ch = "▄"; t = bot; b = null; }
      const p = [];
      if (t !== text) p.push(t ? code(t, false) : "39");
      if (b !== back) p.push(b ? code(b, true) : "49");
      if (p.length) out += E + p.join(";") + "m";
      text = t; back = b; out += ch;
    }
    // spaces at the end of a row are dropped when they have no colour: they would only pad the line
    return out.replace(/ +$/, (m) => (back ? m : "")) + RESET;
  }

  // Room for the picture (this is the only scrolling, and it happens before anything is drawn), then back up to where
  // the picture starts, and remember that corner.
  function open() {
    if (opened) return;
    opened = true;
    push(0, "\n" + "\n".repeat(rows) + "\r" + E + rows + "A" + SAVE);
  }

  return {
    /** How many rows of text the picture takes. */
    rows,

    /**
     * Shows a picture, `wait` milliseconds after the one before. Only the rows that differ from what is on screen are
     * sent. `label` writes a word over the picture: `{ row, x, text, colour }`, the row and column in text cells and
     * the colour a palette name.
     *
     * Nothing here may scroll the screen. Climbing back with "cursor up" and coming down with newlines is only right
     * while the whole picture fits in the window: in a shorter one the climb stops at the top edge, the newlines
     * scroll, and every frame lands under the last. So each row is reached from the saved corner with "cursor down",
     * which stops at the bottom edge and never scrolls: a short window shows the top of the picture, standing still.
     * Every frame still carries a newline, because curl on Unix writes to a terminal line by line and would hold the
     * frame back without one. It is written on the corner's row, the one place it cannot scroll; the cursor then rests
     * under the picture, so Ctrl-C leaves the prompt there.
     */
    draw(picture, { wait = 0, label = null } = {}) {
      if (written) throw new Error("curl-card: draw() after print(): the text has already gone out under the picture");
      if (picture.length !== height) throw new Error(`curl-card: the picture has ${picture.length} rows, the film is ${height} tall`);
      open();
      const changed = [];
      for (let r = 0; r < rows; r++) {
        const s = rowText(picture, r, label);
        if (s !== shown[r]) { shown[r] = s; changed.push(r); }
      }
      if (!changed.length) { carry += wait; return this; }
      let data = "";
      for (const r of changed) data += CORNER + down(r) + RESET + E + "2K" + shown[r];
      push(wait, data + CORNER + "\n" + down(rows - 1));
      return this;
    },

    /**
     * Writes lines of text under the picture, one frame a line: the first `first` milliseconds after the last picture,
     * the rest `wait` apart. The text flows on from there like any output. Call it once, last.
     */
    print(lines, { wait = 0, first = wait } = {}) {
      open();
      lines.forEach((line, i) => push(i ? wait : first, (i || written ? "" : CORNER + down(rows) + "\r" + RESET) + line + "\n"));
      written = true;
      return this;
    },

    /** The film so far, as frames to send in order: wait `wait` milliseconds, then write `data`. */
    frames() {
      return frames.slice();
    },
  };
}

/**
 * Whether a User-Agent is a command-line HTTP client that should get the card instead of the page: curl, Wget, HTTPie
 * or xh, recognised by the start of the header (case-insensitive), so a browser that merely mentions one is not caught.
 * @param {string | null | undefined} userAgent
 */
export function isTerminal(userAgent) {
  return /^(?:curl|wget|httpie|xh)\//i.test(userAgent ?? "");
}

/**
 * The headers a card answer needs. no-store: the card is a performance that takes seconds to send, not a file, so
 * nothing should keep a copy. vary: the same address is the card for a terminal and the page for a browser, so a shared
 * cache must not hand one to the other.
 */
export const HEADERS = Object.freeze({
  "content-type": "text/plain; charset=utf-8",
  "cache-control": "no-store",
  vary: "user-agent",
  "x-content-type-options": "nosniff",
});

const clock = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The frames as a web stream, for `new Response(stream(frames), { headers: HEADERS })`: before each frame it waits the
 * frame's time, then sends it. Waiting is not CPU time. A frame is made only when the client has taken the last one,
 * and a client that has gone (Ctrl-C) stops the stream instead of writing to nobody. `sleep` replaces the clock in tests.
 * @param {ReadonlyArray<{ wait: number, data: string }>} frames
 * @param {{ sleep?: (ms: number) => Promise<void> }} [options]
 * @returns {ReadableStream<Uint8Array>}
 */
export function stream(frames, { sleep = clock } = {}) {
  const encoder = new TextEncoder();
  let next = 0;
  let gone = false;
  return new ReadableStream({
    async pull(controller) {
      if (next === frames.length) return controller.close();
      const { wait, data } = frames[next++];
      await sleep(wait);
      if (!gone) controller.enqueue(encoder.encode(data));
    },
    cancel() {
      gone = true;
    },
  });
}

/**
 * The frames one at a time, each after its wait, for servers without web streams:
 * `for await (const text of play(frames)) res.write(text)`.
 * @param {ReadonlyArray<{ wait: number, data: string }>} frames
 * @param {{ sleep?: (ms: number) => Promise<void> }} [options]
 */
export async function* play(frames, { sleep = clock } = {}) {
  for (const { wait, data } of frames) {
    await sleep(wait);
    yield data;
  }
}
