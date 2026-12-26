"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  loadScans,
  ordersWithStoredScans,
  scanStorageKey,
} from "@/lib/storedScans";
import { supabase } from "@/lib/supabase";

interface Order {
  id: number;
  order_number: string;
  status: string;
  unsaved: number; // scans on this device that are not saved yet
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

      // Orders that still need picking, plus any order where this person
      // has unsaved scans, even if someone else has finished it.
      const userId = auth.session.user.id;
      const orderIds = ordersWithStoredScans(userId).join(",");

      const { data, error } = await supabase
        .from("orders")
        .select("id, order_number, status")
        .or(`status.in.(processing,picking),id.in.(${orderIds})`)
        .order("order_number");

      if (error) {
        setMessage(error.message);
        return;
      }

      // Add this person's unsaved scans to each order.
      const ordersWithUnsaved: Order[] = data.map((order) => ({
        ...order,
        unsaved: loadScans(scanStorageKey(userId, String(order.id))).length,
      }));

      setOrders(ordersWithUnsaved);
      setMessage(data.length === 0 ? "No orders to pick." : "");
    }

    loadOrders();
  }, [router]);

  return (
    <main className="page">
      <h1>Orders to pick</h1>
      {message && <p role="status">{message}</p>}
      <ul className="order-list">
        {orders.map((order) => (
          <li key={order.id}>
            <Link href={`/orders/${order.id}`} className="card order-link">
              Order {order.order_number}
              <span className="order-tags">
                {order.unsaved > 0 && (
                  <span className="status unsaved">{order.unsaved} unsaved</span>
                )}
                <span className="status">{order.status}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
