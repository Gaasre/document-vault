import { type Document, type DocumentFile, fileUrls } from "@document-vault/contract";
import { Button, ButtonLink } from "@document-vault/ui";
import { useParams } from "@solidjs/router";
import { createMemo, Errored, For, Loading, Match, Show, Switch } from "solid-js";
import { api } from "../../lib/api";
import { errorMessage } from "../../lib/errors";
import { fileExtension, formatCalendarDay, formatDay, formatFileSize } from "../../lib/format";
import { refreshWhile } from "../../lib/poll";
import styles from "./document-page.module.css";

/** One document: its details, and every page of every file, with the originals to download. */
export function DocumentPage() {
  const params = useParams<{ id: string }>();

  return (
    <main class={styles.page}>
      <a class={styles.back} href="/">
        ← Library
      </a>
      <Errored
        fallback={(error, retry) => (
          <div class={styles.missing}>
            <h1 class={styles.title}>Document not available</h1>
            <p>{errorMessage(error())}</p>
            <div>
              <Button onClick={() => retry()}>Try again</Button>
            </div>
          </div>
        )}
      >
        <Loading fallback={<p class={styles.muted}>Loading the document…</p>}>
          <DocumentView id={params.id ?? ""} />
        </Loading>
      </Errored>
    </main>
  );
}

function DocumentView(props: { id: string }) {
  const document = createMemo(() => api.documents.get({ id: props.id }));
  refreshWhile(() => document().files.some((file) => file.preview === "pending"), document);

  return (
    <article class={styles.document}>
      <Details document={document()} />
      <For each={document().files} keyed={(file) => file.id}>
        {(file, index) => <FileView file={file()} position={index() + 1} count={document().files.length} />}
      </For>
    </article>
  );
}

function Details(props: { document: Document }) {
  return (
    <header class={styles.header}>
      <h1 class={styles.title}>{props.document.title}</h1>
      <p class={styles.meta}>
        <span>{props.document.person.name}</span>
        <span>{props.document.type.name}</span>
        <Show when={props.document.date}>
          {(day) => <time datetime={day()}>{formatCalendarDay(day())}</time>}
        </Show>
      </p>
      <Show when={props.document.tags.length > 0}>
        <ul class={styles.tags} aria-label="Tags">
          <For each={props.document.tags}>{(tag) => <li class={styles.tag}>{tag}</li>}</For>
        </ul>
      </Show>
      <p class={styles.muted}>
        Added {formatDay(props.document.createdAt)}
        {props.document.addedBy ? ` by ${props.document.addedBy}` : ""}
      </p>
    </header>
  );
}

function FileView(props: { file: DocumentFile; position: number; count: number }) {
  const pages = createMemo(() => Array.from({ length: props.file.pages }, (_, index) => index + 1));

  return (
    <section class={styles.file} aria-label={props.file.name}>
      <div class={styles.fileHeader}>
        <div class={styles.fileName}>
          <h2 class={styles.name}>{props.file.name}</h2>
          <p class={styles.muted}>
            {props.count > 1 ? `File ${props.position} of ${props.count} · ` : ""}
            {formatFileSize(props.file.size)}
          </p>
        </div>
        <ButtonLink
          href={fileUrls.original(props.file.id)}
          download={props.file.name}
          aria-label={`Download ${props.file.name}`}
        >
          Download
        </ButtonLink>
      </div>
      <Switch>
        <Match when={props.file.preview === "ready"}>
          <div class={styles.pages}>
            <For each={pages()}>
              {(page) => (
                <img
                  class={styles.pageImage}
                  src={fileUrls.page(props.file.id, page)}
                  alt={`${props.file.name}, page ${page} of ${props.file.pages}`}
                  loading="lazy"
                />
              )}
            </For>
          </div>
        </Match>
        <Match when={props.file.preview === "pending"}>
          <p class={styles.notice}>
            The vault is making the preview. The original can be downloaded already.
          </p>
        </Match>
        <Match when={props.file.preview === "failed"}>
          <p class={styles.notice}>
            The vault could not make a preview of this file. Download it to open it.
          </p>
        </Match>
        <Match when={props.file.preview === "none"}>
          <p class={styles.notice}>
            {fileExtension(props.file.name) || "This"} files have no preview. Download it to open it.
          </p>
        </Match>
      </Switch>
    </section>
  );
}
