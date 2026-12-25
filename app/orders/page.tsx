"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

interface Order {
  id: number;
  order_number: string;
  status: string;
}

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [message, setMessage] = useState("Loading orders...");

  useEffect(() => {
    async function loadOrders() {
      // Not signed in? Go to the sign-in page.
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) {
        router.replace("/login");
        return;
      }

      // Only orders that still need picking.
      const { data, error } = await supabase
        .from("orders")
        .select("id, order_number, status")
        .in("status", ["processing", "picking"])
        .order("order_number");

      if (error) {
        setMessage(error.message);
        return;
      }

      setOrders(data);
      setMessage(data.length === 0 ? "No orders to pick." : "");
    }

    loadOrders();
  }, [router]);

  return (
    <main>
      <h1>Orders to pick</h1>
      {message && <p role="status">{message}</p>}
      <ul>
        {orders.map((order) => (
          <li key={order.id}>
            <Link href={`/orders/${order.id}`}>
              Order {order.order_number} ({order.status})
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
