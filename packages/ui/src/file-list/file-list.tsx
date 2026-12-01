import type { JSX } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import { FileIcon, SmallPlusIcon } from "../icons";
import styles from "./file-list.module.css";

export interface FileListItem {
  /** Stays the same while the file uploads, moves or is retried. */
  key: string;
  name: string;
  /** A small picture of the first page, if there is one. */
  thumb?: string;
  /** The second line, such as "PDF, 2.1 MB". */
  meta?: string;
  /** Set while the file uploads: the share sent, from 0 to 1, or null before the browser says. */
  progress?: number | null;
  /** Why the file failed, in place of the second line. */
  problem?: string;
}

export interface FileListProps {
  /** Names the list for screen readers, such as "Files". */
  label: string;
  files: readonly FileListItem[];
  /** The buttons at the end of a row, such as Download or Remove. */
  actions?: (file: FileListItem) => JSX.Element;
  /**
   * Lets the files be dragged into a new order, which is also the order of
   * the pages. Alt with the up and down arrows moves a row from the keyboard.
   */
  onMove?: (key: string, to: number) => void;
  /** Runs once a move is over: the row is dropped, or moved with the keyboard. */
  onMoveEnd?: () => void;
}

/** The files of a document: a small thumbnail, the name, and its type and size or its upload. */
export function FileList(props: FileListProps) {
  const [dragging, setDragging] = createSignal<string>();
  const sortable = () => props.onMove !== undefined && props.files.length > 1;

  return (
    <ul class={styles.list} aria-label={props.label}>
      <For each={props.files} keyed={(file) => file.key}>
        {(file, index) => (
          <li
            class={styles.row}
            draggable={sortable() ? "true" : "false"}
            data-sortable={sortable() ? "" : undefined}
            data-dragging={dragging() === file().key ? "" : undefined}
            onDragStart={(event) => {
              if (!sortable()) return;
              event.dataTransfer?.setData("text/plain", file().name);
              if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
              setDragging(file().key);
            }}
            onDragOver={(event) => {
              const moving = dragging();
              if (!moving || moving === file().key) return;
              event.preventDefault();
              props.onMove?.(moving, index());
            }}
            onDragEnd={() => {
              if (!dragging()) return;
              setDragging(undefined);
              props.onMoveEnd?.();
            }}
            onKeyDown={(event) => {
              if (!sortable() || !event.altKey) return;
              const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
              const to = index() + step;
              if (step === 0 || to < 0 || to >= props.files.length) return;
              event.preventDefault();
              props.onMove?.(file().key, to);
              props.onMoveEnd?.();
            }}
          >
            <Show
              when={file().thumb}
              fallback={
                <span class={styles.thumb} aria-hidden="true">
                  <FileIcon />
                </span>
              }
            >
              {(thumb) => <img class={styles.thumb} src={thumb()} alt="" draggable={false} />}
            </Show>
            <span class={styles.text}>
              <span class={styles.name} dir="auto">
                {file().name}
              </span>
              <Show
                when={file().progress !== undefined}
                fallback={
                  <span class={styles.meta} data-problem={file().problem ? "" : undefined}>
                    {file().problem ?? file().meta}
                  </span>
                }
              >
                <span
                  class={styles.progress}
                  role="progressbar"
                  aria-label={`Uploading ${file().name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={
                    file().progress == null ? undefined : Math.round((file().progress ?? 0) * 100)
                  }
                  data-indeterminate={file().progress == null ? "" : undefined}
                  style={{ "--progress": `${Math.round((file().progress ?? 0) * 100)}%` }}
                >
                  <i />
                </span>
              </Show>
            </span>
            <Show when={props.actions}>
              {(actions) => <span class={styles.actions}>{actions()(file())}</span>}
            </Show>
          </li>
        )}
      </For>
    </ul>
  );
}

/** The quiet "Add files" button under a list of files, which opens the file picker. */
export function AddFilesButton(props: { label?: string; onFiles: (files: File[]) => void }) {
  let picker: HTMLInputElement | undefined;
  return (
    <>
      <button type="button" class={styles.add} onClick={() => picker?.click()}>
        <SmallPlusIcon />
        {props.label ?? "Add files"}
      </button>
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
