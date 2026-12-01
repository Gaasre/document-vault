import { useNavigate } from "@solidjs/router";
import { createEffect } from "solid-js";

/** Goes to another path once rendered, replacing the history entry. Renders nothing. */
export function Redirect(props: { to: string }) {
  const navigate = useNavigate();
  createEffect(
    () => props.to,
    (to) => navigate(to, { replace: true }),
  );
  return null;
}

/**
 * The page to return to after signing in, from the `next` search parameter.
 * Only a path on this vault is accepted, so a crafted link cannot send
 * someone elsewhere after they sign in.
 */
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/";
  }
  return next;
}
