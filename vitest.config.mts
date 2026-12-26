import { defineConfig } from "vitest/config";

export default defineConfig({
  // Understand imports that start with "@/", like the app does.
  resolve: { tsconfigPaths: true },
  test: {
    // Made-up values, so tests never connect to the real database.
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-key",
    },
  },
});
