import type { Member } from "@document-vault/contract";
import {
  AddIcon,
  type FilterKind,
  Hero,
  Menu,
  MenuHeading,
  MenuItem,
  Screen,
  SearchField,
  showToast,
  TopBar,
  VaultMark,
} from "@document-vault/ui";
import { useLocation } from "@solidjs/router";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, Match, onSettled, Switch, useContext } from "solid-js";
import { auth } from "../../lib/api";
import { LibrarySearchProvider, useLibrarySearch } from "../../lib/library-search";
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
          <LibrarySearchProvider>
            <div inert={location.pathname !== "/"}>
              <Island member={signedIn()} />
            </div>
            {props.children}
          </LibrarySearchProvider>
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
      <div
        class={styles.island}
        data-island=""
        data-search-island=""
        data-scrolled={scrolled() ? "" : undefined}
      >
        <a
          class={styles.home}
          href="/"
          aria-label="Vault, all documents"
          onClick={() => scrollTo({ top: 0, behavior: "smooth" })}
        >
          <VaultMark on="glass" />
          <span class={styles.word}>Vault</span>
        </a>
        <div class={styles.search}>
          <IslandSearch />
        </div>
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

/**
 * The library's search, which also sets the type, tag and year filters. Each
 * kind of filter is one entry here; the field shows them two steps deep.
 */
function IslandSearch() {
  const search = useLibrarySearch();
  // Names of types seen, so a chosen type keeps its name while no document fits it.
  const typeNames = new Map<string, string>();

  const kinds = createMemo((): FilterKind[] => {
    const facets = search.facets();
    const filter = search.filter();
    for (const type of facets.types) typeNames.set(type.id, type.name);
    const chosenType = filter.typeId ?? null;
    const types = facets.types.map((type) => ({ value: type.id, label: type.name, count: type.count }));
    if (chosenType && !types.some((type) => type.value === chosenType)) {
      types.push({ value: chosenType, label: typeNames.get(chosenType) ?? "Type", count: 0 });
    }
    return [
      { key: "type", label: "Type", values: types, chosen: chosenType },
      {
        key: "tag",
        label: "Tag",
        values: facets.tags.map((tag) => ({ value: tag.name, label: tag.name, count: tag.count })),
        chosen: filter.tag ?? null,
      },
      {
        key: "year",
        label: "Year",
        values: facets.years.map(({ year, count }) => ({ value: String(year), label: String(year), count })),
        chosen: filter.year ? String(filter.year) : null,
        offers: (typed) => /^\d{2,4}$/.test(typed),
      },
    ];
  });

  // What screen readers hear when the results change.
  const status = () => {
    const { persons } = search.facets();
    const chosen = search.filter().personId;
    const shown = persons
      .filter((person) => !chosen || person.id === chosen)
      .reduce((sum, person) => sum + person.count, 0);
    return shown === 1 ? "1 document" : `${shown} documents`;
  };

  return (
    <SearchField
      query={search.filter().q ?? ""}
      onQuery={(q) => search.set({ q })}
      kinds={kinds()}
      onFilter={(kind, value) => search.set({ [kind]: value })}
      status={search.narrowed() ? status() : undefined}
    />
  );
}

function initial(name: string): string {
  return [...name.trim()][0]?.toLocaleUpperCase() ?? "?";
}

/** Any path the vault does not know, for someone signed in. */
export function NotFoundPage() {
  const library = useLibrarySearch();
  return (
    <Screen backHref={library.href()} label="Page not found" width="narrow">
      <Hero title="Page not found" line="This address is not part of the vault." />
    </Screen>
  );
}
