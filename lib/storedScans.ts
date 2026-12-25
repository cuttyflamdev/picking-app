import type { PickEvent } from "@/lib/picks";

// localStorage only holds text, so we turn the list into text and back.

export function loadScans(storageKey: string): PickEvent[] {
  const text = localStorage.getItem(storageKey);
  return text === null ? [] : JSON.parse(text);
}

export function storeScans(storageKey: string, scans: PickEvent[]): void {
  localStorage.setItem(storageKey, JSON.stringify(scans));
}
