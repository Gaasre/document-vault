# 8. Hono on Bun, one process serving HTTP and the worker

- Status: Accepted
- Date: 2026-12-01

## Context

The vault runs on a home server beside other apps, so idle memory matters. It needs an HTTP server, a background worker for OCR and previews, and SQLite.

## Decision

Run Hono 4 on Bun 1.4 in a single process that serves HTTP and runs the background worker. Bun runs the TypeScript directly, so the server has no build step. OCR and PDF tools run as short-lived child processes.

## Consequences

- The idle footprint is one Bun process.
- Hono's web-standard Request and Response make in-process tests with `app.request()` easy (ADR 0016).
- Playwright still runs on Node, which Bun does not replace for its test runner.
