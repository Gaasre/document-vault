import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakePdf, fakePng } from "@document-vault/fixtures";
import sharp from "sharp";
import { createPreviewTools } from "./preview-tools";
import { runCommand } from "./process";

/**
 * The real poppler and libheif. Everyday tests use a fake; CI installs the
 * tools so these run there. They are skipped on a machine without them.
 */
const tools = createPreviewTools();
const hasPoppler = Bun.which("pdftoppm") !== null;
const heicDecoder = Bun.which("heif-dec") ?? Bun.which("heif-convert");
const heicEncoder = Bun.which("heif-enc");

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "vault-tools-"));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe.skipIf(!hasPoppler)("poppler", () => {
  test("draws every page of a PDF, in order, at the asked width", async () => {
    const pages = Array.from({ length: 11 }, (_, index) => ({ lines: [`Seite ${index + 1}`] }));
    const pdf = join(dir, "letter.pdf");
    await writeFile(pdf, fakePdf(pages));
    const out = await mkdtemp(join(dir, "pages-"));

    const images = await tools.renderPdfPages(pdf, out, 400);

    // Eleven pages: poppler numbers them page-01 to page-11, which must still sort by number.
    expect(images.map((path) => path.slice(out.length + 1))).toEqual(
      Array.from({ length: 11 }, (_, index) => `page-${String(index + 1).padStart(2, "0")}.png`),
    );
    const { width, height } = await sharp(images[0]).metadata();
    expect(width).toBe(400);
    // An A4 page keeps its shape; poppler versions round the last pixel differently.
    expect(Math.abs(height - 566)).toBeLessThanOrEqual(1);
  });

  test("fails with poppler's own words on a broken PDF", async () => {
    const broken = join(dir, "broken.pdf");
    await writeFile(broken, "%PDF-1.4 and then nothing");
    await expect(tools.renderPdfPages(broken, dir, 400)).rejects.toThrow(/pdftoppm exited with/);
  });
});

describe.skipIf(!heicDecoder || !heicEncoder)("libheif", () => {
  test("decodes the main image of a HEIC photo", async () => {
    const png = join(dir, "source.png");
    const heic = join(dir, "photo.heic");
    await writeFile(png, fakePng({ width: 64, height: 48 }));
    await runCommand(["heif-enc", "-o", heic, png], { timeoutMs: 60_000 });
    const out = await mkdtemp(join(dir, "heic-"));

    const decoded = await tools.decodeHeic(heic, out);

    const { width, height, format } = await sharp(decoded).metadata();
    expect({ width, height, format }).toEqual({ width: 64, height: 48, format: "png" });
  });
});
