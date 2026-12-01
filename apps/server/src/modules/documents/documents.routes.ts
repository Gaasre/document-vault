import type { UploadError } from "@document-vault/contract";
import { downloadZip } from "client-zip";
import { type Context, Hono } from "hono";
import { attachment, fileResponse } from "../../platform/file-response";
import type { MemberEnv, RouteGuard } from "../accounts/accounts.guards";
import {
  type DocumentsDeps,
  findDocumentDownload,
  findSavedFile,
  receiveUpload,
  UploadRefused,
} from "./documents.service";

/** Page images never change for a file id, so browsers keep them; they are private to the signed-in browser. */
const PREVIEW_CACHE = "private, max-age=31536000, immutable";

/**
 * The plain HTTP routes that carry a document's bytes (ADR 9), mounted under
 * /api. Every one needs a session. The upload is a PUT, which a page on
 * another site cannot send with the vault's cookie, so it needs no CSRF token.
 */
export function documentsRoutes(deps: DocumentsDeps, signedIn: RouteGuard): Hono<MemberEnv> {
  const routes = new Hono<MemberEnv>();

  routes.put("/uploads", signedIn, async (c) => {
    const declaredSize = c.req.header("content-length");
    try {
      const uploaded = await receiveUpload(deps, {
        name: c.req.query("name") ?? "",
        body: c.req.raw.body,
        declaredSize: declaredSize === undefined ? undefined : Number(declaredSize),
        memberId: c.var.member.id,
      });
      return c.json(uploaded, 201);
    } catch (error) {
      if (!(error instanceof UploadRefused)) throw error;
      if (error.reason === "too-large") {
        const limit = formatSize(deps.maxUploadBytes);
        return refuse(c, 413, { error: "PAYLOAD_TOO_LARGE", message: `Files can be up to ${limit}.` });
      }
      const message = error.reason === "empty" ? "This file is empty." : "The file needs a name.";
      return refuse(c, 400, { error: "BAD_REQUEST", message });
    }
  });

  routes.get("/files/:id/original", signedIn, async (c) => {
    const file = findSavedFile(deps, c.req.param("id"));
    if (!file) return notFound(c);
    const response = await fileResponse(c.req.raw, deps.storage.originalPath(file.id), {
      contentType: file.mediaType,
      // Originals only ever download, so the browser never renders what a member uploaded.
      downloadAs: file.name,
      cacheControl: "private, no-store",
    });
    return response ?? notFound(c);
  });

  // Every original of a document in one ZIP, streamed as it is written. The files
  // are stored, not compressed again: PDFs and photos are compressed already.
  routes.get("/documents/:id/files.zip", signedIn, (c) => {
    const download = findDocumentDownload(deps, c.req.param("id"));
    if (!download) return notFound(c);
    const entries = download.files.map((file) => ({
      name: file.name,
      lastModified: file.uploadedAt,
      input: Bun.file(file.path),
    }));
    const zip = downloadZip(entries, { metadata: entries });
    zip.headers.set("Content-Disposition", attachment(`${safeFileName(download.title)}.zip`));
    zip.headers.set("Cache-Control", "private, no-store");
    return zip;
  });

  routes.get("/files/:id/pages/:page", signedIn, async (c) => {
    const file = findSavedFile(deps, c.req.param("id"));
    const page = Number(c.req.param("page"));
    if (file?.previewStatus !== "ready" || !Number.isInteger(page) || page < 1 || page > file.pageCount) {
      return notFound(c);
    }
    const response = await fileResponse(c.req.raw, deps.storage.pagePath(file.id, page), {
      contentType: "image/webp",
      cacheControl: PREVIEW_CACHE,
    });
    return response ?? notFound(c);
  });

  routes.get("/files/:id/thumb", signedIn, async (c) => {
    const file = findSavedFile(deps, c.req.param("id"));
    if (file?.previewStatus !== "ready") return notFound(c);
    const response = await fileResponse(c.req.raw, deps.storage.thumbPath(file.id), {
      contentType: "image/webp",
      cacheControl: PREVIEW_CACHE,
    });
    return response ?? notFound(c);
  });

  return routes;
}

/** A title as a file name: without the characters that file systems refuse. */
function safeFileName(title: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are among those removed.
  return title.replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, "-").trim() || "Document";
}

/** A limit as people say it: "95 MB". */
function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${Math.floor(bytes / (1024 * 1024))} MB`;
  if (bytes >= 1024) return `${Math.floor(bytes / 1024)} KB`;
  return `${bytes} bytes`;
}

function refuse(c: Context<MemberEnv>, status: 400 | 413, body: UploadError) {
  return c.json(body, status);
}

function notFound(c: Context<MemberEnv>) {
  return c.json({ error: "NOT_FOUND" }, 404);
}
