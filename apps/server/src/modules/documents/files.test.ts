import { describe, expect, test } from "bun:test";
import { fileUrls } from "@document-vault/contract";
import { createTestApp } from "../../test/harness";
import { rentalContract, setUpLibrary } from "../../test/library";

async function savedContract() {
  const vault = createTestApp();
  const library = await setUpLibrary(vault);
  const document = await library.addDocument([{ bytes: rentalContract, name: "Mietvertrag Müller.pdf" }]);
  const [file] = document.files;
  if (!file) throw new Error("the document has no file");
  return { vault, cookie: library.admin.cookie, file };
}

describe("downloading an original", () => {
  test("sends the exact bytes as a download under the name it was uploaded with", async () => {
    const { vault, cookie, file } = await savedContract();

    const response = await vault.get(cookie, fileUrls.original(file.id));

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(rentalContract));
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="Mietvertrag M_ller.pdf"; filename*=UTF-8''Mietvertrag%20M%C3%BCller.pdf`,
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  test("sends part of the file when asked, so a download can resume", async () => {
    const { vault, cookie, file } = await savedContract();

    const response = await vault.get(cookie, fileUrls.original(file.id), { range: "bytes=0-7" });

    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe(`bytes 0-7/${rentalContract.byteLength}`);
    expect(await response.text()).toBe("%PDF-1.4");
  });

  test("needs a member who is signed in", async () => {
    const { vault, file } = await savedContract();
    for (const path of [fileUrls.original(file.id), fileUrls.page(file.id, 1), fileUrls.thumb(file.id)]) {
      expect((await vault.get(undefined, path)).status).toBe(401);
    }
  });

  test("answers 404 for a file that does not exist", async () => {
    const { vault, cookie } = await savedContract();
    expect((await vault.get(cookie, fileUrls.original("no-such-file"))).status).toBe(404);
    expect((await vault.get(cookie, fileUrls.original("../../vault.db"))).status).toBe(404);
  });
});

describe("page previews", () => {
  test("are served once the background job has made them", async () => {
    const { vault, cookie, file } = await savedContract();
    expect((await vault.get(cookie, fileUrls.page(file.id, 1))).status).toBe(404);
    expect((await vault.get(cookie, fileUrls.thumb(file.id))).status).toBe(404);

    await vault.runJobs();

    const page = await vault.get(cookie, fileUrls.page(file.id, 2));
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toBe("image/webp");
    expect(page.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
    expect((await vault.get(cookie, fileUrls.thumb(file.id))).status).toBe(200);
  });

  test("answer 404 for a page the file does not have", async () => {
    const { vault, cookie, file } = await savedContract();
    await vault.runJobs();
    for (const page of ["3", "0", "-1", "1.5", "one"]) {
      expect((await vault.get(cookie, `/api/files/${file.id}/pages/${page}`)).status).toBe(404);
    }
  });
});
