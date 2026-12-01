# 4. Data layer on Solid 2's built-in async, no TanStack Query

- Status: Accepted
- Date: 2026-12-01

## Context

The app reads lists, filters and documents, and writes edits and reorders. Libraries like TanStack Query add caching and mutation helpers, but Solid 2 now has async memos, `<Loading>`, `isPending`, actions, `refresh` and optimistic stores in its core.

## Decision

Use Solid 2's built-in primitives over the typed oRPC client: async memos for reads, `action()` generators plus `refresh()` for writes, `createOptimisticStore` for reordering and editing. Each feature keeps its reads and writes in one `*.data.ts` file.

## Consequences

- No cache library to learn or keep in sync with Solid's scheduler.
- Search state lives in the URL, so back, reload and shared links work without client caching.
- If caching across screens becomes a need, it is added to the feature's data file, not everywhere.
