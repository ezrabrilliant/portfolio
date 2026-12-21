---
stop: 1
image: /media/work/gtid.jpg
role: Solo developer
---

## What it is

GTID is a market site for the Indonesian Growtopia community. Players trade with in-game locks as money, so before a
trade a player wants to know what things are worth right now, and which moderators are online. GTID shows both, at
[gtid.pro](https://gtid.pro), and can alert a player when a price moves.

## What I built

I built and run all of it alone.

- **A price tracker** with a chart of each price over time.
- **Search across 16,088 game items.** The game keeps its item list in a binary file, so I wrote a parser for that
  file, and the search forgives typing mistakes.
- **Live Discord status**, so a visitor sees which moderators are online.
- **A public API**, `api.gtid.pro`, with caching and a limit on how often one caller may ask.
- **The data pipeline behind it**: collect the prices, clean them, and add them up into MongoDB.

It runs in Docker on a VPS, behind Nginx.

## How it did

About 2,600 people visit on a normal day, and the server answers about 14,500 requests a day.

The boards on GTID's island in the world are not a picture: they show the site's numbers as they are at that moment,
fetched through a small cached proxy.

## Built with

Next.js, React, Tailwind CSS, Node.js, MongoDB, the Discord API, Docker and Nginx.
