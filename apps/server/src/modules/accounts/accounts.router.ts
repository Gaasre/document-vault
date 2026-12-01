import type { Member } from "@document-vault/contract";
import { os } from "../../orpc";
import { PersonError, renamePerson } from "../persons/persons.service";
import type { AuthGuards } from "./accounts.guards";
import {
  AccountError,
  type AccountsDeps,
  type Actor,
  addPerson,
  allowSignIn,
  changeOwnPassword,
  createAdmin,
  listPeople,
  needsSetup,
  removePersonAndSignIn,
  setPassword,
  stopSignIn,
} from "./accounts.service";

/** The setup, me and people slices of the contract. */
export function createAccountsRouter(deps: AccountsDeps, guards: AuthGuards) {
  const signedIn = os.use(guards.signedIn);
  const adminOnly = os.use(guards.adminOnly);

  return {
    setup: {
      status: os.setup.status.handler(() => ({ needsSetup: needsSetup(deps) })),

      createAdmin: os.setup.createAdmin.handler(async ({ input, errors }) => {
        try {
          return await createAdmin(deps, input);
        } catch (error) {
          if (reasonOf(error) === "already-set-up") throw errors.CONFLICT();
          throw error;
        }
      }),
    },

    me: {
      get: signedIn.me.get.handler(({ context }) => context.member),

      changePassword: signedIn.me.changePassword.handler(async ({ input, context, errors }) => {
        try {
          await changeOwnPassword(deps, actor(context), input);
        } catch (error) {
          if (reasonOf(error) === "wrong-password") throw errors.WRONG_PASSWORD();
          throw error;
        }
      }),
    },

    people: {
      list: adminOnly.people.list.handler(() => listPeople(deps)),

      create: adminOnly.people.create.handler(async ({ input, context, errors }) => {
        try {
          return await addPerson(deps, actor(context), input);
        } catch (error) {
          if (reasonOf(error) === "name-taken") throw errors.CONFLICT();
          if (reasonOf(error) === "email-taken") throw errors.EMAIL_TAKEN();
          throw error;
        }
      }),

      rename: adminOnly.people.rename.handler(({ input, errors }) => {
        try {
          renamePerson(deps, input.id, input.name);
        } catch (error) {
          if (reasonOf(error) === "not-found") throw errors.NOT_FOUND();
          if (reasonOf(error) === "name-taken") throw errors.CONFLICT();
          throw error;
        }
      }),

      allowSignIn: adminOnly.people.allowSignIn.handler(async ({ input, context, errors }) => {
        const { id, ...signIn } = input;
        try {
          await allowSignIn(deps, actor(context), id, signIn);
        } catch (error) {
          if (reasonOf(error) === "not-found") throw errors.NOT_FOUND();
          if (reasonOf(error) === "already-signs-in") throw errors.CONFLICT();
          if (reasonOf(error) === "email-taken") throw errors.EMAIL_TAKEN();
          throw error;
        }
      }),

      setPassword: adminOnly.people.setPassword.handler(async ({ input, context, errors }) => {
        try {
          await setPassword(deps, actor(context), input.id, input.password);
        } catch (error) {
          if (reasonOf(error) === "not-found") throw errors.NOT_FOUND();
          if (reasonOf(error) === "no-sign-in")
            throw errors.NOT_FOUND({ message: "This person cannot sign in." });
          if (reasonOf(error) === "is-self")
            throw errors.FORBIDDEN({ message: "Change your own password with your current one." });
          throw error;
        }
      }),

      stopSignIn: adminOnly.people.stopSignIn.handler(async ({ input, context, errors }) => {
        try {
          await stopSignIn(deps, actor(context), input.id);
        } catch (error) {
          if (reasonOf(error) === "not-found") throw errors.NOT_FOUND();
          if (reasonOf(error) === "is-admin")
            throw errors.FORBIDDEN({ message: "The admin always signs in." });
          throw error;
        }
      }),

      remove: adminOnly.people.remove.handler(async ({ input, context, errors }) => {
        try {
          await removePersonAndSignIn(deps, actor(context), input.id);
        } catch (error) {
          if (reasonOf(error) === "not-found") throw errors.NOT_FOUND();
          if (reasonOf(error) === "has-documents") throw errors.CONFLICT();
          if (reasonOf(error) === "is-admin")
            throw errors.FORBIDDEN({ message: "The admin cannot be removed." });
          throw error;
        }
      }),
    },
  };
}

/** The member behind a request, with the headers Better Auth reads their session from. */
function actor(context: { member: Member; reqHeaders?: Headers | undefined }): Actor {
  return { member: context.member, headers: context.reqHeaders ?? new Headers() };
}

/** Why a use case refused, for the errors the contract names. */
function reasonOf(error: unknown): string | undefined {
  return error instanceof AccountError || error instanceof PersonError ? error.reason : undefined;
}
