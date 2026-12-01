import { contract } from "@document-vault/contract";
import { implement } from "@orpc/server";

/**
 * The contract implementer every feature module builds its procedures from.
 * Request context (the signed-in session) is added here when auth lands.
 */
export const os = implement(contract);
