import { describe, expect, test } from "bun:test";
import { isAllowedOrigin, readClient } from "./client";

const request = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers });
const cloudflareHeaders = { "cf-connecting-ip": "203.0.113.7", "x-forwarded-proto": "https" };

describe("readClient", () => {
  test("takes the IP and scheme from the connection by default", () => {
    expect(readClient(request("http://nas.local:8080/rpc/me/get"), "192.168.1.20", undefined)).toEqual({
      ip: "192.168.1.20",
      https: false,
      origin: "http://nas.local:8080",
    });
  });

  test("ignores Cloudflare's headers unless told to trust them", () => {
    const client = readClient(
      request("http://vault.example.com/", cloudflareHeaders),
      "127.0.0.1",
      undefined,
    );
    expect(client).toMatchObject({ ip: "127.0.0.1", https: false });
  });

  test("reads the client IP and HTTPS from Cloudflare when trusted", () => {
    const client = readClient(
      request("http://vault.example.com/", cloudflareHeaders),
      "127.0.0.1",
      "cloudflare",
    );
    expect(client).toEqual({ ip: "203.0.113.7", https: true, origin: "https://vault.example.com" });
  });

  test("still reads the connection for requests at home that skip Cloudflare", () => {
    const client = readClient(request("http://nas.local:8080/"), "192.168.1.20", "cloudflare");
    expect(client).toEqual({ ip: "192.168.1.20", https: false, origin: "http://nas.local:8080" });
  });
});

describe("isAllowedOrigin", () => {
  const configured = ["https://vault.example.com", "http://nas.local:8080"];

  test("allows any address while none is configured", () => {
    expect(isAllowedOrigin("http://192.168.1.20:8080", [])).toBe(true);
  });

  test("allows the configured addresses, exactly", () => {
    expect(isAllowedOrigin("https://vault.example.com", configured)).toBe(true);
    expect(isAllowedOrigin("http://nas.local:8080", configured)).toBe(true);
    expect(isAllowedOrigin("http://vault.example.com", configured)).toBe(false);
    expect(isAllowedOrigin("http://nas.local:9090", configured)).toBe(false);
  });

  test("refuses other host names, such as one rebinding DNS to the server", () => {
    expect(isAllowedOrigin("http://attacker.example:8080", configured)).toBe(false);
  });

  test("always allows the server's own loopback address", () => {
    expect(isAllowedOrigin("http://localhost:8080", configured)).toBe(true);
    expect(isAllowedOrigin("http://127.0.0.1:8080", configured)).toBe(true);
    expect(isAllowedOrigin("http://[::1]:8080", configured)).toBe(true);
  });
});
