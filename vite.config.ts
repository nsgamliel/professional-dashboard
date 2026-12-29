import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Browser tests use a separate, throwaway database.
const e2eState = process.env.E2E_STATE;

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(e2eState ? { persistState: { path: e2eState } } : {}),
  ],
  cacheDir: e2eState ? `${e2eState}/vite` : undefined,
  // 127.0.0.1 keeps the app off the local network: there is no login until it moves to Cloudflare.
  server: { host: "127.0.0.1", port: 5180, strictPort: true },
});
