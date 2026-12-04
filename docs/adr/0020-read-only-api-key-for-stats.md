# 0020. A read-only API key for dashboard stats

- Status: Proposed
- Date: 2026-12-04

## Context

Self-hosters put their services on a home dashboard such as Homepage, which polls each one every minute or so for a few numbers. The vault should show how many documents it holds, how much space they take, what was added lately and what is still being processed. A dashboard cannot sign in with a password and a cookie, and an oRPC procedure needs the RPC encoding and a CSRF header, which dashboards do not send.

The admin should be able to see the key again and copy it at any time, not only once when it is made, so it cannot be kept as a plain hash. It must open nothing but these numbers.

## Decision

One plain route, `GET /api/stats`, answers JSON to a request that carries `Authorization: Bearer <key>`. Only that route reads the header; every other route and procedure still needs a session, so the key reads nothing else.

There is one key, and only the admin sees it, copies it and regenerates it, in Settings. The database keeps a random seed, not the key: the key is an HMAC of the seed under the auth secret in `secret.key`, worked out again whenever it is shown or checked, and compared in constant time. A copy of the database alone does not give the key away, and a new seed makes a new key, which stops the old one at once.

The route is mounted before the check that a request is addressed to `PUBLIC_URL` or `LOCAL_URL`, because dashboards often call the vault by its container name or IP address. That check keeps out DNS rebinding, and a page rebound to the vault still cannot read the stats without the key.

The numbers come from a few small aggregate queries, a few milliseconds for tens of thousands of documents, so the route caches nothing.

## Consequences

- A dashboard needs only the address and the key.
- Losing `secret.key` changes the key, as it already signs everyone out.
- A key with more rights, or one key per dashboard, would need a table of keys with their scopes; this one row does not grow into that.
- The days in the stats follow the server's time zone, so a household that wants its own sets `TZ` on the container.
