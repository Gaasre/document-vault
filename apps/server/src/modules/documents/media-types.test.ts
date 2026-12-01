import { describe, expect, test } from "bun:test";
import { detectMediaType, isPreviewable } from "./media-types";

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(
    parts.flatMap((part) => (typeof part === "string" ? [...Buffer.from(part, "latin1")] : part)),
  );

/** An ISO "ftyp" box with a major brand and compatible brands, as HEIC and AVIF files start. */
function ftyp(major: string, ...compatible: string[]) {
  const size = 16 + 4 * compatible.length;
  return bytes([0, 0, 0, size], "ftyp", major, [0, 0, 0, 0], ...compatible, "rest of the file");
}

describe("detectMediaType", () => {
  test("recognises the previewable formats by their bytes, whatever the name", () => {
    expect(detectMediaType(bytes("%PDF-1.7\n"), "scan")).toBe("application/pdf");
    expect(detectMediaType(bytes([0xff, 0xd8, 0xff, 0xe0]), "photo.png")).toBe("image/jpeg");
    expect(detectMediaType(bytes([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a]), "x.bin")).toBe("image/png");
    expect(detectMediaType(ftyp("heic", "mif1", "heic"), "IMG_0001.HEIC")).toBe("image/heic");
    expect(detectMediaType(ftyp("mif1", "mif1", "heic"), "photo")).toBe("image/heic");
  });

  test("finds a PDF header after a few stray bytes", () => {
    expect(detectMediaType(bytes([0xef, 0xbb, 0xbf], "%PDF-1.4"), "letter.pdf")).toBe("application/pdf");
  });

  test("never trusts the name for a previewable format", () => {
    expect(detectMediaType(bytes("just text"), "fake.pdf")).toBe("application/octet-stream");
    expect(detectMediaType(ftyp("avif", "mif1", "avif"), "photo.heic")).toBe("application/octet-stream");
  });

  test("labels other formats by extension, for downloads", () => {
    const zipHeader = bytes("PK", [3, 4]);
    expect(detectMediaType(zipHeader, "Lohnabrechnung.DOCX")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(detectMediaType(zipHeader, "archive")).toBe("application/octet-stream");
  });
});

describe("isPreviewable", () => {
  test("covers PDF, JPEG, PNG and HEIC only", () => {
    expect(["application/pdf", "image/jpeg", "image/png", "image/heic"].every(isPreviewable)).toBe(true);
    expect(isPreviewable("image/gif")).toBe(false);
  });
});
