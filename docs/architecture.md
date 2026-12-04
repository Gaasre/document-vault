# Architecture

Document Vault is one Docker container: a Hono server on Bun that serves a Solid 2 single-page app, a typed oRPC API and a background worker, with SQLite and plain files in one data folder. The reasons behind each choice are in the [decision records](adr/).

```
Browser ──HTTPS──▶ Cloudflare ──▶ cloudflared on the server ──HTTP──┐
Browser at home ──────────────── plain HTTP, local address ─────────┤
                                                                    ▼
                         ┌──────────── one container, one Bun process ────────────┐
                         │  Hono: web app files · /rpc (oRPC) · /api byte routes  │
                         │  worker: OCR and previews, one job at a time           │
                         │  tesseract, poppler, heif-convert as child processes   │
                         └────────────────────────────┬───────────────────────────┘
                                                      ▼
                                 /data: vault.db (SQLite) · originals/ · derived/
```

## Stack

| Layer           | Choice                                                           | Why                                                                                         |
| --------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Language        | TypeScript, strict                                               | One language for contract, server and web                                                   |
| Runtime         | Bun 1.4                                                          | Runs TypeScript directly, has SQLite built in, one tool for install, workspaces and scripts |
| HTTP server     | Hono 4                                                           | Small, web-standard Request and Response, in-process tests with `app.request()`             |
| API contract    | oRPC 1.x                                                         | Contract-first, typed errors, OpenAPI from the same contract, Hono adapter                  |
| Validation      | Zod 4                                                            | Standard Schema, shared by oRPC, forms and Drizzle                                          |
| Web framework   | Solid 2 with `@solidjs/router` 2                                 | Fine-grained reactivity; async data, actions and optimistic updates built in                |
| Web build       | Vite 8 with `@solidjs/vite-plugin` 3                             | The official Solid 2 toolchain                                                              |
| Headless UI     | `@ui-sdk/solid` and `@ui-sdk/core`, pinned beta                  | Accessible keyboard, focus, popup and drag behavior with no styles of its own               |
| Styling         | Plain CSS: custom-property tokens, CSS Modules, cascade layers   | No Tailwind, no runtime cost, nothing that looks stock                                      |
| Database        | SQLite through `bun:sqlite`, Drizzle ORM, drizzle-kit migrations | One file, tiny memory use, no second container                                              |
| Search          | SQLite FTS5                                                      | Built into SQLite, ranks results, handles prefixes                                          |
| Text and OCR    | poppler-utils, Tesseract 5 with eng, fra, deu and ara            | Standard open-source tools in the image                                                     |
| Images          | sharp for resizing and WebP, libheif for HEIC                    | sharp's prebuilt binaries do not decode HEIC                                                |
| Auth            | Better Auth with its admin plugin                                | Password hashing, sessions and rate limiting we do not have to own                          |
| Monorepo        | Bun workspaces                                                   | No pnpm and no Turborepo; `bun run --filter` is enough                                      |
| Lint and format | Biome                                                            | One fast tool instead of ESLint plus Prettier                                               |
| Type checking   | `tsc --build` with project references                            | Bun strips types without checking them                                                      |
| Tests           | `bun test`, Vitest, Playwright                                   | See [Testing](#testing)                                                                     |
| Shipping        | One image on GitHub Container Registry, one compose file         | TrueNAS "Install via YAML" and any Docker host                                              |

## Repository layout

```
apps/
  server/      Hono on Bun: API, byte routes, worker, serves the built web app
  web/         Solid 2 single-page app, built by Vite
packages/
  contract/    oRPC contract and Zod schemas, shared by server and web
  ui/          our component library on ui-sdk, tokens and global CSS
  fixtures/    generated fake documents for tests
e2e/           Playwright tests against a running vault
docs/          this file, product scope and decision records
scripts/       repository checks, such as the no-documents guard
```

A folder becomes a package only when two consumers share it; everything else lives inside its app. Packages ship TypeScript source with no build step: Vite compiles them into the web app, and Bun runs the server's TypeScript directly.

**Import rules**, checked by Biome (`noRestrictedImports`) and TypeScript project references:

- `web` imports `contract` and `ui`. `server` imports `contract`. Nothing imports from `apps/*`.
- `contract` holds schemas and procedure shapes only, so the browser bundle stays small.
- Only `packages/ui` imports `@ui-sdk/*`. A breaking ui-sdk beta then touches one package.
- Packages are imported through their public `index.ts`; no deep imports into another package.

## Server

The server is split by feature, not by layer. Each module in `src/modules/<feature>/` owns its tables, its use cases and its slice of the API. `src/platform/` wraps the outside world (database, files, logger, child processes) and holds no business rules.

| File           | Job                                                            | May import                                      |
| -------------- | -------------------------------------------------------------- | ----------------------------------------------- |
| `*.router.ts`  | Implements the module's part of the contract                   | Its own service, auth guards                    |
| `*.service.ts` | The use cases, as plain functions that take their dependencies | Its own repo, other modules' services, platform |
| `*.repo.ts`    | Drizzle queries for the module's own tables                    | `platform/db`                                   |
| `*.tables.ts`  | The Drizzle tables the module owns                             | `drizzle-orm`                                   |
| `*.test.ts`    | Behavior through `createApp`, not through internals            | Anything                                        |

SQL migrations live in `apps/server/migrations`. After changing a `*.tables.ts` file, `bun run db:generate` (in `apps/server`) writes the next one with drizzle-kit, and the server applies it on start. Migrations run with foreign keys off and are checked with `PRAGMA foreign_key_check` before they commit: drizzle-kit drops a column by rebuilding its table, and dropping a table with foreign keys on would delete every row that points at it.

Modules talk to each other only through services. Wiring is plain function arguments in `createApp(deps)`, with no dependency-injection container. `main.ts` reads the configuration, checks the data folder and starts `Bun.serve`. `createApp` also returns the background work, the job worker and an hourly sweep of unclaimed uploads, which `main.ts` starts and tests drive by hand.

## API

The API is written once, in `packages/contract`, as an oRPC contract with Zod schemas. The server implements it and the web app calls it through a typed client, so a renamed field breaks the build, not production. Errors are typed in the contract (`NOT_FOUND`, `CONFLICT`, `FORBIDDEN`, `PAYLOAD_TOO_LARGE`).

Procedure groups: `system`, `setup`, `me`, `persons`, `people` (the admin's People list), `types`, `tags`, `documents` and `apiKey` (the admin's key for the stats route). Documents can be listed, searched and filtered (a page at a time by cursor), counted per filter value (`documents.facets`), read, created, edited one detail at a time (`documents.update`), given more files, reordered and trimmed (`addFiles`, `reorderFiles`, `removeFile`) and deleted (`documents.remove`). Types can be renamed, and removed once no document has them. Every call carries oRPC's `x-csrf-token` header, which a cross-site form cannot send, and the server refuses calls without it.

Bytes do not go through oRPC. Plain Hono routes handle them, because `<img>` tags, caching, range requests and upload progress need ordinary HTTP:

| Route                              | Does                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------ |
| `PUT /api/uploads?name=`           | Streams one file to disk while hashing it; up to `MAX_UPLOAD_MB` (95 MB) |
| `GET /api/files/:id/original`      | Streams the original unchanged, as a download, with range support        |
| `GET /api/documents/:id/files.zip` | Every original of a document in one ZIP, streamed, stored uncompressed   |
| `GET /api/files/:id/pages/:n`      | One page preview as WebP, cached as immutable                            |
| `GET /api/files/:id/thumb`         | The small thumbnail for the list                                         |
| `POST /api/auth/sign-in/email`     | Better Auth's sign-in; sets the session cookie                           |
| `POST /api/auth/sign-out`          | Better Auth's sign-out; every other Better Auth route stays closed       |
| `GET /api/stats`                   | The vault's numbers for a home dashboard, with the API key (see below)   |
| `/rpc/*`                           | The oRPC handler                                                         |
| `GET /healthz`                     | Health check for Docker                                                  |

Adding a document takes two steps. Each file is uploaded on its own as soon as it is chosen, and the answer gives its id; then `documents.create` saves the details and claims the uploads, in order, in one transaction. Only the member who uploaded a file can claim it, and only files of a saved document are served.

Every other path returns the web app's `index.html`; unknown `/api` and `/rpc` paths return 404.

`GET /api/stats` is for a dashboard such as Homepage that polls the vault, so it is plain JSON behind `Authorization: Bearer <key>`, not a procedure: the number of documents, the size of their originals, how many are still being processed, how many were added on each of the last 7 days (in the server's time zone, `TZ`), the 5 newest with a link to each, and how many tags, types and people there are. Each number is one small query, a few milliseconds even for tens of thousands of documents, so there is no cache. The route answers on any address, not only `PUBLIC_URL` and `LOCAL_URL`, because a dashboard often calls the vault by its container name or IP address, and the key is what protects it ([ADR 20](adr/0020-read-only-api-key-for-stats.md)).

## Web app

A plain Vite single-page app with no server rendering: the vault sits behind sign-in, so there is nothing for search engines. It is organized by feature in `src/features/<feature>/`, each with its routes, components and one `*.data.ts` for reads and writes. Features never import each other.

| Route            | Screen                                                        |
| ---------------- | ------------------------------------------------------------- |
| `/setup`         | Create the admin account (fresh install only)                 |
| `/sign-in`       | Email and password                                            |
| `/`              | Library: search box, filters and the list, newest added first |
| `/new`           | Upload: drop files, order them, fill in the details           |
| `/documents/:id` | Viewer, details and edit                                      |
| `/settings`      | The People list and the API key, for the admin                |
| `/_ui`           | Component catalog, development builds only                    |

Search text and filters live in the URL (`?q=&person=&type=&tag=&year=`). Reads are async memos over the client inside `<Loading>` boundaries; `isPending()` dims old results instead of flashing a spinner; writes are `action()` generators followed by `refresh()`; reordering and editing use `createOptimisticStore`. Uploads use `XMLHttpRequest` for progress events.

## Component library and motion

`packages/ui` is our own component library. ui-sdk supplies the behavior (keyboard, focus, ARIA, popups, drag and drop) and renders no styles; we supply every pixel.

- One folder per component: the component, its CSS Module, its test and an `index.ts`.
- Components expose our own small API, not ui-sdk's parts one for one. Apps never see ui-sdk.
- Styles target ui-sdk's `data-slot` and state attributes (`data-pressed`, `data-disabled`, `data-pending`), never generated ids, and use only the tokens in `src/styles/tokens.css`.
- ui-sdk's `web.css` is not imported. The global stylesheet declares `@layer reset, ui-sdk, base, components, app;` so our styles win over ui-sdk's few behavioral rules.
- Motion is CSS: transitions on ui-sdk's `data-starting-style` and `data-ending-style`, the View Transitions API for page changes, `@starting-style` for new rows. Durations and easings are tokens that drop to zero under `prefers-reduced-motion`.

The look and feel is a separate design pass; the token names are fixed, and their values are neutral placeholders until then.

## Data and storage

About a dozen SQLite tables, plus Better Auth's four (`user`, `session`, `account`, `verification`): `person`, `doc_type`, `document`, `document_person`, `tag`, `document_tag`, `file`, `file_text`, `job`, `document_search` (FTS5), `api_key` and `instance`. Ids are UUIDv7 text, times are UTC milliseconds, and a document's own date is a plain calendar date. SQLite runs in WAL mode with foreign keys on.

All app data lives under one mounted folder:

```
/data
├─ vault.db              SQLite database (plus -wal and -shm)
├─ vault.db.bak-<ver>    Copy taken just before a migration
├─ secret.key            Auth secret, generated on first start
├─ originals/ab/<id>     Original bytes, sharded by the id's last two characters; never changed
├─ derived/<id>/         page-<n>.webp and thumb.webp (rebuildable)
└─ staging/<id>          Uploads still arriving
```

Files on disk are named by id only. The database plus `originals/` is everything that cannot be rebuilt. An upload is written to `staging/`, synced to disk and moved into `originals/` once complete, with a `file` row that belongs to no document yet. Saving a document only updates rows, so nothing moves on disk at that moment. Uploads no document claims within a day are removed, row and bytes, and so are pieces of uploads a restart cut off. Deleting a document or one of its files removes the rows first, in one transaction, then the original and its previews: there is no bin.

## Processing and search

After a document is saved, its title, persons, type and tags are searchable at once; the text inside its files joins the index when background jobs finish. A PDF's own text layer is read first (`pdftotext`), and a page with fewer than 20 letters and digits of its own, such as a scan, is drawn at 300 dots per inch and read by Tesseract. Photos are always read by Tesseract, turned upright from their EXIF orientation first. Tesseract runs on one thread with the languages in `OCR_LANGS`. The text is kept per file in `file_text`, apart from the `file` row so listing files never loads it. Jobs live in a SQLite table and run in-process, one at a time; a failed step is retried three times with a growing delay (30 seconds, 5 minutes, 30 minutes), and the original stays downloadable either way.

Previews are a job per file. poppler draws each page of a PDF and libheif decodes a HEIC photo; sharp then turns pages and photos into WebP images 1,600 pixels wide, plus a 480-pixel thumbnail of the first page, turning photos upright from their EXIF orientation. The pages appear in the viewer once the job is done; until then the page asks again every two seconds.

One FTS5 row per document holds its title, tags, persons, type and file text. Every word must match and the last one matches as a prefix. BM25 ranks title and tag matches above deep OCR matches; without search words the list stays newest first. The same `normalizeText()` runs on indexed text and queries: lowercase, strip accents and Arabic short vowels, and write ß, ligatures, Arabic letter variants and Arabic-Indic digits one way. Filters for person, type, tag and year are plain SQL beside the match, and `documents.facets` counts each filter's values as if that filter were off. A document can belong to several persons (`document_person`): it shows under each of them and counts once for "Everyone".

The documents module keeps the index, as it owns everything the index is made of. It rewrites a document's row when the document is saved, when the text of one of its files has been read and when one of its persons is renamed; the server rebuilds the whole index on start when it holds a different number of documents, as after the upgrade that added search. A result found inside a file carries a snippet: the words around the first match, cut from the original text so it keeps its case and accents.

## Auth and access

Better Auth owns passwords and sessions; our code owns the household rules. Every procedure and file route requires a session, except `setup.status` and `setup.createAdmin` (and the public `system.info`), and `GET /api/stats`, which takes the API key instead.

- **First run.** While no user exists, the web app shows `/setup`; `setup.createAdmin` checks again for zero users, and a partial unique index on `user.role` lets the database hold only one admin, so two racing setups cannot both win. The new admin is signed in straight away.
- **People and accounts.** There is one list of people. A person is who documents belong to, and may also sign in: `person.user_id` links them to exactly one Better Auth user. The admin adds people, lets them sign in or stops it, sets new passwords for those who forgot theirs and removes people, through Better Auth's admin plugin for the account side. Everyone, the admin included, changes their own password with `me.changePassword`, which needs the current one and signs out their other devices. Stopping sign-in deletes the user and keeps the person and their documents; a person who still has documents cannot be removed. Public sign-up is off, and no endpoint changes roles.
- **Sessions** are stored in the database and carried by an HttpOnly, SameSite=Lax cookie, marked `Secure` when the request came over HTTPS.
- **Sign-ins** are rate limited per client IP: ten attempts a minute, after which the server answers 429 with the seconds to wait. Behind Cloudflare the client IP and HTTPS come from Cloudflare's headers, trusted only when `TRUST_PROXY=cloudflare`.
- **Two addresses.** The vault answers on the public HTTPS address (`PUBLIC_URL`) and on a plain-HTTP local address at home (`LOCAL_URL`). Each keeps its own sign-in. Better Auth has no fixed base URL: each request is checked against the origin it was sent to. When either address is set, `/api` and `/rpc` refuse requests addressed to any other host (421) except `localhost`, which keeps DNS rebinding out.
- **API key.** The admin makes one key in Settings, sees it again and copies it whenever needed, and regenerates it, which stops the old one at once. It reads `GET /api/stats` and nothing else: no session guard looks at the `Authorization` header. The key is not stored. The database holds a random seed, and the key is an HMAC of that seed under the auth secret in `secret.key`, so a copy of the database alone does not give it away.
- **Serving files safely.** Originals download by default; only PDFs and images open inline, with `nosniff` and a sandboxing CSP. Every response carries a strict CSP (own origin only) and `frame-ancestors 'none'`.

## Deployment

One image, one process, one volume. The multi-stage `Dockerfile` builds the web app, installs only the server's production dependencies, and runs on the official Bun image (Debian slim) with Tesseract, poppler and libheif added, as a non-root user, with a `HEALTHCHECK` on `/healthz`. A release tag builds it for amd64 and arm64 and pushes it to GitHub Container Registry. Self-hosters run [compose.yaml](../compose.yaml) on any Docker host; [install.md](install.md) covers TrueNAS SCALE and Cloudflare Tunnel.

Updates are a pull and a restart. On start the server copies the database, runs pending migrations in a transaction, and only then accepts requests.

## Testing

Tests drive the app through what users and clients see, never through module internals.

| Seam              | What plugs in                                                                                                                                   | Used by                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `createApp(deps)` | A real SQLite database in memory, migrated like production, and a temporary data folder; the typed oRPC client calls `app.request()` in-process | Most server tests, with `bun test`                                                |
| `TextTools`       | The real Tesseract and poppler, or a fake that returns known text                                                                               | Fast everyday tests; the real tools' tests run where they are installed, as in CI |
| `PreviewTools`    | The real poppler and libheif, or a fake that writes blank pages                                                                                 | Fast everyday tests; the real tools' tests run where they are installed, as in CI |
| The browser       | Playwright against the built Docker image, filled from generated fixtures                                                                       | End-to-end flows                                                                  |

Components are tested with Vitest, `@solidjs/testing-library` and ui-sdk's testing kit. The web app's tests render the whole app, router included, against an in-memory fake of the API (`src/test/fake-api.ts`) that keeps the server's household rules. End-to-end tests share one admin session from a setup project, because the sign-in rate limit counts every test's sign-ins together. The core end-to-end test uploads a scan the browser draws, searches for a word that exists only inside its pixels, finds it, downloads it, and checks the bytes match.

CI runs on every push and pull request: gitleaks over the full history, the no-documents check, Biome, `tsc --build`, all unit tests, the Docker build, then Playwright against that image.
