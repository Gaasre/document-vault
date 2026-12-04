# Decision records

Each file records one architectural decision: the context, what was decided, and what follows from it. All of these were accepted on 1 December 2026, before the first line of code. [../architecture.md](../architecture.md) describes the result.

| ADR                                             | Decision                                                                             | Status   |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ | -------- |
| [0001](0001-monorepo-with-bun-workspaces.md)    | Monorepo with Bun workspaces                                                         | Accepted |
| [0002](0002-solid-2-for-the-web-app.md)         | Solid 2 for the web app                                                              | Accepted |
| [0003](0003-vite-single-page-app.md)            | A plain Vite single-page app, served by the Hono server                              | Accepted |
| [0004](0004-data-layer-on-solid-async.md)       | Data layer on Solid 2's built-in async, no TanStack Query                            | Accepted |
| [0005](0005-own-component-library-on-ui-sdk.md) | Own component library in packages/ui on ui-sdk                                       | Accepted |
| [0006](0006-plain-css-with-tokens.md)           | Plain CSS with tokens, CSS Modules and layers; no Tailwind                           | Accepted |
| [0007](0007-motion-with-css.md)                 | Motion with CSS transitions and View Transitions; no JavaScript animation library    | Accepted |
| [0008](0008-hono-on-bun.md)                     | Hono on Bun, one process serving HTTP and the worker                                 | Accepted |
| [0009](0009-orpc-contract-first.md)             | oRPC contract-first API; bytes over plain HTTP routes                                | Accepted |
| [0010](0010-sqlite-with-drizzle.md)             | SQLite through bun:sqlite with Drizzle; migrations on start after a backup copy      | Accepted |
| [0011](0011-search-with-fts5.md)                | Search with SQLite FTS5 and one shared normalize step                                | Accepted |
| [0012](0012-text-extraction-and-jobs.md)        | PDF text layer first, Tesseract OCR as fallback; jobs in a SQLite table              | Accepted |
| [0013](0013-page-image-previews.md)             | Page-image previews for every previewable file                                       | Accepted |
| [0014](0014-better-auth-with-setup.md)          | Better Auth with its admin plugin; our own first-run setup                           | Accepted |
| [0015](0015-one-image-one-volume.md)            | One image on GHCR, one data volume, behind Cloudflare Tunnel                         | Accepted |
| [0016](0016-test-seams.md)                      | Tests: bun test and Vitest behind two seams, Playwright on the image                 | Accepted |
| [0017](0017-local-address-beside-public.md)     | A plain-HTTP local address beside the public HTTPS one; Secure cookies only on HTTPS | Accepted |
| [0018](0018-sharp-for-preview-images.md)        | sharp for preview images; poppler and libheif as child processes                     | Proposed |
| [0019](0019-client-zip-for-downloads.md)        | client-zip to stream a document's files as one ZIP                                   | Proposed |
| [0020](0020-read-only-api-key-for-stats.md)     | A read-only API key for dashboard stats                                              | Proposed |

To propose a new decision, copy [template.md](template.md) to the next number and open a pull request. A record is never edited after it is accepted; a later record supersedes it instead.
