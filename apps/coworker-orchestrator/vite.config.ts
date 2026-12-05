import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The dashboard lives in src/web. `npm run dev` serves it here with /api proxied to the
// Node server; `npm start` builds it into dist/web, which the Node server serves itself.
const apiPort = Number(process.env.PORT ?? 4280);

export default defineConfig({
  root: "src/web",
  plugins: [react()],
  build: { outDir: "../../dist/web", emptyOutDir: true },
  server: {
    host: "127.0.0.1",
    port: apiPort + 1,
    proxy: { "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false } },
  },
});
