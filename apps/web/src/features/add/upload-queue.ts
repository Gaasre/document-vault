import type { UploadedFile } from "@document-vault/contract";
import { createStore } from "solid-js";
import { uploads } from "../../lib/api";
import { errorMessage } from "../../lib/errors";

/** One file of the document being added, from the moment it is chosen. */
export interface QueuedFile {
  /** Stays the same while the file is retried or moved. */
  key: string;
  name: string;
  size: number;
  status: "uploading" | "uploaded" | "failed";
  /** The share sent so far, from 0 to 1, or null before the browser says. */
  progress: number | null;
  /** What the vault answered once the file is in. */
  uploaded?: UploadedFile;
  /** Why the upload failed, for people. */
  error?: string;
  /** The file itself, to show a picture of it before it is saved. */
  source?: File;
}

export interface UploadQueue {
  files: readonly QueuedFile[];
  /** Starts uploading each file at once, in the order given, after the files already queued. */
  add(files: readonly File[]): void;
  retry(key: string): void;
  /** Drops a file from the document, stopping its upload if it is still going. */
  remove(key: string): void;
  /** Moves a file to another place in the order. */
  move(key: string, to: number): void;
  /** Lists a file the vault would refuse, with why, without sending it. */
  refuse(file: File, reason: string): void;
  /** Stops every upload still going, when the page closes. */
  stopAll(): void;
}

/**
 * The files of a new document, uploading side by side as soon as they are
 * chosen, so the details can be filled in meanwhile. The order here is the
 * order the document shows its files.
 */
export function createUploadQueue(): UploadQueue {
  const [state, setState] = createStore<{ files: QueuedFile[] }>({ files: [] });
  const sources = new Map<string, File>();
  const running = new Map<string, AbortController>();
  let nextKey = 1;

  function update(key: string, change: (file: QueuedFile) => void) {
    setState((draft) => {
      const file = draft.files.find((candidate) => candidate.key === key);
      if (file) change(file);
    });
  }

  function start(key: string) {
    const source = sources.get(key);
    if (!source) return;
    const controller = new AbortController();
    running.set(key, controller);
    update(key, (file) => {
      file.status = "uploading";
      file.progress = null;
      file.error = undefined;
    });
    uploads
      .send(source, {
        signal: controller.signal,
        onProgress: (sent) =>
          update(key, (file) => {
            file.progress = sent;
          }),
      })
      .then(
        (uploaded) =>
          update(key, (file) => {
            file.status = "uploaded";
            file.progress = 1;
            file.uploaded = uploaded;
          }),
        (error: unknown) => {
          if (controller.signal.aborted) return;
          update(key, (file) => {
            file.status = "failed";
            file.error = errorMessage(error);
          });
        },
      )
      .finally(() => {
        if (running.get(key) === controller) running.delete(key);
      });
  }

  return {
    get files() {
      return state.files;
    },
    add(files) {
      const keys = files.map((source) => {
        const key = `file-${nextKey++}`;
        sources.set(key, source);
        return { key, source };
      });
      setState((draft) => {
        for (const { key, source } of keys) {
          draft.files.push({
            key,
            name: source.name,
            size: source.size,
            status: "uploading",
            progress: null,
            source,
          });
        }
      });
      for (const { key } of keys) start(key);
    },
    retry(key) {
      start(key);
    },
    remove(key) {
      running.get(key)?.abort();
      running.delete(key);
      sources.delete(key);
      setState((draft) => {
        const index = draft.files.findIndex((file) => file.key === key);
        if (index >= 0) draft.files.splice(index, 1);
      });
    },
    move(key, to) {
      setState((draft) => {
        const from = draft.files.findIndex((file) => file.key === key);
        if (from < 0 || from === to || to < 0 || to >= draft.files.length) return;
        const [file] = draft.files.splice(from, 1);
        if (file) draft.files.splice(to, 0, file);
      });
    },
    refuse(source, reason) {
      const key = `file-${nextKey++}`;
      setState((draft) => {
        draft.files.push({
          key,
          name: source.name,
          size: source.size,
          status: "failed",
          progress: null,
          error: reason,
        });
      });
    },
    stopAll() {
      for (const controller of running.values()) controller.abort();
      running.clear();
    },
  };
}
