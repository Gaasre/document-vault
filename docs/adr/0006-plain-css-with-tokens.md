# 6. Plain CSS with tokens, CSS Modules and layers; no Tailwind

- Status: Accepted
- Date: 2026-12-01

## Context

The maintainer wanted no Tailwind and a look that does not feel stock. ui-sdk renders no styles and exposes state as `data-*` attributes.

## Decision

Style with plain CSS: design tokens as custom properties in `packages/ui/src/styles/tokens.css`, one CSS Module per component, and cascade layers declared once as `@layer reset, ui-sdk, base, components, app;`. ui-sdk's optional `web.css` is not imported. Colors use `light-dark()`, so one token serves both themes, and `data-theme` on the root element overrides the system setting.

## Consequences

- No runtime styling cost and no utility-class vocabulary to learn.
- Components use only token names; the design pass changes values, not components.
- The web build targets 2024-era browsers so `light-dark()` ships as is rather than being rewritten into media queries.
