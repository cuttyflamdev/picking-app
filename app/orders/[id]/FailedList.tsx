// One failed scan, ready to show on the page.
export interface FailedRow {
  key: string; // the scan's idempotency_key
  label: string;
  reason: string;
}

interface FailedListProps {
  rows: FailedRow[];
  isSaving: boolean;
  onRemove: (key: string) => void;
}

export default function FailedList({
  rows,
  isSaving,
  onRemove,
}: FailedListProps) {
  if (rows.length === 0) return null; // nothing to show

  return (
    <section>
      <h2>Scans that need attention</h2>
      <ul>
        {rows.map((row) => (
          <li key={row.key}>
            {row.label}: {row.reason}{" "}
            <button
              type="button"
              disabled={isSaving}
              onClick={() => onRemove(row.key)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
