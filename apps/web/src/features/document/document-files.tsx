import { type DocumentFile, fileUrls, MAX_FILES_PER_DOCUMENT } from "@document-vault/contract";
import {
  AddFilesButton,
  Alert,
  CloseIcon,
  ConfirmDialog,
  DownloadIcon,
  FileList,
  type FileListItem,
  IconButton,
  RetryIcon,
} from "@document-vault/ui";
import { createEffect, createMemo, createSignal, onSettled, Show } from "solid-js";
import { errorMessage } from "../../lib/errors";
import { fileExtension, formatFileSize } from "../../lib/format";
import { createUploadQueue, type QueuedFile } from "../../lib/upload-queue";
import type { SavedDocument } from "./document.data";

/**
 * A saved document's files: download one, drag them into a new order, remove
 * one after confirming, or add more, which upload at once and join the
 * document, in the order chosen, once every one of them is in.
 */
export function DocumentFiles(props: {
  data: SavedDocument;
  maxUploadBytes: number;
  run: (change: Promise<unknown>) => void;
}) {
  const queue = createUploadQueue();
  const [order, setOrder] = createSignal<string[]>();
  const [removing, setRemoving] = createSignal<DocumentFile>();
  const [tooMany, setTooMany] = createSignal(false);
  const saved = () => props.data.document().files;
  const savedIds = () => saved().map((file) => file.id);

  // Uploads still going when the screen closes would only wait a day to be removed.
  onSettled(() => () => queue.stopAll());

  /** The saved files in the order shown: the one being dragged into, or the saved one. */
  const files = createMemo(() => {
    const dragged = order();
    if (!dragged) return saved();
    return dragged.flatMap((id) => saved().filter((file) => file.id === id));
  });

  const items = createMemo<FileListItem[]>(() => [
    ...files().map(savedItem),
    ...queue.files.map((file) => ({
      key: file.key,
      name: file.name,
      progress: file.status === "uploading" ? file.progress : undefined,
      problem: file.status === "failed" ? (file.error ?? "Upload failed") : undefined,
      meta: describe(file.name, file.size),
    })),
  ]);

  function add(chosen: readonly File[]) {
    const room = MAX_FILES_PER_DOCUMENT - saved().length - queue.files.length;
    const taken = chosen.slice(0, Math.max(room, 0));
    setTooMany(taken.length < chosen.length);
    queue.add(
      taken.filter((file) => {
        if (file.size === 0) queue.refuse(file, "This file is empty");
        else if (file.size > props.maxUploadBytes) {
          queue.refuse(file, `Larger than ${formatFileSize(props.maxUploadBytes)}`);
        } else return true;
        return false;
      }),
    );
  }

  // Once every new file is in, they join the document together, in the order chosen.
  const uploaded = createMemo(() =>
    queue.files.length > 0 && queue.files.every((file) => file.uploaded)
      ? queue.files.flatMap((file) => (file.uploaded ? [file.uploaded] : []))
      : undefined,
  );
  createEffect(uploaded, (ready) => {
    if (!ready) return;
    props.run(props.data.addFiles(ready));
    for (const file of [...queue.files]) queue.remove(file.key);
  });

  // The order also kept outside the signal, which only reads back once the screen updates.
  let dragged: string[] | undefined;

  function move(key: string, to: number) {
    const ids = [...(dragged ?? savedIds())];
    const from = ids.indexOf(key);
    if (from < 0 || to >= ids.length) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    dragged = ids;
    setOrder(ids);
  }

  function moved() {
    const ids = dragged;
    dragged = undefined;
    setOrder(undefined);
    if (ids && ids.join() !== savedIds().join()) {
      props.run(props.data.reorderFiles(ids));
    }
  }

  const queued = (key: string): QueuedFile | undefined => queue.files.find((file) => file.key === key);

  return (
    <>
      <FileList
        label="Files"
        files={items()}
        onMove={move}
        onMoveEnd={moved}
        actions={(item) => (
          <Show
            when={queued(item.key)}
            fallback={
              <>
                <IconButton
                  size="sm"
                  label={`Download ${item.name}`}
                  href={fileUrls.original(item.key)}
                  download={item.name}
                >
                  <DownloadIcon />
                </IconButton>
                {/* A document keeps at least one file; delete the document instead. */}
                <Show when={saved().length > 1}>
                  <IconButton
                    size="sm"
                    label={`Remove ${item.name}`}
                    onClick={() => setRemoving(saved().find((file) => file.id === item.key))}
                  >
                    <CloseIcon />
                  </IconButton>
                </Show>
              </>
            }
          >
            {(file) => (
              <>
                <Show when={file().status === "failed" && file().source}>
                  <IconButton
                    size="sm"
                    label={`Upload ${item.name} again`}
                    onClick={() => queue.retry(item.key)}
                  >
                    <RetryIcon />
                  </IconButton>
                </Show>
                <IconButton size="sm" label={`Remove ${item.name}`} onClick={() => queue.remove(item.key)}>
                  <CloseIcon />
                </IconButton>
              </>
            )}
          </Show>
        )}
      />
      <Show when={tooMany()}>
        <Alert>A document holds at most {MAX_FILES_PER_DOCUMENT} files.</Alert>
      </Show>
      <AddFilesButton onFiles={add} />
      <Show when={removing()} keyed>
        {(file) => (
          <ConfirmDialog
            open
            onOpenChange={(open) => !open && setRemoving(undefined)}
            title={`Remove ${file.name}?`}
            description="The file is deleted from the vault. The rest of the document stays."
            cancelLabel="Keep it"
            confirmLabel="Remove"
            pendingLabel="Removing"
            onConfirm={async () => {
              try {
                await props.data.removeFile(file.id);
              } catch (error) {
                throw new Error(errorMessage(error));
              }
            }}
          />
        )}
      </Show>
    </>
  );
}

function savedItem(file: DocumentFile): FileListItem {
  return {
    key: file.id,
    name: file.name,
    thumb: file.preview === "ready" ? fileUrls.thumb(file.id) : undefined,
    meta: describe(file.name, file.size),
  };
}

function describe(name: string, size: number): string {
  return [fileExtension(name), formatFileSize(size)].filter(Boolean).join(", ");
}
