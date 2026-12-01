/**
 * What kind of file an upload is. The formats the vault previews are
 * recognised from their first bytes, never from the name, so a renamed file
 * is never handed to a tool that expects something else. Other formats are
 * only stored, and their type, from the name's extension, labels downloads.
 */

export const PREVIEWABLE_MEDIA_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic"] as const;

export type PreviewableMediaType = (typeof PREVIEWABLE_MEDIA_TYPES)[number];

/** How many leading bytes detection needs: a PDF header may sit anywhere in the first kilobyte. */
export const SNIFF_BYTES = 1024;

export function isPreviewable(mediaType: string): mediaType is PreviewableMediaType {
  return (PREVIEWABLE_MEDIA_TYPES as readonly string[]).includes(mediaType);
}

export function detectMediaType(head: Uint8Array, fileName: string): string {
  return sniff(head) ?? fromExtension(fileName) ?? "application/octet-stream";
}

function sniff(head: Uint8Array): PreviewableMediaType | undefined {
  if (startsWith(head, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (ascii(head, 0, SNIFF_BYTES).includes("%PDF-")) return "application/pdf";
  if (isHeic(head)) return "image/heic";
  return undefined;
}

/** HEIC photos, as phones save them: an ISO box named "ftyp" listing an HEVC image brand. */
const HEIC_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs"]);

function isHeic(head: Uint8Array): boolean {
  if (head.length < 16 || ascii(head, 4, 8) !== "ftyp") return false;
  const boxSize = new DataView(head.buffer, head.byteOffset, 4).getUint32(0);
  const end = Math.min(boxSize, head.length);
  // The major brand at 8, then compatible brands from 16, four characters each.
  for (let offset = 8; offset + 4 <= end; offset += offset === 8 ? 8 : 4) {
    if (HEIC_BRANDS.has(ascii(head, offset, offset + 4))) return true;
  }
  return false;
}

const EXTENSIONS: Record<string, string> = {
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  eml: "message/rfc822",
  gif: "image/gif",
  json: "application/json",
  odp: "application/vnd.oasis.opendocument.presentation",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odt: "application/vnd.oasis.opendocument.text",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  rtf: "application/rtf",
  tif: "image/tiff",
  tiff: "image/tiff",
  txt: "text/plain",
  webp: "image/webp",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xml: "application/xml",
  zip: "application/zip",
};

function fromExtension(fileName: string): string | undefined {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? undefined : EXTENSIONS[fileName.slice(dot + 1).toLowerCase()];
}

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return prefix.every((byte, index) => bytes[index] === byte);
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}
