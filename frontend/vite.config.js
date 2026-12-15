import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Proxy /api to FastAPI so the browser sees one origin in development.
    // Belt and braces: the backend also sets CORS, so either route works.
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
});
