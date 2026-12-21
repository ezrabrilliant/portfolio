// Replays the terminal card in the page. The frames are the ones the site sends to curl (worker/terminal.js), and the
// player is curl-card's own (packages/curl-card/player.js, served under /pages/curl-card/): a very small terminal that
// draws on a canvas.

import { mount } from "/pages/curl-card/player.js";

function start(el) {
  const frames = JSON.parse(el.querySelector(".term-frames").textContent);
  const canvas = el.querySelector(".term-screen");
  const card = mount(canvas, frames, { font: '"IBM Plex Mono", ui-monospace, Consolas, monospace' });

  el.querySelector("[data-replay]").addEventListener("click", card.play);
  let resizing = 0;
  addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(card.resize, 120); });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return card.showAll();
  // start when the card scrolls into view, once the page's monospace face is ready for the text lines
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    document.fonts.load('500 16px "IBM Plex Mono"').finally(card.play);
  }, { threshold: 0.35 });
  seen.observe(canvas);
}

document.querySelectorAll('[data-demo="terminal"]').forEach(start);
