import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { PreviewTools } from "../../platform/preview-tools";
import type { Storage } from "../../platform/storage";
import { type DocumentsDeps, findFileToProcess, recordPreview } from "../documents/documents.service";
import type { JobHandler } from "../jobs/jobs.service";

/**
 * Previews: every page of a PDF, and every photo, as a WebP image the
 * browser shows on any device, plus a small thumbnail of the first page for
 * the library (ADR 13). They are derived data: deleting derived/ and running
 * the jobs again rebuilds them from the originals.
 */

export interface PreviewsDeps {
  documents: DocumentsDeps;
  storage: Storage;
  tools: PreviewTools;
}

/** Wide enough to read a page full screen on a laptop; an A4 page is about 200 KB. */
export const PAGE_WIDTH = 1600;
/** Twice the width of a library card, for sharp screens. */
export const THUMB_WIDTH = 480;

// The household server runs other apps: one image at a time, and no cache held between jobs.
sharp.concurrency(1);
sharp.cache(false);

/** Makes a file's previews, replacing any it had. Does nothing for a file that is gone or not previewable. */
export async function makePreview(deps: PreviewsDeps, fileId: string): Promise<void> {
  const file = findFileToProcess(deps.documents, fileId);
  if (!file) return;

  await mkdir(deps.storage.derivedRoot, { recursive: true });
  // Built beside the final folder, then swapped in, so a page is never seen half written.
  const work = await mkdtemp(join(deps.storage.derivedRoot, `.${fileId}-`));
  try {
    const sources = await pageSources(deps.tools, file, work);
    const [first] = sources;
    if (!first) throw new Error("the file has no pages");
    for (const [index, source] of sources.entries()) {
      await toWebp(source, join(work, `page-${index + 1}.webp`), PAGE_WIDTH);
    }
    await toWebp(first, join(work, "thumb.webp"), THUMB_WIDTH);
    for (const source of sources) if (source !== file.path) await rm(source, { force: true });

    const target = deps.storage.derivedDir(fileId);
    await rm(target, { recursive: true, force: true });
    await rename(work, target);
    // A file removed while its preview was made takes the preview with it.
    if (!recordPreview(deps.documents, fileId, { status: "ready", pages: sources.length })) {
      await rm(target, { recursive: true, force: true });
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** The preview job: makes previews, and marks the file failed once every attempt has. */
export function previewJob(deps: PreviewsDeps): JobHandler {
  return {
    run: (fileId) => makePreview(deps, fileId),
    failed: (fileId) => {
      recordPreview(deps.documents, fileId, { status: "failed" });
    },
  };
}

/** One image per page, in order: PDF pages drawn by poppler, a HEIC photo decoded by libheif, or the photo itself. */
async function pageSources(
  tools: PreviewTools,
  file: NonNullable<ReturnType<typeof findFileToProcess>>,
  work: string,
): Promise<string[]> {
  switch (file.mediaType) {
    case "application/pdf":
      return tools.renderPdfPages(file.path, work, PAGE_WIDTH);
    case "image/heic":
      return [await tools.decodeHeic(file.path, work)];
    case "image/jpeg":
    case "image/png":
      return [file.path];
  }
}

/** Upright (photos carry their rotation in EXIF), on white, no wider than `width`, as WebP. */
async function toWebp(source: string, target: string, width: number): Promise<void> {
  await sharp(source)
    .rotate()
    .flatten({ background: "#ffffff" })
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(target);
}
