import { ORPCError } from "@orpc/client";

/** An upload the vault refused, with the vault's own words for why, such as the size limit. */
export class UploadFailed extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadFailed";
  }
}

/**
 * What to tell the person when a call fails. Errors the contract defines carry
 * a message written for people; anything else gets a general one.
 */
export function errorMessage(error: unknown): string {
  if (error instanceof UploadFailed) return error.message;
  if (error instanceof ORPCError) {
    if (error.defined) return error.message;
    if (error.status === 421) {
      return "The vault does not answer on this address. Open it at the address its PUBLIC_URL or LOCAL_URL names.";
    }
    if (error.code === "BAD_REQUEST") return "Check the details and try again.";
    return "Something went wrong on the vault. Try again in a moment.";
  }
  // fetch rejects with a TypeError when the network is down or the server is unreachable.
  if (error instanceof TypeError) return "Could not reach the vault. Check your connection and try again.";
  return "Something went wrong. Try again in a moment.";
}
