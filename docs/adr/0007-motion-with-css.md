# 7. Motion with CSS transitions and View Transitions; no JavaScript animation library

- Status: Accepted
- Date: 2026-12-01

## Context

The maintainer wants a lively interface with animations, while the app stays light.

## Decision

Animate with CSS only. Popups, dialogs and toasts transition on ui-sdk's `data-starting-style` and `data-ending-style` attributes, which keep content mounted until the exit ends. Page changes use the View Transitions API through one helper, with a shared `view-transition-name` from a thumbnail to the viewer. New rows fade in with `@starting-style`. Durations and easings are tokens.

## Consequences

- No animation library in the bundle.
- `prefers-reduced-motion: reduce` sets every duration token to zero in one place.
- Browsers without View Transitions change pages instantly.
