import { describe, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileUrls } from "@document-vault/contract";
import { fakePng } from "@document-vault/fixtures";
import { createTestApp } from "../../test/harness";
import { rentalContract, setUpLibrary } from "../../test/library";

const DAY = 24 * 60 * 60 * 1000;

async function filesUnder(dir: string): Promise<string[]> {
  return (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

describe("uploading a file", () => {
  test("stores it and answers with its size and the type read from its bytes", async () => {
    const vault = createTestApp();
    const { cookie } = await vault.setUpAdmin();

    const response = await vault.upload(cookie, rentalContract, "Mietvertrag 2025.pdf");

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: expect.any(String),
      name: "Mietvertrag 2025.pdf",
      size: rentalContract.byteLength,
      mediaType: "application/pdf",
    });
  });

  test("takes the type from the bytes, not from the name", async () => {
    const vault = createTestApp();
    const { cookie } = await vault.setUpAdmin();

    const uploaded = await vault.uploadFile(cookie, fakePng({ width: 40, height: 60 }), "scan.pdf");

    expect(uploaded.mediaType).toBe("image/png");
  });

  test("refuses a file larger than the limit, by its announced size or as it arrives", async () => {
    const vault = createTestApp({ maxUploadBytes: 1000 });
    const { cookie } = await vault.setUpAdmin();

    const announced = await vault.upload(cookie, new Uint8Array(1001), "big.pdf");
    const streamed = await vault.request(fileUrls.upload("big.pdf"), {
      method: "PUT",
      headers: { cookie },
      // A stream has no Content-Length, so the server counts the bytes itself.
      body: new Blob([new Uint8Array(600), new Uint8Array(600)]).stream(),
    });

    for (const response of [announced, streamed]) {
      expect(response.status).toBe(413);
      expect(await response.json()).toEqual({
        error: "PAYLOAD_TOO_LARGE",
        message: "Files can be up to 1000 bytes.",
      });
    }
    expect(await filesUnder(vault.dataDir)).toEqual([]);
  });

  test("is removed when no document claims it within a day", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const { cookie, client } = library.admin;
    const kept = await library.addDocument();
    const forgotten = await vault.uploadFile(cookie, rentalContract, "forgotten.pdf");

    expect(await vault.background.removeStaleUploads(Date.now() + DAY - 60_000)).toBe(0);
    expect(await vault.background.removeStaleUploads(Date.now() + DAY + 60_000)).toBe(1);

    await expect(
      client.documents.create({
        title: "Too late",
        personIds: [library.person.id],
        typeId: kept.type.id,
        fileIds: [forgotten.id],
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const [keptFile] = kept.files;
    expect((await filesUnder(vault.dataDir)).filter((path) => path.includes("originals"))).toEqual([
      expect.stringContaining(keptFile?.id ?? "?"),
    ]);
  });
});
