import { describe, expect, test } from "bun:test";
import { fakePng } from "@document-vault/fixtures";
import { createTestApp, testMember } from "../../test/harness";
import { rentalContract, setUpLibrary, typeNamed } from "../../test/library";

const idFront = { bytes: fakePng({ width: 86, height: 54 }), name: "ausweis-vorne.png" };
const idBack = {
  bytes: fakePng({ width: 86, height: 54, color: [200, 210, 220] }),
  name: "ausweis-hinten.png",
};

describe("saving a document", () => {
  test("keeps its details and its files in the order given", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const idType = typeNamed(library.types, "ID");

    const saved = await library.addDocument([idBack, idFront], {
      title: "  Identity card ",
      typeId: idType.id,
      date: "2031-05-31",
      tags: ["travel", "Travel", " ID  card "],
    });

    expect(saved).toEqual({
      id: expect.any(String),
      title: "Identity card",
      date: "2031-05-31",
      person: library.person,
      type: idType,
      tags: ["ID card", "travel"],
      createdAt: expect.any(Date),
      addedBy: "Max Mustermann",
      files: [
        expect.objectContaining({ name: "ausweis-hinten.png", mediaType: "image/png", preview: "pending" }),
        expect.objectContaining({ name: "ausweis-vorne.png", mediaType: "image/png", preview: "pending" }),
      ],
    });
    expect(await library.admin.client.documents.get({ id: saved.id })).toEqual(saved);
  });

  test("needs no date and no tags", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);

    const saved = await library.addDocument();

    expect(saved).toMatchObject({ date: null, tags: [] });
  });

  test("stores files the vault cannot preview, without a preview", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);

    const saved = await library.addDocument([{ bytes: "PK\u0003\u0004 fake", name: "Nebenkosten.xlsx" }]);

    expect(saved.files).toEqual([
      expect.objectContaining({
        mediaType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        preview: "none",
        pages: 0,
      }),
    ]);
  });

  test("reuses tags across documents, ignoring case", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);

    await library.addDocument(undefined, { tags: ["Car purchase", "tax 2025"] });
    await library.addDocument(undefined, { tags: ["car purchase"] });

    expect(await library.admin.client.tags.list()).toEqual(["Car purchase", "tax 2025"]);
  });

  test("refuses a person or a type that does not exist", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);

    await expect(library.addDocument(undefined, { personId: "no-such-person" })).rejects.toMatchObject({
      code: "NOT_FOUND",
      defined: true,
      message: "This person is no longer in the vault. Choose another one.",
    });
    await expect(library.addDocument(undefined, { typeId: "no-such-type" })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "This type no longer exists. Choose another one.",
    });
  });

  test("claims an upload once, and only the member who sent it", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const { client, cookie } = library.admin;
    const erika = await client.members.create(testMember);
    const erikaSession = await vault.signIn(testMember.email, testMember.password);
    const upload = await vault.uploadFile(cookie, rentalContract, "mietvertrag.pdf");
    const details = {
      title: "Rental contract",
      personId: library.person.id,
      typeId: typeNamed(library.types, "Contract").id,
      fileIds: [upload.id],
    };

    await expect(erikaSession.client.documents.create(details)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await client.documents.create(details);
    await expect(client.documents.create(details)).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "A file is no longer uploaded, perhaps because it waited more than a day. Add it again.",
    });
    expect(erika.role).toBe("member");
  });

  test("leaves nothing behind when it is refused", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const upload = await vault.uploadFile(library.admin.cookie, rentalContract, "mietvertrag.pdf");

    await expect(
      library.admin.client.documents.create({
        title: "Rental contract",
        personId: library.person.id,
        typeId: "no-such-type",
        fileIds: [upload.id],
        tags: ["never saved"],
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    expect((await library.admin.client.documents.list()).items).toEqual([]);
    expect(await library.admin.client.tags.list()).toEqual([]);
    expect(await vault.runJobs()).toBe(0);
  });

  test("needs a member who is signed in", async () => {
    const vault = createTestApp();
    await setUpLibrary(vault);
    await expect(vault.client.documents.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(vault.client.documents.get({ id: "any" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

describe("the library", () => {
  test("lists documents newest added first, with their first file as the cover", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const contract = await library.addDocument();
    const id = await library.addDocument([idFront, idBack], { title: "Identity card" });

    const { items, nextCursor } = await library.admin.client.documents.list();

    expect(items.map((item) => item.title)).toEqual(["Identity card", "Rental contract"]);
    expect(items[0]).toMatchObject({ cover: id.files[0], fileCount: 2, person: library.person });
    expect(items[1]).toMatchObject({ id: contract.id, cover: contract.files[0], fileCount: 1 });
    expect(nextCursor).toBeNull();
  });

  test("comes a page at a time", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    for (const title of ["One", "Two", "Three"]) await library.addDocument(undefined, { title });
    const { client } = library.admin;

    const first = await client.documents.list({ limit: 2 });
    const second = await client.documents.list({ limit: 2, cursor: first.nextCursor ?? "" });

    expect(first.items.map((item) => item.title)).toEqual(["Three", "Two"]);
    expect(second.items.map((item) => item.title)).toEqual(["One"]);
    expect(second.nextCursor).toBeNull();
  });

  test("is shared: every member sees and opens every document", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    await library.admin.client.members.create(testMember);
    const erika = await vault.signIn(testMember.email, testMember.password);
    const fromErika = await library.addDocument(undefined, { title: "Erika's payslip" }, erika);

    const seenByAdmin = await library.admin.client.documents.get({ id: fromErika.id });

    expect(seenByAdmin.addedBy).toBe(testMember.name);
    expect((await erika.client.documents.list()).items).toHaveLength(1);
  });

  test("keeps a removed member's documents", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const erika = await library.admin.client.members.create(testMember);
    const session = await vault.signIn(testMember.email, testMember.password);
    const saved = await library.addDocument(undefined, {}, session);

    await library.admin.client.members.remove({ id: erika.id });

    expect(await library.admin.client.documents.get({ id: saved.id })).toMatchObject({
      title: "Rental contract",
      addedBy: null,
    });
  });

  test("says when a document is not there", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    await expect(library.admin.client.documents.get({ id: "no-such-document" })).rejects.toMatchObject({
      code: "NOT_FOUND",
      defined: true,
      message: "This document is no longer in the vault.",
    });
  });
});
