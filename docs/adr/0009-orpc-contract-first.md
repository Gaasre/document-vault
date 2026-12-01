# 9. oRPC contract-first API; bytes over plain HTTP routes

- Status: Accepted
- Date: 2026-12-01

## Context

The server and the web app should agree on every request and response at compile time, with typed errors. File uploads and downloads need streaming, range requests, caching and progress events.

## Decision

Write the API once as an oRPC contract with Zod schemas in `packages/contract`. The server implements it (`implement(contract)`), and the web app calls it through a typed client. Bytes go through a few plain Hono routes under `/api` instead: streamed uploads to staging, originals with range support, previews and thumbnails.

## Consequences

- A renamed field breaks the build, not production.
- Typed errors (`NOT_FOUND`, `CONFLICT`, `FORBIDDEN`, `PAYLOAD_TOO_LARGE`) are handled by name in the web app.
- The same contract can produce an OpenAPI document later.
- Uploads keep memory flat and show per-file progress.
