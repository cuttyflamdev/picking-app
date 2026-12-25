import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error("Add your Supabase URL and publishable key to .env.local");
}

// The one connection to Supabase that the whole app shares.
export const supabase = createClient(url, key);
