import type { PickEvent } from "@/lib/picks";

// Each person's scans are stored separately for each order.
const PREFIX = "unsaved-scans-";

export function scanStorageKey(userId: string, orderId: string): string {
  return `${PREFIX}${userId}-${orderId}`;
}

// localStorage only holds text, so we turn the list into text and back.

export function loadScans(storageKey: string): PickEvent[] {
  const text = localStorage.getItem(storageKey);
  return text === null ? [] : JSON.parse(text);
}

export function storeScans(storageKey: string, scans: PickEvent[]): void {
  localStorage.setItem(storageKey, JSON.stringify(scans));
}

// The ids of the orders where this person still has unsaved scans.
export function ordersWithStoredScans(userId: string): string[] {
  const start = `${PREFIX}${userId}-`;
  const orderIds: string[] = [];
  for (const storageKey of Object.keys(localStorage)) {
    if (storageKey.startsWith(start) && loadScans(storageKey).length > 0) {
      orderIds.push(storageKey.slice(start.length)); // the part after the start
    }
  }
  return orderIds;
}

// How many scans this person hasn't saved yet, in all their orders.
export function countStoredScans(userId: string): number {
  let count = 0;
  for (const storageKey of Object.keys(localStorage)) {
    if (storageKey.startsWith(`${PREFIX}${userId}-`)) {
      count = count + loadScans(storageKey).length;
    }
  }
  return count;
}
