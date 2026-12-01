import { contract } from "@document-vault/contract";
import { implement } from "@orpc/server";
import type { RequestHeadersPluginContext, ResponseHeadersPluginContext } from "@orpc/server/plugins";

/**
 * What every procedure receives: the request's headers (the session cookie is
 * read from them) and headers to add to the response (a renewed session cookie).
 */
export type RequestContext = RequestHeadersPluginContext & ResponseHeadersPluginContext;

/** The contract implementer every feature module builds its procedures from. */
export const os = implement(contract).$context<RequestContext>();
