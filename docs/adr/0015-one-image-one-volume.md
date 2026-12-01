# 15. One image on GHCR, one data volume, behind Cloudflare Tunnel

- Status: Accepted
- Date: 2026-12-01

## Context

The first target is TrueNAS SCALE's "Install via YAML", and any Docker host should work the same way. Remote access goes through a Cloudflare Tunnel already running on the server.

## Decision

Ship one multi-stage Docker image, built on the official Bun image (Debian slim) with Tesseract, poppler and libheif added, running as a non-root user with a health check. Release tags publish it to GitHub Container Registry for amd64 and arm64. All data lives in one `/data` volume. Nothing in the app is tunnel-specific: cloudflared forwards a subdomain to the container's port.

## Consequences

- Installing is pasting one compose file; updating is pulling a newer image.
- No secret has to be configured: the auth secret is generated into `/data`.
- Each upload request stays under Cloudflare's 100 MB cap (95 MB per file).
