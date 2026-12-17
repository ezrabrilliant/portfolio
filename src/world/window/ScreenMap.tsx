import { useImperativeHandle, useRef } from "react";
import type { Ref } from "react";
import { COPY } from "./copy";
import { MAP_H, MAP_W, mapScale, toMap } from "./screenMap";
import type { MapFrame, MapHandle } from "./screenMap";

/** The map's colours: the HUD's ink on its cream card, and Ezra in the warm orange of a marker pin. */
const INK = "#13212b";
const EZRA = "#e0583a";

/** Draw one frame of the map: the monitor, its islands, the other windows, this window, and Ezra on top. */
function draw(c: HTMLCanvasElement, f: MapFrame): void {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.round(MAP_W * dpr), h = Math.round(MAP_H * dpr);
  // a window dragged to a monitor of another pixel ratio: the backing store follows, so the map stays sharp
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const g = c.getContext("2d");
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, MAP_W, MAP_H);
  const k = mapScale(f.mon);
  if (!k) return;
  // the monitor centred in the box: a portrait monitor fits by its height
  g.translate((MAP_W - f.mon.w * k) / 2, (MAP_H - f.mon.h * k) / 2);
  const box = (r: { x: number; y: number; w: number; h: number }, fill: string, stroke: string, width = 1) => {
    const m = toMap(k, r);
    g.fillStyle = fill;
    g.fillRect(m.x, m.y, m.w, m.h);
    g.lineWidth = width;
    g.strokeStyle = stroke;
    g.strokeRect(m.x + width / 2, m.y + width / 2, Math.max(0, m.w - width), Math.max(0, m.h - width));
  };
  const dot = (x: number, y: number, r: number, fill: string) => {
    g.beginPath();
    g.arc(x * k, y * k, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  box({ x: 0, y: 0, w: f.mon.w, h: f.mon.h }, "rgba(19, 33, 43, 0.06)", "rgba(19, 33, 43, 0.35)");
  for (const i of f.islands) dot(i.x, i.y, Math.max(1.5, i.r * k), "rgba(19, 33, 43, 0.32)");
  g.setLineDash([3, 2]);
  for (const p of f.peers) box(p, "rgba(255, 255, 255, 0.35)", "rgba(19, 33, 43, 0.65)");
  g.setLineDash([]);
  box(f.self, "rgba(19, 33, 43, 0.14)", INK, 1.5);
  if (Number.isFinite(f.ezra.x) && Number.isFinite(f.ezra.y)) {
    dot(f.ezra.x, f.ezra.y, 4, "#ffffff");
    dot(f.ezra.x, f.ezra.y, 3, EZRA);
  }
}

/**
 * The panel's "Your screen" map: the monitor's outline, its islands, every window on it as a rectangle (this one
 * darker) and Ezra as a dot. It draws only when the panel's frame loop calls `draw` through `ref`.
 */
export function ScreenMap({ ref }: { ref: Ref<MapHandle> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useImperativeHandle(ref, () => ({
    draw(f) {
      if (canvas.current) draw(canvas.current, f);
    },
  }), []);
  return (
    <div className="wv-map">
      <span className="wv-label">{COPY.screen}</span>
      {/* a picture of what the lead and count lines already say in words */}
      <canvas ref={canvas} className="wv-map-canvas" width={MAP_W} height={MAP_H} aria-hidden="true" />
    </div>
  );
}
