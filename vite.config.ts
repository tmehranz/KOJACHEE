import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // GitHub Pages uses a repository subpath; edge hosts can opt into root deployment.
  base: process.env.VITE_BASE_PATH ?? (process.env.GITHUB_ACTIONS ? "/KOJACHEE/" : "/"),
  build: {
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/react/") || id.includes("/node_modules/react-dom/") || id.includes("/node_modules/scheduler/")) return "react-vendor";
          if (id.includes("/node_modules/@supabase/")) return "supabase-vendor";
        }
      }
    }
  }
});
