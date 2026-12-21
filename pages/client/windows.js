// The Window view article's demo: a "screen" with the world fixed to it, and two small windows that each show only the
// part of the world they sit on. It is the real feature's idea with a still picture: a window's content is the world
// shifted by minus the window's own position.

function start(monitor) {
  const wins = [...monitor.querySelectorAll(".win")];
  // each window's place, as fractions of the screen: left, top, width, height
  const at = new Map(wins.map((w) => [w, w.dataset.at.split(",").map(Number)]));

  function place(win) {
    const [x, y, w, h] = at.get(win);
    const W = monitor.clientWidth, H = monitor.clientHeight;
    win.style.left = x * W + "px";
    win.style.top = y * H + "px";
    win.style.width = w * W + "px";
    win.style.height = h * H + "px";
    // the world is as large as the screen and stays where it is: the window only uncovers it
    win.style.backgroundSize = `${W}px ${H}px`;
    win.style.backgroundPosition = `${-x * W}px ${-y * H}px`;
  }
  function move(win, dx, dy) {
    const p = at.get(win);
    p[0] = Math.max(0, Math.min(1 - p[2], p[0] + dx));
    p[1] = Math.max(0, Math.min(1 - p[3], p[1] + dy));
    place(win);
  }

  for (const win of wins) {
    place(win);
    win.addEventListener("pointerdown", (e) => {
      win.setPointerCapture(e.pointerId);
      wins.forEach((w) => (w.style.zIndex = w === win ? 2 : 1));
      let lastX = e.clientX, lastY = e.clientY;
      const drag = (ev) => {
        move(win, (ev.clientX - lastX) / monitor.clientWidth, (ev.clientY - lastY) / monitor.clientHeight);
        lastX = ev.clientX;
        lastY = ev.clientY;
      };
      const drop = () => {
        win.removeEventListener("pointermove", drag);
        win.removeEventListener("pointerup", drop);
        win.removeEventListener("pointercancel", drop);
      };
      win.addEventListener("pointermove", drag);
      win.addEventListener("pointerup", drop);
      win.addEventListener("pointercancel", drop);
    });
    win.addEventListener("keydown", (e) => {
      const step = { ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key];
      if (!step) return;
      e.preventDefault();
      move(win, step[0], step[1]);
    });
  }
  new ResizeObserver(() => wins.forEach(place)).observe(monitor);
}

document.querySelectorAll('[data-demo="windows"]').forEach(start);
