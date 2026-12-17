// The card `curl ezrabrilliant.com` prints: a small floating voxel island that builds itself in coloured block
// characters, Ezra dropping in and waving, then a line of introduction and the links. Ported from the preview that
// proved it (docs/previews/15-14/index.html, module CURL) with the same picture, timing, text and links. The generator
// uses no DOM and no I/O, so it runs in the Worker as it did in the page; worker/index.js streams its frames.
//
// Four differences from the preview, each deliberate. Colours are 256-colour only (nearly every terminal has them;
// 24-bit is a non-goal). The preview's frames also hid the cursor before the first frame and showed it after the last;
// they are gone, because a visitor who presses Ctrl-C mid-stream would be left with no cursor at all. Frames are only
// { wait, data }: the preview's debugging tag per frame is dropped. And the cursor moves differently, so that a window
// shorter than the picture crops it instead of piling the frames up (see buildFrames).

const E = "\x1b[";
// DECSC and DECRC: remember where the cursor is, and go back there. Every terminal since the VT100 has them.
const SAVE = "\x1b7", CORNER = "\x1b8";

// The site's colours, each as the xterm 256-colour index it is sent as.
const COL = {
  s0: 110, s1: 152, c0: 255, c1: 188,
  g0: 107, g1: 143, g3: 65,
  e0: 137, e1: 95, r0: 145, r1: 247, r2: 245,
  w0: 94, l0: 65, l1: 107,
  f0: 230, f1: 173, f2: 179, fa: 108, fb: 109,
  H: 234, F: 238, S: 173, T: 236, J: 60, W: 254,
  dim: 245,
};

// The picture is W x H pixels, two pixel rows to a text row; EX and EY are where Ezra stands.
const W = 60, H = 42, ROWS = H / 2, EX = 31, EY = 6;
const blank = () => Array.from({ length: H }, () => Array(W).fill(null));
// A small integer hash, so each block's tone is varied but the same on every run.
const hash = (a, b) => { let h = Math.imul(a + 7, 374761393) ^ Math.imul(b + 3, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };

// The backdrop: sky, two small clouds, a far island and the cloud sea.
const back = blank();
// one sky colour, then a pale haze with a blocky edge just above the cloud sea
const HAZE = [3, 1, 2, 0, 2, 3, 1, 2, 0, 1, 3, 2, 1, 0, 2];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) back[y][x] = y >= 31 + HAZE[x >> 2] ? "s1" : "s0";
const spans = (list) => list.forEach(([y, x0, x1, k]) => { for (let x = x0; x <= x1; x++) back[y][x] = k; });
spans([[3, 4, 8, "c0"], [4, 2, 11, "c0"], [5, 2, 11, "c0"], [6, 3, 10, "c1"]]);
spans([[12, 47, 51, "c0"], [13, 44, 56, "c0"], [14, 45, 55, "c1"]]);
spans([[5, 49, 55, "fa"], [6, 49, 55, "fb"], [7, 50, 54, "fb"], [8, 51, 53, "fb"], [9, 52, 52, "fb"]]);
const TOPS = [2, 1, 2, 0, 1, 2, 1, 1, 2, 2, 0, 1, 2, 1, 0];
for (let x = 0; x < W; x++) { const top = 37 + TOPS[x >> 2]; for (let y = top; y < H; y++) back[y][x] = y >= top + 2 ? "c1" : "c0"; }
// the four corners are left empty so the picture does not look like a rectangle
for (const [x, y] of [[0, 0], [1, 0], [0, 1], [W - 1, 0], [W - 2, 0], [W - 1, 1], [0, H - 1], [1, H - 1], [0, H - 2], [W - 1, H - 1], [W - 2, H - 1], [W - 1, H - 2]]) back[y][x] = null;

// The island, as blocks that pop in one by one: 4 pixels wide, 4 tall on the front faces and 2 tall on the
// (foreshortened) grass top, so it reads as voxels seen from a little above.
const TONES = { gt: ["g0", "g0", "g1", "g0"], gf: ["g3"], e: ["e0", "e0", "e0", "e1"], ed: ["e1", "e1", "e1", "e0"], r: ["r0", "r1"], rt: ["r1", "r2"], lf: ["l0", "l0", "l1"], ld: ["l0"], lt: ["l1", "l1", "g1"] };
const blocks = [];
// One layer of blocks, laid from the middle outwards so the layer grows from the centre.
function row(y0, h, x0, x1, mat, layer) {
  const xs = [];
  for (let bx = x0; bx <= x1; bx += 4) xs.push(bx);
  const mid = (x0 + x1 - 3) / 2;
  xs.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
  for (const bx of xs) {
    const T = TONES[mat], k = T[hash(bx, layer) % T.length], cells = [];
    for (let y = y0; y < y0 + h; y++) for (let x = bx; x < Math.min(bx + 4, x1 + 1); x++) cells.push([x, y, k]);
    blocks.push(cells);
  }
}
row(35, 2, 26, 33, "rt", 0);
row(32, 3, 20, 39, "r", 1);
row(29, 3, 16, 43, "ed", 2);
row(25, 4, 12, 47, "e", 3);
row(21, 4, 10, 49, "gf", 4);
row(19, 2, 10, 49, "gt", 5);
row(17, 2, 12, 47, "gt", 6);
row(15, 2, 14, 45, "gt", 7);
const ISLAND_BLOCKS = blocks.length;
blocks.push([[16, 20, "f0"], [24, 17, "f2"], [43, 20, "f1"], [40, 16, "f0"], [21, 19, "f1"], [45, 18, "f2"], [27, 15, "f0"]]);
const trunk = [];
for (let y = 11; y <= 16; y++) for (let x = 18; x <= 19; x++) trunk.push([x, y, "w0"]);
blocks.push(trunk);
row(8, 3, 12, 27, "ld", 10);
row(5, 3, 12, 27, "lf", 11);
row(3, 2, 13, 26, "lt", 12);
row(1, 2, 16, 23, "lf", 13);
row(0, 1, 16, 23, "lt", 14);

// Ezra, 7 x 13 pixels, from the same colours as the 3D model; then his waving arm in three positions.
const EZRA = [
  ".HHHH..",
  "HHHHHHH",
  "HHHHHHH",
  "FSSSSSF",
  "SSHSHSS",
  ".SSSSS.",
  "TTTTTTT",
  "STTTTTS",
  "STTTTTS",
  ".JJJJJ.",
  ".JJ.JJ.",
  ".JJ.JJ.",
  ".WW.WW.",
];
const sprite = (arm) => {
  const out = [];
  EZRA.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] !== "." && !(arm && x === 0 && (y === 7 || y === 8))) out.push([x, y, r[x]]); });
  if (arm) arm.forEach(([x, y]) => out.push([x, y, "S"]));
  return out;
};
const POSE = {
  idle: sprite(null),
  up: sprite([[-1, 5], [-1, 4], [-1, 3]]),
  mid: sprite([[-1, 5], [-2, 4], [-2, 3]]),
  out: sprite([[-1, 5], [-2, 4], [-3, 3]]),
};
const HI = { row: 4, x: 41, text: "hi!" };

// The picture for one moment: how much sky is drawn, how many island blocks, which pose and how high Ezra is.
function compose(v) {
  const g = blank();
  for (let y = 0; y < Math.min(H, v.sky * 2); y++) for (let x = 0; x < W; x++) g[y][x] = back[y][x];
  for (let i = 0; i < v.blocks; i++) for (const [x, y, k] of blocks[i]) g[y][x] = k;
  if (v.pose) for (const [dx, dy, k] of POSE[v.pose]) { const x = EX + dx, y = v.ezY + dy; if (y >= 0 && y < H) g[y][x] = k; }
  return g;
}
const code = (k, bg) => (bg ? "48;5;" : "38;5;") + COL[k];
// One text row = two pixel rows: "▀" in the top pixel's colour over the bottom pixel's colour.
function rowAnsi(g, r, hi) {
  let out = "  ", fg = null, bg = null;
  for (let x = 0; x < W; x++) {
    const top = g[2 * r][x], bot = g[2 * r + 1][x];
    let ch, f = fg, b;
    if (hi && hi.row === r && x >= hi.x && x < hi.x + hi.text.length) { ch = hi.text[x - hi.x]; f = "H"; b = top || bot; }
    else if (!top && !bot) { ch = " "; b = null; }
    else if (top && top === bot) { ch = " "; b = top; }
    else if (top && bot) { ch = "▀"; f = top; b = bot; }
    else if (top) { ch = "▀"; f = top; b = null; }
    else { ch = "▄"; f = bot; b = null; }
    const p = [];
    if (f !== fg) p.push(f ? code(f, false) : "39");
    if (b !== bg) p.push(b ? code(b, true) : "49");
    if (p.length) out += E + p.join(";") + "m";
    fg = f; bg = b; out += ch;
  }
  return out.replace(/ +$/, (m) => (bg ? m : "")) + E + "0m";
}

const NAME = "Ezra Brilliant", PLACE = "Surabaya, Indonesia";
const LINE = "I build bots, games and web tools that people use every day.";
const LINKS = [["github", "https://github.com/ezrabrilliant"], ["linkedin", "https://linkedin.com/in/ezrabrilliant"], ["instagram", "https://instagram.com/ezrabrilliant"], ["gtid", "https://gtid.pro"], ["web", "https://ezrabrilliant.com"]];

// The whole response as frames: the picture builds up (sky, island, tree, Ezra, his wave), then the text.
function buildFrames() {
  const frames = [];
  // a step that changes no row is not sent, but its wait is kept and added to the next frame, so the pace is the same
  let carry = 0;
  const push = (wait, data) => { frames.push({ wait: wait + carry, data }); carry = 0; };
  const shown = Array(ROWS).fill("");
  const v = { sky: 0, blocks: 0, pose: null, ezY: EY, hi: false };
  // Redraw only the rows that changed: jump to the picture's top-left corner, step down to the row, clear it, write it.
  // Nothing here may scroll the screen. The preview climbed back up with "cursor up" and came down with newlines, which
  // is only right while the whole picture fits in the window: in a shorter one the climb stops at the top edge, the
  // newlines scroll, and every frame lands under the last (seen on the live site, 17 Dec 2026). So the corner is saved
  // once (DECSC) and each row is reached from it with "cursor down", which stops at the bottom edge and never scrolls:
  // a short window shows the top of the picture, standing still.
  // Every frame still carries a newline after its drawing, because curl on Unix writes to a terminal line by line and
  // would hold the frame back without one. It is written on the corner's row, the one place it cannot scroll; the
  // cursor then goes to rest under the picture, so Ctrl-C leaves the prompt there.
  const down = (n) => (n ? E + n + "B" : "");
  const update = (wait) => {
    const g = compose(v), rows = [];
    for (let r = 0; r < ROWS; r++) { const s = rowAnsi(g, r, v.hi ? HI : null); if (s !== shown[r]) { shown[r] = s; rows.push(r); } }
    if (!rows.length) { carry += wait; return; }
    let data = "";
    for (const r of rows) data += CORNER + down(r) + E + "0m" + E + "2K" + shown[r];
    push(wait, data + CORNER + "\n" + down(ROWS - 1));
  };
  // a blank line and room for the picture (this is the only scrolling, and it happens before anything is drawn), then
  // back up to where the picture starts, and remember that corner
  push(0, "\n" + "\n".repeat(ROWS) + "\r" + E + ROWS + "A" + SAVE);
  for (let r = 2; r <= ROWS + 1; r += 2) { v.sky = Math.min(ROWS, r); update(40); }
  for (let i = 2; i <= ISLAND_BLOCKS + 1; i += 2) { v.blocks = Math.min(ISLAND_BLOCKS, i); update(45); }
  for (let i = ISLAND_BLOCKS + 1; i <= blocks.length; i++) { v.blocks = i; update(i === ISLAND_BLOCKS + 1 ? 120 : 70); }
  v.pose = "idle"; v.ezY = EY - 4; update(160);
  v.ezY = EY - 1; update(60);
  v.ezY = EY; update(60);
  v.hi = true;
  const WAVE = ["up", "mid", "out", "mid"];
  for (let i = 0; i < 13; i++) { v.pose = WAVE[i % 4]; update(i ? 170 : 300); }
  const D = (s) => E + code("dim", false) + "m" + s + E + "39m";
  const lines = ["", "  " + E + "1m" + NAME + E + "22m" + D(" · " + PLACE), "  " + LINE, ""];
  for (const [k, url] of LINKS) lines.push("  " + D(k.padEnd(11)) + url + (k === "web" ? D("  ← open it in a browser") : ""));
  lines.push("");
  // the text goes under the picture and flows on from there like any output
  lines.forEach((l, i) => push(i ? 70 : 380, (i ? "" : CORNER + down(ROWS) + "\r" + E + "0m") + l + "\n"));
  return frames;
}

// The plain version: the same picture in ASCII, no escape codes at all.
const PLAIN_ART = [
  "                  .@@@@.",
  "     .---.     .@@@@@@@@@@.",
  "  .-(     )-.  @@@@@@@@@@@@@        .###.",
  "  '---------'  '@@@@@@@@@@@'     \\  |o o|   hi!           .--.",
  "                    |  |          \\_|===|\\             .-(    )-.",
  "                    |  |             | |               '--------'",
  "               _____|__|_____________|_|____________",
  "             /,',',',',',',',',',',',',',',',',',',',\\",
  "            /,',',',',',',',',',',',',',',',',',',',',',\\",
  '           |"""""""""""""""""""""""""""""""""""""""""""|',
  "            \\#########################################/",
  "              \\#####################################/",
  "                 \\###############################/",
  "                     \\:::::::::::::::::::::::/",
  "                          \\:::::::::::::/",
  "                             \\:::::::/",
  "  ~~~~~ ~~~~~~~~~~~ ~~~~~~~~~~~ ~~~~~~~~~ ~~~~~~~~~~~~~ ~~~~~~",
];
function buildPlain() {
  const L = ["", ...PLAIN_ART.map((l) => ("  " + l).replace(/\s+$/, "")), "", "  " + NAME + " - " + PLACE, "  " + LINE, ""];
  for (const [k, url] of LINKS) L.push("  " + k.padEnd(11) + url + (k === "web" ? "  (open it in a browser)" : ""));
  L.push("");
  return L.join("\n") + "\n";
}

// Both are built when the Worker starts, not per request: a request on Workers Free has 10 ms of CPU, and the frames
// are the same for every visitor. Frozen, because every request shares them.
const FRAMES = Object.freeze(buildFrames().map((f) => Object.freeze(f)));
const PLAIN = buildPlain();

/**
 * Whether a User-Agent is a command-line HTTP client that should get the terminal card instead of the site: curl, Wget,
 * HTTPie or xh, recognised by the start of the header (case-insensitive) so a browser that merely mentions one is not
 * caught.
 * @param {string | null | undefined} userAgent
 * @returns {boolean}
 */
export function isTerminal(userAgent) {
  return /^(?:curl|wget|httpie|xh)\//i.test(userAgent ?? "");
}

/**
 * The animated card as frames to send one after the other: wait `wait` milliseconds, then write `data`. About 87
 * frames, 37 KB and 6.7 s of waiting in all. The same frozen array on every call.
 * @returns {ReadonlyArray<Readonly<{ wait: number, data: string }>>}
 */
export function cardFrames() {
  return FRAMES;
}

/**
 * The same card as plain ASCII with no escape codes, for `/plain`, pipes and clients that cannot draw colour.
 * @returns {string}
 */
export function plainCard() {
  return PLAIN;
}
