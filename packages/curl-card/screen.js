// A very small terminal: just enough to hold a card's frames to account, or to replay them in a web page. It
// understands exactly the codes curl-card sends: colours, bold, save and restore the cursor, cursor up and down, clear
// a line. No DOM here: player.js draws what this holds.

const LEVELS = [0, 95, 135, 175, 215, 255];

/** An xterm 256-colour index (16 to 255) as a CSS colour. */
export function colour(index) {
  if (index >= 232) { const v = 8 + (index - 232) * 10; return `rgb(${v},${v},${v})`; }
  const i = index - 16;
  return `rgb(${LEVELS[Math.floor(i / 36)]},${LEVELS[Math.floor(i / 6) % 6]},${LEVELS[i % 6]})`;
}

/**
 * The screen as rows of cells and the cursor that writes on it. `feed` takes a frame's text; `rows[r][c]` is
 * `{ ch, fg, bg, bold }` with colours as xterm indexes or null; `dirty` holds the rows changed since it was last
 * cleared. The screen is as tall as it needs to be: nothing ever scrolls off.
 */
export function makeScreen() {
  const rows = [];
  const dirty = new Set();
  let r = 0, c = 0, saved = [0, 0], fg = null, bg = null, bold = false;
  const row = (i) => { while (rows.length <= i) rows.push([]); return rows[i]; };
  function sgr(codes) {
    for (let i = 0; i < codes.length; i++) {
      const k = codes[i];
      if (k === 0) { fg = bg = null; bold = false; }
      else if (k === 1) bold = true;
      else if (k === 22) bold = false;
      else if (k === 39) fg = null;
      else if (k === 49) bg = null;
      else if ((k === 38 || k === 48) && codes[i + 1] === 5) { if (k === 38) fg = codes[i + 2]; else bg = codes[i + 2]; i += 2; }
    }
  }
  function feed(text) {
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === "\x1b") {
        const next = text[i + 1];
        if (next === "7") { saved = [r, c]; i++; continue; }
        if (next === "8") { [r, c] = saved; i++; continue; }
        const m = /^\[([0-9;]*)([A-Za-z])/.exec(text.slice(i + 1, i + 40));
        if (!m) continue;
        i += m[0].length;
        const nums = m[1].split(";").map((n) => Number(n || 0));
        if (m[2] === "m") sgr(nums);
        else if (m[2] === "A") r = Math.max(0, r - (nums[0] || 1));
        else if (m[2] === "B") r += nums[0] || 1;
        else if (m[2] === "K") { row(r).length = 0; dirty.add(r); }
        continue;
      }
      if (ch === "\n") { r++; c = 0; continue; }
      if (ch === "\r") { c = 0; continue; }
      row(r)[c++] = { ch, fg, bg, bold };
      dirty.add(r);
    }
  }
  return { rows, dirty, feed };
}

/** The screen after every frame has been written: what the visitor is left looking at. */
export function finalScreen(frames) {
  const screen = makeScreen();
  for (const f of frames) screen.feed(f.data);
  return screen;
}
