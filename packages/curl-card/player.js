// Replays a card in a web page, on a <canvas>, so a visitor without a terminal can see what curl prints. It draws on a
// canvas because block characters set in a web font leave gaps between rows; here a cell is two filled squares.

import { colour, finalScreen, makeScreen } from "./screen.js";

/**
 * Plays `frames` on `canvas`. The canvas takes the width of its parent (less `pad` pixels), with a cell `cols` cells to
 * the row and never wider than `maxCell` pixels. Returns `{ play, showAll, resize }`: play from the start, show the
 * finished card at once, and fit the canvas again after its parent changed size.
 *
 * Options: `cols` (default 66), `pad` (24), `maxCell` (11), `background` and `text` (CSS colours for the terminal's own
 * background and text), `font` (a CSS font family for the text lines).
 * @param {HTMLCanvasElement} canvas
 * @param {ReadonlyArray<{ wait: number, data: string }>} frames
 */
export function mount(canvas, frames, { cols = 66, pad = 24, maxCell = 11, background = "#12152f", text = "#fff3dc", font = "ui-monospace, Consolas, monospace" } = {}) {
  const g = canvas.getContext("2d");
  // how tall the whole card is: every frame written once, off screen
  const rows = finalScreen(frames).rows.length + 1;
  let cell = 9, screen = makeScreen(), timer = 0, playing = false;

  function paintRow(i) {
    const y = i * cell * 2, cells = screen.rows[i] ?? [];
    g.fillStyle = background;
    g.fillRect(0, y, cols * cell, cell * 2);
    for (let x = 0; x < cells.length; x++) {
      const c = cells[x];
      if (!c) continue;
      // one cell is two stacked pixels: the background colour fills it, a half block paints its top or bottom half
      if (c.bg !== null) { g.fillStyle = colour(c.bg); g.fillRect(x * cell, y, cell, cell * 2); }
      if (c.ch === " ") continue;
      g.fillStyle = c.fg === null ? text : colour(c.fg);
      if (c.ch === "▀") g.fillRect(x * cell, y, cell, cell);
      else if (c.ch === "▄") g.fillRect(x * cell, y + cell, cell, cell);
      else {
        g.font = `${c.bold ? 700 : 500} ${cell * 1.62}px ${font}`;
        g.textBaseline = "middle";
        g.textAlign = "center";
        g.fillText(c.ch, x * cell + cell / 2, y + cell + 1);
      }
    }
  }
  function resize() {
    const width = (canvas.parentElement?.clientWidth ?? cols * cell) - pad;
    cell = Math.max(3, Math.min(maxCell, Math.floor(width / cols)));
    const dpr = globalThis.devicePixelRatio || 1;
    canvas.style.width = cols * cell + "px";
    canvas.style.height = rows * cell * 2 + "px";
    canvas.width = cols * cell * dpr;
    canvas.height = rows * cell * 2 * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = background;
    g.fillRect(0, 0, cols * cell, rows * cell * 2);
    for (let i = 0; i < screen.rows.length; i++) paintRow(i);
    screen.dirty.clear();
  }
  function play() {
    clearTimeout(timer);
    screen = makeScreen();
    resize();
    playing = true;
    let at = 0;
    const step = () => {
      if (at === frames.length) { playing = false; return; }
      const f = frames[at++];
      timer = setTimeout(() => {
        screen.feed(f.data);
        for (const i of screen.dirty) paintRow(i);
        screen.dirty.clear();
        step();
      }, f.wait);
    };
    step();
  }
  function showAll() {
    clearTimeout(timer);
    playing = false;
    screen = finalScreen(frames);
    resize();
  }

  resize();
  return { play, showAll, resize: () => { if (!playing) resize(); } };
}
