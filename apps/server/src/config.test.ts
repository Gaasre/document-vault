import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { ConfigError, loadConfig } from "./config";

describe("loadConfig", () => {
  test("uses safe defaults when nothing is set", () => {
    expect(loadConfig({})).toEqual({
      port: 8080,
      dataDir: resolve("./data"),
      publicUrl: undefined,
      localUrl: undefined,
      trustProxy: undefined,
      ocrLanguages: ["eng", "fra", "deu", "ara"],
      maxUploadBytes: 95 * 1024 * 1024,
      logLevel: "info",
      version: "dev",
    });
  });

  test("treats empty values like unset ones, as a compose file writes them", () => {
    const config = loadConfig({ PUBLIC_URL: "", LOCAL_URL: " ", TRUST_PROXY: "", PORT: "" });
    expect(config.publicUrl).toBeUndefined();
    expect(config.localUrl).toBeUndefined();
    expect(config.trustProxy).toBeUndefined();
    expect(config.port).toBe(8080);
  });

  test("reads the public and local addresses as origins", () => {
    const config = loadConfig({
      PUBLIC_URL: "https://vault.example.com/",
      LOCAL_URL: "http://nas.local:8080",
      TRUST_PROXY: "cloudflare",
    });
    expect(config.publicUrl).toBe("https://vault.example.com");
    expect(config.localUrl).toBe("http://nas.local:8080");
    expect(config.trustProxy).toBe("cloudflare");
  });

  test("rejects a public address over plain HTTP", () => {
    expect(() => loadConfig({ PUBLIC_URL: "http://vault.example.com" })).toThrow(ConfigError);
  });

  test("rejects addresses with a path", () => {
    expect(() => loadConfig({ LOCAL_URL: "http://nas.local:8080/vault" })).toThrow(/without a path/);
  });

  test("lists every problem at once", () => {
    try {
      loadConfig({ PORT: "eighty", TRUST_PROXY: "nginx", LOG_LEVEL: "loud" });
      throw new Error("expected loadConfig to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      expect((error as ConfigError).problems).toHaveLength(3);
    }
  });

  test("reads OCR languages and the upload limit", () => {
    const config = loadConfig({ OCR_LANGS: "eng+deu", MAX_UPLOAD_MB: "50" });
    expect(config.ocrLanguages).toEqual(["eng", "deu"]);
    expect(config.maxUploadBytes).toBe(50 * 1024 * 1024);
  });
});
