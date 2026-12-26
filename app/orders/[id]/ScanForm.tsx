import { useState, type SubmitEvent } from "react";

interface ScanFormProps {
  onScan: (shelf: string, sku: string) => void;
}

export default function ScanForm({ onScan }: ScanFormProps) {
  const [shelf, setShelf] = useState("");
  const [sku, setSku] = useState("");

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    onScan(shelf.trim().toUpperCase(), sku.trim().toUpperCase());
    setSku(""); // ready for the next item, on the same shelf
  }

  return (
    <form className="card form" onSubmit={handleSubmit}>
      <div className="scan-fields">
        <div className="field">
          <label htmlFor="shelf">Shelf</label>
          <input
            id="shelf"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            value={shelf}
            onChange={(event) => setShelf(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="sku">SKU</label>
          <input
            id="sku"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            value={sku}
            onChange={(event) => setSku(event.target.value)}
          />
        </div>
      </div>
      <button type="submit" className="main-button">Add item</button>
    </form>
  );
}
