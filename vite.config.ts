import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: {
    host: true,
    open: true,
  },
  build: {
    target: "es2020",
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
});
