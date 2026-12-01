export declare const LOG_LEVELS: readonly ["debug", "info", "warn", "error"];
export type LogLevel = (typeof LOG_LEVELS)[number];
type Fields = Record<string, unknown>;
export interface Logger {
  debug(message: string, fields?: Fields): void;
  info(message: string, fields?: Fields): void;
  warn(message: string, fields?: Fields): void;
  error(message: string, fields?: Fields): void;
}
/** One JSON object per line on stdout, which `docker logs` and TrueNAS show as is. */
export declare function createLogger(level: LogLevel, write?: (line: string) => void): Logger;
/** A logger that drops everything, for tests. */
export declare const silentLogger: Logger;
