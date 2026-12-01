import type { Member } from "@document-vault/contract";
import {
  AddIcon,
  Menu,
  MenuHeading,
  Hero,
  MenuItem,
  Screen,
  showToast,
  TopBar,
  VaultMark,
} from "@document-vault/ui";
import { useLocation } from "@solidjs/router";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, Match, onSettled, Switch, useContext } from "solid-js";
import { auth } from "../../lib/api";
import { loadPage } from "../../lib/page";
import { Redirect } from "../../lib/redirect";
import { SessionContext, signedInMember } from "../../lib/session";
import { useGo } from "../../lib/view-transition";
import styles from "./app-shell.module.css";

/**
 * The frame around every page behind sign-in: the floating island over the
 * library. Someone who is not signed in is sent to sign in, and comes back
 * here afterwards.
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
      <Match when={member()}>
        {(signedIn) => (
          <>
            <div inert={location.pathname !== "/"}>
              <Island member={signedIn()} />
            </div>
            {props.children}
          </>
        )}
      </Match>
    </Switch>
  );
}

/** One glass capsule at the top: home, the search, adding a document and the account. */
function Island(props: { member: Member }) {
  const go = useGo();
  const [scrolled, setScrolled] = createSignal(false);

  onSettled(() => {
    const onScroll = () => setScrolled(scrollY > 6);
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => removeEventListener("scroll", onScroll);
  });

  async function signOut() {
    try {
      await auth.signOut();
    } catch {
      showToast("Could not sign out. Try again.");
      return;
    }
    // A fresh page load leaves nothing of this session in memory.
    loadPage("/sign-in");
  }

  return (
    <TopBar scrolled={scrolled()}>
      <div class={styles.island} data-island="" data-search-island="" data-scrolled={scrolled() ? "" : undefined}>
        <a
          class={styles.home}
          href="/"
          aria-label="Vault, all documents"
          onClick={() => scrollTo({ top: 0, behavior: "smooth" })}
        >
          <VaultMark on="glass" />
          <span class={styles.word}>Vault</span>
        </a>
        <div class={styles.search} id="island-search" />
        <a class={styles.add} href="/new" aria-label="Add document">
          <AddIcon />
          <span class={styles.addLabel}>Add document</span>
        </a>
        <Menu look="avatar" label={`Account of ${props.member.name}`} trigger={initial(props.member.name)}>
          <MenuHeading title={props.member.name} detail={props.member.email} />
          <MenuItem onSelect={() => go("/settings")}>Settings</MenuItem>
          <MenuItem onSelect={signOut}>Sign out</MenuItem>
        </Menu>
      </div>
    </TopBar>
  );
}

function initial(name: string): string {
  return [...name.trim()][0]?.toLocaleUpperCase() ?? "?";
}

/** Any path the vault does not know, for someone signed in. */
export function NotFoundPage() {
  return (
    <Screen backHref="/" label="Page not found" width="narrow">
      <Hero title="Page not found" line="This address is not part of the vault." />
    </Screen>
  );
}
