import { describe, expect, test } from "vitest";
import { scansStillUnsaved, type FailedScan, type PickEvent } from "@/lib/picks";

// Only the key matters in these tests, so the other values stay the same.
function makeScan(key: string): PickEvent {
  return {
    order_item_id: 1,
    location_id: 1,
    qty: 1,
    scanned_at: "2026-01-01T10:00:00.000Z",
    idempotency_key: key,
  };
}

function makeFailure(key: string, code: string): FailedScan {
  return { idempotency_key: key, reason: "Test failure", code };
}

describe("scansStillUnsaved", () => {
  test("keeps a failed scan that can be retried", () => {
    const scan = makeScan("A");
    const failure = makeFailure("A", "IS001"); // not enough stock

    const result = scansStillUnsaved([scan], [scan], [failure]);

    expect(result).toEqual([scan]);
  });

  test("removes a scan that was saved", () => {
    const scan = makeScan("A");

    const result = scansStillUnsaved([scan], [scan], []);

    expect(result).toEqual([]);
  });

  test("removes a failed scan that can't be retried", () => {
    const scan = makeScan("A");
    const failure = makeFailure("A", "23514"); // more than the order needs

    const result = scansStillUnsaved([scan], [scan], [failure]);

    expect(result).toEqual([]);
  });

  test("keeps a scan made while the save was running", () => {
    const sentScan = makeScan("A");
    const newScan = makeScan("B");

    const result = scansStillUnsaved([sentScan, newScan], [sentScan], []);

    expect(result).toEqual([newScan]);
  });
});
