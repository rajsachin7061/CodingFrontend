import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, __dirname, "VITE_");
  // Older Netlify sites still set this unused key. Keep it out of client settings.
  delete env.VITE_API_URL;
  const allowed = new Set(["VITE_API_BASE_URL", "VITE_PROXY_TARGET"]);
  if (Object.keys(env).some(name => !allowed.has(name))) {
    throw new Error("Only VITE_API_BASE_URL and VITE_PROXY_TARGET are allowed in frontend settings.");
  }
  for (const name of allowed) {
    const value = env[name];
    if (!value) continue;
    const url = URL.parse(value);
    const loopback = url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    const local = loopback && (command === "serve" || name === "VITE_PROXY_TARGET");
    if (!url || value.replace(/\/+$/, "") !== url.origin ||
        (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
        (loopback && !local)) {
      throw new Error("Invalid public origin for " + name);
    }
  }
  return {
    root: __dirname,
    envPrefix: "VITE_API_BASE_URL",
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        "/api": {
          target: env.VITE_PROXY_TARGET || "http://localhost:3002",
          changeOrigin: true,
        },
      },
    },
  };
});
