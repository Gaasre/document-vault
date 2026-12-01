import { os } from "../../orpc";
import type { AuthGuards } from "../accounts/accounts.guards";
import { createPerson, listPersons, PersonError, type PersonsDeps } from "./persons.service";

/** The persons slice of the contract. The admin's People list is in the accounts module. */
export function createPersonsRouter(deps: PersonsDeps, guards: AuthGuards) {
  const signedIn = os.use(guards.signedIn);

  return {
    persons: {
      list: signedIn.persons.list.handler(() => listPersons(deps)),

      create: signedIn.persons.create.handler(({ input, errors }) => {
        try {
          const { id, name } = createPerson(deps, input.name);
          return { id, name };
        } catch (error) {
          if (error instanceof PersonError) throw errors.CONFLICT();
          throw error;
        }
      }),
    },
  };
}
