import { describe, expect, test } from "bun:test";
import { findViolations } from "./check-no-documents";

describe("findViolations", () => {
  test("accepts source code, docs and the env example", () => {
    expect(
      findViolations([
        "apps/server/src/main.ts",
        "packages/ui/src/button/button.module.css",
        "docs/adr/0001-monorepo-with-bun-workspaces.md",
        ".env.example",
        "bun.lock",
      ]),
    ).toEqual([]);
  });

  test("rejects documents and photos anywhere", () => {
    const paths = ["scan.pdf", "apps/server/test/id-card.HEIC", "notes/contract.docx", "photo.jpg"];
    expect(findViolations(paths).map((v) => v.path)).toEqual(paths);
  });

  test("allows images only in screenshot and web icon folders", () => {
    expect(findViolations(["docs/screenshots/library.png", "apps/web/public/icon.png"])).toEqual([]);
    expect(findViolations(["docs/screenshots/letter.pdf"])).toHaveLength(1);
  });

  test("rejects app data and secrets", () => {
    const paths = [
      ".env",
      "apps/server/.env.local",
      "data/vault.db",
      "vault.db-wal",
      "secret.key",
      "tls/server.pem",
    ];
    expect(findViolations(paths).map((v) => v.path)).toEqual(paths);
  });
});
