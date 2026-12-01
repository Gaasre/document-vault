import { os } from "../../orpc";
import type { AuthGuards } from "../accounts/accounts.guards";
import { createDocType, DocTypeError, type DocTypesDeps, listDocTypes } from "./doc-types.service";

/** The types slice of the contract. */
export function createDocTypesRouter(deps: DocTypesDeps, guards: AuthGuards) {
  const signedIn = os.use(guards.signedIn);

  return {
    types: {
      list: signedIn.types.list.handler(() => listDocTypes(deps)),

      create: signedIn.types.create.handler(({ input, errors }) => {
        try {
          return createDocType(deps, input.name);
        } catch (error) {
          if (error instanceof DocTypeError) throw errors.CONFLICT();
          throw error;
        }
      }),
    },
  };
}
