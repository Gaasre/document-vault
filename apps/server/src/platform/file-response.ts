/**
 * Answers a GET for a file on disk: the whole file, or the one byte range a
 * browser or download manager asked for, so a large download can resume.
 */
export interface FileResponseOptions {
  contentType: string;
  cacheControl: string;
  /** Sends the file as a download under this name, instead of for display. */
  downloadAs?: string;
}

export async function fileResponse(
  request: Request,
  path: string,
  options: FileResponseOptions,
): Promise<Response | undefined> {
  const file = Bun.file(path);
  if (!(await file.exists())) return undefined;
  const size = file.size;

  const headers = new Headers({
    "Content-Type": options.contentType,
    "Cache-Control": options.cacheControl,
    "Accept-Ranges": "bytes",
  });
  if (options.downloadAs !== undefined) headers.set("Content-Disposition", attachment(options.downloadAs));

  const range = request.headers.get("range");
  if (range === null) return new Response(file, { headers });

  const bytes = parseRange(range, size);
  if (!bytes) {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set("Content-Range", `bytes ${bytes.start}-${bytes.end}/${size}`);
  return new Response(file.slice(bytes.start, bytes.end + 1), { status: 206, headers });
}

/**
 * One range of "bytes=start-end", "bytes=start-" or "bytes=-suffix", clamped
 * to the file. Several ranges in one request are rare and not supported.
 */
export function parseRange(header: string, size: number): { start: number; end: number } | undefined {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || size === 0) return undefined;
  const [, from = "", to = ""] = match;
  if (from === "" && to === "") return undefined;

  if (from === "") {
    const suffix = Number(to);
    if (suffix === 0) return undefined;
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(from);
  const end = to === "" ? size - 1 : Math.min(Number(to), size - 1);
  return start <= end ? { start, end } : undefined;
}

/**
 * A Content-Disposition header that keeps any file name intact: an ASCII
 * stand-in for old clients, and the real name encoded as RFC 6266 describes.
 */
export function attachment(fileName: string): string {
  const fallback = fileName.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987(fileName)}`;
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
