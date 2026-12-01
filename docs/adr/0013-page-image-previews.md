# 13. Page-image previews for every previewable file

- Status: Accepted
- Date: 2026-12-01

## Context

Members preview PDFs and photos in phone and desktop browsers before downloading. Embedding a PDF viewer is heavy and inconsistent across browsers; HEIC does not display in most browsers.

## Decision

Render each page of a PDF and each photo to WebP images (and a small thumbnail) in the background, stored under `derived/`. The viewer shows these images; the original is always one click away.

## Consequences

- One preview path for PDF, JPG, PNG and HEIC, the same on every browser.
- Previews are derived data: deleting `derived/` and rerunning the jobs rebuilds them.
- Other formats are stored and downloadable, without a preview.
