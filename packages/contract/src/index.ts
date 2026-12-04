/**
 * The API contract, written once and shared: the server implements it and the
 * web app calls it through a typed client. Schemas and procedure shapes only,
 * so nothing here pulls server code into the browser bundle.
 */
import type { ContractRouterClient } from "@orpc/contract";
import { me, setup } from "./accounts";
import { types } from "./doc-types";
import { documents, tags } from "./documents";
import { people, persons } from "./persons";
import { apiKey } from "./stats";
import { system } from "./system";

export const contract = {
  system,
  setup,
  me,
  persons,
  people,
  types,
  tags,
  documents,
  apiKey,
};

export type Contract = typeof contract;

/** The typed client the web app and the server's tests use. */
export type ApiClient = ContractRouterClient<Contract>;

export {
  AUTH_ERRORS,
  EmailSchema,
  MAX_PASSWORD_LENGTH,
  type Member,
  MemberSchema,
  MIN_PASSWORD_LENGTH,
  NameSchema,
  type NewAccount,
  NewAccountSchema,
  PasswordSchema,
  type Role,
  RoleSchema,
  type SignInDetails,
  SignInDetailsSchema,
} from "./accounts";
export { type DocType, DocTypeNameSchema, DocTypeSchema } from "./doc-types";
export {
  type Document,
  type DocumentChanges,
  DocumentChangesSchema,
  DocumentDateSchema,
  type DocumentFacets,
  DocumentFacetsSchema,
  type DocumentFile,
  DocumentFileSchema,
  type DocumentFilter,
  DocumentFilterSchema,
  DocumentPageSchema,
  DocumentSchema,
  type DocumentSummary,
  DocumentSummarySchema,
  DocumentTitleSchema,
  fileUrls,
  MAX_FILES_PER_DOCUMENT,
  MAX_TAGS_PER_DOCUMENT,
  type NewDocument,
  NewDocumentSchema,
  type PreviewStatus,
  PreviewStatusSchema,
  type SnippetPart,
  SnippetPartSchema,
  TagSchema,
  TagsSchema,
  type TextStatus,
  TextStatusSchema,
  type UploadError,
  UploadErrorSchema,
  type UploadedFile,
  UploadedFileSchema,
} from "./documents";
export { type Person, type PersonDetails, PersonDetailsSchema, PersonSchema } from "./persons";
export { STATS_PATH, type Stats, StatsSchema } from "./stats";
export { type SystemInfo, SystemInfoSchema } from "./system";
export { foldName } from "./text";
