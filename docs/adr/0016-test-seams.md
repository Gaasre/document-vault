# 16. Tests: bun test and Vitest behind two seams, Playwright on the image

- Status: Accepted
- Date: 2026-12-01

## Context

Tests should prove behavior, stay fast, and survive refactoring. Server code needs Bun for `bun:sqlite`; Solid components need the Solid compiler that Vitest gets from Vite.

## Decision

Two seams, as high as they go: `createApp(deps)` with a temporary data folder and the typed client calling `app.request()` in-process, and `TextExtractor`, real or fake. Server, contract and fixtures use `bun test`; web and ui use Vitest with `@solidjs/testing-library` and ui-sdk's testing kit. Playwright runs end-to-end tests against the built Docker image. Fixtures are generated fake documents, never real ones.

## Consequences

- Most tests run in milliseconds with no network.
- The core end-to-end test uploads a generated scan, finds it by a word inside it, downloads it and compares the bytes.
- Two test runners, each where it fits.
