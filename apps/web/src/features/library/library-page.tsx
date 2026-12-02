import {
  type DocumentFilter,
  type DocumentSummary,
  fileUrls,
  type SnippetPart,
} from "@document-vault/contract";
import {
  Button,
  DropAnywhere,
  type HeadingPerson,
  Hero,
  PageWidth,
  PeopleHeading,
  SheetIcon,
  StackIcon,
} from "@document-vault/ui";
import { useLocation } from "@solidjs/router";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, Loading, onSettled, Show } from "solid-js";
import { api } from "../../lib/api";
import { fileExtension, formatCalendarDay } from "../../lib/format";
import { handOffFiles } from "../../lib/hand-off";
import { libraryVersion } from "../../lib/library-refresh";
import { useLibrarySearch } from "../../lib/library-search";
import { refreshWhile } from "../../lib/poll";
import { rearrange, useGo } from "../../lib/view-transition";
import styles from "./library-page.module.css";

/**
 * The library: every document, newest added first, as cards showing each
 * document's first page. Its title is the household, and choosing a person
 * shows only their documents. Searching, in the island above, lists the best
 * matches first, and a match inside a file shows the words around it.
 * A document, adding one and settings open over it (its children), so it
 * keeps its place underneath.
 */
export function LibraryPage(props: { children?: JSX.Element }) {
  const location = useLocation();
  const go = useGo();
  const search = useLibrarySearch();
  const covered = () => location.pathname !== "/";
  // Each page of results after the first is asked for by the cursor the page
  // before it gave. Another search starts again from the first page.
  const [cursors, setCursors] = createSignal<(string | undefined)[]>(() => {
    search.filter();
    return [undefined];
  });
  let results: HTMLElement | undefined;

  const people = createMemo((): HeadingPerson[] => {
    const facets = search.facets();
    return [{ id: null, name: "Everyone", count: facets.total }, ...facets.persons];
  });
  // A vault with no documents yet shows its welcome instead of the heading.
  const empty = () => !search.narrowed() && people()[0]?.count === 0;

  function add(files: File[]) {
    handOffFiles(files);
    void go("/new");
  }

  return (
    <>
      <PageWidth>
        <main class={styles.library} inert={covered()}>
          <h1 class="visually-hidden">Library</h1>
          <Show when={!empty()}>
            <div class={styles.head}>
              <PeopleHeading
                people={people()}
                chosen={search.filter().personId ?? null}
                onChoose={(id) => {
                  if (id !== (search.filter().personId ?? null)) {
                    void rearrange(() => search.set({ person: id }), results);
                  }
                }}
              />
            </div>
          </Show>
          <div ref={(element) => (results = element)}>
            <For each={cursors()}>
              {(cursor, index) => (
                <Loading>
                  <ResultPage
                    filter={search.filter()}
                    cursor={cursor}
                    first={index() === 0}
                    last={index() === cursors().length - 1}
                    onMore={(next) => setCursors((list) => [...list, next])}
                    onFiles={add}
                    onClear={() =>
                      rearrange(
                        () => search.set({ q: null, person: null, type: null, tag: null, year: null }),
                        results,
                      )
                    }
                  />
                </Loading>
              )}
            </For>
          </div>
        </main>
      </PageWidth>
      <Show when={!covered()}>
        <DropAnywhere label="Drop to add a document" onFiles={add} />
      </Show>
      {props.children}
    </>
  );
}

function ResultPage(props: {
  filter: DocumentFilter;
  cursor: string | undefined;
  first: boolean;
  last: boolean;
  onMore: (cursor: string) => void;
  onFiles: (files: File[]) => void;
  onClear: () => void;
}) {
  const results = createMemo(() => {
    libraryVersion();
    return api.documents.list({ ...props.filter, cursor: props.cursor });
  });
  refreshWhile(
    () => results().items.some((item) => item.cover.preview === "pending" || item.readingText),
    results,
  );
  const narrowed = () => Object.values(props.filter).some((value) => value !== undefined);
  // The first cards rise in one after another, once, when the library first shows.
  const [entering, setEntering] = createSignal(() => props.first);
  onSettled(() => {
    const timer = setTimeout(() => setEntering(false), 1600);
    return () => clearTimeout(timer);
  });

  return (
    <>
      <Show when={props.first && results().items.length === 0}>
        <Show
          when={narrowed()}
          fallback={
            <Hero title="Your vault is ready" line="Drop your first document anywhere.">
              <ChooseFiles onFiles={props.onFiles} />
            </Hero>
          }
        >
          <div class={styles.nothing}>
            <h2>Nothing matches</h2>
            <p dir="auto">{nothingLine(props.filter)}</p>
            <button type="button" class={styles.pillButton} onClick={() => props.onClear()}>
              Clear search and filters
            </button>
          </div>
        </Show>
      </Show>
      <Show when={results().items.length > 0}>
        <ul
          class={styles.grid}
          data-entering={entering() ? "" : undefined}
          aria-label={props.first ? "Documents" : "More documents"}
        >
          <For each={results().items} keyed={(item) => item.id}>
            {(item, index) => (
              <li>
                <DocumentCard document={item()} order={index()} />
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={props.last && results().nextCursor}>
        {(next) => (
          <div class={styles.more}>
            <button type="button" class={styles.pillButton} onClick={() => props.onMore(next())}>
              Show more
            </button>
          </div>
        )}
      </Show>
    </>
  );
}

/** Keeps only a few words before the first hit, so the hit shows on a narrow card. */
function nearHit(parts: SnippetPart[]): SnippetPart[] {
  const first = parts.findIndex((part) => part.match);
  const before = parts
    .slice(0, first)
    .map((part) => part.text)
    .join("");
  if (first <= 0 || before.length <= 14) return parts;
  const end = before.slice(-14);
  return [{ text: `…${end.slice(end.indexOf(" ") + 1)}`, match: false }, ...parts.slice(first)];
}

/** Why nothing shows: the searched words, or only the filters. */
function nothingLine(filter: DocumentFilter): string {
  if (!filter.q) return "No document fits these filters yet.";
  const { q: _, ...filters } = filter;
  const others = Object.values(filters).some((value) => value !== undefined);
  return `No document contains “${filter.q}”${others ? " with these filters" : ""}.`;
}

/** The empty vault's one button, which opens the file picker. */
function ChooseFiles(props: { onFiles: (files: File[]) => void }) {
  let picker: HTMLInputElement | undefined;
  return (
    <>
      <Button variant="primary" size="capsule" onClick={() => picker?.click()}>
        Choose files
      </Button>
      <input
        ref={(element) => {
          picker = element;
        }}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.currentTarget.files ?? [])];
          event.currentTarget.value = "";
          if (files.length > 0) props.onFiles(files);
        }}
      />
    </>
  );
}

/** A name for View Transitions, which accept only letters, digits, - and _. */
function transitionName(id: string): string {
  return `card-${id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

function DocumentCard(props: { document: DocumentSummary; order: number }) {
  const names = () => props.document.persons.map((person) => person.name).join(", ");

  return (
    <a
      class={styles.card}
      href={`/documents/${encodeURIComponent(props.document.id)}`}
      data-card={props.document.id}
      style={{ "--card-name": transitionName(props.document.id), "--order": `${Math.min(props.order, 24)}` }}
    >
      <span class={styles.frame} data-preview={props.document.cover.preview}>
        <Show
          when={props.document.cover.preview === "ready"}
          fallback={
            <span class={styles.noPreview} aria-hidden="true">
              <SheetIcon />
              <span>{fileExtension(props.document.cover.name) || "FILE"}</span>
            </span>
          }
        >
          <img
            class={styles.picture}
            src={fileUrls.thumb(props.document.cover.id)}
            alt=""
            loading="lazy"
            draggable={false}
          />
        </Show>
        <Show when={props.document.readingText}>
          <span class={styles.reading}>Reading text</span>
        </Show>
        <Show when={props.document.fileCount > 1}>
          <span class={styles.badge}>
            <StackIcon />
            <span class="visually-hidden">Files: </span>
            {props.document.fileCount}
          </span>
        </Show>
        <span class={styles.info}>
          <span class={styles.title} dir="auto">
            {props.document.title}
          </span>
          <Show
            when={props.document.snippet}
            fallback={
              <span class={styles.meta}>
                <span class={styles.about}>
                  <span dir="auto">{names()}</span>
                  <span dir="auto">{props.document.type.name}</span>
                </span>
                <Show when={props.document.date}>{(date) => <span>{formatCalendarDay(date())}</span>}</Show>
              </span>
            }
          >
            {(parts) => (
              <span class={styles.snippet} dir="auto">
                <For each={nearHit(parts())} keyed={false}>
                  {(part) => (
                    <Show when={part().match} fallback={part().text}>
                      <mark>{part().text}</mark>
                    </Show>
                  )}
                </For>
              </span>
            )}
          </Show>
          <Show when={props.document.tags.length > 0}>
            <span class={styles.reveal}>
              <span>
                <span class={styles.tags}>
                  <For each={props.document.tags.slice(0, 3)}>{(tag) => <i dir="auto">{tag}</i>}</For>
                </span>
              </span>
            </span>
          </Show>
        </span>
      </span>
    </a>
  );
}
