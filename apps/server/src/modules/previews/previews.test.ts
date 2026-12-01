import { describe, expect, test } from "bun:test";
import { fileUrls } from "@document-vault/contract";
import sharp from "sharp";
import { fakePreviewTools } from "../../test/fake-preview-tools";
import { createTestApp } from "../../test/harness";
import { setUpLibrary } from "../../test/library";
import { RETRY_DELAYS_MS } from "../jobs/jobs.service";
import { PAGE_WIDTH, THUMB_WIDTH } from "./previews.service";

async function imageSize(response: Response) {
  const { width, height, format } = await sharp(await response.arrayBuffer()).metadata();
  return { width, height, format };
}

describe("making previews", () => {
  test("draws every page of a PDF, and a thumbnail of the first", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const saved = await library.addDocument();
    expect(saved.files[0]).toMatchObject({ preview: "pending", pages: 0 });

    expect(await vault.runJobs()).toBe(1);

    const document = await library.admin.client.documents.get({ id: saved.id });
    const [file] = document.files;
    expect(file).toMatchObject({ preview: "ready", pages: 2 });
    const lastPage = await vault.get(library.admin.cookie, fileUrls.page(file?.id ?? "", 2));
    const thumb = await vault.get(library.admin.cookie, fileUrls.thumb(file?.id ?? ""));
    expect(await imageSize(lastPage)).toMatchObject({ format: "webp" });
    expect(await imageSize(thumb)).toMatchObject({ format: "webp", width: 210 });
  });

  test("turns a photo upright and keeps it within the page width", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    // A phone held sideways: the pixels lie on their side, and EXIF says to turn them a quarter.
    const sideways = await sharp({
      create: { width: 2400, height: 1800, channels: 3, background: "#f4f1ea" },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const saved = await library.addDocument([{ bytes: new Uint8Array(sideways), name: "IMG_0042.JPG" }]);
    const [file] = saved.files;

    await vault.runJobs();

    const page = await vault.get(library.admin.cookie, fileUrls.page(file?.id ?? "", 1));
    const thumb = await vault.get(library.admin.cookie, fileUrls.thumb(file?.id ?? ""));
    expect(await imageSize(page)).toEqual({ format: "webp", width: PAGE_WIDTH, height: 2133 });
    expect(await imageSize(thumb)).toMatchObject({ width: THUMB_WIDTH });
  });

  test("tries three more times with longer waits, then marks the file failed and keeps it downloadable", async () => {
    const tools = fakePreviewTools({ failing: true });
    const vault = createTestApp({ previewTools: tools });
    const library = await setUpLibrary(vault);
    const saved = await library.addDocument();
    const fileId = saved.files[0]?.id ?? "";
    const status = async () =>
      (await library.admin.client.documents.get({ id: saved.id })).files[0]?.preview ?? "missing";

    let now = Date.now();
    expect(await vault.runJobs(now)).toBe(1);
    for (const delay of RETRY_DELAYS_MS) {
      expect(await status()).toBe("pending");
      expect(await vault.runJobs(now + delay - 1000)).toBe(0);
      now += delay;
      expect(await vault.runJobs(now)).toBe(1);
    }

    expect(tools.runs).toBe(4);
    expect(await status()).toBe("failed");
    expect(await vault.runJobs(now + 24 * 60 * 60 * 1000)).toBe(0);
    expect((await vault.get(library.admin.cookie, fileUrls.original(fileId))).status).toBe(200);
  });

  test("run on their own once the background work has started", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    vault.background.start();
    try {
      const saved = await library.addDocument();
      const ready = async () => {
        for (let tries = 0; tries < 100; tries += 1) {
          const document = await library.admin.client.documents.get({ id: saved.id });
          if (document.files[0]?.preview === "ready") return true;
          await Bun.sleep(20);
        }
        return false;
      };
      expect(await ready()).toBe(true);
    } finally {
      await vault.background.stop();
    }
  });

  test("skips files the vault cannot preview, which stay downloadable", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);

    const saved = await library.addDocument([{ bytes: "PK\u0003\u0004 fake", name: "Nebenkosten.xlsx" }]);

    expect(saved.files[0]).toMatchObject({ preview: "none", pages: 0 });
    expect(await vault.runJobs()).toBe(0);
  });
});
