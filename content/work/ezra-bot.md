---
stop: 4
image: /media/work/ezra-bot.jpg
role: Developer and maintainer
---

## What it is

Ezra Bot is an AI assistant for a Discord community of more than 1,000 members. An ordinary chatbot answers from what
it learned in training. This one answers from what its own community knows.

## What I built

- **Two models, one bot.** It uses Gemini and GPT-4o together.
- **A long memory.** The community's knowledge is stored as vectors in ChromaDB. When someone asks a question, the bot
  first looks up the pieces that are about that question, then answers from them.
- **A home that stays on.** It began on my own PC. I moved it into Docker on an Ubuntu VPS, where it runs day and
  night.

## How it did

It has been in production since 2023 and serves the community around the clock for about $0.50 to $1 a month.

## Built with

Node.js, Discord.js, the Gemini API, GPT-4o, ChromaDB, MongoDB and Docker.
