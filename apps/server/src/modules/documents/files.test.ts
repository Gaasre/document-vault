import { describe, expect, test } from "bun:test";
import { fileUrls } from "@document-vault/contract";
import { createTestApp } from "../../test/harness";
import { rentalContract, setUpLibrary } from "../../test/library";

async function savedContract() {
  const vault = createTestApp();
  const library = await setUpLibrary(vault);
  const document = await library.addDocument([
    { bytes: rentalContract, name: "Mietvertrag für die Wohnung.pdf" },
  ]);
  const [file] = document.files;
  if (!file) throw new Error("the document has no file");
  return { vault, cookie: library.admin.cookie, document, file };
}

describe("downloading an original", () => {
  test("sends the exact bytes as a download under the name it was uploaded with", async () => {
    const { vault, cookie, file } = await savedContract();

    const response = await vault.get(cookie, fileUrls.original(file.id));

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(rentalContract));
    expect(response.headers.get("content-type")).toBe("application/pdf");
    // The plain name for old clients, the exact one for the rest.
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="Mietvertrag f_r die Wohnung.pdf"; filename*=UTF-8''Mietvertrag%20f%C3%BCr%20die%20Wohnung.pdf`,
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  test("sends part of the file when asked, so a download can resume", async () => {
    const { vault, cookie, file } = await savedContract();

    const response = await vault.get(cookie, fileUrls.original(file.id), { range: "bytes=0-7" });

    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe(`bytes 0-7/${rentalContract.byteLength}`);
    expect(await response.text()).toBe("%PDF-1.4");
  });

  test("serves only files of a saved document", async () => {
    const { vault, cookie } = await savedContract();
    const unclaimed = await vault.uploadFile(cookie, rentalContract, "not saved yet.pdf");

    for (const id of [unclaimed.id, "no-such-file", "../../vault.db"]) {
      expect((await vault.get(cookie, fileUrls.original(id))).status).toBe(404);
    }
  });
});

test("downloads every file of a document in one zip, each under its own name", async () => {
  const vault = createTestApp();
  const library = await setUpLibrary(vault);
  const saved = await library.addDocument([
    { bytes: rentalContract, name: "Mietvertrag.pdf" },
    { bytes: rentalContract, name: "mietvertrag.pdf" },
  ]);

  const response = await vault.get(library.admin.cookie, fileUrls.allFiles(saved.id));

  expect(response.headers.get("content-disposition")).toBe(
    `attachment; filename="Rental contract.zip"; filename*=UTF-8''Rental%20contract.zip`,
  );
  const zip = Buffer.from(await response.arrayBuffer());
  expect(zipEntryNames(zip)).toEqual(["Mietvertrag.pdf", "mietvertrag (2).pdf"]);
  expect(zip.includes(Buffer.from(rentalContract))).toBe(true);
});

/** The names in a ZIP's central directory, in order. */
function zipEntryNames(zip: Buffer): string[] {
  const names: string[] = [];
  for (let at = zip.indexOf("PK\x01\x02"); at !== -1; at = zip.indexOf("PK\x01\x02", at + 46)) {
    names.push(zip.toString("utf8", at + 46, at + 46 + zip.readUInt16LE(at + 28)));
  }
  return names;
}

test("every file route needs a member who is signed in", async () => {
  const { vault, document, file } = await savedContract();

  expect((await vault.upload(undefined, rentalContract, "mietvertrag.pdf")).status).toBe(401);
  const paths = [
    fileUrls.original(file.id),
    fileUrls.allFiles(document.id),
    fileUrls.page(file.id, 1),
    fileUrls.thumb(file.id),
  ];
  for (const path of paths) {
    expect((await vault.get(undefined, path)).status).toBe(401);
  }
});
