# 5. Own component library in packages/ui on ui-sdk

- Status: Accepted
- Date: 2026-12-01

## Context

The app needs accessible comboboxes, dialogs, date fields, drag-and-drop reordering and toasts, with a look of its own. Building that behavior from scratch is slow and easy to get wrong; styled kits look like every other app.

## Decision

`packages/ui` is our own component library built on Vercel Labs' headless UI SDK (`@ui-sdk/solid`, `@ui-sdk/core`, pinned to an exact beta). ui-sdk supplies keyboard, focus, ARIA and popup behavior; we supply every pixel. Components expose our own small API. Only `packages/ui` may import `@ui-sdk/*`, which Biome enforces. A development-only `/_ui` page shows every component in every state.

## Consequences

- A breaking change in the ui-sdk beta touches one package.
- Components are tested with Vitest and ui-sdk's testing kit for keyboard and ARIA behavior.
- The look and feel is designed separately and applied through tokens (ADR 0006).
