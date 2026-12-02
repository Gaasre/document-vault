import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { fakePng } from "@document-vault/fixtures";
import { createStorage } from "../../platform/storage";
import { createTestApp } from "../../test/harness";
import { setUpLibrary, typeNamed } from "../../test/library";

const idFront = { bytes: fakePng({ width: 86, height: 54 }), name: "ausweis-vorne.png" };
const idBack = {
  bytes: fakePng({ width: 86, height: 54, color: [200, 210, 220] }),
  name: "ausweis-hinten.png",
};

async function setUp() {
  const vault = createTestApp();
  const library = await setUpLibrary(vault);
  const storage = createStorage(vault.dataDir);
  /** Whether a file's original or any of its previews is still in the data folder. */
  const onDisk = (fileId: string) =>
    existsSync(storage.originalPath(fileId)) || existsSync(storage.derivedDir(fileId));
  return { vault, library, client: library.admin.client, onDisk };
}

describe("editing a document", () => {
  test("changes only the details it is given", async () => {
    const { library, client } = await setUp();
    const saved = await library.addDocument(undefined, { date: "2024-01-01", tags: ["flat"] });
    const tax = typeNamed(library.types, "Tax");
    const erika = await client.persons.create({ name: "Erika Mustermann" });

    const updated = await client.documents.update({
      id: saved.id,
      title: "Lease",
      personIds: [library.person.id, erika.id],
      typeId: tax.id,
      date: null,
    });

    expect(updated).toEqual({
      ...saved,
      title: "Lease",
      persons: [erika, library.person],
      type: tax,
      date: null,
    });
  });

  test("is found by its new details, and no longer by the old ones", async () => {
    const { library, client } = await setUp();
    const saved = await library.addDocument(undefined, { title: "Rental contract", tags: ["flat"] });
    const search = async (q: string) => (await client.documents.list({ q })).items.map((item) => item.title);

    await client.documents.update({ id: saved.id, title: "Lease", tags: ["home"] });

    expect(await search("rental")).toEqual([]);
    expect(await search("lease home")).toEqual(["Lease"]);
  });

  test("stops suggesting tags no document has any more", async () => {
    const { library, client } = await setUp();
    const saved = await library.addDocument(undefined, { tags: ["flat", "2024"] });
    await library.addDocument(undefined, { tags: ["flat"] });

    await client.documents.update({ id: saved.id, tags: ["home"] });

    expect(await client.tags.list()).toEqual(["flat", "home"]);
  });
});

describe("the files of a saved document", () => {
  test("take new uploads after the ones it has, and preview them", async () => {
    const { vault, library, client } = await setUp();
    const saved = await library.addDocument([idFront]);
    const back = await vault.uploadFile(library.admin.cookie, idBack.bytes, idBack.name);

    await client.documents.addFiles({ id: saved.id, fileIds: [back.id] });
    await vault.runJobs();

    const { files } = await client.documents.get({ id: saved.id });
    expect(files.map((file) => [file.name, file.preview])).toEqual([
      ["ausweis-vorne.png", "ready"],
      ["ausweis-hinten.png", "ready"],
    ]);
  });

  test("take a new order, whose first file becomes the cover", async () => {
    const { library, client } = await setUp();
    const saved = await library.addDocument([idFront, idBack]);
    const [front, back] = saved.files.map((file) => file.id);

    await client.documents.reorderFiles({ id: saved.id, fileIds: [back ?? "", front ?? ""] });

    const [listed] = (await client.documents.list()).items;
    expect(listed?.cover.id).toBe(back);
  });

  test("refuse an order that does not name each of them", async () => {
    const { library, client } = await setUp();
    const saved = await library.addDocument([idFront, idBack]);

    await expect(
      client.documents.reorderFiles({ id: saved.id, fileIds: [saved.files[0]?.id ?? ""] }),
    ).rejects.toMatchObject({ code: "CONFLICT", defined: true });
  });

  test("can be removed one at a time, bytes and all", async () => {
    const { vault, library, client, onDisk } = await setUp();
    const saved = await library.addDocument([idFront, idBack]);
    await vault.runJobs();
    const front = saved.files[0]?.id ?? "";

    const updated = await client.documents.removeFile({ id: saved.id, fileId: front });

    expect(updated.files.map((file) => file.name)).toEqual(["ausweis-hinten.png"]);
    expect(onDisk(front)).toBe(false);
  });

  test("always keep one", async () => {
    const { library, client } = await setUp();
    const saved = await library.addDocument([idFront]);

    await expect(
      client.documents.removeFile({ id: saved.id, fileId: saved.files[0]?.id ?? "" }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "A document keeps at least one file. Delete the document instead.",
    });
  });
});

test("deleting a document removes it for everyone, with its files' bytes", async () => {
  const { vault, library, client, onDisk } = await setUp();
  const saved = await library.addDocument([idFront, idBack]);
  await vault.runJobs();

  await client.documents.remove({ id: saved.id });

  await expect(client.documents.get({ id: saved.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(saved.files.some((file) => onDisk(file.id))).toBe(false);
});
