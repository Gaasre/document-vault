# 14. Better Auth with its admin plugin; our own first-run setup

- Status: Accepted
- Date: 2026-12-01

## Context

The vault is reachable from the internet, so sign-in must be solid: password hashing, sessions, rate limiting. There is no public sign-up; one admin creates the household's accounts, and the app sends no email.

## Decision

Use Better Auth with its admin plugin and sign-up disabled. Our own `setup.createAdmin` procedure creates the first account once it has checked that no user exists; a partial unique index on the admin role makes the database refuse a second admin, even when two setups race. The admin creates members, sets new passwords for those who forgot theirs and removes accounts; members change their own password with their current one; no endpoint changes roles. Of Better Auth's routes, only sign-in and sign-out are reachable. Sessions live in the database, with no cookie cache.

## Consequences

- We do not own password or session code.
- Exactly one admin, by construction.
- Removing a member ends their sessions at once; their documents stay with the household.
