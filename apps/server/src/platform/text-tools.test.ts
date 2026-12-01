import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakePdf } from "@document-vault/fixtures";
import sharp from "sharp";
import { createTextTools } from "./text-tools";

/**
 * The real pdftotext, pdftoppm and Tesseract. Everyday tests use a fake; CI
 * installs the tools so these run there. They are skipped on a machine without them.
 */
const tools = createTextTools(["eng", "fra", "deu", "ara"]);
const hasPoppler = Bun.which("pdftotext") !== null && Bun.which("pdftoppm") !== null;
const hasTesseract = Bun.which("tesseract") !== null;

const invoice = fakePdf([{ lines: ["Zahnarztpraxis Musterstadt", "Rechnung für Max Mustermann"] }]);

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "vault-text-"));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe.skipIf(!hasPoppler)("pdftotext", () => {
  test("reads the text each page of a PDF carries, and none on a page without", async () => {
    const pdf = join(dir, "contract.pdf");
    await writeFile(pdf, fakePdf([{ lines: ["Mietvertrag", "Musterstraße 1"] }, { lines: [] }]));

    const pages = await tools.pdfPageTexts(pdf);

    expect(pages.map((page) => page.trim())).toEqual(["Mietvertrag\nMusterstraße 1", ""]);
  });
});

describe.skipIf(!hasPoppler || !hasTesseract)("Tesseract", () => {
  test("recognizes the text on a page drawn from a PDF", async () => {
    const pdf = join(dir, "invoice.pdf");
    await writeFile(pdf, invoice);

    const page = await tools.renderPdfPage(pdf, 1, dir);

    expect(await tools.recognize(page, dir)).toContain("Zahnarztpraxis Musterstadt");
  });

  test("turns a photo taken sideways upright before recognizing it", async () => {
    const pdf = join(dir, "invoice.pdf");
    await writeFile(pdf, invoice);
    const page = await tools.renderPdfPage(pdf, 1, dir);
    // A phone held sideways: the pixels lie on their side, and EXIF says to turn them a quarter.
    const photo = join(dir, "sideways.jpg");
    await sharp(page).rotate(-90).jpeg().withMetadata({ orientation: 6 }).toFile(photo);

    expect(await tools.recognize(photo, dir)).toContain("Zahnarztpraxis Musterstadt");
  });
});
