# 11. Search with SQLite FTS5 and one shared normalize step

- Status: Accepted
- Date: 2026-12-01

## Context

People search by title, tag and words inside scans, in English, French, German and Arabic, and expect results while typing.

## Decision

Keep one FTS5 row per document with its title, tags, person, type and file text, rewritten by the search module whenever any of them change. Every word must match; the last one matches as a prefix. Rank with BM25, title and tags above OCR text. The same `normalize()` runs on indexed text and queries: lowercase, strip accents and Arabic diacritics, unify Arabic letter variants. Filters are plain SQL joined to the match.

## Consequences

- No search server; queries over a household's documents take milliseconds.
- The index is a pure function of the tables and can be rebuilt with one command.
- `snippet()` shows where a match came from inside a scan.
