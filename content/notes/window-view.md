---
title: A world bigger than the browser window
summary: Window view fixes the whole archipelago to your monitor and makes the browser window a frame you drag across it. Open a second window, and Ezra walks out of one and into the other.
date: 2026-12-21
---

A web page normally behaves as if its window were the whole world. Window view does the opposite. The ten islands
are laid out across your monitor and stay there; the browser window only uncovers the part it is sitting on. Drag the
window to the right and you see the islands to the right. Make it bigger and you see more.

[Try it](/world/?window) on a computer, with the browser window made small. It is not offered on phones. Or try the idea
here first:

::windows /media/notes/window-world.jpg

## One camera for the whole screen

A page can ask the browser where its window is: `window.screenX` and `window.screenY` give the corner of the window
on the screen, and `screen.width` and `screen.height` give the size of the monitor. Almost no page uses these.

Window view sets up one camera as if the 3D canvas covered the entire monitor. Then each window draws only its own
rectangle of that picture. three.js has had a call for exactly this for years, made for one picture spread over several monitors:

```js
// the whole monitor is the full picture; this window is one piece of it
camera.setViewOffset(monitor.w, monitor.h, rect.x, rect.y, rect.w, rect.h);
```

The fiddly part is `rect`. The browser reports the outside of the window, with its title bar and tabs, but the picture
has to line up with the inside. The size of the border and the bar is worked out from the difference between the
window's outer and inner size.

## Ezra needs no messages

With two windows open, Ezra has to be in the same place in both, to the pixel, or he would tear when he crosses the
gap between them.

The obvious design is for one window to run the simulation and tell the others where he is. That needs a leader, a way
to pick a new leader when the first window closes, and sixty messages a second, and the windows still drift whenever a
message is late.

Instead, Ezra's whole journey is a function of the time of day. Each window reads its own clock, divides by the
length of the journey (93.7 seconds for the walk from the first island to the Workshop and back) and computes where
he is, which way he faces and what he is doing. Two windows on one computer share one clock, so they agree without
ever talking. The journey reuses the maths of the playable mode, so he rides the minecart and bounces on the bounce
pads exactly as a visitor would.

The sky had the same problem. Daylight and clouds normally run from the moment a page loads, so a window opened a
minute later would have a different sky, and the seam would show. In Window view they follow the same clock as Ezra.

## What the windows do say to each other

The windows do talk, but only for the small card in the corner. Each window announces its rectangle when it changes
and at least once a second, over `BroadcastChannel`. A window that has been silent for 2.6 seconds is counted as
closed. From this the card can say "2 windows, one world", draw every window on a small map of your screen, and put a
tag at the window's edge that points to Ezra: "Ezra is in your other window".

None of it leaves the browser. Nothing about your windows is sent to a server.

## Testing a feature that needs a hand on a mouse

An automated browser cannot drag a real window across a real monitor. So the mode has a testing address that says
"pretend this window is at this rectangle of a monitor this big, at this second of the journey". With it, the checks
are pictures:

- **Seams.** Three windows, each a third of the screen, were photographed, pasted side by side and compared with one
  window the size of the screen. The average difference was 0.07 on a scale from 0 (identical) to 255. At the two
  seams themselves: 0.22 and 0.04.
- **Ezra crossing.** At second 27.14 of the journey his head is exactly on the middle line of the screen. Two
  half-screen windows pasted together, compared with one full window, around him: 0.16. In the enlarged picture he
  is cut by the seam and both halves join.
- **Finding each other.** Two windows showed "2 windows, one world" between 0.2 and 1.2 seconds after both were
  running.
- **Everyone else.** The ordinary tour was photographed at all ten islands, on desktop and phone, and compared with
  the version before. The only real change was the new button; the rest was clouds and villagers that had moved.

What those checks cannot cover was written down as untested and left for people: dragging a real window, two real
windows side by side, a page zoom other than 100%, two monitors, Firefox and Safari.

## What it costs a visitor who never clicks it

Most visitors will never open Window view, so it must cost them next to nothing. The first download of the site grew
by 928 bytes. The rest, about 33 kB, is fetched when the button is pressed.

## Small decisions

- **The whole archipelago fits one monitor.** On a 1920 × 1080 screen one block is about 8.5 pixels.
- **Ezra really leaves the window.** The gap between two windows is simply a part of the world nobody is looking at,
  and he walks through it.
- **Desktop only**: a mouse, no touch screen, and a screen of at least 1024 × 700.
- **Reduced motion**: with that setting on, Ezra stands still on the first island.
- **A browser that will not say where its window is**, as on some Linux desktops, gets the whole archipelago fitted
  inside the window, and no invitation to drag.
- **Leaving is one click**, or Esc. The tour continues on the island where it was left.
