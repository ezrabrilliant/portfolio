---
stop: 6
image: /media/work/pos-monosuko.jpg
role: Solo developer, final-year thesis
---

## What it is

A point-of-sale system for a grilled-chicken restaurant, and my final-year thesis. It takes orders, keeps track of
tables and bills, and counts down the day's portions as they are sold. It installs on a phone or tablet like an app.

## What I built

I designed, built and deployed it alone.

- **Orders and bills**: a bill can be split between guests, two bills can be merged, and a bill can be voided.
- **Portion stock.** Each sale takes portions off the day's stock, and the system warns when an item runs low.
- **Three kinds of user**, owner, cashier and waiter, each allowed to do only their own work.
- **Closing the till.** The cashier counts the cash without seeing what the system expects, so the count is honest.
- **A dashboard for the owner.**

Behind it are a REST API and a MySQL database through Prisma, on an Ubuntu server I manage myself.

## How it did

It was tested the way a thesis demands:

- All 73 of 73 acceptance test cases passed.
- Its users scored it 75.8 on the System Usability Scale, which is in the "good" band.
- It cut the time of a whole transaction by 41%, and the time spent queueing for a split bill by 48.6%.

## Built with

React, TypeScript, Node.js, Express, Prisma, MySQL and Tailwind CSS.
