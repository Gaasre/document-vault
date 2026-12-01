import { resolve } from "node:path";
import { z } from "zod";
import { LOG_LEVELS, type LogLevel } from "./platform/logger";

/** Settings read from environment variables. README.md documents each one for self-hosters. */
export interface Config {
  port: number;
  dataDir: string;
  /** Origin of the public HTTPS address, such as https://vault.example.com. */
  publicUrl: string | undefined;
  /** Origin of the plain-HTTP address used at home, such as http://nas.local:8080. */
  localUrl: string | undefined;
  /** Which reverse proxy's headers to trust for the client IP and HTTPS. */
  trustProxy: "cloudflare" | undefined;
  ocrLanguages: string[];
  maxUploadBytes: number;
  logLevel: LogLevel;
  version: string;
}

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid configuration:\n${problems.map((problem) => `  - ${problem}`).join("\n")}`);
    this.name = "ConfigError";
  }
}

/** An unset variable and an empty one mean the same thing, as in a compose file's `KEY: ""`. */
const blankAsUnset = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (typeof value === "string" && value.trim() === "" ? undefined : value), schema);

const origin = (protocols: readonly string[]) =>
  z
    .string()
    .trim()
    .refine((value) => URL.canParse(value), "must be a full URL, such as https://vault.example.com")
    .transform((value) => new URL(value))
    .refine(
      (url) => protocols.includes(url.protocol),
      `must start with ${protocols.map((p) => `${p}//`).join(" or ")}`,
    )
    .refine((url) => url.pathname === "/" && !url.search && !url.hash, "must be an address without a path")
    .transform((url) => url.origin);

const EnvSchema = z.object({
  PORT: blankAsUnset(z.coerce.number().int().min(1).max(65535).default(8080)),
  DATA_DIR: blankAsUnset(z.string().default("./data")),
  PUBLIC_URL: blankAsUnset(origin(["https:"]).optional()),
  LOCAL_URL: blankAsUnset(origin(["http:", "https:"]).optional()),
  TRUST_PROXY: blankAsUnset(z.enum(["cloudflare"]).optional()),
  OCR_LANGS: blankAsUnset(
    z
      .string()
      .regex(/^[a-z_]+(\+[a-z_]+)*$/, "must be Tesseract language codes joined by +, such as eng+fra")
      .default("eng+fra+deu+ara"),
  ),
  MAX_UPLOAD_MB: blankAsUnset(z.coerce.number().int().min(1).default(95)),
  LOG_LEVEL: blankAsUnset(z.enum(LOG_LEVELS).default("info")),
  APP_VERSION: blankAsUnset(z.string().default("dev")),
});

export function loadConfig(env: Record<string, string | undefined>): Config {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`));
  }
  const vars = parsed.data;
  return {
    port: vars.PORT,
    dataDir: resolve(vars.DATA_DIR),
    publicUrl: vars.PUBLIC_URL,
    localUrl: vars.LOCAL_URL,
    trustProxy: vars.TRUST_PROXY,
    ocrLanguages: vars.OCR_LANGS.split("+"),
    maxUploadBytes: vars.MAX_UPLOAD_MB * 1024 * 1024,
    logLevel: vars.LOG_LEVEL,
    version: vars.APP_VERSION,
  };
}
