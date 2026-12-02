import { describe, expect, test } from "bun:test";
import { fakePdf, fakePng } from "@document-vault/fixtures";
import { fakeTextTools } from "../../test/fake-text-tools";
import { createTestApp } from "../../test/harness";
import { setUpLibrary, typeNamed } from "../../test/library";

type Library = Awaited<ReturnType<typeof setUpLibrary>>;

const titles = (page: { items: { title: string }[] }) => page.items.map((item) => item.title);

function letter(...lines: string[]) {
  return [{ bytes: fakePdf([{ lines }]), name: "letter.pdf" }];
}

/** Two payslips, Max's and Erika's, and the rental contract they share, added in that order. */
async function addThreeDocuments(library: Library) {
  const erika = await library.admin.client.persons.create({ name: "Erika Mustermann" });
  const payslip = typeNamed(library.types, "Payslip").id;
  await library.addDocument(undefined, {
    title: "Payslip March",
    typeId: payslip,
    date: "2025-03-31",
    tags: ["work"],
  });
  await library.addDocument(undefined, {
    title: "Payslip April",
    personIds: [erika.id],
    typeId: payslip,
    date: "2025-04-30",
    tags: ["work"],
  });
  await library.addDocument(undefined, {
    title: "Rental contract",
    personIds: [library.person.id, erika.id],
    date: "2024-01-01",
    tags: ["flat"],
  });
  return { erika, payslip };
}

describe("searching the library", () => {
  test("finds documents as soon as they are saved, by every word of their title, tags, person and type", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    await library.addDocument(undefined, { title: "Rental contract", tags: ["Flat"] });
    await library.addDocument(undefined, {
      title: "Payslip March",
      typeId: typeNamed(library.types, "Payslip").id,
    });
    const search = async (q: string) => titles(await library.admin.client.documents.list({ q }));

    expect(await search("RENTAL")).toEqual(["Rental contract"]);
    expect(await search("flat contr")).toEqual(["Rental contract"]);
    expect(await search("payslip max")).toEqual(["Payslip March"]);
    expect(await search("payslip flat")).toEqual([]);
  });

  test("ignores case, accents, and Arabic short vowels and letter variants", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    await library.addDocument(undefined, { title: "Relevé de compte" });
    await library.addDocument(undefined, { title: "بِطَاقَةُ الإِقَامَة" });
    const search = async (q: string) => titles(await library.admin.client.documents.list({ q }));

    expect(await search("RELEVE")).toEqual(["Relevé de compte"]);
    expect(await search("بطاقه الاقامه")).toEqual(["بِطَاقَةُ الإِقَامَة"]);
  });

  test("finds the text inside files once it is read, and shows where", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    await library.addDocument(letter("Mietvertrag", "Musterstraße 1, 12345 Musterstadt"));
    const search = () => library.admin.client.documents.list({ q: "musterstrasse" });
    expect((await search()).items).toEqual([]);
    expect((await library.admin.client.documents.list()).items[0]?.readingText).toBe(true);

    await vault.runJobs();

    const [found] = (await search()).items;
    expect(found?.readingText).toBe(false);
    expect(found?.snippet).toEqual([
      { text: "Mietvertrag ", match: false },
      { text: "Musterstraße", match: true },
      { text: " 1, 12345 Musterstadt", match: false },
    ]);
  });

  test("recognizes text only on the pages of a PDF that carry none", async () => {
    const tools = fakeTextTools({ recognized: "Zahnarztpraxis Dr. Muster" });
    const vault = createTestApp({ textTools: tools });
    const library = await setUpLibrary(vault);
    const scanned = fakePdf([{ lines: ["Rechnung für Ihre Behandlung", "Max Mustermann"] }, { lines: [] }]);
    await library.addDocument([{ bytes: scanned, name: "rechnung.pdf" }], { title: "Dentist" });

    await vault.runJobs();

    expect(tools.recognitions).toBe(1);
    const found = await library.admin.client.documents.list({ q: "behandlung zahnarztpraxis" });
    expect(titles(found)).toEqual(["Dentist"]);
  });

  test("recognizes the text in photos", async () => {
    const vault = createTestApp({ textTools: fakeTextTools({ recognized: "Personalausweis" }) });
    const library = await setUpLibrary(vault);
    const photo = { bytes: fakePng({ width: 86, height: 54 }), name: "IMG_0042.png" };
    await library.addDocument([photo], { title: "ID card" });

    await vault.runJobs();

    expect(titles(await library.admin.client.documents.list({ q: "personalausweis" }))).toEqual(["ID card"]);
  });

  test("ranks title matches above text inside files, a page at a time", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    await library.addDocument(undefined, { title: "Car insurance" });
    await library.addDocument(letter("Your insurance number"), { title: "Letter" });
    await vault.runJobs();
    const { client } = library.admin;

    const first = await client.documents.list({ q: "insurance", limit: 1 });
    const second = await client.documents.list({ q: "insurance", limit: 1, cursor: first.nextCursor ?? "" });

    expect(titles(first)).toEqual(["Car insurance"]);
    expect(titles(second)).toEqual(["Letter"]);
    expect(second.nextCursor).toBeNull();
  });

  test("finds documents under their person's new name", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    await library.addDocument();

    await library.admin.client.people.rename({ id: library.person.id, name: "Maximilian" });

    expect(titles(await library.admin.client.documents.list({ q: "maximilian" }))).toEqual([
      "Rental contract",
    ]);
  });

  test("finds documents under their type's new name", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    await library.addDocument();

    await library.admin.client.types.rename({ id: typeNamed(library.types, "Contract").id, name: "Lease" });

    expect(titles(await library.admin.client.documents.list({ q: "lease" }))).toEqual(["Rental contract"]);
  });

  test("indexes the documents saved before search existed when the vault starts", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    await library.addDocument();
    vault.db.$client.run("DELETE FROM document_search");

    vault.background.start();
    await vault.background.stop();

    expect(titles(await library.admin.client.documents.list({ q: "rental" }))).toEqual(["Rental contract"]);
  });
});

test("gives the text read from a document's files, in their order, to copy", async () => {
  const vault = createTestApp();
  const library = await setUpLibrary(vault);
  const saved = await library.addDocument([...letter("Seite eins"), ...letter("Seite zwei")]);

  await vault.runJobs();

  expect(await library.admin.client.documents.text({ id: saved.id })).toBe("Seite eins\n\nSeite zwei");
});

describe("filtering the library", () => {
  test("keeps the documents of one person, type, tag and year, newest first", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const { erika, payslip } = await addThreeDocuments(library);
    const list = async (filter: object) => titles(await library.admin.client.documents.list(filter));

    expect(await list({ personId: library.person.id })).toEqual(["Rental contract", "Payslip March"]);
    expect(await list({ typeId: payslip, year: 2025 })).toEqual(["Payslip April", "Payslip March"]);
    expect(await list({ tag: "WORK", personId: erika.id })).toEqual(["Payslip April"]);
  });

  test("lists a shared document under each of its persons, and finds it by either name", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const { erika } = await addThreeDocuments(library);
    const list = async (filter: object) => titles(await library.admin.client.documents.list(filter));

    expect(await list({ personId: erika.id })).toEqual(["Rental contract", "Payslip April"]);
    expect(await list({ q: "erika contract" })).toEqual(["Rental contract"]);
  });

  test("counts each filter's values as if that filter were off", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const { erika } = await addThreeDocuments(library);

    const facets = await library.admin.client.documents.facets({ personId: library.person.id });

    expect(facets).toEqual({
      total: 3,
      persons: [
        { ...erika, count: 2 },
        { ...library.person, count: 2 },
      ],
      types: [
        { ...typeNamed(library.types, "Contract"), count: 1 },
        { ...typeNamed(library.types, "Payslip"), count: 1 },
      ],
      tags: [
        { name: "flat", count: 1 },
        { name: "work", count: 1 },
      ],
      years: [
        { year: 2025, count: 1 },
        { year: 2024, count: 1 },
      ],
    });
  });
});
