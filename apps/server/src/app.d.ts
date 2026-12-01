import { Hono } from "hono";
import type { Logger } from "./platform/logger";
export interface AppDeps {
  version: string;
  logger: Logger;
  /** Folder of the built web app. Left out in development, where Vite serves it. */
  webDir?: string | undefined;
}
/**
 * Builds the whole HTTP app from its dependencies. main.ts calls it with real
 * ones; tests call it with temporary ones and send requests with app.request().
 */
export declare function createApp(deps: AppDeps): Hono;
