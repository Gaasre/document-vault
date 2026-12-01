import { type DocumentSummary, fileUrls } from "@document-vault/contract";
import { Button, ButtonLink } from "@document-vault/ui";
import { createMemo, createSignal, For, Loading, Show } from "solid-js";
import { api } from "../../lib/api";
import { fileExtension, formatCalendarDay } from "../../lib/format";
import { refreshWhile } from "../../lib/poll";
import styles from "./library-page.module.css";

/**
 * The library: every document, newest added first, as cards showing each
 * document's first page. Search and filters arrive with their own feature.
 */
export function LibraryPage() {
  // Each page of results after the first is asked for by the cursor the page before it gave.
  const [cursors, setCursors] = createSignal<(string | undefined)[]>([undefined]);

  return (
    <main class={styles.page}>
      <div class={styles.heading}>
        <h1 class={styles.title}>Library</h1>
        <ButtonLink href="/new" variant="primary">
          Add document
        </ButtonLink>
      </div>
      <div class={styles.results}>
        <For each={cursors()}>
          {(cursor, index) => (
            <Loading fallback={<p class={styles.muted}>Loading documents…</p>}>
              <ResultPage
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
  cursor: string | undefined;
  first: boolean;
  last: boolean;
  onMore: (cursor: string) => void;
}) {
  const results = createMemo(() => api.documents.list({ cursor: props.cursor }));
  refreshWhile(() => results().items.some((item) => item.cover.preview === "pending"), results);

  return (
    <>
      <Show when={props.first && results().items.length === 0}>
        <div class={styles.empty}>
          <p class={styles.emptyTitle}>No documents yet</p>
          <p class={styles.muted}>Add a contract, a payslip or a photo of an ID, and it shows up here.</p>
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
    </a>
  );
}
