import type { Member } from "@document-vault/contract";
import { Alert, Button } from "@document-vault/ui";
import { useLocation } from "@solidjs/router";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, Match, Show, Switch, useContext } from "solid-js";
import { auth } from "../../lib/api";
import { loadPage } from "../../lib/page";
import { Redirect } from "../../lib/redirect";
import { SessionContext, signedInMember } from "../../lib/session";
import styles from "./app-shell.module.css";

/**
 * The frame around every page behind sign-in. Someone who is not signed in is
 * sent to sign in, and comes back here afterwards.
 */
export function AppShell(props: { children?: JSX.Element }) {
  const { session } = useContext(SessionContext);
  const location = useLocation();
  const member = createMemo(() => signedInMember(session()));
  const signInPath = () => {
    const here = `${location.pathname}${location.search}`;
    return here === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(here)}`;
  };

  return (
    <Switch>
      <Match when={session().status === "needs-setup"}>
        <Redirect to="/setup" />
      </Match>
      <Match when={session().status === "signed-out"}>
        <Redirect to={signInPath()} />
      </Match>
      <Match when={member()}>{(signedIn) => <Frame member={signedIn()}>{props.children}</Frame>}</Match>
    </Switch>
  );
}

function Frame(props: { member: Member; children?: JSX.Element }) {
  const [signOutFailed, setSignOutFailed] = createSignal(false);

  async function signOut() {
    setSignOutFailed(false);
    try {
      await auth.signOut();
    } catch {
      setSignOutFailed(true);
      return;
    }
    // A fresh page load leaves nothing of this session in memory.
    loadPage("/sign-in");
  }

  return (
    <div class={styles.shell}>
      <header class={styles.header}>
        <a class={styles.brand} href="/">
          Document Vault
        </a>
        <nav class={styles.nav} aria-label="Main">
          <Show when={props.member.role === "admin"}>
            <a class={styles.link} href="/settings">
              Settings
            </a>
          </Show>
          <span class={styles.member}>{props.member.name}</span>
          <Button onClick={signOut} pendingLabel="Signing out">
            Sign out
          </Button>
        </nav>
      </header>
      <Show when={signOutFailed()}>
        <div class={styles.notice}>
          <Alert>Could not sign out. Check your connection and try again.</Alert>
        </div>
      </Show>
      {props.children}
    </div>
  );
}

/** Any path the vault does not know, for someone signed in. */
export function NotFoundPage() {
  return (
    <main class={styles.notFound}>
      <h1>Page not found</h1>
      <p>
        <a class={styles.link} href="/">
          Back to the library
        </a>
      </p>
    </main>
  );
}
