# Contributing

Thanks for helping. Document Vault is small on purpose: a household document vault that stays simple to run and simple to read. This guide covers setup, the rules for this public repository, and how changes are made.

## The rules for this public repository

Anything pushed here is public forever, even after it is deleted. So:

- **Never commit real documents.** No scans, photos, PDFs or office files of real papers, not even blurred or cropped. Tests use fake documents from `packages/fixtures`.
- **Never commit secrets.** Only `.env.example` with placeholders.
- **Never include personal data** in code, tests, docs, screenshots, issues, pull requests or commit messages: no real names, addresses, IBANs, ID or tax numbers, phone numbers, emails, or the address, hostname or folder paths of a real server. Screenshots come only from a demo instance filled with fake data.
- **Never commit app data**: the data folder, databases, uploads, previews or logs.

Machines check this: a pre-commit hook runs [gitleaks](https://github.com/gitleaks/gitleaks) and `scripts/check-no-documents.ts`, CI runs both again, and GitHub push protection blocks known secret formats. Please don't bypass them with `--no-verify`.

If something slips through anyway, follow "If something sensitive was committed" in [SECURITY.md](SECURITY.md).

## Setup

You need [Bun](https://bun.sh) 1.4 or later, [gitleaks](https://github.com/gitleaks/gitleaks#installing) for the pre-commit hook, and Node.js 22.12 or later plus Docker (or Podman) for the end-to-end tests.

```sh
bun install          # installs dependencies and enables the git hooks
cp .env.example .env # optional: local settings
bun run dev          # server on :8080, web app with hot reload on http://localhost:5173
```

In development, the component catalog lives at http://localhost:5173/_ui.

## Checks

| Command             | What it does                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `bun run lint`      | Biome lint and format check (`bun run format` fixes)                                                                        |
| `bun run typecheck` | `tsc --build` over every project                                                                                            |
| `bun run test`      | `bun test` for server, contract, fixtures and scripts; Vitest for web and ui                                                |
| `bun run e2e`       | Builds the Docker image, starts a fresh vault from it, then runs Playwright (`bunx playwright install chromium` once first) |
| `bun run verify`    | Lint, types, tests and the file check, as CI runs them                                                                      |

## How the code is organized

[docs/architecture.md](docs/architecture.md) explains the structure, and [docs/adr/](docs/adr/) records why each choice was made. [AGENTS.md](AGENTS.md) has the short version, including the import rules that Biome and TypeScript enforce.

## Making a change

1. Check the scope. v1 is deliberately small; items on the PRD's "out of scope" list need a decision before code.
2. Branch from `main` and keep the change focused.
3. Add or update tests that go through the public seams: `createTestApp()` for the server, the rendered DOM for components, Playwright for whole flows. Test only what a regression would break, one behavior per test; test code should stay well smaller than the code it covers.
4. Run `bun run verify`.
5. Open a pull request and fill in the template. Give it a short title that names the change, and keep the description short and plain: what changed, why, and how you checked it. Pull requests are merged with squash.

A structural change, such as a new dependency, package or pattern, comes with a short decision record in `docs/adr/` (copy `docs/adr/template.md`).
