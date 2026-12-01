import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import type { PreviewTools } from "../../platform/preview-tools";
import type { Storage } from "../../platform/storage";
import type { TextTools } from "../../platform/text-tools";
import { type DocumentsDeps, findFileToProcess, recordText } from "../documents/documents.service";
import type { JobHandler } from "../jobs/jobs.service";

/**
 * Reading the text inside files, so search finds documents by what they say
 * (ADR 12). A PDF's own text is read first and text recognition runs only on
 * its pages without any, such as scans; photos are always recognized. The
 * text is kept in the database and joins the document's search entry.
 */

export interface TextDeps {
  documents: DocumentsDeps;
  storage: Storage;
  tools: TextTools;
  /** libheif turns HEIC photos into images Tesseract can read. */
  previewTools: Pick<PreviewTools, "decodeHeic">;
}

/**
 * A page whose own text has fewer letters and digits than this is recognized
 * as an image too: a page number or a scanner's stamp does not make a page
 * readable.
 */
export const MIN_PAGE_TEXT = 20;

/** The most text kept from one file, so a book-length PDF cannot swell the database. */
const MAX_TEXT_LENGTH = 1_000_000;

/** Reads a file's text and records it. Does nothing for a file that is gone or not readable. */
export async function readFileText(deps: TextDeps, fileId: string): Promise<void> {
  const file = findFileToProcess(deps.documents, fileId);
  if (!file) return;

  await mkdir(deps.storage.derivedRoot, { recursive: true });
  const work = await mkdtemp(join(deps.storage.derivedRoot, `.text-${fileId}-`));
  try {
    const text = await readText(deps, file, work);
    recordText(deps.documents, fileId, { status: "ready", text: text.slice(0, MAX_TEXT_LENGTH) });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** The text job: reads the text, and marks the file failed once every attempt has. */
export function textJob(deps: TextDeps): JobHandler {
  return {
    run: (fileId) => readFileText(deps, fileId),
    failed: (fileId) => recordText(deps.documents, fileId, { status: "failed" }),
  };
}

async function readText(
  deps: TextDeps,
  file: NonNullable<ReturnType<typeof findFileToProcess>>,
  work: string,
): Promise<string> {
  switch (file.mediaType) {
    case "application/pdf":
      return readPdf(deps.tools, file.path, work);
    case "image/heic":
      return tidy(await deps.tools.recognize(await deps.previewTools.decodeHeic(file.path, work), work));
    case "image/jpeg":
    case "image/png":
      return tidy(await deps.tools.recognize(file.path, work));
  }
}

/** Each page's own text, or what recognition reads on a page with too little of it, pages apart by a blank line. */
async function readPdf(tools: TextTools, path: string, work: string): Promise<string> {
  const pages: string[] = [];
  for (const [index, own] of (await tools.pdfPageTexts(path)).entries()) {
    if (lettersAndDigits(own) >= MIN_PAGE_TEXT) {
      pages.push(tidy(own));
      continue;
    }
    const image = await tools.renderPdfPage(path, index + 1, work);
    const recognized = await tools.recognize(image, work);
    await rm(image, { force: true });
    pages.push(tidy(`${own}\n${recognized}`));
  }
  return pages.filter(Boolean).join("\n\n");
}

function lettersAndDigits(text: string): number {
  return text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
}

/** Without trailing spaces, form feeds and runs of blank lines, which the tools leave behind. */
function tidy(text: string): string {
  return text
    .replace(/[^\S\n]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
