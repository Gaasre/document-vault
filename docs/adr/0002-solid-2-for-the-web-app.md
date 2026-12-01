# 2. Solid 2 for the web app

- Status: Accepted
- Date: 2026-12-01

## Context

The web app needs to feel fast and modern on phones and laptops, with async data, optimistic updates and smooth transitions. The maintainer wanted Solid over React.

## Decision

Use Solid 2.0 with `@solidjs/web` and `@solidjs/router` 2.

## Consequences

- Fine-grained reactivity without a virtual DOM; async data, actions and optimistic stores are built into the core.
- Solid 2 is new: AI tools and older tutorials often suggest Solid 1 or React patterns. `AGENTS.md` points to Solid's own cheatsheet.
- It is a requirement of ui-sdk's Solid package (ADR 0005).
