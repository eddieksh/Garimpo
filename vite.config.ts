import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

// `npm run tauri dev` opens this address (src-tauri/tauri.conf.json), so the port is fixed.
export default defineConfig({
  plugins: [vue()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  // The game's data is in the bundle: read from disk, never downloaded by a page.
  build: { chunkSizeWarningLimit: 2500 },
});
