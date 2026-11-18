import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  base: "/",
  plugins: [react()],
  define: {
    __VPS_HOSTED__: JSON.stringify(mode === "vps"),
  },
  server: {
    port: 5173,
    proxy: {
      "/ws": { target: "ws://127.0.0.1:10000", ws: true },
      "/health": "http://127.0.0.1:10000",
      "/login": "http://127.0.0.1:10000",
      "/users": "http://127.0.0.1:10000",
      "/devices": "http://127.0.0.1:10000",
      "/commands": "http://127.0.0.1:10000",
      "/config": "http://127.0.0.1:10000",
      "/firmware": "http://127.0.0.1:10000",
      "/alerts": "http://127.0.0.1:10000",
    },
  },
}));
