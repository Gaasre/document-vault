import { describe, expect, test } from "bun:test";
import { attachment, parseRange } from "./file-response";

describe("parseRange", () => {
  test("reads a closed, an open and a suffix range", () => {
    expect(parseRange("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 });
    expect(parseRange("bytes=900-", 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange("bytes=-100", 1000)).toEqual({ start: 900, end: 999 });
  });

  test("clamps the end to the file", () => {
    expect(parseRange("bytes=500-5000", 1000)).toEqual({ start: 500, end: 999 });
  });

  test("refuses ranges outside the file, several ranges and other units", () => {
    expect(parseRange("bytes=1000-", 1000)).toBeUndefined();
    expect(parseRange("bytes=0-1,5-6", 1000)).toBeUndefined();
    expect(parseRange("items=0-1", 1000)).toBeUndefined();
    expect(parseRange("bytes=-0", 1000)).toBeUndefined();
  });
});

describe("attachment", () => {
  test("keeps a plain name readable for every client", () => {
    expect(attachment("payslip.pdf")).toBe(
      `attachment; filename="payslip.pdf"; filename*=UTF-8''payslip.pdf`,
    );
  });

  test("encodes names with accents, Arabic letters and quotes", () => {
    expect(attachment(`Größe "neu".pdf`)).toBe(
      `attachment; filename="Gr__e _neu_.pdf"; filename*=UTF-8''Gr%C3%B6%C3%9Fe%20%22neu%22.pdf`,
    );
    expect(attachment("عقد.pdf")).toContain("filename*=UTF-8''%D8%B9%D9%82%D8%AF.pdf");
  });
});
