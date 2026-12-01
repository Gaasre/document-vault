import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { ADMIN_STATE } from "./tests/household";

/**
 * Runs against E2E_BASE_URL when it is set (CI points it at the Docker image).
 * Otherwise it builds the web app and starts the server locally.
 */
const externalBaseUrl = process.env.E2E_BASE_URL;
const baseURL = externalBaseUrl ?? "http://localhost:8080";

export default defineConfig({
  testDir: "./tests",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    // Sets up the admin on a fresh vault, or signs in on a used one, and keeps the session for the rest.
    { name: "setup", testMatch: /\.setup\.ts$/ },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], storageState: ADMIN_STATE },
      dependencies: ["setup"],
    },
    {
      name: "phone",
      use: { ...devices["Pixel 7"], storageState: ADMIN_STATE },
      dependencies: ["setup"],
    },
  ],
  webServer: externalBaseUrl
    ? undefined
    : {
        command: "bun run build && bun run start",
        cwd: "..",
        url: `${baseURL}/healthz`,
        reuseExistingServer: !process.env.CI,
        env: { DATA_DIR: join(tmpdir(), "document-vault-e2e"), LOG_LEVEL: "warn" },
      },
});
