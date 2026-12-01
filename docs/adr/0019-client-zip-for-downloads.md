# 19. client-zip to stream a document's files as one ZIP

- Status: Proposed
- Date: 2026-12-01

## Context

A document can hold up to 50 files, and downloading them one at a time is tedious. The vault should hand them over as one ZIP named after the document, without holding the whole archive in memory or writing it to disk first on a small home server. Bun has no ZIP writer of its own.

## Decision

`GET /api/documents/:id/files.zip` streams the files through client-zip, pinned to an exact version. It writes a stored ZIP (no compression, since PDFs and photos are already compressed) straight from each file on disk to the response. Two files with the same name get " (2)" and so on, so none is lost when the archive is opened.

## Consequences

- Memory stays flat whatever the size of the files, and the download starts at once.
- client-zip is small, has no dependencies and runs on web streams, which Bun and Hono use already.
- The archive is a little larger than a compressed one would be, which hardly matters for files that are compressed already.
