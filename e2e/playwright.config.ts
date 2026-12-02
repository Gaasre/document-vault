import { defineConfig, devices } from "@playwright/test";
import { ADMIN_STATE } from "./tests/household";

/**
 * Runs against E2E_BASE_URL when it is set (CI points it at the image it built).
 * Otherwise start-vault.ts starts a fresh vault from the Docker image.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:8080";

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./start-vault.ts",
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
});
