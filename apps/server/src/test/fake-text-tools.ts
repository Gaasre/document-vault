import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { TextTools } from "../platform/text-tools";

/**
 * Stands in for pdftotext and Tesseract in everyday tests. A PDF's own text is
 * read from the lines the fixtures write; recognizing an image gives
 * `recognized`, as if Tesseract had read it there. The real tools are tested in
 * platform/text-tools.test.ts.
 */
export function fakeTextTools(options: { recognized?: string } = {}): TextTools & { recognitions: number } {
  const tools = {
    recognitions: 0,
    async pdfPageTexts(pdfPath: string) {
      // fakePdf in the fixtures writes Latin-1, and each page's lines as "(line) Tj" in its content stream.
      const pdf = await readFile(pdfPath, "latin1");
      return [...pdf.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(([, stream = ""]) =>
        [...stream.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)]
          .map(([, line = ""]) => line.replace(/\\(.)/g, "$1"))
          .join("\n"),
      );
    },
    async renderPdfPage(_pdfPath: string, page: number, outDir: string) {
      return join(outDir, `ocr-page-${page}.png`);
    },
    async recognize() {
      tools.recognitions += 1;
      return options.recognized ?? "";
    },
  };
  return tools;
}
