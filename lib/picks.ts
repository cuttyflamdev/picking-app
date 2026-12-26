import { supabase } from "@/lib/supabase";

// One scan, in the shape flush_pick_events expects.
export interface PickEvent {
  order_item_id: number;
  location_id: number;
  qty: number;
  scanned_at: string;
  idempotency_key: string;
}

// One scan the database could not save.
export interface FailedScan {
  idempotency_key: string;
  reason: string;
  code: string;
}

export function totalQty(pickEvents: PickEvent[]): number {
  let total: number = 0;
  for (const pickEvent of pickEvents) {
    total = total + pickEvent.qty;
  }
  return total;
}

// IS001 = not enough stock, 40P01 = deadlock. Both could succeed later.
export function canRetry(failScan: FailedScan): boolean {
  return failScan.code === "IS001" || failScan.code === "40P01";
}

// A message the picker can act on.
export function explainFailure(failScan: FailedScan): string {
  if (failScan.code === "IS001") {
    return "Not enough stock on this shelf. Save again later, or remove it and use another shelf.";
  }
  if (failScan.code === "IS002") {
    return "This order can no longer be picked. Put the item back.";
  }
  if (failScan.code === "40P01") {
    return "The database was busy. Save again.";
  }
  if (failScan.code === "23514") {
    return "The order doesn't need this many.";
  }
  return failScan.reason;
}

// After a save, returns the scans that still need saving.
export function scansStillUnsaved(
  unsaved: PickEvent[],
  sent: PickEvent[],
  failed: FailedScan[],
): PickEvent[] {
  const stillUnsaved: PickEvent[] = [];

  for (const scan of unsaved) {
    // Question 1: did we send this scan?
    const wasSent = sent.some(
      (s) => s.idempotency_key === scan.idempotency_key,
    );

    if (!wasSent) {
      stillUnsaved.push(scan); // scanned during the save, so keep it
      continue;
    }

    // Question 2: did this scan fail?
    const failure = failed.find(
      (f) => f.idempotency_key === scan.idempotency_key,
    );

    if (failure !== undefined && canRetry(failure)) {
      stillUnsaved.push(scan); // failed, but can be retried, so keep it
    }
  }

  return stillUnsaved;
}

// Sends the scans to the database and returns the ones that failed.
export async function savePicks(picks: PickEvent[]): Promise<FailedScan[]> {
  const { data, error } = await supabase.rpc("flush_pick_events", {
    p_events: picks,
  });

  if (error) throw new Error(error.message);

  return data ?? [];
}
