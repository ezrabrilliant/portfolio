# Projects

What I have been working on, with a short text per project. Updated 22 December 2026.

## GitHub recap

3,415 contributions on GitHub in 2026 so far, 1,114 of them since 5 November.

Since November:

- **Ezra Bot:** ban wave alerts with votes, player counts, live data in chat
- **GTID:** a page for Ezra Bot, a BGL calculator, a stricter public API
- **Portfolio:** a new home page, the Workshop, Window view, and the `curl ezrabrilliant.com` card
- **Orbit Store:** ShopeePay QRIS checkout, late payments credited automatically
- **[Glyph Blade](https://glyph.ezrabrilliant.com):** new, a browser action game drawn in letters
- **[oxmotion](https://github.com/ezrabrilliant/oxmotion):** new and in progress, video written in TSX and rendered by a Rust engine

Open source:

- [tsanva/cc-discord-presence#8](https://github.com/tsanva/cc-discord-presence/pull/8), merged 14 December 2026: Windows session tracking and Discord reconnects
- [morluto/rea#6464](https://github.com/morluto/rea/pull/6464) (docs) and [#6489](https://github.com/morluto/rea/pull/6489) (a small CLI fix), merged 23 October 2026

## Project texts

### Monthly compliance report pipeline

- **Dates:** Sep 2026
- **Skills:** Python · SQL · Microsoft SQL Server · Extract, Transform, Load (ETL) · Qt

A desktop app that builds the monthly per-branch compliance report on delivery notes for the compliance team. It rebuilds an older tool that ran on hard-coded scripts, manual steps and a 3,479-line Excel macro. Now one program does the whole job, start to finish.

- Enter the month once and press one button: data from two ERP systems is pulled, merged and turned into a 15-sheet report with per-branch and per-region recaps and rankings
- Data pulls are 2.6x faster: the 9 database queries now run in parallel
- Automatic checks stop the run with a clear message when the data looks wrong, instead of failing silently
- Pick which of the 15 reports to build

Its report matches the old tool cell for cell across 47,000+ rows.

### QuizForge: compliance training assessment app

- **Dates:** Sep 2026
- **Skills:** User Experience (UX) · User Interface Design · JavaScript · Node.js · Debugging

QuizForge is the web app that runs the company's Compliance Training Assessment. Employees join a test with a code or link; admins build and run the tests from their own dashboard. I improved its interface and user experience and fixed its bugs.

- A test for each job role, from sales and accounting to warehouse and production, with shuffled questions and timers
- Question banks imported from Excel, results exported as grade summaries and per-question answers
- Charts for each test and across all tests
- Indonesian and English interface

Tests for 18 job roles with 1,000 questions; 34 results in the first session.

### SOP training videos, generated from code

- **Dates:** Oct 2026 – present
- **Skills:** Remotion · React.js · TypeScript · Text-to-Speech · Video Production

A video pipeline that turns the company's standard operating procedures into narrated training videos. Long procedures, with flowcharts split across pages, become videos that walk through the flowchart one step at a time. With them, the compliance team doesn't have to explain each procedure again in every training.

- The camera follows the flowchart from step to step, with chapters for long procedures
- Text-to-speech voice-over with a pronunciation list for company terms; only changed lines are re-recorded
- Sound effects and music made in code, with the music dipping under the voice
- An animated mascot guide
- A new video is data, not editing: import the flowchart, write the script, render

The first 12 videos are done; about 90 are planned.

### GTID: Growtopia Indonesia price tracker (gtid.pro)

- **Dates:** 2025 – present
- **Skills:** Next.js · React.js · Node.js · MongoDB · Tailwind CSS
- **Link:** <https://gtid.pro>

gtid.pro is the price and info site for Growtopia Indonesia. Players open it to check today's Diamond Lock and Blue Gem Lock prices in rupiah, see how they moved, and find out which game moderators are online right now.

- Live DL and BGL buy/sell prices from the GTID Discord price channel, with line and candle charts
- Moderators online: which Growtopia mods are on right now
- Server status and player count
- Price alerts in the browser: big moves, price targets, and a ping when a mod comes online
- Rp / WL / DL / BGL converter, a public API with docs, and two mini tools: a music composer and a surgery simulator
- Installable web app with light and dark themes

About 2,600 visitors and 14,500 requests a day, for a community of 51,900+ Discord members.

### Petak Umpet: Roblox multiplayer hide-and-seek

- **Dates:** 2026 – present
- **Skills:** Roblox Studio · Lua · Game Development · Game Mechanics · User Interface Design
- **Link:** <https://www.roblox.com/games/91179701802837/Petak-Umpet>

Petak Umpet brings Indonesia's traditional hide-and-seek to Roblox, set in Indonesian villages. I wrote the game code; the design, maps and art come from the project lead.

- Every round starts the traditional way: a hompimpa ceremony picks the seeker, with rock-paper-scissors when two players are left
- Hiders get 25 seconds to hide. In the last 30 seconds an escape pole opens: hold E for 3 seconds to win, and a seeker who camps the ring gets thrown out
- Map voting, spectating, and controls for PC and mobile
- Abilities (Dash, Speed Boost, Invisibility, Tiny Size) and weapon skins named after traditional Indonesian blades, from Bambu to Keris, plus a gacha case with a spin animation
- In-game rupiah earned by surviving and winning, saved between sessions

3.5M+ visits, 2.6K peak concurrent players and an 82% like rating.

### Orbit Store: Discord auto-store with QRIS payments

- **Dates:** 2024 – present
- **Skills:** Node.js · Discord.js · MongoDB · Payment Gateway Integration · REST APIs
- **Link:** <https://orbitstore.cc>

Orbit Store is a Discord bot that runs a complete shop inside a Discord server. The seller adds products, prices and stock with slash commands; buyers order, pay and get their goods on their own.

- A live stock panel in the store channel that updates with every sale
- Pay with a wallet balance or by QRIS. If the balance is short, the buyer pays only the difference by QRIS
- Goods arrive by DM as a .txt receipt seconds after payment, with an automatic buyer role and a public testimonial post
- Sale prices, bulk discounts, order history, and automatic refunds to balance when part of an order can't be delivered
- Sells digital goods delivered as text: keys, scripts, game items and proxy plans

2,200+ orders from 890+ buyers, with 61,000+ items delivered.

### Ezra Bot: Growtopia bot for Discord

- **Dates:** 2023 – present
- **Skills:** Node.js · Discord.js · MongoDB · Python · REST APIs
- **Link:** <https://gtid.pro/bot>

Ezra Bot is a Discord bot for Growtopia players. It watches the game for them: which moderators are online, what a Diamond Lock costs today, and whether a ban wave has started.

- Moderator tracking: a live panel of who is online, a chart of each moderator's day, and pings for the moderators you choose
- Diamond Lock and Blue Gem Lock prices, with charts and an alert each time the price moves
- Ban wave alerts, with a vote on what really happened
- A running log of the player count and ban rate
- AI chat, reminders and polls

Used in 200+ Discord servers.

### ezrabrilliant.com: a playable voxel portfolio

- **Dates:** 2025 – present
- **Skills:** React.js · Three.js · TypeScript · WebGL · Cloudflare Workers
- **Link:** <https://ezrabrilliant.com>

My portfolio has two sides: a home page where each project gets its own chapter, styled like the real product, and a small game, a voxel world in the browser where every island holds one project.

- Walk around in Play mode with a keyboard or a phone joystick, or let the Tour carry you from island to island
- Islands for GTID, Petak Umpet, Orbit Store, Ezra Bot and my web apps, joined by bridges, bounce pads and a minecart
- The GTID island shows live Diamond Lock prices from gtid.pro
- Workshop: type what you want and it gets built in voxels
- Hidden gold blocks to find, critters, a ball to kick and music
- Run "curl ezrabrilliant.com" in a terminal and a small animated voxel island appears

### POS Monosuko: restaurant point-of-sale (thesis)

- **Dates:** Sep 2025 – Jun 2026
- **Skills:** React.js · TypeScript · Express.js · Prisma ORM · MySQL
- **Link:** <https://github.com/ezrabrilliant/Skripsi-POS-Restaurant>

A point-of-sale web app for Ayam Bakar Banjar Monosuko, a grilled-chicken restaurant, built as my Business Information Systems thesis. Tables and orders, six payment methods with receipts, daily portion stock, cash closing with a blind count, expenses, and an owner dashboard, with separate logins for owner, cashier and kitchen.

### Bee Furniture CRM

- **Dates:** May 2025 – Jun 2025
- **Skills:** React.js · TypeScript · Express.js · PostgreSQL · Supabase
- **Link:** <https://github.com/MeTeen/Projek-Manpro>

A CRM web app for Bee Furniture, a wooden-furniture maker, built by a team of three for a project management course.

- One admin dashboard for customers, products, sales, promos and tasks
- Promos that schedule, assign to customers, track usage and expire on their own
- Customer support tickets with message threads, plus a portal where customers raise them
- Sales analytics with charts

### PeduliPasal: Indonesian legal chatbot for Android

- **Dates:** Nov 2024 – Dec 2024
- **Skills:** Kotlin · Android Development · Firebase · Retrofit · Mobile Application Development
- **Link:** <https://github.com/aliefauzan/Bangkit-Project-PeduliPasal>

PeduliPasal is an Android app that helps people find the law that applies to a case: describe a criminal case in the chat and it answers with the matching articles of the Indonesian Criminal Code and their penalties. Our capstone for Bangkit Academy 2024, built by a team of five across mobile, cloud and machine learning. I worked on the Android app.

- Chat with history: an IndoBERT model picks the likely article, then Gemini explains it in plain language
- Legal news feed and a quiz
- Google sign-in with Firebase

### CineHub: movie and TV discovery with recommendations

- **Dates:** Jun 2025
- **Skills:** React.js · TypeScript · Node.js · PostgreSQL · MongoDB
- **Link:** <https://github.com/ezrabrilliant/cinehub>

CineHub is a movie and TV show discovery site over a Netflix catalog of 30,000+ titles.

- Browse and search by genre, rating, year and country
- "More like this" recommendations ranked by genre similarity (cosine similarity), cached in MongoDB
- A genre explorer and an analytics page on the catalog
- Catalog in PostgreSQL on Supabase

### Windows support for cc-discord-presence (open source)

- **Dates:** Oct 2026
- **Skills:** Go · Open-Source Development · Windows
- **Link:** <https://github.com/tsanva/cc-discord-presence/pull/8>

cc-discord-presence is an open-source Claude Code plugin that shows your live coding session as your Discord status: project, branch, model, session time and cost. I added Windows support: a daemon that starts and stops cleanly with Claude Code, tracking for several sessions at once, automatic reconnect to Discord, and correct model names and costs.

### PawCare: pet-shop service orders

- **Dates:** Jun 2024
- **Skills:** Laravel · PHP · MySQL · Google Maps API · JavaScript
- **Link:** <https://github.com/ezrabrilliant/pawcare-laravel>

A web app for a pet shop: customers order grooming, day care, or pet pickup and delivery priced by distance with the Google Maps Distance Matrix API, and follow each order's status. Staff and drivers each get their own dashboard.

### Pay2Win: game top-up website

- **Dates:** 2023
- **Skills:** PHP · MySQL · JavaScript · Bootstrap · AJAX
- **Link:** <https://github.com/ezrabrilliant/project-tekweb>

A game top-up website built by a team of five for a web technology course: sign up, top up a balance, and buy game items and phone credit, with an admin page to manage products, purchases and users.
