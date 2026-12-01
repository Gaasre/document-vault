/** Docker's HEALTHCHECK: exits 0 when the server answers /healthz, 1 otherwise. */
const port = Bun.env.PORT || "8080";
const response = await fetch(`http://127.0.0.1:${port}/healthz`).catch(() => undefined);
process.exit(response?.ok ? 0 : 1);
