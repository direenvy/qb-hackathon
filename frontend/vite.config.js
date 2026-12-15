import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Keep the dashboard, its assets and the React app on the same origin.
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/underwriter": "http://127.0.0.1:8000",
      "/static": "http://127.0.0.1:8000",
    },
  },
});
