import { createSystemRouter } from "./modules/system/system.router";
import { os } from "./orpc";

export interface RouterDeps {
  version: string;
}

/** Joins every feature module's slice of the contract into one oRPC router. */
export function createRouter(deps: RouterDeps) {
  return os.router({
    system: createSystemRouter({ version: deps.version }),
  });
}
