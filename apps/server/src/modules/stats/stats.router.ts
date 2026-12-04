import { os } from "../../orpc";
import type { AuthGuards } from "../accounts/accounts.guards";
import { currentApiKey, generateApiKey, type StatsDeps } from "./stats.service";

/** The apiKey slice of the contract: only the admin sees and makes the key. */
export function createStatsRouter(deps: StatsDeps, guards: AuthGuards) {
  const adminOnly = os.use(guards.adminOnly);

  return {
    apiKey: {
      get: adminOnly.apiKey.get.handler(() => ({ key: currentApiKey(deps) })),
      generate: adminOnly.apiKey.generate.handler(() => ({ key: generateApiKey(deps) })),
    },
  };
}
