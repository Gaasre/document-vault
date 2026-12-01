import { type DocumentSummary, fileUrls } from "@document-vault/contract";
import { Button, DropAnywhere, Hero, PageWidth, SheetIcon, StackIcon } from "@document-vault/ui";
import { useLocation } from "@solidjs/router";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, Loading, onSettled, Show } from "solid-js";
import { api } from "../../lib/api";
import { fileExtension, formatCalendarDay } from "../../lib/format";
import { handOffFiles } from "../../lib/hand-off";
import { libraryVersion } from "../../lib/library-refresh";
import { refreshWhile } from "../../lib/poll";
import { useGo } from "../../lib/view-transition";
import styles from "./library-page.module.css";

/**
 * The library: every document, newest added first, as cards showing each
 * document's first page. A document, adding one and settings open over it
 * (its children), so it keeps its place underneath. Search and filters arrive
 * with their own feature.
 */
export function LibraryPage(props: { children?: JSX.Element }) {
  const location = useLocation();
  const go = useGo();
  const covered = () => location.pathname !== "/";
  // Each page of results after the first is asked for by the cursor the page before it gave.
  const [cursors, setCursors] = createSignal<(string | undefined)[]>([undefined]);

  function add(files: File[]) {
    handOffFiles(files);
    void go("/new");
  }

  return (
    <>
      <PageWidth>
        <main class={styles.library} inert={covered()}>
          <h1 class="visually-hidden">Library</h1>
          <For each={cursors()}>
            {(cursor, index) => (
              <Loading>
                <ResultPage
                  cursor={cursor}
                  first={index() === 0}
                  last={index() === cursors().length - 1}
                  onMore={(next) => setCursors((list) => [...list, next])}
                  onFiles={add}
                />
              </Loading>
            )}
          </For>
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
  cursor: string | undefined;
  first: boolean;
  last: boolean;
  onMore: (cursor: string) => void;
  onFiles: (files: File[]) => void;
}) {
  const results = createMemo(() => {
    libraryVersion();
    return api.documents.list({ cursor: props.cursor });
  });
  refreshWhile(() => results().items.some((item) => item.cover.preview === "pending"), results);
  // The first cards rise in one after another, once, when the library first shows.
  const [entering, setEntering] = createSignal(() => props.first);
  onSettled(() => {
    const timer = setTimeout(() => setEntering(false), 1600);
    return () => clearTimeout(timer);
  });

  return (
    <>
      <Show when={props.first && results().items.length === 0}>
        <Hero title="Your vault is ready" line="Drop your first document anywhere.">
          <ChooseFiles onFiles={props.onFiles} />
        </Hero>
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
            <button type="button" class={styles.moreButton} onClick={() => props.onMore(next())}>
              Show more
            </button>
          </div>
        )}
      </Show>
    </>
  );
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
  const meta = () => `${props.document.person.name} · ${props.document.type.name}`;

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
          <span class={styles.meta}>
            <span dir="auto">{meta()}</span>
            <Show when={props.document.date}>{(date) => <span>{formatCalendarDay(date())}</span>}</Show>
          </span>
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
