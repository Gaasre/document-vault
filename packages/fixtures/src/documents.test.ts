import { describe, expect, test } from "bun:test";
import { fakePdf, fakePng } from "./documents";

const text = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe("fakePdf", () => {
  test("writes a PDF with one page per entry and the lines as text", () => {
    const pdf = text(fakePdf([{ lines: ["Mietvertrag", "Max Mustermann"] }, { lines: ["Seite 2"] }]));
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("/Count 2");
    expect(pdf).toContain("(Mietvertrag) Tj");
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  test("points the cross-reference table at every object", () => {
    const pdf = text(fakePdf([{ lines: ["One"] }]));
    const offsets = [...pdf.matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((offset, index) => {
      expect(pdf.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true);
    });
  });

  test("escapes parentheses and keeps to Latin-1", () => {
    const pdf = text(fakePdf([{ lines: ["Größe (neu)", "فلان"] }]));
    expect(pdf).toContain("(Größe \\(neu\\)) Tj");
    expect(pdf).toContain("(????) Tj");
  });
});

describe("fakePng", () => {
  test("writes a PNG of the asked size", () => {
    const png = fakePng({ width: 30, height: 40 });
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const header = new DataView(png.buffer, png.byteOffset + 16, 8);
    expect([header.getUint32(0), header.getUint32(4)]).toEqual([30, 40]);
  });
});
