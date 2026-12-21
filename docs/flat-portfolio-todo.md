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
- [ ] The home page loads three.js and four fonts from other sites (cdnjs, Google Fonts); they could be stored here.

## 3. Chapters for the four remaining projects

Same kind of interactive chapter as GTID, Glyph Blade, Orbit Store and Ezra Bot, one screen each, in place of the
"Four more projects" cards.

- [ ] Petak Umpet
- [ ] POS Monosuko
- [ ] Bee Furniture CRM
- [ ] PeduliPasal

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
