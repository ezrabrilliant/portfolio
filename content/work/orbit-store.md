---
stop: 3
image: /media/work/orbit-store.jpg
role: Developer
---

## What it is

Orbit Store is a shop that lives inside Discord. A buyer picks a product in the chat, the bot shows a QRIS code, the
buyer pays with any Indonesian banking or wallet app, and the bot delivers the order. Nobody has to be awake to take
the money or hand over the goods.

## What I built

- **The bot**, which takes an order from start to finish and keeps the records of customers and products.
- **Real payments.** QRIS codes are made through Midtrans, a payment gateway. This is real money from real buyers, not
  a demo.
- **Proof of payment.** Midtrans tells the bot when a payment arrives. The bot checks that the message really came
  from Midtrans before it believes it, then delivers at once.

## How it did

More than 2,200 orders from more than 890 buyers.

## Built with

Discord.js, Node.js, Express, MongoDB and the Midtrans API.
