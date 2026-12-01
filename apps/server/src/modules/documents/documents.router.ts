import { os } from "../../orpc";
import type { AuthGuards } from "../accounts/accounts.guards";
import {
  createDocument,
  DocumentError,
  type DocumentsDeps,
  documentFacets,
  getDocument,
  listDocuments,
  listTags,
} from "./documents.service";

const MISSING: Record<DocumentError["reason"], string> = {
  "person-not-found": "This person is no longer in the vault. Choose another one.",
  "type-not-found": "This type no longer exists. Choose another one.",
  "files-not-found": "A file is no longer uploaded, perhaps because it waited more than a day. Add it again.",
};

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

      create: signedIn.documents.create.handler(({ input, context, errors }) => {
        try {
          return createDocument(deps, context.member.id, input);
        } catch (error) {
          if (error instanceof DocumentError) throw errors.NOT_FOUND({ message: MISSING[error.reason] });
          throw error;
        }
      }),
    },

    tags: {
      list: signedIn.tags.list.handler(() => listTags(deps)),
    },
  };
}
