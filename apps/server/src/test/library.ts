import type { DocType, NewDocument } from "@document-vault/contract";
import { fakePdf } from "@document-vault/fixtures";
import type { createTestApp } from "./harness";

type TestVault = ReturnType<typeof createTestApp>;

/** A fake rental contract: a two-page PDF with a text layer. */
export const rentalContract = fakePdf([
  { lines: ["Mietvertrag", "Max Mustermann", "Musterstraße 1, 12345 Musterstadt"] },
  { lines: ["Seite 2"] },
]);

/**
 * A vault with the admin signed in, ready for documents that belong to the
 * admin. Its `addDocument` uploads the given files and saves a document from them.
 */
export async function setUpLibrary(vault: TestVault) {
  const admin = await vault.setUpAdmin();
  const { id, name } = await admin.client.me.get();
  const person = { id, name };
  const types = await admin.client.types.list();

  async function addDocument(
    files: { bytes: Uint8Array | string; name: string }[] = [
      { bytes: rentalContract, name: "mietvertrag.pdf" },
    ],
    details: Partial<NewDocument> = {},
    session = admin,
  ) {
    const uploads = [];
    for (const file of files) uploads.push(await vault.uploadFile(session.cookie, file.bytes, file.name));
    return session.client.documents.create({
      title: "Rental contract",
      personIds: [person.id],
      typeId: typeNamed(types, "Contract").id,
      fileIds: uploads.map((upload) => upload.id),
      ...details,
    });
  }

  return { admin, person, types, addDocument };
}

export function typeNamed(types: readonly DocType[], name: string): DocType {
  const type = types.find((candidate) => candidate.name === name);
  if (!type) throw new Error(`no type named ${name}`);
  return type;
}
