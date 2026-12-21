// Replays the terminal card in the page. The frames are the ones the site sends to curl (worker/terminal.js); this is a
// very small terminal that understands exactly the codes they use: colours, save and restore the cursor, cursor up and
// down, clear a line. It draws on a canvas, because block characters in a web font leave gaps between rows.

const COLS = 66;
const LEVELS = [0, 95, 135, 175, 215, 255];
const INK = "#12152f", TEXT = "#fff3dc";

/** An xterm 256-colour index as a CSS colour (the card only uses 16 and up). */
function colour(n) {
  if (n >= 232) { const v = 8 + (n - 232) * 10; return `rgb(${v},${v},${v})`; }
  const i = n - 16;
  return `rgb(${LEVELS[Math.floor(i / 36)]},${LEVELS[Math.floor(i / 6) % 6]},${LEVELS[i % 6]})`;
}

/** The screen as rows of cells, and the cursor that writes on it. `feed` takes one frame's text. */
function makeScreen() {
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
        const m = /^\[([0-9;]*)([A-Za-z])/.exec(text.slice(i + 1, i + 24));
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

function start(el) {
  const frames = JSON.parse(el.querySelector(".term-frames").textContent);
  const canvas = el.querySelector(".term-screen");
  const g = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // how tall the whole card is: run every frame once, off screen
  const whole = makeScreen();
  frames.forEach((f) => whole.feed(f.data));
  const ROWS = whole.rows.length + 1;
  let cw = 9, screen = makeScreen(), timer = 0, playing = false;

  function size() {
    const width = canvas.parentElement.clientWidth - 24;
    cw = Math.max(4, Math.min(11, Math.floor(width / COLS)));
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = COLS * cw + "px";
    canvas.style.height = ROWS * cw * 2 + "px";
    canvas.width = COLS * cw * dpr;
    canvas.height = ROWS * cw * 2 * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = INK;
    g.fillRect(0, 0, COLS * cw, ROWS * cw * 2);
    for (let i = 0; i < screen.rows.length; i++) paintRow(i);
  }
  function paintRow(i) {
    const y = i * cw * 2, cells = screen.rows[i] ?? [];
    g.fillStyle = INK;
    g.fillRect(0, y, COLS * cw, cw * 2);
    for (let x = 0; x < cells.length; x++) {
      const cell = cells[x];
      if (!cell) continue;
      // one cell is two stacked pixels: the background colour fills it, a half block paints its top or bottom half
      if (cell.bg !== null) { g.fillStyle = colour(cell.bg); g.fillRect(x * cw, y, cw, cw * 2); }
      if (cell.ch === " ") continue;
      g.fillStyle = cell.fg === null ? TEXT : colour(cell.fg);
      if (cell.ch === "▀") g.fillRect(x * cw, y, cw, cw);
      else if (cell.ch === "▄") g.fillRect(x * cw, y + cw, cw, cw);
      else {
        g.font = `${cell.bold ? 700 : 500} ${cw * 1.62}px "IBM Plex Mono", ui-monospace, Consolas, monospace`;
        g.textBaseline = "middle";
        g.textAlign = "center";
        g.fillText(cell.ch, x * cw + cw / 2, y + cw + 1);
      }
    }
  }
  function paint() {
    for (const i of screen.dirty) paintRow(i);
    screen.dirty.clear();
  }
  function play() {
    clearTimeout(timer);
    screen = makeScreen();
    size();
    playing = true;
    let at = 0;
    const step = () => {
      if (at === frames.length) { playing = false; return; }
      const f = frames[at++];
      timer = setTimeout(() => { screen.feed(f.data); paint(); step(); }, f.wait);
    };
    step();
  }
  function showAll() {
    clearTimeout(timer);
    screen = makeScreen();
    frames.forEach((f) => screen.feed(f.data));
    size();
  }

  el.querySelector("[data-replay]").addEventListener("click", play);
  let resizing = 0;
  addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(() => { if (!playing) size(); }, 120); });
  size();
  if (still) return showAll();
  // start when the card scrolls into view, once the page's monospace face is ready for the text lines
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    document.fonts.load('500 16px "IBM Plex Mono"').finally(play);
  }, { threshold: 0.35 });
  seen.observe(canvas);
}

document.querySelectorAll('[data-demo="terminal"]').forEach(start);
