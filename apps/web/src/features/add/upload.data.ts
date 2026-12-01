import type { NewDocument } from "@document-vault/contract";
import { api } from "../../lib/api";

export function createDocument(input: NewDocument) {
  return api.documents.create(input);
}
