import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vitest/config";

/** Where `bun run dev` starts the API server; Vite forwards API calls to it. */
const apiServer = "http://localhost:8080";

export default defineConfig({
  plugins: [solid()],
  // ui-sdk asks to keep its core out of pre-bundling, so every entry shares one copy.
  optimizeDeps: { exclude: ["@ui-sdk/core"] },
  server: {
    port: 5173,
    proxy: {
      "/rpc": apiServer,
      "/api": apiServer,
      "/healthz": apiServer,
    },
  },
  build: {
    // Browsers from 2024 on. They support light-dark() natively, which the theme
    // override (data-theme on the root element) depends on, so CSS is not lowered.
    target: ["chrome123", "edge123", "firefox120", "safari17.5"],
  },
  test: {
    environment: "jsdom",
    css: { modules: { classNameStrategy: "stable" } },
  },
});
