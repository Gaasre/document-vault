import { type DocumentFilter, type DocumentSummary, fileUrls } from "@document-vault/contract";
import { Button, ButtonLink, TextField } from "@document-vault/ui";
import { useSearchParams } from "@solidjs/router";
import { createMemo, createSignal, For, Loading, onSettled, Show } from "solid-js";
import { api } from "../../lib/api";
import { fileExtension, formatCalendarDay } from "../../lib/format";
import { refreshWhile } from "../../lib/poll";
import styles from "./library-page.module.css";

/** The search and filters, kept in the address: ?q=&person=&type=&tag=&year= */
type LibraryParams = { q: string; person: string; type: string; tag: string; year: string };

/** How long typing pauses before the list follows, so it does not reload on every key. */
const SEARCH_DELAY_MS = 250;

/**
 * The library: every document, newest added first, as cards showing each
 * document's first page. Searching lists the best matches first, and a match
 * inside a file shows the words around it.
 */
export function LibraryPage() {
  const [params, setParams] = useSearchParams<LibraryParams>();
  const filter = createMemo(
    (): DocumentFilter => ({
      q: params.q?.trim() || undefined,
      personId: params.person || undefined,
      typeId: params.type || undefined,
      tag: params.tag || undefined,
      year: Number(params.year) || undefined,
    }),
  );
  // Each page of results after the first is asked for by the cursor the page
  // before it gave. Another search starts again from the first page.
  const [cursors, setCursors] = createSignal<(string | undefined)[]>(() => {
    filter();
    return [undefined];
  });

  // The box keeps what is typed, and the address, and so the list, follow a
  // moment later. It starts from the address once, so a slow answer never
  // overwrites newer typing.
  const [typed, setTyped] = createSignal(new URLSearchParams(window.location.search).get("q") ?? "");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const search = (text: string, delay = SEARCH_DELAY_MS) => {
    clearTimeout(timer);
    timer = setTimeout(() => setParams({ q: text.trim() }, { replace: true }), delay);
  };
  onSettled(() => () => clearTimeout(timer));

  return (
    <main class={styles.page}>
      <div class={styles.heading}>
        <h1 class={styles.title}>Library</h1>
        <ButtonLink href="/new" variant="primary">
          Add document
        </ButtonLink>
      </div>
      <search class={styles.search}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            search(typed(), 0);
          }}
        >
          <TextField
            label="Search"
            name="q"
            value={typed()}
            onInput={(text) => {
              setTyped(text);
              search(text);
            }}
          />
        </form>
      </search>
      <div class={styles.results}>
        <For each={cursors()}>
          {(cursor, index) => (
            <Loading fallback={<p class={styles.muted}>Loading documents…</p>}>
              <ResultPage
                filter={filter()}
                cursor={cursor}
                first={index() === 0}
                last={index() === cursors().length - 1}
                onMore={(next) => setCursors((list) => [...list, next])}
              />
            </Loading>
          )}
        </For>
      </div>
    </main>
  );
}

function ResultPage(props: {
  filter: DocumentFilter;
  cursor: string | undefined;
  first: boolean;
  last: boolean;
  onMore: (cursor: string) => void;
}) {
  const results = createMemo(() => api.documents.list({ ...props.filter, cursor: props.cursor }));
  refreshWhile(
    () => results().items.some((item) => item.cover.preview === "pending" || item.readingText),
    results,
  );
  const narrowed = () => Object.values(props.filter).some((value) => value !== undefined);

  return (
    <>
      <Show when={props.first && results().items.length === 0}>
        <div class={styles.empty}>
          <Show
            when={narrowed()}
            fallback={
              <>
                <p class={styles.emptyTitle}>No documents yet</p>
                <p class={styles.muted}>
                  Add a contract, a payslip or a photo of an ID, and it shows up here.
                </p>
              </>
            }
          >
            <p class={styles.emptyTitle}>
              {props.filter.q ? `No document contains “${props.filter.q}”` : "No document fits these filters"}
            </p>
          </Show>
        </div>
      </Show>
      <Show when={results().items.length > 0}>
        <ul class={styles.grid} aria-label={props.first ? "Documents" : "More documents"}>
          <For each={results().items} keyed={(item) => item.id}>
            {(item) => (
              <li>
                <DocumentCard document={item()} />
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={props.last && results().nextCursor}>
        {(next) => (
          <div class={styles.more}>
            <Button onClick={() => props.onMore(next())}>Show more</Button>
          </div>
        )}
      </Show>
    </>
  );
}

function DocumentCard(props: { document: DocumentSummary }) {
  return (
    <a class={styles.card} href={`/documents/${encodeURIComponent(props.document.id)}`}>
      <div class={styles.cover}>
        <Show
          when={props.document.cover.preview === "ready"}
          fallback={
            <span class={styles.placeholder} aria-hidden="true">
              {props.document.cover.preview === "pending"
                ? "Preview coming"
                : fileExtension(props.document.cover.name) || "File"}
            </span>
          }
        >
          <img class={styles.thumb} src={fileUrls.thumb(props.document.cover.id)} alt="" loading="lazy" />
        </Show>
      </div>
      <span class={styles.cardTitle}>{props.document.title}</span>
      <span class={styles.cardMeta}>
        {props.document.person.name} · {props.document.type.name}
      </span>
      <Show when={props.document.date || props.document.fileCount > 1}>
        <span class={styles.cardMeta}>
          {[
            props.document.date ? formatCalendarDay(props.document.date) : "",
            props.document.fileCount > 1 ? `${props.document.fileCount} files` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </Show>
      <Show when={props.document.snippet}>
        {(parts) => (
          <span class={styles.snippet} dir="auto">
            <For each={parts()}>{(part) => (part.match ? <mark>{part.text}</mark> : part.text)}</For>
          </span>
        )}
      </Show>
      <Show when={props.document.readingText}>
        <span class={styles.cardMeta}>Reading text…</span>
      </Show>
    </a>
  );
}
