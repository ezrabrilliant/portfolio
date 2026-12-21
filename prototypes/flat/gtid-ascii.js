// GTID's own ASCII engine: app/lib/ascii-field.js from github.com/ezrabrilliant/gtid-web (commit 9ef9b14), unchanged
// except for three things: the exports became window.GtidAscii, isDark() is always true, and nothing else.
(() => {
// ASCII heat-field engine — one instance per canvas. Scenes produce a "fuel" mask;
// heat propagates (fire up / rain down / drift right) and renders as mono glyphs.
// Ported from the Claude Design handoff (GTID Home). Client-only: mount via app/components/AsciiFx.js.
const hash = (x, y) => Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.55) % 1;
const RAMP = " .,:;-_'=+^\"*";
const RAMP_HOT = ' .·:;-=+*x#%@';
// smooth value noise (coherent, not per-cell random) — the fluid look
const _p = new Uint8Array(512); { const q = []; for (let i = 0; i < 256; i++) q[i] = i; for (let i = 255; i > 0; i--) { const j = (hash(i, 99) * (i + 1)) | 0; [q[i], q[j]] = [q[j], q[i]]; } for (let i = 0; i < 512; i++) _p[i] = q[i & 255]; }
const _g = (x, y) => _p[(x & 255) + _p[y & 255]] / 255;
const _sm = (t) => t * t * (3 - 2 * t);
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), fx = _sm(x - xi), fy = _sm(y - yi); const a = _g(xi, yi), b = _g(xi + 1, yi), c = _g(xi, yi + 1), d = _g(xi + 1, yi + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }
function fbm(x, y) { return 0.6 * vnoise(x, y) + 0.3 * vnoise(x * 2.1 + 7, y * 2.1 + 3) + 0.1 * vnoise(x * 4.3 + 19, y * 4.3 + 11); }
const DIR = { lock: 'up', chart: 'right', world: 'up', logo: 'down', flames: 'up', embers: 'up', noise: 'none', bar: 'right', chartArea: 'right' };
const hex = (h) => { const v = parseInt(h.replace('#', ''), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
// Theme lives on <html class="dark"> (see app/layout.js), not on <body> like the prototype.
const isDark = () => true; // the portfolio only shows these inside its dark GTID chapter

function createField(host, cv, opts = {}) {
  const o = Object.assign({ scenes: ['flames'], cycleMs: 7500, cw: 11, ch: 15, mono: false, onAccent: false, alpha: 1, parallax: false, depth: false, dots: false, fps: 20, clusters: [[0.5, 0.7]], onScene: null, decay: 0.86, hot: false }, opts);
  const ctx = cv.getContext('2d');
  const off = document.createElement('canvas');
  const octx = off.getContext('2d', { willReadFrequently: true });
  const CW = o.cw, CH = o.ch, rnd = Math.random;
  let W = 0, H = 0, cols = 0, rows = 0, heat, prev, cur, mask;
  let sceneIdx = 0, sceneStart = performance.now(), lastStep = 0, lastScene = null, alive = true, raf = 0;
  const born = performance.now();
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

  const build = () => {
    const r = host.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.ceil(W / CW); rows = Math.ceil(H / CH);
    off.width = cols; off.height = rows;
    const n = cols * rows;
    heat = new Float32Array(n); prev = new Float32Array(n); cur = new Float32Array(n); mask = new Float32Array(n);
  };

  const drawScene = (name, t, out) => {
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.globalCompositeOperation = 'source-over'; octx.globalAlpha = 1;
    octx.clearRect(0, 0, cols, rows);
    octx.setTransform(1 / CW, 0, 0, 1 / CH, 0, 0);
    octx.fillStyle = '#fff'; octx.strokeStyle = '#fff';
    const cx = W / 2, cy = H * 0.52, s = Math.min(W * 0.32, H * 0.3);
    if (name === 'lock') {
      const bw = s * 1.5, bh = s * 1.25, bx = cx - bw / 2, by = cy - s * 0.15;
      octx.lineWidth = s * 0.2; octx.lineCap = 'round';
      octx.beginPath(); octx.arc(cx, by, s * 0.5, Math.PI, 0); octx.stroke();
      octx.beginPath(); octx.moveTo(cx - s * 0.5, by); octx.lineTo(cx - s * 0.5, by + s * 0.1); octx.moveTo(cx + s * 0.5, by); octx.lineTo(cx + s * 0.5, by + s * 0.1); octx.stroke();
      octx.beginPath(); octx.roundRect(bx, by, bw, bh, s * 0.14); octx.fill();
      octx.globalCompositeOperation = 'destination-out';
      const kx = cx, ky = by + bh * 0.48, kr = s * 0.24;
      octx.beginPath(); octx.moveTo(kx, ky - kr); octx.lineTo(kx + kr, ky); octx.lineTo(kx, ky + kr * 1.9); octx.lineTo(kx - kr, ky); octx.closePath(); octx.fill();
      octx.globalCompositeOperation = 'source-over'; octx.globalAlpha = 0.35;
      for (let i = 0; i < 3; i++) octx.fillRect(bx + bw * (0.18 + i * 0.25) + Math.sin(t * 1.3 + i) * 6, by - s * 0.9 - (Math.sin(t * 0.7 + i * 2) * 0.5 + 0.5) * s * 0.35, CW, CH);
      octx.globalAlpha = 1;
    } else if (name === 'chart') {
      const base = H * 0.62, amp = H * 0.16;
      const f = (x) => base - (Math.sin(x * 0.006 + t * 0.9) * 0.5 + Math.sin(x * 0.017 - t * 1.7) * 0.28 + Math.sin(x * 0.041 + t * 3.1) * 0.12) * amp - (x / W) * H * 0.12;
      octx.lineWidth = CH * 1.15; octx.lineJoin = 'round';
      octx.beginPath(); for (let x = 0; x <= W; x += CW) { x === 0 ? octx.moveTo(x, f(x)) : octx.lineTo(x, f(x)); } octx.stroke();
      const g = octx.createLinearGradient(0, base - amp, 0, H); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      octx.fillStyle = g; octx.beginPath(); octx.moveTo(0, H); for (let x = 0; x <= W; x += CW) octx.lineTo(x, f(x)); octx.lineTo(W, H); octx.closePath(); octx.fill();
      octx.fillStyle = '#fff';
      const hx = W - CW * 6; octx.beginPath(); octx.arc(hx, f(hx), CH, 0, Math.PI * 2); octx.fill();
      octx.globalAlpha = 0.28; for (let i = 0; i < 4; i++) { const yy = H * 0.25 + i * H * 0.18; for (let x = CW * 2; x < W; x += CW * 6) octx.fillRect(x, yy, CW, CH); } octx.globalAlpha = 1;
    } else if (name === 'world') {
      const gy = H * 0.72, B = CH * 2;
      octx.fillRect(0, gy, W, H - gy);
      octx.globalCompositeOperation = 'destination-out';
      for (let y = gy; y < H; y += B) octx.fillRect(0, y, W, 2);
      for (let x = 0; x < W; x += B * 1.47) octx.fillRect(x, gy, 2, H);
      octx.globalCompositeOperation = 'source-over';
      const tree = (x, h, k) => { octx.fillRect(x - CW * 0.6, gy - h, CW * 1.2, h); octx.beginPath(); octx.ellipse(x + Math.sin(t * 0.8 + k) * 4, gy - h - s * 0.22, s * 0.3, s * 0.24, 0, 0, Math.PI * 2); octx.fill(); };
      tree(W * 0.18, s * 0.6, 0); tree(W * 0.5, s * 0.9, 2); tree(W * 0.82, s * 0.5, 4);
      octx.globalAlpha = 0.7; octx.fillRect(W * 0.32, gy - s * 0.85, B * 4.4, B); octx.fillRect(W * 0.62, gy - s * 1.25, B * 3.4, B); octx.globalAlpha = 1;
      octx.beginPath(); octx.arc(W * 0.88 + Math.sin(t * 0.3) * 10, H * 0.18, s * 0.16, 0, Math.PI * 2); octx.fill();
    } else if (name === 'logo') {
      octx.font = `600 ${s * 1.35}px "Instrument Sans", system-ui, sans-serif`;
      octx.textAlign = 'center'; octx.textBaseline = 'middle';
      octx.fillText('GTID.', cx, cy);
    } else if (name === 'flames') {
      for (const [fx, fw] of o.clusters) {
        const w = W * fw, x0 = W * fx - w / 2;
        const g = octx.createLinearGradient(x0, 0, x0 + w, 0);
        const b = 0.85 + 0.15 * Math.sin(t * 2.1 + fx * 9);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${b})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        octx.fillStyle = g; octx.fillRect(x0, H - CH * 2, w, CH * 2);
      }
    } else if (name === 'embers') {
      for (let x = 0; x < W; x += CW) {
        const n = hash((x / CW) | 0, 7), a = Math.pow(n, 2.2) * (0.55 + 0.45 * Math.sin(t * 1.7 + n * 12));
        if (a < 0.08) continue;
        octx.globalAlpha = a; octx.fillRect(x, H - CH, CW, CH);
      }
      octx.globalAlpha = 1;
    } else if (name === 'noise') {
      const K = Math.max(3, Math.round(W / 180));
      for (let k = 0; k < K; k++) {
        const cxk = W * (0.06 + 0.88 * hash(k, 1)), cyk = H * (0.1 + 0.8 * hash(k, 2)), r = 40 + 90 * hash(k, 3);
        for (let m = 0; m < 70; m++) {
          const a = hash(k * 100 + m, 4) * Math.PI * 2, d = Math.pow(hash(k * 100 + m, 5), 0.6) * r;
          octx.globalAlpha = 0.25 + 0.5 * hash(k * 100 + m, 6);
          octx.fillRect(cxk + Math.cos(a) * d * 1.6, cyk + Math.sin(a) * d, CW, CH);
        }
      }
      octx.globalAlpha = 1;
    } else if (name === 'chartArea') {
      const sx = W / 1000, sy = H / 260, pts = o.points || [];
      let minY = H; for (const p of pts) minY = Math.min(minY, p[1] * sy);
      const g = octx.createLinearGradient(0, minY, 0, H); g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(0.55, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      octx.fillStyle = g; octx.beginPath(); octx.moveTo(0, H);
      for (const p of pts) octx.lineTo(p[0] * sx, p[1] * sy);
      octx.lineTo(W, H); octx.closePath(); octx.fill();
      octx.lineWidth = CH * 1.1; octx.lineJoin = 'round'; octx.beginPath();
      pts.forEach((p, i) => i ? octx.lineTo(p[0] * sx, p[1] * sy) : octx.moveTo(p[0] * sx, p[1] * sy)); octx.stroke();
      const e = pts[pts.length - 1]; if (e) { octx.beginPath(); octx.arc(e[0] * sx - CW, e[1] * sy, CH * 1.2 + Math.sin(t * 5) * 3, 0, Math.PI * 2); octx.fill(); }
    } else if (name === 'bar') {
      octx.globalAlpha = 0.9; octx.fillRect(0, 0, W, H); octx.globalAlpha = 1;
    }
    const d = octx.getImageData(0, 0, cols, rows).data;
    for (let i = 0; i < cols * rows; i++) out[i] = d[i * 4 + 3] / 255;
  };

  const step = (now) => {
    const t = (now - born) / 1000;
    let name;
    if (o.scenes.length > 1) { if (now - sceneStart > o.cycleMs) { sceneIdx = (sceneIdx + 1) % o.scenes.length; sceneStart = now; } name = o.scenes[sceneIdx]; }
    else name = o.scenes[0];
    if (name !== lastScene) { prev.set(mask); lastScene = name; o.onScene && o.onScene(name); }
    drawScene(name, t, cur);
    const k = Math.min(1, (now - sceneStart) / 1100), ek = k * k * (3 - 2 * k);
    for (let i = 0; i < mask.length; i++) mask[i] = prev[i] * (1 - ek) + cur[i] * ek;
    const dir = DIR[name] || 'up', n = new Float32Array(cols * rows), dec = o.decay;
    if (o.hot) {
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const i = y * cols + x, src = mask[i];
        let carry = 0;
        const jx = Math.min(cols - 1, Math.max(0, x + ((rnd() * 3) | 0) - 1));
        if (dir === 'up' && y + 1 < rows) carry = heat[(y + 1) * cols + jx] * (dec - rnd() * 0.12);
        else if (dir === 'down' && y > 0) carry = heat[(y - 1) * cols + jx] * (0.9 - rnd() * 0.06);
        else if (dir === 'right' && x > 0) { const jy = Math.min(rows - 1, Math.max(0, y + ((rnd() * 3) | 0) - 1)); carry = heat[jy * cols + x - 1] * (0.84 - rnd() * 0.1); }
        let fl = 0;
        if (src > 0.02) {
          const fk = 0.62 + 0.38 * Math.sin(t * 6 + x * 0.7 + y * 1.3 + Math.sin(x * 0.3 + t) * 2);
          fl = src * fk;
          if (dir === 'up' && y > 0 && mask[i - cols] < 0.05 && rnd() < 0.22) fl = 1;
          if (dir === 'right' && x + 1 < cols && mask[i + 1] < 0.05 && rnd() < 0.3) fl = 1;
          if (dir === 'down' && src > 0.5 && rnd() < 0.02) fl = 1;
        }
        if (dir === 'down' && y === 0 && rnd() < 0.045) fl = 0.75;
        n[i] = Math.max(fl, carry - 0.015);
      }
      heat = n; return;
    }
    const tw = t * 0.9;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x, src = mask[i];
      // coherent wobble field: neighbouring cells drift together
      const w = fbm(x * 0.11, y * 0.09 - tw) * 2 - 1;
      const d2 = 0.74 + 0.2 * fbm(x * 0.07 + 40, y * 0.05 - tw * 0.6);
      let carry = 0;
      if (dir === 'up' && y + 1 < rows) { const jx = Math.min(cols - 1, Math.max(0, x + Math.round(w * 1.2))); carry = heat[(y + 1) * cols + jx] * dec * d2 / 0.84; }
      else if (dir === 'down' && y > 0) { const jx = Math.min(cols - 1, Math.max(0, x + Math.round(w))); carry = heat[(y - 1) * cols + jx] * 0.93 * d2 / 0.84; }
      else if (dir === 'right' && x > 0) { const jy = Math.min(rows - 1, Math.max(0, y + Math.round(w))); carry = heat[jy * cols + x - 1] * 0.9 * d2 / 0.84; }
      let fl = 0;
      if (src > 0.02) {
        const fk = 0.55 + 0.45 * fbm(x * 0.18 + 9, y * 0.18 - t * 1.6);
        fl = src * fk;
        // tongues: only where the shape ends, driven by slow noise so they breathe
        if (dir === 'up' && y > 0 && mask[i - cols] < 0.05) fl = Math.max(fl, 0.55 + 0.45 * fbm(x * 0.25 + 3, t * 1.3));
        if (dir === 'right' && x + 1 < cols && mask[i + 1] < 0.05) fl = Math.max(fl, 0.55 + 0.45 * fbm(y * 0.25 + 3, t * 1.3));
        if (dir === 'none') fl = src * (0.35 + 0.65 * fbm(x * 0.12, y * 0.12 + t * 0.35));
      }
      if (dir === 'down' && y === 0) { const r = fbm(x * 0.5 + 77, t * 2.2); fl = r > 0.62 ? (r - 0.62) * 2.2 : 0; }
      n[i] = Math.max(fl, carry - 0.012);
    }
    // 3-tap horizontal soften so sheets read as one body, not confetti
    if (dir !== 'none') for (let y = 0; y < rows; y++) for (let x = 1; x < cols - 1; x++) { const i = y * cols + x; heat[i] = n[i] * 0.6 + (n[i - 1] + n[i + 1]) * 0.2; }
    else heat.set(n);
    for (let y = 0; y < rows; y++) { heat[y * cols] = n[y * cols]; heat[y * cols + cols - 1] = n[y * cols + cols - 1]; }
  };

  const render = () => {
    const dark = isDark();
    const accent = hex(getComputedStyle(document.documentElement).getPropertyValue('--heat').trim() || '#FA5D19');
    const ink = dark ? [242, 242, 242] : [38, 38, 38];
    mouse.x += (mouse.tx - mouse.x) * 0.06; mouse.y += (mouse.ty - mouse.y) * 0.06;
    ctx.clearRect(0, 0, W, H);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    if (o.dots) {
      ctx.font = `9px "Geist Mono", ui-monospace, monospace`;
      ctx.fillStyle = `rgba(${ink},${dark ? 0.16 : 0.2})`;
      const px = -mouse.x * 4, py = -mouse.y * 3, tt = performance.now() / 1000;
      for (let y = 0; y < rows; y += 2) for (let x = 0; x < cols; x += 2) {
        if (((x * 7 + y * 13) % 5) !== 0) continue;
        if (0.5 + 0.5 * Math.sin(tt * 0.8 + x * 0.4 + y * 0.9) < 0.35) continue;
        ctx.fillText('·', x * CW + CW / 2 + px, y * CH + CH / 2 + py);
      }
    }
    const ox = mouse.x * 9, oy = mouse.y * 6;
    if (o.hot) {
      ctx.font = `500 ${CH - 2}px "Geist Mono", ui-monospace, monospace`;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const h = heat[y * cols + x]; if (h < 0.3) continue;
        ctx.fillStyle = `rgba(${dark ? '0,0,0' : ink},${(h * (dark ? 0.6 : 0.14)).toFixed(3)})`;
        ctx.fillText(RAMP_HOT[Math.min(RAMP_HOT.length - 1, (h * RAMP_HOT.length) | 0)], x * CW + CW / 2 + ox + 3, y * CH + CH / 2 + oy + 4);
      }
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const i = y * cols + x, h = heat[i]; if (h < 0.07) continue;
        const ch = RAMP_HOT[Math.min(RAMP_HOT.length - 1, (h * RAMP_HOT.length) | 0)];
        let col;
        if (h < 0.34 && mask[i] <= 0.5) col = `rgba(${ink},${(h * 1.4).toFixed(3)})`;
        else {
          const hot = Math.max(0, (h - 0.78) / 0.22), w = dark ? [255, 236, 210] : [255, 120, 60];
          col = `rgba(${(accent[0] + (w[0] - accent[0]) * hot) | 0},${(accent[1] + (w[1] - accent[1]) * hot) | 0},${(accent[2] + (w[2] - accent[2]) * hot) | 0},${Math.min(1, 0.35 + h * 0.75).toFixed(3)})`;
        }
        if (h > 0.9) { ctx.shadowColor = `rgba(${accent},.9)`; ctx.shadowBlur = 10; } else ctx.shadowBlur = 0;
        ctx.fillStyle = col;
        ctx.fillText(ch, x * CW + CW / 2 + ox, y * CH + CH / 2 + oy);
      }
      ctx.shadowBlur = 0; return;
    }
    ctx.font = `400 ${CH - 2}px "Geist Mono", ui-monospace, monospace`;
    const A = o.alpha, acc = accent.join(','), inkS = ink.join(',');
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x, h = heat[i]; if (h < 0.08) continue;
      const ch = RAMP[Math.min(RAMP.length - 1, (h * RAMP.length) | 0)];
      let col;
      if (o.mono) col = `rgba(${inkS},${Math.min(0.6, h * 0.7 * A).toFixed(3)})`;
      else if (o.onAccent) col = `rgba(255,255,255,${Math.min(0.9, h * 0.9 * A).toFixed(3)})`;
      else if (mask[i] > 0.5 && h < 0.72) col = `rgba(${inkS},${Math.min(0.55, (0.2 + h * 0.45) * A).toFixed(3)})`;
      else col = `rgba(${acc},${Math.min(0.95, (0.25 + h * 0.7) * A).toFixed(3)})`;
      ctx.fillStyle = col;
      ctx.fillText(ch, x * CW + CW / 2 + ox, y * CH + CH / 2 + oy);
    }
  };

  const onMove = (e) => { const r = host.getBoundingClientRect(); mouse.tx = ((e.clientX - r.left) / r.width - 0.5) * 2; mouse.ty = ((e.clientY - r.top) / r.height - 0.5) * 2; };
  const onLeave = () => { mouse.tx = 0; mouse.ty = 0; };
  if (o.parallax) { host.addEventListener('mousemove', onMove); host.addEventListener('mouseleave', onLeave); }

  build();
  const interval = 1000 / o.fps;
  const loop = (now) => {
    if (!alive) return;
    const r = host.getBoundingClientRect();
    if (r.bottom > -40 && r.top < innerHeight + 40 && !document.hidden && W > 2) {
      if (now - lastStep > interval) { lastStep = now; step(now); if (!o.parallax) render(); }
      if (o.parallax) render();
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const ro = new ResizeObserver(build); ro.observe(host);
  return {
    setScenes(list) { o.scenes = list; sceneIdx = 0; sceneStart = performance.now(); },
    destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); host.removeEventListener('mousemove', onMove); host.removeEventListener('mouseleave', onLeave); }
  };
}

// Living pixel cluster — n×n squares that blink and drift, like status LEDs.
function createPixels(host, cv, opts = {}) {
  const o = Object.assign({ n: 4, size: 9, gap: 5, fps: 12 }, opts);
  const ctx = cv.getContext('2d'); const N = o.n, S = o.size, G = o.gap, W = N * S + (N - 1) * G;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = W * dpr; cv.style.width = W + 'px'; cv.style.height = W + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cells = Array.from({ length: N * N }, (_, i) => ({ a: 0, t: hash(i, 3) > 0.55 ? [0.25, 0.5, 0.9][(hash(i, 4) * 3) | 0] : 0 }));
  let alive = true, raf = 0, last = 0, nextFlip = 0, nextShift = 3000 + Math.random() * 3000;
  const loop = (now) => {
    if (!alive) return;
    if (now - last > 1000 / o.fps) {
      last = now;
      if (now > nextFlip) { nextFlip = now + 500 + Math.random() * 900; for (let k = 0; k < 1 + (Math.random() * 2 | 0); k++) { const c = cells[(Math.random() * cells.length) | 0]; c.t = c.t > 0 && Math.random() < 0.6 ? 0 : [0.25, 0.5, 0.9][(Math.random() * 3) | 0]; } }
      if (now > nextShift) { nextShift = now + 3000 + Math.random() * 4000; const dir = (Math.random() * 4) | 0; const ts = cells.map((c) => c.t); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const sx = dir === 0 ? x - 1 : dir === 1 ? x + 1 : x, sy = dir === 2 ? y - 1 : dir === 3 ? y + 1 : y; cells[y * N + x].t = sx < 0 || sy < 0 || sx >= N || sy >= N ? (Math.random() < 0.3 ? 0.5 : 0) : ts[sy * N + sx]; } }
      const dark = isDark(); const ink = dark ? '242,242,242' : '38,38,38';
      ctx.clearRect(0, 0, W, W);
      cells.forEach((c, i) => { c.a += (c.t - c.a) * 0.18; if (c.a < 0.02) return; ctx.fillStyle = `rgba(${ink},${(c.a * (dark ? 0.55 : 0.6)).toFixed(3)})`; ctx.fillRect((i % N) * (S + G), ((i / N) | 0) * (S + G), S, S); });
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return { destroy() { alive = false; cancelAnimationFrame(raf); } };
}

// Page-grid life — cells of the 104px paper grid breathe in and out (top of page only, scrolls with content).
function createGridFx(cv, opts = {}) {
  const o = Object.assign({ grid: 104, max: 5 }, opts);
  const ctx = cv.getContext('2d'); const Gd = o.grid; const host = cv.parentElement;
  let W = 0, H = 0, alive = true, raf = 0, last = performance.now(), timer = 0;
  const cells = [];
  const resize = () => { const r = host.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1); W = Math.round(r.width); H = Math.round(r.height); cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  const spawn = () => { const x = ((Math.random() * W / Gd) | 0) * Gd, y = ((Math.random() * H / Gd) | 0) * Gd; if (cells.some((c) => c.x === x && c.y === y)) return; cells.push({ x, y, life: 0, max: 3200 + Math.random() * 2400, hot: Math.random() < 0.2 }); };
  const draw = (now) => {
    if (!alive) return;
    const dt = Math.min(48, now - last); last = now; timer += dt;
    const dark = isDark(); const ink = dark ? '242,242,242' : '38,38,38'; const ac = hex(getComputedStyle(document.documentElement).getPropertyValue('--heat').trim() || '#FA5D19').join(',');
    ctx.clearRect(0, 0, W, H);
    if (timer > 700) { timer = 0; if (cells.length < o.max && Math.random() < 0.6) spawn(); }
    for (let i = cells.length - 1; i >= 0; i--) { const c = cells[i]; c.life += dt; const k = c.life / c.max; if (k >= 1) { cells.splice(i, 1); continue; } const a = Math.sin(k * Math.PI); ctx.fillStyle = c.hot ? `rgba(${ac},${(a * 0.07).toFixed(3)})` : `rgba(${ink},${(a * (dark ? 0.05 : 0.04)).toFixed(3)})`; ctx.fillRect(c.x + 1, c.y + 1, Gd - 1, Gd - 1); }
    raf = requestAnimationFrame(draw);
  };
  resize(); const ro = new ResizeObserver(resize); ro.observe(host); raf = requestAnimationFrame(draw);
  return { destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); } };
}

// Volumetric puffs — metaballs sampled per cell; glyph encodes shading direction (top edge ^ ", bottom _ ,, sides : ;, core + =).
function createVolume(host, cv, opts = {}) {
  const o = Object.assign({ cw: 8, ch: 10, fps: 12, alpha: 0.6, mono: false, count: 6, rise: 0.35, spread: 0.6, size: 1, drift: 0.15, gravity: 'up' }, opts);
  const ctx = cv.getContext('2d'); const CW = o.cw, CH = o.ch;
  let W = 0, H = 0, cols = 0, rows = 0, alive = true, raf = 0, last = 0; const born = performance.now();
  const puffs = Array.from({ length: o.count }, (_, i) => ({ seed: i * 7.13, phase: hash(i, 5) }));
  const build = () => { const r = host.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height)); const dpr = Math.min(2, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); cols = Math.ceil(W / CW); rows = Math.ceil(H / CH); };
  // puff state at time t (looping rise)
  const state = (p, t) => {
    const life = ((t * o.rise * 0.12 + p.phase) % 1);           // 0 → 1 bottom→top
    const cx = 0.5 + (hash(p.seed, 1) - 0.5) * o.spread + Math.sin(t * 0.3 + p.seed) * o.drift * 0.3;
    const cy = o.gravity === 'up' ? 1.05 - life * 1.1 : life * 1.1 - 0.05;
    const r = (0.1 + 0.08 * hash(p.seed, 2)) * o.size * (0.4 + 0.9 * Math.sin(life * Math.PI));
    return { cx, cy, r, fade: Math.sin(life * Math.PI) };
  };
  const dens = (u, v, ps, t) => {
    let d = 0;
    for (const s of ps) { const dx = (u - s.cx) * (W / H), dy = v - s.cy; const q = dx * dx + dy * dy; d += s.fade * (s.r * s.r) / (q + 0.004); }
    const n = fbm(u * 5 + t * 0.15, v * 5 - t * 0.4); return d * (0.35 + 1.1 * n);
  };
  const draw = (now) => {
    const t = (now - born) / 1000; const ps = puffs.map((p) => state(p, t));
    const dark = isDark();
    const acc = hex(getComputedStyle(document.documentElement).getPropertyValue('--heat').trim() || '#FA5D19').join(',');
    const ink = dark ? '242,242,242' : '38,38,38'; const base = o.mono ? ink : acc;
    ctx.clearRect(0, 0, W, H); ctx.font = `400 ${CH - 1}px "Geist Mono", ui-monospace, monospace`; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    const eps = 0.02, T0 = 0.5;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const u = (x + 0.5) / cols, v = (y + 0.5) / rows;
      const d = dens(u, v, ps, t); if (d < T0 * 0.55) continue;
      const h = hash(x, y);
      let g, a = o.alpha;
      if (d < T0) { if (h < 0.7) continue; g = h > 0.85 ? '.' : "'"; a *= 0.55; }
      else {
        const gx = dens(u + eps, v, ps, t) - dens(u - eps, v, ps, t), gy = dens(u, v + eps, ps, t) - dens(u, v - eps, ps, t);
        const gm = Math.hypot(gx, gy);
        const edge = gm > 1.6 && d < 1.4;
        if (edge) { // edge: orient by gradient (density increases toward centre)
          if (gy > Math.abs(gx) * 0.8) g = h > 0.5 ? '^' : '"';          // top edge (centre is below)
          else if (-gy > Math.abs(gx) * 0.8) g = h > 0.5 ? '_' : ',';    // bottom edge
          else g = h > 0.5 ? ':' : ';';
        } else if (d > 2.4) { if (h < 0.25) continue; g = h > 0.65 ? '=' : '+'; }
        else if (d > 1.5) { if (h < 0.45) continue; g = h > 0.7 ? '+' : (h > 0.55 ? ':' : ';'); }
        else if (d > 0.9) { if (h < 0.6) continue; g = h > 0.8 ? ':' : (h > 0.7 ? '-' : "'"); }
        else { if (h < 0.75) continue; g = h > 0.85 ? '-' : "'"; a *= 0.8; }
      }
      ctx.fillStyle = `rgba(${base},${Math.min(0.9, a).toFixed(3)})`;
      ctx.fillText(g, x * CW + CW / 2, y * CH + CH / 2);
    }
  };
  const loop = (now) => { if (!alive) return; const r = host.getBoundingClientRect(); if (r.bottom > -40 && r.top < innerHeight + 40 && !document.hidden && now - last > 1000 / o.fps) { last = now; draw(now); } raf = requestAnimationFrame(loop); };
  build(); raf = requestAnimationFrame(loop); const ro = new ResizeObserver(build); ro.observe(host);
  return { destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); } };
}

// ASCII chart — the price area drawn as shaded glyphs: crest ^ ", body + = :, tail . ' — drifts slowly so it reads live.
function createChart(host, cv, opts = {}) {
  const o = Object.assign({ cw: 8, ch: 10, fps: 10, alpha: 0.85, points: [] }, opts);
  const ctx = cv.getContext('2d'); const CW = o.cw, CH = o.ch;
  let W = 0, H = 0, cols = 0, rows = 0, alive = true, raf = 0, last = 0; const born = performance.now();
  const build = () => { const r = host.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height)); const dpr = Math.min(2, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); cols = Math.ceil(W / CW); rows = Math.ceil(H / CH); };
  const yAt = (u) => { const p = o.points, n = p.length; if (!n) return 0.5; const x = u * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i; return p[i] + (p[i + 1] - p[i]) * f; };
  const draw = (now) => {
    const t = (now - born) / 1000, dark = isDark();
    const acc = hex(getComputedStyle(document.documentElement).getPropertyValue('--heat').trim() || '#FA5D19').join(','); const ink = dark ? '242,242,242' : '38,38,38';
    ctx.clearRect(0, 0, W, H); ctx.font = `400 ${CH - 1}px "Geist Mono", ui-monospace, monospace`; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    for (let x = 0; x < cols; x++) {
      const u = (x + 0.5) / cols; const lineY = yAt(u) * rows;            // 0 = top
      for (let y = 0; y < rows; y++) {
        const h = hash(x, y); const below = y + 0.5 - lineY;          // >0 under the line
        // faint grid dots on empty rows (every 6th row)
        if (below < -0.6) { if (y % 6 === 3 && x % 3 === 0) { ctx.fillStyle = `rgba(${ink},0.18)`; ctx.fillText('·', x * CW + CW / 2, y * CH + CH / 2); } continue; }
        let g, a;
        if (below < 0.6) { g = h > 0.5 ? '^' : '"'; a = 0.95; }                        // crest
        else {
          const depth = below / Math.max(1, rows - lineY);                          // 0 at line → 1 at bottom
          const n = fbm(x * 0.12 + t * 0.12, y * 0.12 - t * 0.25);
          const d = Math.pow(1 - depth, 0.7) * (0.7 + 0.7 * n);
          if (d > 1.0) { g = h > 0.6 ? '=' : '+'; a = 0.8; }
          else if (d > 0.75) { if (h < 0.15) continue; g = h > 0.6 ? '+' : ':'; a = 0.65; }
          else if (d > 0.5) { if (h < 0.35) continue; g = h > 0.7 ? ':' : (h > 0.5 ? '-' : "'"); a = 0.5; }
          else if (d > 0.3) { if (h < 0.6) continue; g = h > 0.8 ? '-' : "'"; a = 0.4; }
          else { if (h < 0.85) continue; g = '.'; a = 0.3; }
        }
        ctx.fillStyle = `rgba(${acc},${(a * o.alpha).toFixed(3)})`;
        ctx.fillText(g, x * CW + CW / 2, y * CH + CH / 2);
      }
    }
    // live marker at the last point
    const lx = (cols - 0.5) * CW, ly = yAt(1) * rows * CH; const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.fillStyle = `rgba(${acc},${(0.6 + 0.4 * pulse).toFixed(3)})`; ctx.font = `600 ${CH + 3}px "Geist Mono", ui-monospace, monospace`; ctx.fillText('@', lx - CW, ly);
  };
  const loop = (now) => { if (!alive) return; const r = host.getBoundingClientRect(); if (r.bottom > -40 && r.top < innerHeight + 40 && !document.hidden && now - last > 1000 / o.fps) { last = now; draw(now); } raf = requestAnimationFrame(loop); };
  build(); raf = requestAnimationFrame(loop); const ro = new ResizeObserver(build); ro.observe(host);
  return { destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); } };
}

// ASCII sparkline — column heights as stacked glyphs; last column live.
function createSpark(host, cv, opts = {}) {
  const o = Object.assign({ cw: 7, ch: 9, fps: 6, values: [] }, opts);
  const ctx = cv.getContext('2d'); const CW = o.cw, CH = o.ch;
  let W = 0, H = 0, cols = 0, rows = 0, alive = true, raf = 0, last = 0; const born = performance.now();
  const build = () => { const r = host.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height)); const dpr = Math.min(2, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); cols = Math.floor(W / CW); rows = Math.floor(H / CH); };
  const draw = (now) => {
    const t = (now - born) / 1000, dark = isDark();
    const acc = hex(getComputedStyle(document.documentElement).getPropertyValue('--heat').trim() || '#FA5D19').join(','); const ink = dark ? '242,242,242' : '38,38,38';
    ctx.clearRect(0, 0, W, H); ctx.font = `400 ${CH}px "Geist Mono", ui-monospace, monospace`; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    const n = o.values.length;
    for (let x = 0; x < cols; x++) {
      const vi = Math.floor(x / cols * n); let v = o.values[vi] ?? 0;
      const live = x >= cols - 2; if (live) v = v * (0.85 + 0.3 * (0.5 + 0.5 * Math.sin(t * 3 + x)));
      const hgt = Math.max(1, Math.round(v * rows));
      for (let k = 0; k < hgt; k++) { const y = rows - 1 - k; const g = k === hgt - 1 ? '^' : (k === 0 ? '_' : (hash(x, k) > 0.5 ? ':' : '.')); ctx.fillStyle = live ? `rgba(${acc},0.9)` : `rgba(${ink},${(0.25 + 0.3 * (k / hgt)).toFixed(3)})`; ctx.fillText(g, x * CW + CW / 2, y * CH + CH / 2); }
    }
  };
  const loop = (now) => { if (!alive) return; const r = host.getBoundingClientRect(); if (r.bottom > -40 && r.top < innerHeight + 40 && !document.hidden && now - last > 1000 / o.fps) { last = now; draw(now); } raf = requestAnimationFrame(loop); };
  build(); raf = requestAnimationFrame(loop); const ro = new ResizeObserver(build); ro.observe(host);
  return { destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); } };
}
window.GtidAscii = { createField, createPixels, createGridFx, createVolume, createChart, createSpark };
})();
