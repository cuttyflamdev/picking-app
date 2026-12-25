"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  explainFailure,
  savePicks,
  scansStillUnsaved,
  totalQty,
  type PickEvent,
} from "@/lib/picks";
import { loadScans, storeScans } from "@/lib/storedScans";
import { supabase } from "@/lib/supabase";
import FailedList, { type FailedRow } from "./FailedList";
import ScanForm from "./ScanForm";
import UnsavedList, { type UnsavedRow } from "./UnsavedList";

// A shelf where a product is kept.
interface Shelf {
  locations: { id: number; code: string };
}

interface OrderItem {
  id: number;
  req_qty: number;
  picked_qty: number;
  products: { sku: string; name: string; inventory: Shelf[] };
}

interface OrderDetails {
  id: number;
  order_number: string;
  status: string;
  order_items: OrderItem[];
}

// One order, with its items, their products, and the shelves they are on.
async function fetchOrder(orderId: string) {
  return await supabase
    .from("orders")
    .select(
      "id, order_number, status, order_items(id, req_qty, picked_qty, products(sku, name, inventory(locations(id, code))))"
    )
    .eq("id", orderId)
    .order("id", { referencedTable: "order_items" })
    .maybeSingle()
    .overrideTypes<OrderDetails, { merge: false }>();
}

export default function OrderPage() {
  const router = useRouter();
  const { id: orderId } = useParams<{ id: string }>();
  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [message, setMessage] = useState("Loading order...");
  const [unsaved, setUnsaved] = useState<PickEvent[]>([]);
  const [storageKey, setStorageKey] = useState("");
  const [scanMessage, setScanMessage] = useState("");
  const [failed, setFailed] = useState<FailedRow[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  useEffect(() => {
    async function loadOrder() {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) {
        router.replace("/login");
        return;
      }

      const { data, error } = await fetchOrder(orderId);

      if (error) {
        setMessage(error.message);
        return;
      }

      // Bring back scans this person hadn't saved for this order.
      const key = `unsaved-scans-${auth.session.user.id}-${orderId}`;
      setUnsaved(loadScans(key));
      setStorageKey(key);

      setOrder(data);
      setMessage(data === null ? "Order not found." : "");
    }

    loadOrder();
  }, [orderId, router]);

  // Every time the unsaved list changes, store a copy in the browser.
  useEffect(() => {
    if (storageKey === "") return; // stored scans aren't loaded yet
    storeScans(storageKey, unsaved);
  }, [storageKey, unsaved]);

  // Picked so far = saved in the database + scanned but not saved yet.
  function pickedSoFar(item: OrderItem): number {
    const scans = unsaved.filter((scan) => scan.order_item_id === item.id);
    return item.picked_qty + totalQty(scans);
  }

  function handleScan(shelf: string, sku: string) {
    const item = order?.order_items.find((i) => i.products.sku === sku);
    if (!item) {
      setScanMessage(`${sku} is not in this order.`);
      return;
    }

    const foundShelf = item.products.inventory.find(
      (s) => s.locations.code === shelf
    );
    if (!foundShelf) {
      setScanMessage(`${sku} is not kept on shelf ${shelf}.`);
      return;
    }

    if (pickedSoFar(item) >= item.req_qty) {
      setScanMessage(`${sku} is already fully picked.`);
      return;
    }

    const newScan: PickEvent = {
      order_item_id: item.id,
      location_id: foundShelf.locations.id,
      qty: 1,
      scanned_at: new Date().toISOString(),
      idempotency_key: crypto.randomUUID(), // made once, when scanned
    };

    setUnsaved([...unsaved, newScan]);
    setScanMessage(`Added 1 ${item.products.name} from ${shelf}.`);
  }

  // For example: "Mug from A-01"
  function describeScan(scan: PickEvent): string {
    const item = order?.order_items.find((i) => i.id === scan.order_item_id);
    const shelf = item?.products.inventory.find(
      (s) => s.locations.id === scan.location_id
    );
    return `${item?.products.name} from ${shelf?.locations.code}`;
  }

  async function handleSave() {
    const sent = unsaved; // exactly the scans in this save
    setIsSaving(true);
    setSaveMessage("");

    try {
      const newFailures = await savePicks(sent);
      const { data } = await fetchOrder(orderId); // the new picked numbers

      const newRows: FailedRow[] = [];
      for (const scan of sent) {
        const failure = newFailures.find(
          (f) => f.idempotency_key === scan.idempotency_key
        );
        if (failure) {
          newRows.push({
            key: scan.idempotency_key,
            label: describeScan(scan),
            reason: explainFailure(failure),
          });
        }
      }

      if (data) setOrder(data);
      setUnsaved((current) => scansStillUnsaved(current, sent, newFailures));
      setFailed((current) => [
        // Keep older failures, except scans we have just sent again.
        ...current.filter(
          (row) => !sent.some((scan) => scan.idempotency_key === row.key)
        ),
        ...newRows,
      ]);
      setSaveMessage(
        `Saved ${sent.length - newFailures.length}, failed ${newFailures.length}.` +
          (data ? "" : " Refresh the page to see the new numbers.")
      );
    } catch {
      // The whole request failed, so every scan stays in the unsaved list.
      setSaveMessage(
        "Could not save. Your scans are still here. Save again before removing any."
      );
    }

    setIsSaving(false);
  }

  function handleRemove(key: string) {
    setFailed(failed.filter((row) => row.key !== key));
    setUnsaved(unsaved.filter((scan) => scan.idempotency_key !== key));
  }

  // Failed scans have their own list, so leave them out of this one.
  const unsavedRows: UnsavedRow[] = unsaved
    .filter((scan) => !failed.some((row) => row.key === scan.idempotency_key))
    .map((scan) => ({ key: scan.idempotency_key, label: describeScan(scan) }));

  const canPick = order?.status === "processing" || order?.status === "picking";

  return (
    <main>
      <p>
        <Link href="/orders">Back to orders</Link>
      </p>
      {message && <p role="status">{message}</p>}
      {order && (
        <>
          <h1>Order {order.order_number}</h1>
          <p>Status: {order.status}</p>
          {canPick ? (
            <ScanForm onScan={handleScan} />
          ) : (
            <p>This order can&apos;t be picked.</p>
          )}
          <p role="status">{scanMessage}</p>
          <p>
            Unsaved scans: {totalQty(unsaved)}{" "}
            <button
              type="button"
              disabled={isSaving || unsaved.length === 0}
              onClick={handleSave}
            >
              {isSaving ? "Saving..." : "Save"}
            </button>
          </p>
          <p role="status">{saveMessage}</p>
          <UnsavedList
            rows={unsavedRows}
            isSaving={isSaving}
            onRemove={handleRemove}
          />
          <FailedList rows={failed} isSaving={isSaving} onRemove={handleRemove} />
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product</th>
                <th>Shelves</th>
                <th>Picked / Required</th>
              </tr>
            </thead>
            <tbody>
              {order.order_items.map((item) => (
                <tr key={item.id}>
                  <td>{item.products.sku}</td>
                  <td>{item.products.name}</td>
                  <td>
                    {item.products.inventory
                      .map((s) => s.locations.code)
                      .join(", ")}
                  </td>
                  <td>
                    {pickedSoFar(item)} / {item.req_qty}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </main>
  );
}
