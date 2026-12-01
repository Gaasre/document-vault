import type { Member } from "@document-vault/contract";
import { ORPCError } from "@orpc/client";
import type { JSX } from "@solidjs/web";
import { createContext, createMemo, refresh } from "solid-js";
import { api } from "./api";

/** Where the person stands: on a fresh install, signed out, or signed in as a member. */
export type Session =
  | { status: "needs-setup" }
  | { status: "signed-out" }
  | { status: "signed-in"; member: Member };

/** Asks the server who is signed in, and whether the vault still needs its admin. */
export async function loadSession(): Promise<Session> {
  try {
    return { status: "signed-in", member: await api.me.get() };
  } catch (error) {
    if (!(error instanceof ORPCError && error.code === "UNAUTHORIZED")) throw error;
  }
  const { needsSetup } = await api.setup.status();
  return needsSetup ? { status: "needs-setup" } : { status: "signed-out" };
}

export interface SessionState {
  session: () => Session;
  /** Asks the server again, after signing in. Resolves once the new answer has landed. */
  reload: () => Promise<unknown>;
}

export const SessionContext = createContext<SessionState>();

/** Loads the session once for the whole app. Pages read it to decide where the person belongs. */
export function SessionProvider(props: { children: JSX.Element }) {
  const session = createMemo(() => loadSession());
  return (
    <SessionContext value={{ session, reload: () => refresh(session) }}>{props.children}</SessionContext>
  );
}

/** The signed-in member, or undefined before the session says so. */
export function signedInMember(session: Session): Member | undefined {
  return session.status === "signed-in" ? session.member : undefined;
}
