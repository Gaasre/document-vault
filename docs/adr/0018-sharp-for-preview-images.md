# 18. sharp for preview images, poppler and libheif as child processes

- Status: Proposed
- Date: 2026-12-01

## Context

[0013](0013-page-image-previews.md) turns every page of a PDF and every photo into WebP images. Something has to draw PDF pages, decode HEIC, turn phone photos upright from their EXIF orientation, flatten transparency onto white, resize and encode WebP, on amd64 and arm64, with memory that stays flat on a small home server.

## Decision

poppler's `pdftoppm` draws PDF pages and libheif's `heif-dec` (or the older `heif-convert`) decodes HEIC, both as child processes with a time limit, writing PNG files to a working folder. sharp, pinned to an exact version, then rotates, flattens, resizes and encodes each image to WebP: pages 1,600 pixels wide and a 480-pixel thumbnail of the first page. sharp runs with one thread and no cache, since previews run one job at a time beside the web server.

The tools sit behind a small `PreviewTools` seam, so everyday tests use a fake that writes blank pages, and the real tools' tests run wherever they are installed, as in CI and the image.

## Consequences

- sharp ships prebuilt libvips binaries for Linux on amd64 and arm64, so the image needs no compiler and installs it with `--ignore-scripts`.
- The image adds poppler and libheif with its HEIC decoder plugin, which Debian only recommends and so must be named.
- A crash or hang in a tool fails one job, which is retried, and never takes the server down.
- Upgrading sharp is a deliberate change: its version is exact, and the end-to-end test checks the images decode in a browser.
