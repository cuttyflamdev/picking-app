import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import type { FailedScan, PickEvent } from "@/lib/picks";
import { connect, signInAs, startDatabase, stopDatabase } from "./testDatabase";

const ANNA_ID = "00000000-0000-0000-0000-00000000000a";
const BEN_ID = "00000000-0000-0000-0000-00000000000b";

let admin: Client; // can do everything: prepares data and checks results
let anna: Client; // two pickers, each with their own connection
let ben: Client;

beforeAll(async () => {
  admin = await startDatabase();
  anna = await signInAs(ANNA_ID);
  ben = await signInAs(BEN_ID);
}, 60_000); // starting Postgres can take a while

afterAll(stopDatabase);

// Every test starts with the same data. Restarting the ids makes tea product 1
// and mug product 2. Each has its own shelf, with the same number.
beforeEach(async () => {
  await admin.query(`
    truncate products, locations, inventory, orders, order_items, pick_events
      restart identity;
    insert into products (sku, name) values ('TEA', 'Tea'), ('MUG', 'Mug');
    insert into locations (code) values ('A-01'), ('A-02');
    insert into inventory (location_id, product_id, qty)
      values (1, 1, 100), (2, 2, 100);
  `);
});

// ---------- Helpers ----------

// Creates an order and returns its id and the ids of its two items.
async function createOrder(teas: number, mugs: number) {
  const order = await admin.query(
    "insert into orders (order_number) values ($1) returning id",
    [randomUUID()]
  );
  const orderId = order.rows[0].id;
  const items = await admin.query(
    `insert into order_items (order_id, product_id, req_qty)
     values ($1, 1, $2), ($1, 2, $3) returning id`,
    [orderId, teas, mugs]
  );
  return { orderId, tea: items.rows[0].id, mug: items.rows[1].id };
}

function scan(orderItemId: number, locationId: number): PickEvent {
  return {
    order_item_id: orderItemId,
    location_id: locationId,
    qty: 1,
    scanned_at: new Date().toISOString(),
    idempotency_key: randomUUID(),
  };
}

const scanTea = (itemId: number) => scan(itemId, 1);
const scanMug = (itemId: number) => scan(itemId, 2);

// Saves scans the way the app does, and returns the error codes.
async function save(picker: Client, scans: PickEvent[]): Promise<string[]> {
  const result = await picker.query("select flush_pick_events($1) as failed", [
    JSON.stringify(scans),
  ]);
  const failed: FailedScan[] = result.rows[0].failed;
  return failed.map((f) => f.code);
}

async function getStock(productId: number): Promise<number> {
  const result = await admin.query(
    "select qty from inventory where product_id = $1",
    [productId]
  );
  return result.rows[0].qty;
}

async function getPicked(itemId: number): Promise<number> {
  const result = await admin.query(
    "select picked_qty from order_items where id = $1",
    [itemId]
  );
  return result.rows[0].picked_qty;
}

async function getStatus(orderId: number): Promise<string> {
  const result = await admin.query("select status from orders where id = $1", [
    orderId,
  ]);
  return result.rows[0].status;
}

// ---------- Saving and stock ----------

test("a saved pick lowers the stock and records who picked it", async () => {
  const order = await createOrder(2, 1);

  expect(await save(anna, [scanTea(order.tea)])).toEqual([]);

  expect(await getStock(1)).toBe(99);
  expect(await getPicked(order.tea)).toBe(1);
  const events = await admin.query("select scanned_by from pick_events");
  expect(events.rows).toEqual([{ scanned_by: ANNA_ID }]);
});

test("sending the same scan twice counts it once", async () => {
  const order = await createOrder(2, 1);
  const tea = scanTea(order.tea);

  expect(await save(anna, [tea])).toEqual([]);
  expect(await save(anna, [tea])).toEqual([]);

  expect(await getStock(1)).toBe(99);
  expect(await getPicked(order.tea)).toBe(1);
});

test("a scan without enough stock fails, and the others are saved", async () => {
  const order = await createOrder(1, 1);
  await admin.query("update inventory set qty = 0 where product_id = 2");

  const codes = await save(anna, [scanMug(order.mug), scanTea(order.tea)]);

  expect(codes).toEqual(["IS001"]);
  expect(await getPicked(order.mug)).toBe(0);
  expect(await getPicked(order.tea)).toBe(1);
});

test("picking more than the order needs is refused", async () => {
  const order = await createOrder(1, 1);

  const codes = await save(anna, [scanTea(order.tea), scanTea(order.tea)]);

  expect(codes).toEqual(["23514"]);
  expect(await getStock(1)).toBe(99); // the refused tea is back in stock
});

// ---------- Order status ----------

test("the status becomes picking, then picked", async () => {
  const order = await createOrder(1, 1);
  expect(await getStatus(order.orderId)).toBe("processing");

  await save(anna, [scanTea(order.tea)]);
  expect(await getStatus(order.orderId)).toBe("picking");

  await save(anna, [scanMug(order.mug)]);
  expect(await getStatus(order.orderId)).toBe("picked");
});

test("a cancelled order can't be picked", async () => {
  const order = await createOrder(1, 1);
  await admin.query("update orders set status = 'cancelled'");

  expect(await save(anna, [scanTea(order.tea)])).toEqual(["IS002"]);

  expect(await getStock(1)).toBe(100);
  expect(await getStatus(order.orderId)).toBe("cancelled");
});

// ---------- Two pickers at the same moment ----------
// Timing differs on every run, so these repeat the situation several times.

test("only one picker gets the last item in stock", async () => {
  for (let round = 1; round <= 10; round++) {
    const annasOrder = await createOrder(1, 1);
    const bensOrder = await createOrder(1, 1);
    await admin.query("update inventory set qty = 1 where product_id = 1");

    const results = await Promise.all([
      save(anna, [scanTea(annasOrder.tea)]),
      save(ben, [scanTea(bensOrder.tea)]),
    ]);

    expect(results.flat()).toEqual(["IS001"]); // exactly one failed
    expect(await getStock(1)).toBe(0);
  }
});

test("two pickers can finish the same order together", async () => {
  for (let round = 1; round <= 10; round++) {
    const order = await createOrder(1, 1);

    const results = await Promise.all([
      save(anna, [scanTea(order.tea)]),
      save(ben, [scanMug(order.mug)]),
    ]);

    expect(results.flat()).toEqual([]); // nobody failed
    expect(await getStatus(order.orderId)).toBe("picked");
  }
});

// ---------- Permissions ----------

test("a signed-in user can read orders but not change them", async () => {
  await createOrder(1, 1);

  const orders = await anna.query("select status from orders");
  expect(orders.rows).toEqual([{ status: "processing" }]);

  await expect(
    anna.query("update orders set status = 'picked'")
  ).rejects.toThrow("permission denied");
});

test("a signed-out visitor can't read orders or save picks", async () => {
  const visitor = await connect();
  await visitor.query("set role anon");

  await expect(visitor.query("select * from orders")).rejects.toThrow(
    "permission denied"
  );
  await expect(save(visitor, [])).rejects.toThrow("permission denied");
});
