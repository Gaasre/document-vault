import { describe, expect, test } from "vitest";
import { fileExtension, formatCalendarDay, formatFileSize, titleFromFileName } from "./format";

describe("formatFileSize", () => {
  test("uses the unit people expect", () => {
    expect(formatFileSize(512)).toBe("512 bytes");
    expect(formatFileSize(820 * 1024)).toBe("820 KB");
    expect(formatFileSize(3.4 * 1024 * 1024)).toBe("3.4 MB");
    expect(formatFileSize(95 * 1024 * 1024)).toBe("95 MB");
  });
});

describe("formatCalendarDay", () => {
  test("writes the day itself, whatever the browser's time zone", () => {
    expect(formatCalendarDay("2025-03-14")).toBe("14 Mar 2025");
    expect(formatCalendarDay("2025-01-01")).toBe("1 Jan 2025");
  });
});

describe("titleFromFileName", () => {
  test("drops the extension and turns underscores into spaces", () => {
    expect(titleFromFileName("Mietvertrag_2025__final.pdf")).toBe("Mietvertrag 2025 final");
    expect(titleFromFileName("IMG_0042.HEIC")).toBe("IMG 0042");
    expect(titleFromFileName(".hidden")).toBe(".hidden");
  });
});

describe("fileExtension", () => {
  test("is the extension in capitals, or nothing", () => {
    expect(fileExtension("payslip.pdf")).toBe("PDF");
    expect(fileExtension("README")).toBe("");
  });
});
