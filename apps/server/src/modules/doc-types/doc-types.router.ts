import { os } from "../../orpc";
import type { AuthGuards } from "../accounts/accounts.guards";
import {
  createDocType,
  DocTypeError,
  type DocTypesDeps,
  listDocTypes,
  removeDocType,
  renameDocType,
} from "./doc-types.service";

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

      rename: signedIn.types.rename.handler(({ input, errors }) => {
        try {
          return renameDocType(deps, input.id, input.name);
        } catch (error) {
          if (!(error instanceof DocTypeError)) throw error;
          throw error.reason === "not-found" ? errors.NOT_FOUND() : errors.CONFLICT();
        }
      }),

      remove: signedIn.types.remove.handler(({ input, errors }) => {
        try {
          removeDocType(deps, input.id);
        } catch (error) {
          if (!(error instanceof DocTypeError)) throw error;
          throw error.reason === "not-found" ? errors.NOT_FOUND() : errors.CONFLICT();
        }
      }),
    },
  };
}
