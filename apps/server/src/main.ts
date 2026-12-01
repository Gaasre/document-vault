import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app";
import { type Config, ConfigError, loadConfig } from "./config";
import { ensureWritableDataDir } from "./platform/data-dir";
import { migrateDatabase, openDatabase } from "./platform/db";
import { createLogger } from "./platform/logger";
import { createPreviewTools, missingPreviewTools } from "./platform/preview-tools";
import { loadOrCreateSecret } from "./platform/secret";
import { createTextTools, missingTextTools } from "./platform/text-tools";

const config = loadOrExit();
const logger = createLogger(config.logLevel);

await ensureWritableDataDir(config.dataDir).catch(exitWith("The data folder is not usable"));

// Upgrade the database before accepting any request (ADR 10).
const db = openDatabase(join(config.dataDir, "vault.db"));
try {
  const result = migrateDatabase(db, {
    migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)),
    backupPath: join(config.dataDir, `vault.db.bak-${config.version}`),
  });
  if (result.applied > 0) logger.info("upgraded the database", { ...result });
} catch (error) {
  exitWith("The database upgrade failed and was rolled back. The vault did not start")(error);
}

const authSecret = await loadOrCreateSecret(config.dataDir).catch(exitWith("The auth secret is not usable"));

const missingTools = missingPreviewTools();
if (missingTools.length > 0) {
  logger.warn("previews will fail until these tools are installed", { missing: missingTools });
}
const missingReaders = missingTextTools();
if (missingReaders.length > 0) {
  logger.warn("reading text will fail until these tools are installed", { missing: missingReaders });
}

const { app, background } = createApp({
  version: config.version,
  logger,
  db,
  dataDir: config.dataDir,
  maxUploadBytes: config.maxUploadBytes,
  previewTools: createPreviewTools(),
  textTools: createTextTools(config.ocrLanguages),
  authSecret,
  allowedOrigins: allowedOrigins(config),
  trustProxy: config.trustProxy,
  webDir: fileURLToPath(new URL("../../web/dist", import.meta.url)),
});

const server = Bun.serve({
  port: config.port,
  // Bun refuses bodies over 128 MB by default; the upload route enforces the vault's own limit.
  maxRequestBodySize: config.maxUploadBytes + 1024 * 1024,
  fetch: (request, server) => app.fetch(request, { socketAddress: server.requestIP(request)?.address }),
});

background.start();

logger.info("Document Vault is listening", {
  port: server.port,
  version: config.version,
  dataDir: config.dataDir,
  addresses: allowedOrigins(config),
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    logger.info("shutting down", { signal });
    await server.stop();
    await background.stop();
    db.$client.close();
    process.exit(0);
  });
}

function allowedOrigins(config: Config): string[] {
  return [config.publicUrl, config.localUrl].filter((origin) => origin !== undefined);
}

function exitWith(message: string) {
  return (error: unknown): never => {
    logger.error(message, { error: error instanceof Error ? error.message : String(error) });
    process.exit(1);
  };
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
