import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTestApp } from "./test/harness";

describe("health check", () => {
  test("answers ok for Docker", async () => {
    const { app } = createTestApp();
    const response = await app.request("/healthz");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});

describe("system.info", () => {
  test("returns the app name, version and upload limit through the typed client", async () => {
    const { client } = createTestApp({ version: "1.2.3", maxUploadBytes: 1000 });
    expect(await client.system.info()).toEqual({
      name: "Document Vault",
      version: "1.2.3",
      maxUploadBytes: 1000,
    });
  });
});

describe("the API", () => {
  test("refuses calls without the header a cross-site form cannot send", async () => {
    const { request } = createTestApp();
    const response = await request("/rpc/setup/status", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(response.status).toBe(403);
  });

  test("answers only on PUBLIC_URL and LOCAL_URL once they are set", async () => {
    const { request } = createTestApp({
      allowedOrigins: ["https://vault.example.com", "http://nas.local:8080"],
    });
    const call = (origin: string) =>
      request("/rpc/setup/status", { method: "POST", headers: { "x-csrf-token": "orpc" } }, { origin });

    expect((await call("http://nas.local:8080")).status).toBe(200);
    expect((await call("http://attacker.example:8080")).status).toBe(421);
  });

  test("keeps the household's documents from anyone signed out", async () => {
    const vault = createTestApp();
    await vault.setUpAdmin();
    const { client } = vault;
    for (const call of [client.persons.list, client.types.list, client.tags.list, client.documents.list]) {
      await expect(call()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
  });

  test("still serves the health check on any address, for Docker", async () => {
    const { request } = createTestApp({ allowedOrigins: ["https://vault.example.com"] });
    expect((await request("/healthz", {}, { origin: "http://172.17.0.2:8080" })).status).toBe(200);
  });
});

describe("security headers", () => {
  test("sets a strict content security policy on every response", async () => {
    const { app } = createTestApp();
    const response = await app.request("/healthz");
    const csp = response.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  });
});

describe("web app", () => {
  let webDir: string;

  beforeAll(async () => {
    webDir = await mkdtemp(join(tmpdir(), "vault-web-"));
    await mkdir(join(webDir, "assets"));
    await writeFile(join(webDir, "index.html"), "<!doctype html><title>Document Vault</title>");
    await writeFile(join(webDir, "assets", "app-1a2b3c.js"), "console.log('app')");
  });

  afterAll(async () => {
    await rm(webDir, { recursive: true, force: true });
  });

  test("serves hashed assets with a long cache", async () => {
    const { app } = createTestApp({ webDir });
    const response = await app.request("/assets/app-1a2b3c.js");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("immutable");
  });

  test("answers client-side routes with index.html", async () => {
    const { app } = createTestApp({ webDir });
    const response = await app.request("/documents/0190a5b2");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(await response.text()).toContain("<title>Document Vault</title>");
  });

  test("never serves files outside the web app folder", async () => {
    const { app } = createTestApp({ webDir });
    const response = await app.request("/..%2f..%2fetc%2fpasswd");
    expect(await response.text()).toContain("<title>Document Vault</title>");
  });

  test("treats a malformed path like any other client-side route", async () => {
    const { app } = createTestApp({ webDir });
    const response = await app.request("/%E0%A4%A");
    expect(response.status).toBe(200);
  });

  test("answers unknown API paths with 404, not the web app", async () => {
    const { app } = createTestApp({ webDir });
    expect((await app.request("/api/nope")).status).toBe(404);
    expect((await app.request("/rpc/nope")).status).toBe(404);
  });
});
