import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vitest/config";

/**
 * Where `bun run dev` starts the API server; Vite forwards API calls to it. The
 * browser's host is kept, so sign-in sees the same origin the page has.
 */
const apiServer = { target: "http://localhost:8080", changeOrigin: false };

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
    setupFiles: ["./src/test/setup.ts"],
    // ui-sdk reaches the app through packages/ui, so the Solid plugin does not see it as
    // a Solid library; inlining it gives its components the browser build of Solid.
    server: { deps: { inline: [/@ui-sdk\/solid/] } },
    css: { modules: { classNameStrategy: "stable" } },
  },
});
