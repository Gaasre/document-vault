import { describe, expect, test } from "bun:test";
import { SystemInfoSchema } from "./system";

const info = { name: "Document Vault" as const, version: "1.2.3", maxUploadBytes: 95 * 1024 * 1024 };

describe("SystemInfoSchema", () => {
  test("accepts the app name with a version and the upload limit", () => {
    expect(SystemInfoSchema.parse(info)).toEqual(info);
  });

  test("rejects an empty version", () => {
    expect(SystemInfoSchema.safeParse({ ...info, version: "" }).success).toBe(false);
  });
});
