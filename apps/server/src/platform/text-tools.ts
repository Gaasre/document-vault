import { rm } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { runCommand } from "./process";

/**
 * The command-line tools that read text, behind one seam so everyday tests can
 * use a fake: poppler's pdftotext reads the text a PDF carries, pdftoppm draws
 * a page to recognize, and Tesseract recognizes text in images. The Docker
 * image installs them; text-tools.test.ts runs the real ones in CI.
 */
export interface TextTools {
  /** The text each page of a PDF carries, in page order; "" for a page that carries none, such as a scan. */
  pdfPageTexts(pdfPath: string): Promise<string[]>;
  /** Draws one page of a PDF, counting from 1, as a PNG sharp enough to recognize, into outDir; returns its path. */
  renderPdfPage(pdfPath: string, page: number, outDir: string): Promise<string>;
  /** The text Tesseract recognizes in a PNG or JPEG image, turned upright first; workDir holds what it needs meanwhile. */
  recognize(imagePath: string, workDir: string): Promise<string>;
}

/** One file or page takes at most this long; a huge PDF fails instead of holding the queue forever. */
const TIMEOUT_MS = 5 * 60 * 1000;

/** Tesseract reads best at about 300 dots per inch. */
const OCR_DPI = 300;

/** @param languages Tesseract's codes for the languages to recognize, such as ["eng", "fra"]. */
export function createTextTools(languages: readonly string[]): TextTools {
  return {
    async pdfPageTexts(pdfPath) {
      const text = await runCommand(["pdftotext", "-enc", "UTF-8", pdfPath, "-"], { timeoutMs: TIMEOUT_MS });
      // pdftotext ends every page with a form feed, so the last piece is what follows the last page.
      const pages = text.split("\f");
      pages.pop();
      return pages;
    },

    async renderPdfPage(pdfPath, page, outDir) {
      const base = join(outDir, `ocr-page-${page}`);
      const number = String(page);
      await runCommand(
        [
          "pdftoppm",
          "-png",
          "-gray",
          "-r",
          String(OCR_DPI),
          "-f",
          number,
          "-l",
          number,
          "-singlefile",
          pdfPath,
          base,
        ],
        { timeoutMs: TIMEOUT_MS },
      );
      return `${base}.png`;
    },

    async recognize(imagePath, workDir) {
      // Tesseract ignores a photo's EXIF orientation, so sharp turns it upright, on white, in grey.
      const upright = join(workDir, "ocr-input.png");
      await sharp(imagePath).rotate().flatten({ background: "#ffffff" }).greyscale().png().toFile(upright);
      try {
        return await runCommand(["tesseract", upright, "stdout", "-l", languages.join("+")], {
          timeoutMs: TIMEOUT_MS,
          // One thread: the household server runs other apps, and jobs run one at a time anyway.
          env: { OMP_THREAD_LIMIT: "1" },
        });
      } finally {
        await rm(upright, { force: true });
      }
    },
  };
}

/** The tools this machine lacks, so the server can say at start why reading text would fail. */
export function missingTextTools(): string[] {
  const missing: string[] = [];
  if (!Bun.which("pdftotext")) missing.push("pdftotext (poppler-utils)");
  if (!Bun.which("tesseract")) missing.push("tesseract (tesseract-ocr)");
  return missing;
}
