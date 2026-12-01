import type { ApiClient } from "@document-vault/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

/** The typed API client. The contract package gives it its types, so a renamed field breaks the build. */
export function createApiClient(origin: string = window.location.origin): ApiClient {
  return createORPCClient(new RPCLink({ url: `${origin}/rpc` }));
}

export const api = createApiClient();
