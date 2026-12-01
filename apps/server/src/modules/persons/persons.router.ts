import { os } from "../../orpc";
import type { AuthGuards } from "../accounts/accounts.guards";
import { createPerson, listPersons, PersonError, type PersonsDeps } from "./persons.service";

/** The persons slice of the contract. */
export function createPersonsRouter(deps: PersonsDeps, guards: AuthGuards) {
  const signedIn = os.use(guards.signedIn);

  return {
    persons: {
      list: signedIn.persons.list.handler(() => listPersons(deps)),

      create: signedIn.persons.create.handler(({ input, errors }) => {
        try {
          return createPerson(deps, input.name);
        } catch (error) {
          if (error instanceof PersonError) throw errors.CONFLICT();
          throw error;
        }
      }),
    },
  };
}
