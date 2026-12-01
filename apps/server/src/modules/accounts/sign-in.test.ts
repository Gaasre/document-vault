import { describe, expect, test } from "bun:test";
import { createTestApp, sessionCookie, testAdmin } from "../../test/harness";

const viaCloudflare = (ip: string) => ({
  origin: "http://vault.example.com",
  headers: { "cf-connecting-ip": ip, "x-forwarded-proto": "https" },
  socketAddress: "127.0.0.1",
});

describe("signing in", () => {
  test("sets an HttpOnly, SameSite=Lax session cookie that the API accepts", async () => {
    const vault = createTestApp();
    await vault.client.setup.createAdmin(testAdmin);

    const response = await vault.signInRequest(testAdmin.email, testAdmin.password);

    expect(response.status).toBe(200);
    const cookie = response.headers.getSetCookie().find((value) => value.startsWith("vault.session_token="));
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(await vault.clientWith(sessionCookie(response)).me.get()).toMatchObject({
      email: testAdmin.email,
    });
  });

  test("keeps the cookie usable on the plain-HTTP local address", async () => {
    const vault = createTestApp();
    await vault.client.setup.createAdmin(testAdmin);

    const response = await vault.signInRequest(testAdmin.email, testAdmin.password, {
      origin: "http://nas.local:8080",
    });

    expect(response.headers.getSetCookie().join("\n")).not.toContain("Secure");
    expect(response.headers.get("Strict-Transport-Security")).toBeNull();
  });

  test("marks the cookie Secure and sends HSTS when Cloudflare says the browser used HTTPS", async () => {
    const vault = createTestApp({ trustProxy: "cloudflare" });
    await vault.client.setup.createAdmin(testAdmin);

    const response = await vault.signInRequest(
      testAdmin.email,
      testAdmin.password,
      viaCloudflare("203.0.113.7"),
    );

    expect(response.status).toBe(200);
    for (const cookie of response.headers.getSetCookie()) expect(cookie).toContain("; Secure");
    expect(response.headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
  });

  test("ignores Cloudflare's headers unless TRUST_PROXY says to trust them", async () => {
    const vault = createTestApp();
    await vault.client.setup.createAdmin(testAdmin);

    const response = await vault.signInRequest(
      testAdmin.email,
      testAdmin.password,
      viaCloudflare("203.0.113.7"),
    );

    expect(response.headers.getSetCookie().join("\n")).not.toContain("Secure");
  });

  test("answers a wrong password with 401 and no cookie", async () => {
    const vault = createTestApp();
    await vault.client.setup.createAdmin(testAdmin);

    const response = await vault.signInRequest(testAdmin.email, "not the right passphrase");

    expect(response.status).toBe(401);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  test("refuses a sign-in posted from another site", async () => {
    const vault = createTestApp();
    await vault.client.setup.createAdmin(testAdmin);

    const response = await vault.signInRequest(testAdmin.email, testAdmin.password, {
      headers: {
        origin: "https://attacker.example",
        "sec-fetch-site": "cross-site",
        "sec-fetch-mode": "cors",
      },
    });

    expect(response.status).toBe(403);
  });

  test("accepts a sign-in from the vault's own page", async () => {
    const vault = createTestApp();
    await vault.client.setup.createAdmin(testAdmin);

    const response = await vault.signInRequest(testAdmin.email, testAdmin.password, {
      origin: "http://nas.local:8080",
      headers: { origin: "http://nas.local:8080", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors" },
    });

    expect(response.status).toBe(200);
  });
});

describe("the sign-in rate limit", () => {
  const limit = { window: 60, max: 3 };

  test("slows down repeated attempts from one client IP", async () => {
    const vault = createTestApp({ signInLimit: limit });
    await vault.client.setup.createAdmin(testAdmin);
    const fromAttacker = { socketAddress: "198.51.100.9" };

    for (let attempt = 0; attempt < limit.max; attempt++) {
      expect(
        (await vault.signInRequest(testAdmin.email, "wrong guess number one", fromAttacker)).status,
      ).toBe(401);
    }
    const blocked = await vault.signInRequest(testAdmin.email, testAdmin.password, fromAttacker);

    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("X-Retry-After"))).toBeGreaterThan(0);
    // Someone else, such as the household at home, can still sign in.
    expect((await vault.signInRequest(testAdmin.email, testAdmin.password)).status).toBe(200);
  });

  test("counts by Cloudflare's client IP behind the tunnel, not by cloudflared's address", async () => {
    const vault = createTestApp({ signInLimit: limit, trustProxy: "cloudflare" });
    await vault.client.setup.createAdmin(testAdmin);

    for (let attempt = 0; attempt < limit.max; attempt++) {
      await vault.signInRequest(testAdmin.email, "wrong guess number one", viaCloudflare("203.0.113.7"));
    }

    const attacker = await vault.signInRequest(
      testAdmin.email,
      testAdmin.password,
      viaCloudflare("203.0.113.7"),
    );
    const someoneElse = await vault.signInRequest(
      testAdmin.email,
      testAdmin.password,
      viaCloudflare("192.0.2.44"),
    );
    expect(attacker.status).toBe(429);
    expect(someoneElse.status).toBe(200);
  });
});

describe("signing out", () => {
  test("ends the session on the server, not only in the browser", async () => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();

    const response = await vault.request("/api/auth/sign-out", {
      method: "POST",
      headers: { cookie: admin.cookie, origin: "http://localhost:8080", "content-type": "application/json" },
      body: "{}",
    });

    expect(response.status).toBe(200);
    await expect(admin.client.me.get()).rejects.toMatchObject({ code: "UNAUTHORIZED", defined: true });
  });

  test("refuses a sign-out posted from another site", async () => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();

    const response = await vault.request("/api/auth/sign-out", {
      method: "POST",
      headers: {
        cookie: admin.cookie,
        origin: "https://attacker.example",
        "content-type": "application/json",
      },
      body: "{}",
    });

    expect(response.status).toBe(403);
    expect(await admin.client.me.get()).toMatchObject({ email: testAdmin.email });
  });
});

describe("Better Auth's other endpoints", () => {
  test.each([
    ["public sign-up", "/api/auth/sign-up/email"],
    ["role changes", "/api/auth/admin/set-role"],
    ["impersonation", "/api/auth/admin/impersonate-user"],
    ["account creation", "/api/auth/admin/create-user"],
    ["profile changes", "/api/auth/update-user"],
  ])("cannot be reached: %s", async (_name, path) => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();

    const response = await vault.request(path, {
      method: "POST",
      headers: { cookie: admin.cookie, "content-type": "application/json" },
      body: JSON.stringify({
        email: "erika@example.com",
        password: "a long enough passphrase",
        name: "Erika",
      }),
    });

    expect(response.status).toBe(404);
  });
});
