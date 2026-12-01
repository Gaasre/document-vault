import { describe, expect, test } from "bun:test";
import { SystemInfoSchema } from "./system";

describe("SystemInfoSchema", () => {
  test("accepts the app name with a version", () => {
    expect(SystemInfoSchema.parse({ name: "Document Vault", version: "1.2.3" })).toEqual({
      name: "Document Vault",
      version: "1.2.3",
    });
  });

  test("rejects an empty version", () => {
    expect(SystemInfoSchema.safeParse({ name: "Document Vault", version: "" }).success).toBe(false);
  });
});
