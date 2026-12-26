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
    <section className="card attention">
      <h2>Scans that need attention</h2>
      <ul className="scan-list">
        {rows.map((row) => (
          <li key={row.key}>
            <span>
              <strong>{row.label}</strong>: {row.reason}
            </span>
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
