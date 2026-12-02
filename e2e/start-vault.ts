import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const IMAGE = "document-vault:e2e";
const CONTAINER = "document-vault-e2e";
const HEALTH_URL = "http://localhost:8080/healthz";

/**
 * Builds the vault's Docker image and starts a fresh vault from it, so the tests
 * pass on any machine with Docker or Podman: the image brings the preview and
 * OCR tools along. Skipped when E2E_BASE_URL points at a vault already running.
 */
export default async function startVault() {
  if (process.env.E2E_BASE_URL) return;

  execFileSync("docker", ["build", "--tag", IMAGE, "."], { cwd: ROOT, stdio: "inherit" });
  removeVault();
  execFileSync("docker", ["run", "--detach", "--name", CONTAINER, "--publish", "8080:8080", IMAGE]);
  await waitForVault();
  return removeVault;
}

/** Removes the vault's container, and every document in it, if there is one. */
function removeVault() {
  try {
    execFileSync("docker", ["rm", "--force", CONTAINER], { stdio: "ignore" });
  } catch {
    // There was none.
  }
}

async function waitForVault() {
  for (let attempt = 0; attempt < 60; attempt++) {
    const healthy = await fetch(HEALTH_URL)
      .then((response) => response.ok)
      .catch(() => false);
    if (healthy) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`The vault did not answer ${HEALTH_URL} within a minute.`);
}
