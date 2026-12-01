# 17. A plain-HTTP local address beside the public HTTPS one; Secure cookies only on HTTPS

- Status: Accepted
- Date: 2026-12-01

## Context

At home, uploads are faster and stay off the internet when the browser opens the server's local address directly, over plain HTTP. From outside, the vault is reached over HTTPS through Cloudflare.

## Decision

Accept both addresses. Better Auth runs with `useSecureCookies: false`, and a small middleware adds `Secure` to cookies on requests that arrived over HTTPS, and sends HSTS there. Better Auth gets no fixed base URL, so its origin check compares each request with the address it was sent to and passes on either one; in front of it, the API refuses requests addressed to any host other than `PUBLIC_URL`, `LOCAL_URL` or `localhost`. Each address keeps its own sign-in. One 95 MB per-file limit applies everywhere.

## Consequences

- On the home network the session cookie travels unencrypted, which the trusted-home threat model accepts.
- Local DNS and a local certificate could later give one HTTPS address everywhere, with no app change.
