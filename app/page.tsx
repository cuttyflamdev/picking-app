import Link from "next/link";

export default function Home() {
  return (
    <main className="page">
      <h1>Order Picking!</h1>
      <p>
        <Link href="/orders" className="button main-button">
          Go to orders
        </Link>
      </p>
    </main>
  );
}
