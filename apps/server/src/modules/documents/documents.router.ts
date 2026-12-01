import { os } from "../../orpc";
import type { AuthGuards } from "../accounts/accounts.guards";
import {
  addFiles,
  createDocument,
  DocumentError,
  type DocumentErrorReason,
  type DocumentsDeps,
  documentFacets,
  getDocument,
  getDocumentText,
  listDocuments,
  listTags,
  removeDocument,
  removeFile,
  reorderFiles,
  updateDocument,
} from "./documents.service";

/** What the member reads when a change is refused, by the code the contract gives it. */
const REFUSED: Record<DocumentErrorReason, { code: "NOT_FOUND" | "CONFLICT"; message?: string }> = {
  // The contract's own message: "This document is no longer in the vault."
  "document-not-found": { code: "NOT_FOUND" },
  "person-not-found": {
    code: "NOT_FOUND",
    message: "This person is no longer in the vault. Choose another one.",
  },
  "type-not-found": { code: "NOT_FOUND", message: "This type no longer exists. Choose another one." },
  "files-not-found": {
    code: "NOT_FOUND",
    message: "A file is no longer uploaded, perhaps because it waited more than a day. Add it again.",
  },
  "file-not-found": { code: "NOT_FOUND", message: "This file is no longer in the document." },
  // The contract's own messages, one for each procedure that refuses this way.
  "too-many-files": { code: "CONFLICT" },
  "files-changed": { code: "CONFLICT" },
  "last-file": { code: "CONFLICT" },
};

/**
 * Turns a refused change into the procedure's typed error. `errors` is the
 * handler's own, so each procedure answers only with the codes its contract lists.
 */
function refused(
  error: unknown,
  errors: { NOT_FOUND: (options?: { message?: string }) => Error; CONFLICT?: () => Error },
): unknown {
  if (!(error instanceof DocumentError)) return error;
  const { code, message } = REFUSED[error.reason];
  if (code === "CONFLICT" && errors.CONFLICT) return errors.CONFLICT();
  return errors.NOT_FOUND(message === undefined ? undefined : { message });
}

/** The documents and tags slices of the contract. */
export function createDocumentsRouter(deps: DocumentsDeps, guards: AuthGuards) {
  const signedIn = os.use(guards.signedIn);

  return {
    documents: {
      list: signedIn.documents.list.handler(({ input }) => listDocuments(deps, input)),

      facets: signedIn.documents.facets.handler(({ input }) => documentFacets(deps, input)),

      get: signedIn.documents.get.handler(({ input, errors }) => {
        const document = getDocument(deps, input.id);
        if (!document) throw errors.NOT_FOUND();
        return document;
      }),

      text: signedIn.documents.text.handler(({ input, errors }) => {
        const text = getDocumentText(deps, input.id);
        if (text === undefined) throw errors.NOT_FOUND();
        return text;
      }),

      create: signedIn.documents.create.handler(({ input, context, errors }) => {
        try {
          return createDocument(deps, context.member.id, input);
        } catch (error) {
          throw refused(error, errors);
        }
      }),

      update: signedIn.documents.update.handler(({ input: { id, ...changes }, errors }) => {
        try {
          return updateDocument(deps, id, changes);
        } catch (error) {
          throw refused(error, errors);
        }
      }),

      addFiles: signedIn.documents.addFiles.handler(({ input, context, errors }) => {
        try {
          return addFiles(deps, context.member.id, input.id, input.fileIds);
        } catch (error) {
          throw refused(error, errors);
        }
      }),

      reorderFiles: signedIn.documents.reorderFiles.handler(({ input, errors }) => {
        try {
          return reorderFiles(deps, input.id, input.fileIds);
        } catch (error) {
          throw refused(error, errors);
        }
      }),

      removeFile: signedIn.documents.removeFile.handler(async ({ input, errors }) => {
        try {
          return await removeFile(deps, input.id, input.fileId);
        } catch (error) {
          throw refused(error, errors);
        }
      }),

      remove: signedIn.documents.remove.handler(async ({ input, errors }) => {
        try {
          await removeDocument(deps, input.id);
        } catch (error) {
          throw refused(error, errors);
        }
      }),
    },

    tags: {
      list: signedIn.tags.list.handler(() => listTags(deps)),
    },
  };
}
