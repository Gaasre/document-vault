import type { Document, DocumentChanges, DocumentFile, UploadedFile } from "@document-vault/contract";
import { action, createMemo, createOptimistic, refresh } from "solid-js";
import { api } from "../../lib/api";
import { refreshLibrary } from "../../lib/library-refresh";

/**
 * One saved document and the changes made to it in place. Each change shows
 * at once, is saved straight away, and then the document and the library
 * are read again. A change the vault refuses goes back to what was saved.
 */
export function createSavedDocument(id: () => string) {
  const saved = createMemo(() => api.documents.get({ id: id() }));
  const [document, setDocument] = createOptimistic(() => saved());

  const save = action(function* (shown: Partial<Document>, change: () => Promise<unknown>) {
    setDocument((now) => ({ ...now, ...shown }));
    yield change();
    refresh(saved);
    refreshLibrary();
  });

  return {
    /** What the vault answered last, to ask again while previews are made. */
    saved,
    /** The document as shown: what was saved, with the changes being saved. */
    document,
    /** Saves new details; `shown` is how they look meanwhile. */
    update: (changes: DocumentChanges, shown: Partial<Document>) =>
      save(shown, () => api.documents.update({ id: id(), ...changes })),
    /** Adds uploads after its files; they show at once, their previews still to come. */
    addFiles: (uploaded: readonly UploadedFile[]) =>
      save({ files: [...document().files, ...uploaded.map(newFile)] }, () =>
        api.documents.addFiles({ id: id(), fileIds: uploaded.map((file) => file.id) }),
      ),
    reorderFiles: (fileIds: string[]) =>
      save(
        { files: fileIds.flatMap((fileId) => document().files.filter((file) => file.id === fileId)) },
        () => api.documents.reorderFiles({ id: id(), fileIds }),
      ),
    removeFile: (fileId: string) =>
      save({ files: document().files.filter((file) => file.id !== fileId) }, () =>
        api.documents.removeFile({ id: id(), fileId }),
      ),
    /** Deletes the document for everyone. */
    remove: async () => {
      await api.documents.remove({ id: id() });
      refreshLibrary();
    },
    /** The text read from its files, to copy. */
    text: () => api.documents.text({ id: id() }),
  };
}

export type SavedDocument = ReturnType<typeof createSavedDocument>;

/** The formats the vault makes previews of and reads text from. */
const PROCESSED = /^(application\/pdf|image\/(jpeg|png|heic))$/;

/** A file just added, as it shows until the vault answers. */
function newFile(file: UploadedFile): DocumentFile {
  const status = PROCESSED.test(file.mediaType) ? "pending" : "none";
  return { ...file, preview: status, pages: 0, text: status };
}
