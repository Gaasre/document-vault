import { fileURLToPath } from "node:url";
import { createApp } from "./app";
import { ConfigError, loadConfig } from "./config";
import { ensureWritableDataDir } from "./platform/data-dir";
import { createLogger } from "./platform/logger";

const config = loadOrExit();
const logger = createLogger(config.logLevel);

await ensureWritableDataDir(config.dataDir).catch((error: Error) => {
  logger.error(error.message);
  process.exit(1);
});

const webDir = fileURLToPath(new URL("../../web/dist", import.meta.url));
const app = createApp({ version: config.version, logger, webDir });
const server = Bun.serve({ port: config.port, fetch: app.fetch });

logger.info("Document Vault is listening", {
  port: server.port,
  version: config.version,
  dataDir: config.dataDir,
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    logger.info("shutting down", { signal });
    await server.stop();
    process.exit(0);
  });
}

function loadOrExit() {
  try {
    return loadConfig(Bun.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}
