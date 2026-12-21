// The Workshop article's comparison: one request, three stages of the evaluation, each answer built here from the
// model's own list of parts with the evaluation's converter (docs/workshop-eval/voxel.mjs, served as /pages/voxel.js)
// and drawn the way its contact sheets were (sheet2.mjs).

import { N, voxelise } from "/pages/voxel.js";

const T = 8, H = 8.5; // half a block's width on screen, and a block's height
const W = 292, HEIGHT = 300;

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return "rgb(" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f)))) + ")";
}

/** Draws the blocks up to layer `upTo` (so a model can rise a layer at a time), back to front. */
function draw(canvas, cells, upTo) {
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, W, HEIGHT);
  const pts = cells.filter((c) => c[1] <= upTo);
  const key = (x, y, z) => x + "," + y + "," + z;
  const has = new Set(pts.map((p) => key(p[0], p[1], p[2])));
  const ox = W / 2, base = HEIGHT - 6;
  const P = (x, y, z) => [ox + (x - z) * T, base - N * T + ((x + z) * T) / 2 - y * H];
  const face = (q, fill) => {
    g.beginPath();
    q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = "rgba(0,0,0,.13)";
    g.lineWidth = 0.6;
    g.stroke();
  };
  for (const [x, y, z, c] of pts) {
    if (!has.has(key(x, y + 1, z))) face([P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], shade(c, 1.1));
    if (!has.has(key(x, y, z + 1))) face([P(x, y + 1, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1), P(x, y, z + 1)], shade(c, 0.93));
    if (!has.has(key(x + 1, y, z))) face([P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1), P(x + 1, y, z)], shade(c, 0.78));
  }
}

function start(el) {
  const data = JSON.parse(el.querySelector(".vox-data").textContent);
  const picks = el.querySelector(".vox-picks"), stages = el.querySelector(".vox-stages");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const built = new Map(); // request -> each stage's blocks, made the first time it is shown
  let raf = 0;

  function show(entry) {
    cancelAnimationFrame(raf);
    for (const b of picks.children) b.setAttribute("aria-pressed", String(b.textContent === entry.prompt));
    if (!built.has(entry.prompt)) {
      built.set(entry.prompt, entry.stages.map((s) => {
        if (!s.ok) return null;
        // back to front for the painter: sorted once, here
        const cells = voxelise(s.recipe, { ground: s.ground }).cells;
        return cells.sort((a, b) => a[0] + a[2] - (b[0] + b[2]) || a[1] - b[1]);
      }));
    }
    const models = built.get(entry.prompt);
    stages.replaceChildren(...entry.stages.map((s, i) => {
      const box = document.createElement("div");
      box.className = "vox-stage";
      const label = document.createElement("h3");
      label.textContent = s.label;
      const note = document.createElement("p");
      if (s.ok) {
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = HEIGHT;
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `${entry.prompt}, ${s.label.toLowerCase()}: ${models[i].length} blocks`);
        note.textContent = `${s.seconds.toFixed(1)} s, $${s.cost.toFixed(4)}`;
        box.append(label, canvas, note);
      } else {
        const none = document.createElement("div");
        none.className = "vox-none";
        none.textContent = "No model: the answer could not be read.";
        box.append(label, none, note);
      }
      return box;
    }));
    const canvases = [...stages.querySelectorAll("canvas")];
    const shown = models.filter(Boolean);
    if (still) return canvases.forEach((c, i) => draw(c, shown[i], N));
    // the models rise a layer at a time, as they do on the Workshop island
    const began = performance.now();
    const tick = (now) => {
      const layer = Math.floor((now - began) / 45);
      canvases.forEach((c, i) => draw(c, shown[i], layer));
      if (layer < N) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  for (const entry of data) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn--small";
    b.textContent = entry.prompt;
    b.addEventListener("click", () => show(entry));
    picks.append(b);
  }
  show(data[0]);
}

document.querySelectorAll('[data-demo="voxels"]').forEach(start);
