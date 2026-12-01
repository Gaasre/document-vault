import type { Member } from "@document-vault/contract";
import { os } from "../../orpc";
import type { AuthGuards } from "./accounts.guards";
import {
  AccountError,
  type AccountsDeps,
  type Actor,
  createAdmin,
  createMember,
  listMembers,
  needsSetup,
  removeMember,
  setMemberPassword,
} from "./accounts.service";

/** The setup, me and members slices of the contract. */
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
          if (isAccountError(error, "already-set-up")) throw errors.CONFLICT();
          throw error;
        }
      }),
    },

    me: {
      get: signedIn.me.get.handler(({ context }) => context.member),
    },

    members: {
      list: adminOnly.members.list.handler(() => listMembers(deps)),

      create: adminOnly.members.create.handler(async ({ input, context, errors }) => {
        try {
          return await createMember(deps, actor(context), input);
        } catch (error) {
          if (isAccountError(error, "email-taken")) throw errors.CONFLICT();
          throw error;
        }
      }),

      setPassword: adminOnly.members.setPassword.handler(async ({ input, context, errors }) => {
        try {
          await setMemberPassword(deps, actor(context), input.id, input.password);
        } catch (error) {
          if (isAccountError(error, "not-found")) throw errors.NOT_FOUND();
          throw error;
        }
      }),

      remove: adminOnly.members.remove.handler(async ({ input, context, errors }) => {
        try {
          await removeMember(deps, actor(context), input.id);
        } catch (error) {
          if (isAccountError(error, "not-found")) throw errors.NOT_FOUND();
          if (isAccountError(error, "admin-cannot-be-removed")) {
            throw errors.FORBIDDEN({ message: "The admin's own account cannot be removed." });
          }
          throw error;
        }
      }),
    },
  };
}

/** The admin behind a request, as the service needs them for Better Auth's admin calls. */
function actor(context: { member: Member; reqHeaders?: Headers | undefined }): Actor {
  return { member: context.member, headers: context.reqHeaders ?? new Headers() };
}

function isAccountError(error: unknown, reason: AccountError["reason"]): boolean {
  return error instanceof AccountError && error.reason === reason;
}
