// One unsaved scan, ready to show on the page.
export interface UnsavedRow {
  key: string; // the scan's idempotency_key
  label: string;
}

interface UnsavedListProps {
  rows: UnsavedRow[];
  isSaving: boolean;
  onRemove: (key: string) => void;
}

export default function UnsavedList({ rows, isSaving, onRemove }: UnsavedListProps) {
  if (rows.length === 0) return null; // nothing to show

  return (
    <section className="card">
      <h2>Not saved yet</h2>
      <ul className="scan-list">
        {rows.map((row) => (
          <li key={row.key}>
            {row.label}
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
