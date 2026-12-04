import { createAuthGuards } from "./modules/accounts/accounts.guards";
import { createAccountsRouter } from "./modules/accounts/accounts.router";
import type { AccountsDeps } from "./modules/accounts/accounts.service";
import { createDocTypesRouter } from "./modules/doc-types/doc-types.router";
import type { DocTypesDeps } from "./modules/doc-types/doc-types.service";
import { createDocumentsRouter } from "./modules/documents/documents.router";
import type { DocumentsDeps } from "./modules/documents/documents.service";
import { createPersonsRouter } from "./modules/persons/persons.router";
import { createStatsRouter } from "./modules/stats/stats.router";
import type { StatsDeps } from "./modules/stats/stats.service";
import { createSystemRouter, type SystemDeps } from "./modules/system/system.router";
import { os } from "./orpc";
import type { Db } from "./platform/db";

export interface RouterDeps {
  db: Db;
  system: SystemDeps;
  accounts: AccountsDeps;
  docTypes: DocTypesDeps;
  documents: DocumentsDeps;
  stats: StatsDeps;
}

/** Joins every feature module's slice of the contract into one oRPC router. */
export function createRouter(deps: RouterDeps) {
  const guards = createAuthGuards(deps.accounts);

  return os.router({
    system: createSystemRouter(deps.system),
    ...createAccountsRouter(deps.accounts, guards),
    ...createPersonsRouter({ db: deps.db }, guards),
    ...createDocTypesRouter(deps.docTypes, guards),
    ...createDocumentsRouter(deps.documents, guards),
    ...createStatsRouter(deps.stats, guards),
  });
}
