// Embed entry: the whole game mounted inside a host page's section, without the menu, pickers, records or settings.
// Attract mode (the wanderer fights on its own under the wordmark) until play(); Esc or exit() goes back to it.
// The host supplies a canvas and the HUD elements as [data-gb="gl|combo|hp|hpNum|vigor|freed"] inside one root.
import "./render/color";
import { $, setRoot } from "./ui/dom";
import { FONT } from "./render/glyphs";
import { createPipeline } from "./render/pipeline";
import { initPoints } from "./render/points";
import { buildWorld } from "./world/world";
import { createHero } from "./hero/body";
import { initFxPool, initDust } from "./fx/particles";
import { createSpirit, createSpiritBar } from "./combat/combat";
import { createTitle, burstTitle, title } from "./ui/title";
import { createNameTag } from "./ui/nametag";
import { initInput, keys, inp, clockNow, dashNow } from "./input/input";
import { screenHooks } from "./ui/screens";
import { resetCombo } from "./combat/combo";
import { createGame } from "./game";
import { U } from "./render/uniforms";
import { screen, hero, spirit, combo, T, motion, HERO_MAX, type Mode } from "./state";

export interface EmbedOptions {
  name?: string; onMode?: (mode: Mode) => void;
  /** Attract mode only: how far to slide the picture right and up, as fractions of the stage, to clear the host's own text. */
  offset?: () => [number, number];
}

export async function mount(root: HTMLElement, opts: EmbedOptions = {}) {
  setRoot(root);
  try {
    await Promise.race([document.fonts.load(`700 20px ${FONT}`), new Promise((r) => setTimeout(r, 2500))]);
    await Promise.race([document.fonts.load(`800 20px ${FONT}`), new Promise((r) => setTimeout(r, 800))]);
  } catch { /* fall back to the system monospace */ }
  const canvas = $<HTMLCanvasElement>("gl");
  const pipe = createPipeline(canvas);
  if (opts.name) screen.playerName = opts.name;

  // the same order as main.ts: every rand() consumer builds in the prototype's order
  initPoints();
  const world = buildWorld(pipe.envScene);
  createHero(pipe);
  createSpirit(pipe);
  initFxPool(pipe.spriteScene, pipe.camera);
  createSpiritBar(pipe);
  createTitle(pipe);
  createNameTag(pipe);
  initDust(pipe.spriteScene);

  const cell = (): number => (canvas.clientWidth < 640 ? 10 : 12);
  let cellNow = cell();
  pipe.setCellSize(cellNow);
  new ResizeObserver(() => { const c = cell(); if (c !== cellNow) { cellNow = c; pipe.setCellSize(c); } else pipe.resize(); if (!raf) pipe.render(); }).observe(canvas);
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  initInput(canvas, pipe);
  const game = createGame({ pipe, tickWorld: world.tickWorld });
  pipe.gridMat.uniforms.uMotion.value = motion.reduced ? 0 : 1;

  let live = false, raf = 0, last = 0;
  function step(realDt: number): void {
    let dt = realDt;
    if (T.hitstop > 0) { T.hitstop -= realDt; dt = 0; }
    else if (T.slowmo > 0) { T.slowmo -= realDt; dt = realDt * 0.3; }
    game.update(dt, realDt);
  }
  function frame(now: number): void {
    const realDt = Math.min(0.05, (now - last) / 1000); last = now;
    step(realDt); slide(); pipe.render();
    raf = live ? requestAnimationFrame(frame) : 0;
  }
  function slide(): void {
    if (!opts.offset) return;
    const [fx, fy] = opts.offset(), k = 1 - screen.camBlend, { gw, gh } = pipe.sizing;
    if (k < 0.002 || (!fx && !fy)) pipe.camera.clearViewOffset();
    else pipe.camera.setViewOffset(gw, gh, -fx * k * gw, fy * k * gh, gw, gh);
  }
  function run(): void { if (!raf && live) raf = requestAnimationFrame((t) => { last = t; frame(t); }); }

  function play(): void {
    if (screen.mode === "playing") return;
    screen.mode = "playing";
    burstTitle();
    T.freed = 0; $("freed").textContent = "00";
    hero.health.hp = hero.health.ghost = HERO_MAX; hero.down = 0;
    resetCombo(combo);
    const b = spirit.brain;
    if (b.mode !== "orbit") { b.mode = "rest"; b.modeT = 0.5; }     // a moment to get your bearings
    b.atkCd = Math.max(b.atkCd, 3.5); b.lane = 0; U.uLaneAmt.value = 0;
    keys.clear(); inp.lastInput = clockNow();
    canvas.focus({ preventScroll: true });
    opts.onMode?.("playing");
  }
  function exit(): void {
    if (screen.mode === "menu") return;
    screen.mode = "menu"; keys.clear(); inp.touchMove = null;
    title.shown = true; title.asm = 0;
    opts.onMode?.("menu");
  }
  Object.assign(screenHooks, { enterPlay: () => {}, pauseGame: exit, resumeGame: () => {}, wantsKeys: () => live && screen.mode === "playing" });

  return {
    play, exit,
    dash(): void { inp.lastInput = clockNow(); dashNow(); },
    mode: (): Mode => screen.mode,
    /** Run the loop (true) or stop it (false). Stopping in the middle of a run goes back to attract mode. */
    setLive(v: boolean): void { live = v; if (!v) exit(); run(); },
    /** One picture without running: a second and a half of the attract fight, then a single frame. */
    still(): void { for (let i = 0; i < 45; i++) step(1 / 30); slide(); pipe.render(); },
    freed: (): number => T.freed,
  };
}
