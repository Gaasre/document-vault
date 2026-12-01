import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { PreviewTools } from "../platform/preview-tools";

/**
 * Stands in for poppler and libheif in everyday tests: it writes one small
 * blank PNG per PDF page (counting the pages the way the fixtures write them)
 * and one for a HEIC photo. The real tools are tested in previews/preview-tools.test.ts.
 */
export function fakePreviewTools(options: { failing?: boolean } = {}): PreviewTools & { runs: number } {
  const tools = {
    runs: 0,
    async renderPdfPages(pdfPath: string, outDir: string) {
      tools.runs += 1;
      if (options.failing) throw new Error("pdftoppm exited with 1: Syntax Error: Couldn't read xref table");
      const pdf = await readFile(pdfPath, "latin1");
      const pages = pdf.match(/\/Type \/Page\b(?!s)/g)?.length ?? 0;
      const paths: string[] = [];
      for (let page = 1; page <= pages; page += 1) {
        paths.push(await blankPng(join(outDir, `page-${page}.png`)));
      }
      return paths;
    },
    async decodeHeic(_heicPath: string, outDir: string) {
      tools.runs += 1;
      if (options.failing) throw new Error("heif-dec exited with 1: Unsupported feature");
      return blankPng(join(outDir, "photo.png"));
    },
  };
  return tools;
}

async function blankPng(path: string): Promise<string> {
  await sharp({ create: { width: 210, height: 297, channels: 3, background: "#ffffff" } })
    .png()
    .toFile(path);
  return path;
}
