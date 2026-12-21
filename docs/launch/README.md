# Launch kit

Everything needed to show the site to people outside: one clip and a draft for each place. Nothing here has been
posted. The drafts are written in Ezra's voice and need his read-through before they go anywhere.

## The clip

[world-tour.mp4](world-tour.mp4): the whole tour, hero to Workshop. 26.4 seconds, 1920 × 1080, 30 frames a second,
H.264, 13.9 MB, no sound. MP4 at this size is accepted by LinkedIn, Reddit and X.

To record it again after the world changes (needs Chrome and ffmpeg):

```sh
node scripts/launch-clip.mjs
```

The script fails by itself if the clip has a black stretch or the page froze for more than half a second while
recording.

## Before posting anything

1. **Deploy.** The posts link to `/notes/…` and `/work/…`. Those pages exist on the branch `feat/notes-and-work` and
   are not live yet. Until they are, every link below except the home page is a 404.
2. Open each link in the draft you are about to post and check it loads.
3. Run `curl ezrabrilliant.com` once from a terminal. Two of the drafts tell people to do it.
4. Paste `https://ezrabrilliant.com` into LinkedIn's post box and look at the preview card. It should show the voxel
   world picture and the new description. LinkedIn keeps old previews; its Post Inspector refreshes them.
5. Decide whether to say the site was built with an AI coding assistant. The drafts do not mention it. People in
   r/threejs and r/webdev do ask, and an honest line up front lands better than an answer in the comments.

## Where, in what order

| Place | Cost | What it is good for | Notes |
|---|---|---|---|
| LinkedIn | free | recruiters and people who know Ezra | upload the clip itself, do not link to it |
| three.js forum, Showcase | free | people who build with three.js | a moderator approves each post, so it may take a while to appear |
| r/threejs | free | the same crowd, larger | read the sidebar rules first; they could not be confirmed from here |
| r/webdev | free | web developers in general | own projects only on **Showoff Saturday**; any other day the post is removed. The next one is 26 December 2026 |
| Awwwards | paid | design juries | about 60–65 € or $ for one site according to third-party pages; the real price is on the submit page |
| Hacker News, Show HN | free | the curl card only | wait until `curl-card` is on npm, so there is something to install |

Suggested order: LinkedIn and the three.js forum on the same day, r/threejs a day later, r/webdev on the Saturday.
Awwwards is the only one that costs money and it judges visual design against agency work; it is optional.

Post one place at a time and stay around for the first hour to answer comments.

---

## LinkedIn (English)

Attach `world-tour.mp4`.

> I rebuilt my portfolio as a small world you can walk through.
>
> It is ten floating islands made of blocks. Each project has its own: a live price board for GTID, a village house
> for my Roblox game, a market stall for Orbit Store. You move with the scroll wheel, a swipe or the arrow keys, and
> every island has a normal written page behind it if you would rather read.
>
> Three parts were the most fun to build:
>
> • The last island is a workshop. Type "a lighthouse" and a small AI model builds it from blocks in about eight
> seconds, for less than a cent.
> • Open a terminal and run `curl ezrabrilliant.com`. You get an island drawn in text instead of a web page.
> • On a computer, Window view pins the whole world to your monitor and turns the browser window into a frame you
> drag across it.
>
> I wrote up how each of those works, with the test numbers and the things that still fail:
> https://ezrabrilliant.com/notes/
>
> The world: https://ezrabrilliant.com
>
> Built with React, three.js and React Three Fiber. The code is public: https://github.com/ezrabrilliant/portfolio
>
> #threejs #webdevelopment #portfolio #reactjs

## LinkedIn (Bahasa Indonesia)

> Portofolio saya sekarang berbentuk dunia kecil yang bisa dijelajahi.
>
> Isinya sepuluh pulau melayang dari balok. Tiap proyek punya pulaunya sendiri: papan harga live untuk GTID, rumah
> kampung untuk game Roblox saya, lapak pasar untuk Orbit Store. Pindah pulau cukup dengan scroll, swipe, atau tombol
> panah, dan setiap pulau punya halaman tulisan biasa kalau lebih suka membaca.
>
> Tiga bagian yang paling seru dibuat:
>
> • Pulau terakhir adalah bengkel. Ketik "mercusuar", lalu model AI kecil menyusunnya dari balok dalam sekitar delapan
> detik, dengan biaya kurang dari satu sen dolar.
> • Buka terminal dan jalankan `curl ezrabrilliant.com`. Yang muncul adalah pulau yang digambar dengan teks, bukan
> halaman web.
> • Di komputer, Window view menempelkan seluruh dunia ke monitor, dan jendela browser menjadi bingkai yang bisa
> digeser di atasnya.
>
> Cara kerja ketiganya saya tulis, lengkap dengan angka pengujian dan hal-hal yang masih gagal:
> https://ezrabrilliant.com/notes/
>
> Dunianya: https://ezrabrilliant.com
>
> Dibuat dengan React, three.js, dan React Three Fiber. Kodenya terbuka: https://github.com/ezrabrilliant/portfolio

## three.js forum, Showcase

Title: **A voxel archipelago portfolio (R3F), with a second window the character can walk into**

> Hi all. This is my portfolio, built with three.js and React Three Fiber: ten voxel islands on a cloud sea, one tour
> camera that glides between them, and one island per project.
>
> https://ezrabrilliant.com
>
> A few things in it that people here might find interesting:
>
> **Window view** (https://ezrabrilliant.com/?window, desktop only). One camera is set up as if the canvas covered the
> whole monitor, and each browser window draws only its own rectangle with `camera.setViewOffset`, using
> `window.screenX/screenY`. Drag the window and you uncover a different part of the world. Open a second window and
> the character walks out of one and into the other. Write-up: https://ezrabrilliant.com/notes/window-view/
>
> **The Workshop island.** You type a few words and a small Gemini model answers with a recipe of boxes, balls, rods
> and cones, which the page turns into a 16 × 16 × 16 voxel model. The write-up has the results of all four test
> rounds, including the failures: https://ezrabrilliant.com/notes/workshop-ai/
>
> **`curl ezrabrilliant.com`** prints an animated island in the terminal using half-block characters. Not three.js,
> but it is the same world: https://ezrabrilliant.com/notes/curl-card/
>
> Source: https://github.com/ezrabrilliant/portfolio
>
> Feedback is welcome, especially on performance. It is tuned on a laptop with integrated graphics, where the tour
> runs at about 40 frames a second at 1080p.

Attach the clip or two screenshots.

## r/threejs

Upload the clip as the post. Title:

**My portfolio is a voxel archipelago. Open a second browser window and the character walks into it**

First comment:

> Built with React Three Fiber. Ten islands, one per project, and a tour camera you step along with the wheel, a swipe
> or the arrow keys.
>
> Live: https://ezrabrilliant.com
> Source: https://github.com/ezrabrilliant/portfolio
>
> The two-window part is `camera.setViewOffset` plus `window.screenX/screenY`: one camera for the whole monitor, and
> each window draws its own piece. I wrote up how it works and where it breaks:
> https://ezrabrilliant.com/notes/window-view/
>
> The last island lets you type a thing and a small model builds it from blocks. Notes on that, with the test numbers:
> https://ezrabrilliant.com/notes/workshop-ai/
>
> Happy to answer anything about how it was made.

## r/webdev, Showoff Saturday

Saturdays only. Flair: Showoff Saturday. Title:

**[Showoff Saturday] My portfolio is a 3D world in the browser, and `curl` gets an island drawn in text**

> I wanted a portfolio people would remember, so each project became an island you travel to.
>
> https://ezrabrilliant.com
>
> What I learned that might be useful to others:
>
> - **A 3D site still needs plain pages.** Search engines and people in a hurry get nothing from a canvas, so every
>   island also has a normal HTML page, built at build time from the same data. Example:
>   https://ezrabrilliant.com/work/gtid/
> - **A server can answer a terminal differently.** `curl ezrabrilliant.com` checks the user agent and streams an
>   animated picture made of half-block characters. A short terminal window found a bug on the first day:
>   https://ezrabrilliant.com/notes/curl-card/
> - **A cheap model is enough if you ask it for less.** The Workshop island asks the model for a short recipe of
>   shapes, not for 4,096 blocks. Four rounds of tests, about eight seconds and under a cent per build:
>   https://ezrabrilliant.com/notes/workshop-ai/
>
> Stack: React 19, TypeScript, React Three Fiber, Vite, a Cloudflare Worker. Source:
> https://github.com/ezrabrilliant/portfolio
>
> Feedback welcome, especially from phones.

## Awwwards

Paid, and reviewed before it reaches the jury. Fields the form asks for, filled in:

- **Title:** Ezra Brilliant: Portfolio
- **URL:** https://ezrabrilliant.com
- **Short description:** A portfolio you walk through: ten voxel islands on a cloud sea, one per project, with a live
  price board, a workshop that builds what you type, and a view that stretches the world across two browser windows.
- **Category:** Portfolio
- **Tags:** 3D, WebGL, Three.js, React, Storytelling, Interaction Design, Illustration
- **Technologies:** three.js, React, React Three Fiber, TypeScript, Vite, Cloudflare Workers
- **Credits:** Ezra Brilliant (design and development)
- **Pictures:** the seven in `public/media/work/`, plus `public/og-image.png`

## Hacker News (only after `curl-card` is on npm)

Title: **Show HN: curl-card – answer `curl` with an animated picture instead of HTML**

Link to the package's page on GitHub (the address works once the branch is merged into `main`):
https://github.com/ezrabrilliant/portfolio/tree/main/packages/curl-card

First comment:

> I made this for my own site: `curl ezrabrilliant.com` draws a small island in the terminal. It is small and has
> no dependencies. You describe a picture as a grid of colour letters, it turns each pair of rows into
> half-block characters, sends only what changed between frames, and streams the frames with short waits so the
> picture builds while you watch. There are examples for a Cloudflare Worker and for plain Node.
>
> How it works, and the bug a short terminal window found: https://ezrabrilliant.com/notes/curl-card/

## What was checked, and what was not

- Clip: 26.4 s, no black stretch (ffmpeg `blackdetect`), no frame gap over half a second, all ten stops visible in a
  one-frame-a-second contact sheet. Checked 21 December 2026.
- LinkedIn's help pages give 5 GB and 15 minutes as the limits for a video in a post, and accept MP4.
- The three.js forum says Showcase posts wait for a moderator.
- r/webdev's rule about Showoff Saturday was read from mirror sites, not from reddit.com.
- r/threejs's rules and Awwwards' current price could **not** be confirmed. Read both before posting or paying.
