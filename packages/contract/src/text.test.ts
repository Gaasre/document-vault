import { describe, expect, test } from "bun:test";
import { foldName } from "./text";

describe("foldName", () => {
  test("ignores case, in any script", () => {
    expect(foldName("Tax 2025")).toBe(foldName("tax 2025"));
    expect(foldName("ÄRZTE")).toBe(foldName("ärzte"));
  });

  test("treats composed and decomposed letters as one", () => {
    expect(foldName("Café")).toBe(foldName("Café"));
  });
});
