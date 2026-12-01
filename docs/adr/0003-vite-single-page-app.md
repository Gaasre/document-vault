# 3. A plain Vite single-page app, served by the Hono server

- Status: Accepted
- Date: 2026-12-01

## Context

The vault sits behind sign-in, so there is nothing for search engines to index and no first-paint race worth a rendering server. SolidStart would add server rendering and a second server runtime.

## Decision

The web app is a plain Vite single-page app (`@solidjs/vite-plugin` 3), with no server rendering. Vite builds it to static files, and the Hono server serves them, answering every non-API path with `index.html`.

## Consequences

- One process serves everything; no Node server beside Bun.
- In development, Vite serves the app with hot reload and proxies `/rpc` and `/api` to the server.
- Hashed assets are cached for a year; `index.html` is never cached.
