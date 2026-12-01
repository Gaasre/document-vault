import { stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { Hono } from "hono";

/**
 * Serves the built web app: hashed assets are cached for a year, and every
 * other path gets index.html so the client-side router can take over.
 */
export function webAppRoutes(webDir: string): Hono {
  const root = resolve(webDir);
  const indexFile = resolve(root, "index.html");
  const app = new Hono();

  app.get("*", async (c) => {
    const filePath = safeResolve(root, c.req.path);

    if (filePath && (await isFile(filePath))) {
      const immutable = c.req.path.startsWith("/assets/");
      return new Response(Bun.file(filePath), {
        headers: { "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache" },
      });
    }

    return new Response(Bun.file(indexFile), {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" },
    });
  });

  return app;
}

/** The file a URL path points to, or undefined when it is malformed or leaves the root. */
function safeResolve(root: string, urlPath: string): string | undefined {
  try {
    const filePath = resolve(root, `.${decodeURIComponent(urlPath)}`);
    return filePath.startsWith(root + sep) ? filePath : undefined;
  } catch {
    return undefined;
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}
