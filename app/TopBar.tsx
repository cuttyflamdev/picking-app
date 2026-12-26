"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { countStoredScans } from "@/lib/storedScans";
import { supabase } from "@/lib/supabase";

export default function TopBar() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  // Supabase calls this function whenever someone signs in or out,
  // even if it happened in another tab.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (event === "SIGNED_OUT") router.replace("/login");
    });

    // Stop listening when the bar is removed from the page.
    return () => data.subscription.unsubscribe();
  }, [router]);

  async function handleSignOut() {
    if (!user) return;

    const count = countStoredScans(user.id);
    if (count > 0) {
      const isSure = window.confirm(
        `You have ${count} unsaved scan(s). They stay on this device until you sign in here again. Sign out anyway?`
      );
      if (!isSure) return;
    }

    // "local" signs out this device only, not the person's other devices.
    await supabase.auth.signOut({ scope: "local" });
  }

  return (
    <header className="top-bar">
      <span className="app-name">Order Picking</span>
      {user && (
        <>
          <span className="user-email">{user.email}</span>
          <button type="button" onClick={handleSignOut}>
            Sign out
          </button>
        </>
      )}
    </header>
  );
}
