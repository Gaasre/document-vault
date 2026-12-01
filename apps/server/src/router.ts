import { createAuthGuards } from "./modules/accounts/accounts.guards";
import { createAccountsRouter } from "./modules/accounts/accounts.router";
import type { AccountsDeps } from "./modules/accounts/accounts.service";
import { createSystemRouter } from "./modules/system/system.router";
import { os } from "./orpc";

export interface RouterDeps {
  version: string;
  accounts: AccountsDeps;
}

/** Joins every feature module's slice of the contract into one oRPC router. */
export function createRouter(deps: RouterDeps) {
  const guards = createAuthGuards(deps.accounts);

  return os.router({
    system: createSystemRouter({ version: deps.version }),
    ...createAccountsRouter(deps.accounts, guards),
  });
}
