import type { DocumentFacets, DocumentFilter } from "@document-vault/contract";
import { useLocation, useNavigate } from "@solidjs/router";
import type { JSX } from "@solidjs/web";
import { createContext, createEffect, createMemo, useContext } from "solid-js";
import { api } from "./api";
import { libraryVersion } from "./library-refresh";

/** The library's search and filters, kept in its address: /?q=&person=&type=&tag=&year= */
export type SearchKey = "q" | "person" | "type" | "tag" | "year";

export interface LibrarySearch {
  /** The search and filters, as the library's address holds them. */
  filter: () => DocumentFilter;
  /** True when anything narrows the library. */
  narrowed: () => boolean;
  /** How many documents each person, type, tag and year would leave. */
  facets: () => DocumentFacets;
  /** The library's address with its search, for the way back from a screen opened over it. */
  href: () => string;
  /** Changes some of the search and filters; null or "" removes one. */
  set: (changes: Partial<Record<SearchKey, string | null>>) => void;
}

const LibrarySearchContext = createContext<LibrarySearch>();

/**
 * Holds the library's search for the whole app. The search lives in the
 * library's address, and is kept while a document or another screen is open
 * over the library, so the cards underneath stay as they were.
 */
export function LibrarySearchProvider(props: { children: JSX.Element }) {
  const location = useLocation();
  const navigate = useNavigate();
  const search = createMemo<string>((kept) => (location.pathname === "/" ? location.search : (kept ?? "")));
  const filter = createMemo((): DocumentFilter => {
    const params = new URLSearchParams(search());
    return {
      q: params.get("q")?.trim() || undefined,
      personId: params.get("person") || undefined,
      typeId: params.get("type") || undefined,
      tag: params.get("tag") || undefined,
      year: Number(params.get("year")) || undefined,
    };
  });
  // The search as last asked for. Two changes in a row both build on it,
  // before the address has caught up with the first.
  let latest = "";
  createEffect(search, (value) => {
    latest = value;
  });
  const facets = createMemo(() => {
    libraryVersion();
    return api.documents.facets(filter());
  });

  const state: LibrarySearch = {
    filter,
    narrowed: () => Object.values(filter()).some((value) => value !== undefined),
    facets,
    href: () => `/${search()}`,
    set(changes) {
      const params = new URLSearchParams(latest);
      for (const [key, value] of Object.entries(changes)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      const query = params.toString();
      latest = query ? `?${query}` : "";
      navigate(`/${latest}`, { replace: true, scroll: false });
    },
  };

  return <LibrarySearchContext value={state}>{props.children}</LibrarySearchContext>;
}

export function useLibrarySearch(): LibrarySearch {
  return useContext(LibrarySearchContext);
}
