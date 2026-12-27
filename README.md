# Order Picking App

[![Checks](https://github.com/cuttyflamdev/picking-app/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/cuttyflamdev/picking-app/actions/workflows/checks.yml)

A small web app for warehouse order picking. A picker signs in, opens an order, scans items from a shelf and saves the picks.

**Live app:** https://picking-app-one.vercel.app (sign-in required; a demo login is available on request)

The main goal is **not losing or double-counting a scan**, even when the connection drops or two people pick at the same time.

| Tablet | Phone |
| --- | --- |
| <img src="docs/order-tablet.jpg" width="480" alt="Order page on a tablet: a failed scan at the top, the scan form on the left and the items on the right"> | <img src="docs/order-phone.jpg" width="240" alt="Order page on a phone: the scan form above the items, with the Save button at the bottom"> |

*Screenshots use test data. One scan was saved, and one failed because the shelf ran out.*

## Features

- Sign in and see the orders that still need picking
- Scan or type a shelf and a SKU, and see the picked count change straight away
- Remove a mistaken scan before saving
- Save many scans at once, and see which ones failed and why
- Keep unsaved scans after a page refresh, and see which orders still have some
- See a picture of each product
- Sign out safely on shared devices: each person's unsaved scans are kept separate
- Works on tablets, phones and PCs

## Built with

- [Next.js](https://nextjs.org) (App Router), React and TypeScript
- [Supabase](https://supabase.com) for sign-in and the Postgres database

## How it works

1. Each scan gets a unique `idempotency_key` when it is scanned, not when it is saved.
2. Unsaved scans are kept in the browser (`localStorage`) until they are saved.
3. **Save** sends them all to one Postgres function, `flush_pick_events`.
4. The function handles each scan separately, so one bad scan doesn't stop the others. It returns only the ones that failed.

| Problem | How it is handled |
| --- | --- |
| The save worked but the reply was lost | Sending it again is safe, because the database skips keys it has already saved |
| Two pickers want the last item | Stock is checked and reduced in one step, so only one pick succeeds |
| Two pickers over-pick the same order | The database refuses more than the order needs |
| Two pickers finish the same order at once | Saves for one order take turns, so the last one sees every pick and marks the order as picked |
| The order is cancelled during picking | The database checks the order status for every pick |
| Two people share a device | Unsaved scans are stored per person, and signing out affects every open tab |
| Items are scanned while a save is running | They stay in the unsaved list for the next save |

The browser checks scans for quick feedback, but the database makes the final decision.

## Security

- Signed-in users can only **read** the product, location, stock and order tables.
- Picks can only be saved through `flush_pick_events`, which checks the rules.
- The database records who made each pick from their sign-in, not from a value sent by the browser.

## Run it yourself

You need Node.js and a **new** Supabase project.

1. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor.
2. Turn off public sign-up, and add a user in the Supabase dashboard.
3. Add some products, locations, stock and orders. For a picture, set `image_url` to an address such as `/products/tea-01.svg`.
4. Create a file called `.env.local`:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=your-project-url
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

5. Install and start the app, then open http://localhost:3000/login:

   ```bash
   npm install
   npm run dev
   ```

## Tests

Run `npm test`. GitHub also runs lint and the tests on every push.

- **App:** which scans are kept after a save, because a mistake there could lose a pick.
- **Database:** stock, duplicate scans, order status, permissions, and two pickers saving at the same moment.

The database tests run `supabase/schema.sql` on a temporary Postgres that starts empty and is removed afterwards. They never connect to a real database.

## Known limits

- Unsaved scans stay in one browser on one device, and an order should be open in only one tab at a time.
- A saved pick can't be undone in the app.

## Before using it in a real warehouse

This project is finished as a small demo. To pick real orders, it would also need:

- Orders brought in from sales platforms such as Shopify, WooCommerce, Amazon and TikTok Shop, with stock kept in sync
- Items sorted by shelf, so a picker walks through the warehouse once
- Testing with a real barcode scanner
