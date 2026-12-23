# Flat portfolio: what Ezra approved, and what is left

Ezra approved all three jobs below on 21 Dec 2026 ("yes to all, but make like a list so other session will remember
all"). Do them in this order. Tick a line when it is done and verified, and add the commit.

The flat page is `prototypes/flat/index.html`. Since 21 Dec 2026 it is the live home page: `pages/home.ts` adds it
to the build as `/`. Work on branch `proto/flat-portfolio`, merge to `main`, then `npm run deploy` and run
`node .shots/live-home.mjs` (a local check script, not in git) or check the same things by hand. The page is also a
private artifact (slug `376484c7-85d2-45c9-97c7-de8535fc007d`); after each change to it, update the artifact too.

## 1. Fix the Ezra Bot description on the live site

The live site calls Ezra Bot "an AI assistant for a Discord community of more than 1,000 members". Ezra rejected that:
the bot has no community of its own. It is a Growtopia bot running in 200+ Discord servers (216 on Discord's app
listing on 21 Dec 2026). Write "200+ servers", no date.

Done on 21 Dec 2026, commit `4401cf2` on main, deployed and checked on ezrabrilliant.com.

- [x] `content/work/ezra-bot.md`: rewritten around what the bot does for players.
- [x] `src/config/portfolio.ts`: the line ("A Growtopia bot running in 200+ Discord servers."), stats and tags.
- [x] The Ezra Bot island: its sign says "200+ servers" and its chat lines name the bot's channels.
- [x] The test that pinned "1,000+ members", and the island's picture on the work page.
- [x] Deployed and verified.

Open question for Ezra: is AI chat still a feature worth showing? The bot's code has an AI engine, but Ezra has only
asked for the Growtopia features.

## 2. The flat page becomes the home page

Done on 21 Dec 2026, merge `c697ef6` on main, deployed and checked on ezrabrilliant.com.

- [x] The flat page is served at `/`, with the site's title, icons and share tags (`pages/home.ts`).
- [x] The 3D world is at `/world/` (`world/index.html`); the flat page's three "World" links point there.
- [x] Old links keep working: `/?stop=4`, `/?window`, `/?play` redirect to `/world/...` (worker); `/work/`,
      `/notes/`, the curl card at `/` and the contact form in the world are unchanged.
- [x] Deployed and verified at 1440x900 and 390x844: no errors, no sideways scroll.

Left over from this job:

- [ ] The world has no link back to the home page (its "Ezra Brilliant" button stays inside the world).
- [ ] The share picture (`og-image.png`) still shows the voxel world; the home page could have its own.
- [ ] The home page loads three.js and seven fonts from other sites (cdnjs, Google Fonts); they could be stored here.

## 3. Chapters for the four remaining projects

Same kind of interactive chapter as GTID, Glyph Blade, Orbit Store and Ezra Bot, one screen each, in place of the
"Four more projects" cards.

- [x] POS Monosuko. Done on 21 Dec 2026, commit `70b5bc5`: the cashier's "Input Order" screen (menu, cart, tables,
      payment, receipt), built from `ezrabrilliant/Skripsi-POS-Restaurant`.
- [x] PeduliPasal. Done on 21 Dec 2026, commit `90dc095`: the Android app's chat screen in a phone, built from
      `Bangkit-Project-PeduliPasal`.
- [ ] Bee Furniture CRM. **Blocked, needs Ezra.** The only public source found is `ezrabrilliant/crm`, and it does not
      match what the site says about Bee Furniture CRM: it uses MongoDB (the site says PostgreSQL), has no sales page
      and no charts, shows prices in US dollars, and its buttons are stubs. Ezra must say which is true, or point to
      the right code or screenshots. Do not draw this chapter before that.
      **Update 22 Dec 2026:** his `docs/linkedin-projects.md` names the repo: `MeTeen/Projek-Manpro`. No longer
      blocked on the source; not started.
- [ ] Petak Umpet. **Blocked, needs Ezra.** No source of the game is on this machine, and roblox.com does not answer
      from this network, so nothing of the real game (icon, screens, rules, texts) could be read. Needs the place file,
      screenshots or a recording from Ezra.

Until those two have chapters, they stay as two cards under "More projects".

The two finished chapters were merged to main as `f78092c` on 21 Dec 2026, deployed and checked on ezrabrilliant.com at
1440x900 and 390x844 (no errors, no sideways scroll); the artifact has them too.

Things in the two new chapters that are samples or my wording, for Ezra to confirm or replace:

- POS Monosuko: the stock counts, the cashier's name (Jason, from the seed users), the order waiting on table 3 and
  the transaction numbers are samples. Payment methods show only "Tunai" and "QRIS" (the names are not in the repo,
  only in its test notes). PB1 10% is charged at payment, as the cart says, though the seed has the tax switched off.
  Dishes with variants and the "Paket" menus are left out, because the variant catalog is not in the repo. Bayar
  Sebagian, discounts, notes on an item and merging tables are left out. The receipt leaves out the restaurant's
  street address and phone number.
- POS Monosuko text: "41% faster transactions" and "Usability score 75.8" come from `content/work/pos-monosuko.md`.
- PeduliPasal: in the app Gemini writes each answer. The chapter has fixed answers in the app's answer format. The
  theft answer (Pasal 362 and 363) is the example in the app's own prompt; the other six (378, 338, 372, 263, 385, and
  830/832 KUHPerdata) and the "please say more" reply are written here from the text of the law. The numbers are those
  of the criminal code the app was built on, not the new code in force since January 2026.
- PeduliPasal text: the chat title "Kasus pencurian" is a sample. "My part: the Android app" is read from the work
  page ("I was on the mobile development path"); correct it if Ezra's part was narrower.

## 4. 3D objects (asked 21 Dec 2026) — live

Ezra asked: "background object 3dnya di ganti tiap project jadi beda beda, lalu 3d di landing page awalnya beda dengan
yang full 3d". Read as: each chapter gets its own background objects, and the hero must not look like the 3D world.

- [x] Chapter backgrounds (`f0f2101`): three.js models that turn as they rise, three per chapter. Ezra called the first
  try (blocky voxel sprites) ugly, so do not go back to voxels here.
- [x] Hero (`07760ab`): the island is gone. Ezra's pixel figure waves from a round stand; eight things circle him, one
  per project. Pointing at one names the project, pressing it scrolls there.
- [x] Two faults Ezra found while looking (`584de07`): jumps stopped 88px short of every section, and two chapter
  looks could be on at once (Ezra Bot's white text on POS Monosuko's light ground). One function now picks the look.
- [x] The card ornaments were cut off at the bottom (`4df9fa1`): the flat drawing measured half a block too high.
- [x] Ezra said "deploy": merged to `main` as `e722909`, deployed (Cloudflare version `9476fdca`), checked on
  ezrabrilliant.com: hero, 8 of 8 hero clicks, jumps land at +0px, one look at a time, ornaments whole, chapters pass.
- The hero reading (it must not look like the 3D world) was mine; he saw it and said deploy.

## 5. More projects, and the timeline page (asked 22 Dec 2026) — live

Ezra asked for more of his projects under "Two more projects" and pointed at `docs/linkedin-projects.md` (his own
summary, on `main` since `8dbe159`). Take project facts from that file from now on.

The first try (`4337a0b`) put ten projects in the section. Ezra then said: show two, add a "view more" button to one
page with a timeline of everything he has worked on; the SOP videos can be shown too, the animation only, without the
flowchart or the procedure; and Petak Umpet uses the picture from its Roblox page.

- [x] Built (`177a90b`). The home page's "More projects" shows Petak Umpet and Bee Furniture CRM, then a "View all 18
  projects" button. The top bar has a Timeline link.
- [x] 22 Dec 2026, Ezra: "kenapa gak di show di project saja, kenapa malah yang crm 2025, tahunnya saja tidak relevan".
  The second card is now SOP training videos (the guide's animation, playing, with a pause button), not Bee Furniture
  CRM, which is on the timeline only. In the hero's ring a clapperboard replaced the armchair. Before that he had called
  the CRM card "jelek, nggak nyatu"; a 3D cover for it was started and dropped.
- [x] 22 Dec 2026, Ezra then asked for SOP training videos to have its own page: the character design shown raw, as
  if built from zero, then moving, with as little text as possible, placed right after GTID. It is now the chapter
  `#sop` (class `sp`) between GTID and Glyph Blade, and the film card under "More projects" is gone (Petak Umpet alone
  there, one card across). See section 6.
- [x] The timeline is `prototypes/flat/timeline/index.html`, served at `/timeline/`: 18 projects, newest first, grouped
  by the year they started, with three milestones from the About section. A gold block marks a project still running.
  Filters: still running (7), at work (3), open source (3). A test in `pages/home.test.ts` checks those counts against
  the page, and "18" on the home page's button.
- [x] The build knows side pages: a folder beside the home page with its own `index.html` is served at its address
  (`pages/home.ts`: `sidePageHtml`, `sidePages`), listed in the sitemap, answered by the dev server.
- [x] The artifact has it (version `1797927338-e1ae`, with the SOP chapter).
- [x] Live since 22 Dec 2026 (Ezra: "go deploy, bagus banget!"), with section 6.

Where the pictures come from:

- Petak Umpet: its cover on Roblox (768x432, corners cropped). roblox.com does not answer from this network; the
  picture and the numbers came through the mirror roproxy.com (`thumbnails` and `games` APIs, universe 9888545696).
- SOP training videos: `media/sop-guide.mp4`, 10 seconds, the guide waving, giving a thumbs up and cheering. Rendered
  from the video project's own portfolio entry point (`Documents/Code/react/Video Procedure/src/portfolio`, clips
  `Gerak-lambai`, `Gerak-jempol`, `Gerak-rayakan`, transparent frames) and laid on the page's sky blue with ffmpeg.
  That entry point draws the guide alone: no flowchart, no procedure text, no logo on the shirt. Nothing was written
  into that project.
- GTID, Glyph Blade, Orbit Store, Ezra Bot, POS Monosuko, PeduliPasal: a picture of their chapter on the home page
  (`media/timeline/`). Retake them when a chapter changes.
- Bee Furniture CRM (Ezra, 22 Dec 2026: "CRM generate the thumbnail, improve it"): its admin dashboard, redrawn from its
  own source (`MeTeen/Projek-Manpro`: `DashboardHome.tsx`, `Sidebar.tsx`, `Header.tsx`, `TaskSection.tsx`, the line
  chart) on a honey ground. The page is `docs/previews/bee-crm-thumb.html`; a screenshot of it at 1280x720 is the picture.
  The app was not run (it needs its database). The figures are samples (Rp 27.350.000, 24 customers, 41 transactions,
  2 promotions, the chart); the three tasks are the ones in the project's seed data. Icons are Google's Material icons,
  the set the app uses. It replaced the voxel island picture on both pages.
- CineHub: a screenshot of its live home page (project-pdds.vercel.app). PawCare: `__assets__/HomePage.png` from its
  repo. Pay2Win: its own logo from its repo, because its live site answers 404.
- oxmotion, cc-discord-presence, rea, the monthly compliance report and QuizForge have no public picture. The ones made
  at work must not get screenshots of company data.

Notes for later:

- CineHub's live site loads, but its catalog is empty ("No movies found"), so its entry links to the code.
- QuizForge: Ezra improved its interface and fixed its bugs; he did not build it from nothing. The entry says so.
- oxmotion's own readme says "design phase", so its entry says "In design".
- Glyph Blade and oxmotion have no date in Ezra's file, only "new since November"; the timeline says "2026".
- Petak Umpet's visits: 3,621,426 on 22 Dec 2026 (Roblox's games API), so both pages say 3.6M+. Ezra's file says 3.5M+,
  and the 3D world still says 3.1M+ (`src/config/portfolio.ts` lines 137 and 516, and the test
  `src/config/worldProjects.test.ts`). "82% likes" is from Ezra's file; the votes API was blocked.
- Bee Furniture CRM: Ezra's file names the real repo, `MeTeen/Projek-Manpro` (React, Express, PostgreSQL, Supabase).
  That answers the blocker in job 3: `ezrabrilliant/crm` was the wrong source. The chapter can be drawn from this repo.
- Once, right after the build files changed, every test failed to start ("Cannot read properties of undefined (reading
  'config')"). It passed on the next runs with the same files. If it shows again, run the tests a second time.

## Petak Umpet is not Ezra's own game (22 Dec 2026)

Ezra: "petak umpet isn't my own game, i just help develop and config the logic flow and the code of the game". The
design, maps and art are the project lead's. So: no chapter for it (Ezra agreed), and the job-3 item "Petak Umpet
chapter" is dropped. The hero now says "the code behind a Roblox game with 3.6M+ visits" and the More projects lede
"A Roblox game I wrote the code for"; live since 22 Dec 2026 (Cloudflare version `78a28ee0`). Ezra chose to leave the
card's own sentence as it is. Not looked at: how the 3D world and the `/work/petak-umpet/` page word it.

## 6. The SOP training videos chapter (asked 22 Dec 2026) — live

- [x] Chapter `#sop` after GTID: an animator's desk. One sheet of animation paper shows the guide with a line across
  her: left of it her rig (blue pencil outlines, red bones, shoulder angles), right of it the finished drawing, both
  moving in step. The line can be dragged (a range input, so arrow keys work). On first view the rig is drawn in from
  nothing, then the line crosses to show the colour. Six buttons jump to a move (wave, point, thumbs up, think,
  surprise, cheer). Three small loops: parts (she comes apart and goes back), faces (nine expressions), talk.
- How it is made: the frames come from the video project's own rig (`src/character/artifact/maskot.generated.ts`,
  read only), bundled into a scratch page and photographed frame by frame, then encoded with ffmpeg into
  `prototypes/flat/media/sop/` (`rig.mp4` 1280x640, rig on the left half and finished on the right; `parts`, `faces`,
  `talk` 400x400). The rig's source is NOT on the portfolio, only the rendered clips, and the shirt has no logo. My
  call, not Ezra's: the rig is work done for the company and the portfolio repo is public. A live rig in the page
  would be sharper and freer; ask Ezra before doing that.
- The scratch renderer (`film.html`, `entry.js`) lives in the session scratchpad and is not in the repo;
  `.shots/sop-film.mjs` photographs it. Facts on the page: 19 gestures (counted in the rig), 12 videos and 90 planned
  (Ezra's file).
- [x] Live since 22 Dec 2026 (Ezra: "go deploy, bagus banget!"). Merged to `main`, Cloudflare version `2a763cae`. Checked on
  ezrabrilliant.com in Chrome at 1440 and 390 wide: the chapter comes right after GTID, the film plays, Cheer jumps to
  24.5 s, the round goes back to Wave, the three loops play, `/timeline/` has 18 projects and its link lands on `/#sop`.
- The live host (Workers static assets) sends the whole file for a byte-range request, so a video there cannot be
  sought. The page therefore fetches `rig.mp4` whole and plays it from memory (a blob URL). Do the same for any other
  film that must jump. `.shots/serve.mjs <folder> <port> norange` behaves like the live host.
- The one console error on the live page, "503 https://ezrabrilliant.com/", is Cloudflare refusing a speculative
  prefetch of `/` (a request with `Sec-Purpose: prefetch` gets 503). It was there before and visitors do not see it.
- [ ] Not checked: Firefox, Safari, a real phone.

## 7. Training Procedure Videos: first chapter, new name, the render race (asked 23 Dec 2026) — live

Design: `docs/superpowers/specs/2026-12-23-training-procedure-videos-design.md`. Plan:
`docs/superpowers/plans/2026-12-23-training-procedure-videos.md`. On branch `proto/flat-portfolio`, pushed.

- [x] Name: "Training Procedure Videos" (Ezra's words, 23 Dec 2026), on the chapter, the hero ring and the timeline.
  `docs/linkedin-projects.md` still says "SOP training videos"; it is his own file and was not changed.
- [x] Order: the chapter is first, before GTID. Its address is `/#videos`; an old `/#sop` link is sent on to it. The
  nav's "Work" link and the hero's clapperboard (now first on the ring) go there. Inside the page the zone key is
  `videos` (`body.in-videos`, `#zone-videos`); the `sp-*` classes and `media/sop/` kept their names.
- [x] The race, under the three small loops: "Rendering a 31-minute video", before 61 min, now 16.5 min, 3.7x faster.
  It runs when it comes into view and on replay; the page is written with it finished, so it reads with scripts off,
  with reduced motion and with the page's motion paused.
- [x] The note: `content/notes/faster-renders.md`, served at `/notes/faster-renders/`. The home page's notes section
  is now "Build notes on four hard parts", the render note first. Its picture is `media/render-race.jpg`
  (`node .shots/race-pic.mjs` retakes it from the built page).
- [x] Frontend pass with the `design-taste-frontend` skill, used as a checker on this chapter only (the page was not
  rebuilt on that skill's kit). Fixed: the drifting 3D objects no longer pass behind this chapter's text (on a phone
  nothing drifts in this chapter); the sheet now ends on the page's right line; the three facts are dark again; the
  note link is 44px tall on a phone.
- [x] Live since 23 Dec 2026 (Ezra saw the screenshots and said "go deploy"). Merged to `main` as `8b05edc`, Cloudflare
  version `274402af`. Checked on ezrabrilliant.com at 1440 and 390 (`node .shots/live-videos.mjs`): the chapter is
  first, the race runs and ends at 61 and 16.5, the film plays, `/#sop` lands on the chapter, the note page, the
  notes index and the sitemap have the note, the timeline names the project, four build notes on the home page.
- [x] The artifact has it (version `1797995302-12b1`): `index.html`, `timeline/index.html`, `media/render-race.jpg`.
  Its search description was out of date (it still spoke of a voxel island and four chapters) and now says what the
  page is; the site's build leaves that tag out, so the live page did not change.
- The `design-taste-frontend` gate was run on the whole home page and stayed open: 110 FAILs after its three rounds,
  8 of them in this chapter (listed below), the rest in the other chapters and the page's own design (pinned notes,
  scroll reveals, GTID's `[ LOGO ]` corner label, shader names in `glyph-blade.js`). The list is in
  `.taste-skill/gate.json` (not in git). Bringing the whole page through that gate is a separate job Ezra has not
  asked for.
- [x] Three small things from the review, fixed on 23 Dec 2026 (Ezra: "fix the three minor items from the review"): replay
  pressed before the race had come into view made it run a second time; a screen reader heard "3.7 times faster" twice;
  the `/notes/` index said "the odd parts of this site", and now says "the hard parts". The 3D world's link to the notes
  still says "How the odd parts of this site were made" (`src/world/ui/SeoMirror.tsx`); not changed, the world was out of
  this job. Live: merged to `main` as `c450965`, Cloudflare version `d8221c20`, checked on ezrabrilliant.com
  (`node .shots/live-minors.mjs`); the artifact has it (version `1797997849-0f4e`).
- [ ] Not checked: Firefox, Safari, a real phone.

Where the numbers come from: the video project's own session on 22–23 Dec 2026 (Ezra pasted its result). One
31-minute video, 55,536 frames, same laptop: 61 minutes before, 16.5 minutes now; every frame compared with the
approved video, similarity 0.985 average, 0.963 lowest. The sound was copied from the approved video. Only one video
has been rendered the new way. The video project decided on 23 Dec 2026 to render its next video the new way, with
the old renderer kept as the fallback (its `docs/keputusan.md`); the note's last section says so. Update that section
when more videos have been rendered.

Checks: `npx vitest run pages` (43 tests, one of them parses every script on the page: a rename broke the hero ring's
list once and no other test saw it). `node .shots/videos-check.mjs` runs 28 checks on the built page at 1440 and 390.

What the checker flagged in this chapter and I left, because Ezra approved them on 22 Dec 2026:

- The heading "A guide drawn from zero" names no product, and the lead says how the guide was made ("drawn in code,
  put on a rig"). That is the chapter he asked for.
- The rig/final slider is a range input with no label you can see; its focus ring is on the round knob.
- On a phone the gap between this chapter and GTID (169px) is wider than the gaps between other chapters (128px).

## Rules Ezra set while reviewing the first four chapters

- Read the product's own code before drawing its demo. Do not draw a product's UI from memory.
- Say what the product does for its users. No stack, hosting, cost or build story.
- Two or three words per fact. No dates and no sourcing on the page.
- Real logos, avatars and emoji, fetched and stored as files. Never a drawn stand-in.
- Show clearly visible things early; when he dislikes a look, replace it.

## Smaller things still open

- Ezra Bot chapter: the guardian and developer menus use made-up counts (oilla 96, ubiops 143). Swap in real ones
  when Ezra gives them.
- Ezra Bot chapter: the ban wave post and the Gantt bars are drawn from Ezra's screenshots, because his local copy
  of the bot is older than the one in production.
- Orbit Store numbers in `src/config/portfolio.ts` disagree with the chapter (2,200+ orders, 890+ buyers, 61,000+
  items delivered).
- Not checked yet: Firefox, Safari, a real phone.

## 8. Teropong: a new 3D world, not built on the projects (asked 23 Dec 2026) — prototype, not live

Ezra asked for the 3D world to be improved without the projects as its idea and without islands: "bikin se liar dan se
random itu, bikin yang saya tidak pernah pikirkan", as an artifact, and then "focus on 3d world, not the flat
portfolio". He left every creative choice to me. Nothing on the live site or in `src/world/` was changed.

- [x] Built on branch `proto/teropong-world`: `prototypes/teropong/` (`index.html`, `world.js`, plain three.js from
  jsdelivr, no build step). It is not part of the site's build.
- [x] The artifact: slug `4f77a07a-9dc7-46be-a75c-98fb66e4baaf`, https://claude.ai/artifact/Ap9oGH2BcuU393fHYu1Zt2
  (private to Ezra). After a change to the prototype, send both files to it again.
- What it is: a valley of rice terraces rolled into a tube, so the land arcs over your head. It opens flat at dawn and
  rolls shut in front of you. You fly a kite with a face (pointer, arrow keys or a drag on a phone; hold to go faster).
  One end of the tube is a cat's eye that follows you, blinks, and glows at night; the other is a turning kaleidoscope
  that lights the valley. In the air: a whale with a garden on its back, three schools of koi, clouds, village kites.
  A railway runs a full ring up the wall and overhead. 48 lanterns to gather into a tail; each rings a note, every
  twelfth sets off fireworks. Day and night, sound and pause are buttons. With "reduce motion" it starts paused, tube
  already closed. If nobody steers for nine seconds the kite flies itself, and gathers nothing while it does.
- Every one of these was my choice, not Ezra's: the name, the cat, the kite, the palette, the fonts (Caprasimo,
  Figtree), the words on screen, and that no project appears in it.
- Checked in Chrome on this laptop (Intel Iris Xe) at 1440x900 and 390x844: no console errors, 55 to 59 fps, steering
  both ways, lanterns gathered by flying through them, pause, reduced motion. The page lowers its own resolution if
  frames slow down. Check scripts: `.shots/teropong.mjs` (opening and set views), `teropong2.mjs` (whale, koi,
  lantern string, fireworks), `teropong3.mjs` (steering, pause, reduced motion, phone), `teropong-fps.mjs`.
- [ ] Not checked: the artifact inside claude.ai (Ezra is not logged in on this machine's browser), sound by ear,
  a real phone, Firefox, Safari.
- [ ] Open, for Ezra: whether this replaces the world at `/world/`, lives beside it, or stays a toy; and whether the
  projects should appear in it at all.

### 23 Dec 2026, later: Ezra said it makes him dizzy

- His words: "pusing brooo", then "it makes user dizzy, i don't expect you will build that kind of thing, any other wild idea?" He wants a different idea, not a repair of this one.
- Still, the cause was fixed so the prototype is not left broken: the pointer now sets a heading instead of a turn speed (pointer in the middle flies straight along the valley), the autopilot follows the river instead of spiralling round the tube, speed and zoom-on-boost are lower, a "Turn around" button was added, and every lantern line can be flown in one pass.
- Measured in headless Chrome (`.shots/teropong4.mjs`), nobody steering for 25 s: the view rolled 5.7 deg/s before and 2.6 after; heading turned 17.6 deg/s before and 5.6 after. Pointer left lying off-centre: heading 45.8 deg/s before, 3.8 after.
- Next: a new world where the camera does not fly. Ideas were offered to Ezra; wait for his pick.


## 9. Lift: the world Ezra picked after Teropong (23 Dec 2026) — prototype, not live

- Ezra chose idea 1 of three ("lets try 1"). Branch `proto/lift-world`, files in `prototypes/lift/` (index.html, lift.js, kit.js, floors-a.js, floors-b.js). No build step; three.js 0.186.1 from jsdelivr.
- What it is: you stand inside a lift and the camera never travels; it only leans about 9 cm with the pointer (off under reduced motion). Eight buttons; the doors close, the sign counts, the doors open on another floor. Click the view to poke the floor.
- Floors, bottom to top: −3 the sea (whale, fish, jellyfish) · B a desert with a second lift that lets fish out · ½ six lifts nested inside each other · 4 a floor nobody built (beams, clouds, a sofa on a crane, a pigeon) · 7 a vending machine in a rice field at night · 13 the moon parked outside · R a giant breakfast table with an ant · ∞ one enormous sleeping cat that opens an eye.
- Checked in headless Chrome on this laptop (`.shots/lift.mjs`, `.shots/lift2.mjs`, `.shots/lift-fps.mjs`): no console errors; 58–60 fps at 1440×900; buttons, changing your mind mid-ride, keys 1–8, poke, pause, sound toggle, reduced motion and a 390×844 phone layout all work.
- Not checked: the artifact inside claude.ai, the sound by ear, a real phone, Firefox, Safari.
- Every floor and every line of copy was my choice. Open for Ezra: keep it, which floors to drop or add, and whether it replaces `/world/`.
- Artifact (private to Ezra): https://claude.ai/artifact/V96C6CZTSPNf6ztPMz8KGo, slug `e3e10826-109e-4565-baf4-5b39089e1c44`. After any change to `prototypes/lift/`, republish all five files to it.
