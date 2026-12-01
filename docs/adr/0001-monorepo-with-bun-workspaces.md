# 1. Monorepo with Bun workspaces

- Status: Accepted
- Date: 2026-12-01

## Context

The server and the web app share the API contract, a component library and test fixtures. Keeping them in separate repositories would mean publishing internal packages or copying code. The repository is small: two apps and a few shared packages.

## Decision

One repository with Bun workspaces: `apps/server`, `apps/web`, and `packages/contract`, `packages/ui`, `packages/fixtures`. No pnpm and no Turborepo; `bun run --filter` runs scripts across workspaces. A folder becomes a package only when two consumers share it. Packages ship TypeScript source with no build step of their own.

## Consequences

- One install, one lockfile, one pull request for a change that touches the contract and both apps.
- Bun's isolated installs give each package only the dependencies it declares.
- Import rules between packages are enforced by Biome and TypeScript project references rather than by publishing.
- No task caching; with this few packages, the full check runs in seconds.
