import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { runCommand } from "./process";

/**
 * The command-line tools that turn files into images, behind one seam so
 * everyday tests can use a fake: poppler draws PDF pages, and libheif decodes
 * HEIC photos, which sharp's prebuilt binaries cannot. The Docker image
 * installs both; previews/preview-tools.test.ts runs the real ones in CI.
 */
export interface PreviewTools {
  /** Draws every page of a PDF as a PNG `width` pixels wide into outDir; returns them in page order. */
  renderPdfPages(pdfPath: string, outDir: string, width: number): Promise<string[]>;
  /** Decodes the main image of a HEIC photo, upright, to a PNG in outDir; returns its path. */
  decodeHeic(heicPath: string, outDir: string): Promise<string>;
}

/** One file takes at most this long; a huge PDF fails instead of holding the queue forever. */
const TIMEOUT_MS = 5 * 60 * 1000;

export function createPreviewTools(): PreviewTools {
  return {
    async renderPdfPages(pdfPath, outDir, width) {
      await runCommand(
        [
          "pdftoppm",
          "-png",
          "-scale-to-x",
          String(width),
          "-scale-to-y",
          "-1",
          pdfPath,
          join(outDir, "page"),
        ],
        { timeoutMs: TIMEOUT_MS },
      );
      return imagesInOrder(outDir, "page");
    },

    async decodeHeic(heicPath, outDir) {
      // libheif 1.17 renamed heif-convert to heif-dec; distributions ship one or both.
      const decoder = Bun.which("heif-dec") ? "heif-dec" : "heif-convert";
      await runCommand([decoder, heicPath, join(outDir, "photo.png")], { timeoutMs: TIMEOUT_MS });
      // A photo holding several images is written as photo-1.png, photo-2.png…; the first is the main one.
      const [first] = await imagesInOrder(outDir, "photo");
      if (!first) throw new Error(`${decoder} wrote no image`);
      return first;
    },
  };
}

/** The tools this machine lacks, so the server can say at start why previews would fail. */
export function missingPreviewTools(): string[] {
  const missing: string[] = [];
  if (!Bun.which("pdftoppm")) missing.push("pdftoppm (poppler-utils)");
  if (!Bun.which("heif-dec") && !Bun.which("heif-convert")) missing.push("heif-dec (libheif-examples)");
  return missing;
}

/** PNGs named <prefix>.png or <prefix>-<n>.png, by number: pdftoppm pads it to the page count's width. */
async function imagesInOrder(dir: string, prefix: string): Promise<string[]> {
  const pattern = new RegExp(`^${prefix}(?:-(\\d+))?\\.png$`);
  const numbered = (await readdir(dir)).flatMap((name) => {
    const match = pattern.exec(name);
    return match ? [{ path: join(dir, name), number: Number(match[1] ?? 0) }] : [];
  });
  return numbered.sort((a, b) => a.number - b.number).map((image) => image.path);
}
