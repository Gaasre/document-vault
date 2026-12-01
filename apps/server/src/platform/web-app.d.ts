import { Hono } from "hono";
/**
 * Serves the built web app: hashed assets are cached for a year, and every
 * other path gets index.html so the client-side router can take over.
 */
export declare function webAppRoutes(webDir: string): Hono;
