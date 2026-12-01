/**
 * Who sent a request, and how it reached the vault.
 *
 * At home the browser connects directly over plain HTTP. From outside it goes
 * through Cloudflare Tunnel: HTTPS ends at Cloudflare, and the connection the
 * server sees comes from cloudflared on the same machine. The real client IP
 * and scheme are then in Cloudflare's headers, which are trusted only when
 * TRUST_PROXY=cloudflare, because any client could send them.
 */
export interface Client {
  /** The client's IP address, used to rate limit sign-in attempts. */
  ip: string | undefined;
  /** Whether the browser reached the vault over HTTPS, so cookies can be marked Secure. */
  https: boolean;
  /** The origin the browser addressed, such as https://vault.example.com. */
  origin: string;
}

export type TrustProxy = "cloudflare" | undefined;

export function readClient(
  request: Request,
  socketAddress: string | undefined,
  trustProxy: TrustProxy,
): Client {
  const url = new URL(request.url);
  const cloudflareIp = trustProxy === "cloudflare" ? request.headers.get("cf-connecting-ip") : null;
  // Requests at home skip Cloudflare even when it is trusted, and carry none of its headers.
  const viaCloudflare = cloudflareIp !== null;
  const https =
    url.protocol === "https:" || (viaCloudflare && request.headers.get("x-forwarded-proto") === "https");

  return {
    ip: viaCloudflare ? cloudflareIp : socketAddress,
    https,
    origin: `${https ? "https:" : "http:"}//${url.host}`,
  };
}

/**
 * Whether the API answers a request addressed to this origin. The vault answers
 * on PUBLIC_URL and LOCAL_URL, and always on the loopback address of its own
 * machine. With neither set it answers on any address, so a fresh install works
 * before anything is configured. Refusing other host names stops a web page on
 * another site from reaching the vault through DNS rebinding.
 */
export function isAllowedOrigin(origin: string, allowedOrigins: readonly string[]): boolean {
  if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) return true;
  return isLoopback(new URL(origin).hostname);
}

function isLoopback(hostname: string): boolean {
  return hostname === "localhost" || hostname === "[::1]" || /^127(\.\d{1,3}){3}$/.test(hostname);
}

/** Hono's environment for the vault's routes: the socket address from Bun, and the client worked out from it. */
export interface ClientEnv {
  Bindings: { socketAddress?: string | undefined };
  Variables: { client: Client };
}
