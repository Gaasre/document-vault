# 12. PDF text layer first, Tesseract OCR as fallback; jobs in a SQLite table

- Status: Accepted
- Date: 2026-12-01

## Context

Bank and payroll PDFs usually carry real text; photos and scans do not. OCR is slow and uses CPU, and the household server runs other apps.

## Decision

Read a PDF's own text layer with poppler first, and run Tesseract only on pages without text. OCR uses English, French, German and Arabic on every page (to revisit if it proves slow). Background work lives in a `job` table and runs in-process, one job at a time. A failed step is retried three times with a growing delay, then the file is marked failed.

## Consequences

- Most PDFs are processed fast and exactly.
- No queue service; jobs survive restarts.
- A failed file stays downloadable.
