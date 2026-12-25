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
    <form onSubmit={handleSubmit}>
      <p>
        <label htmlFor="shelf">Shelf</label>
        <br />
        <input
          id="shelf"
          autoComplete="off"
          required
          value={shelf}
          onChange={(event) => setShelf(event.target.value)}
        />
      </p>
      <p>
        <label htmlFor="sku">SKU</label>
        <br />
        <input
          id="sku"
          autoComplete="off"
          required
          value={sku}
          onChange={(event) => setSku(event.target.value)}
        />
      </p>
      <button type="submit">Add item</button>
    </form>
  );
}
