import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import proxyHandler from "./api/proxy";

function vercelApiDevPlugin(): Plugin {
  return {
    name: "vercel-api-proxy-dev",
    configureServer(server) {
      server.middlewares.use("/api/proxy", (req, res) => {
        void proxyHandler(req, res);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/proxy", (req, res) => {
        void proxyHandler(req, res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), vercelApiDevPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
