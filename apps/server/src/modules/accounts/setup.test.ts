import { describe, expect, test } from "bun:test";
import { createTestApp, testAdmin, testMember } from "../../test/harness";

describe("first-run setup", () => {
  test("a fresh vault needs setup", async () => {
    const { client } = createTestApp();
    expect(await client.setup.status()).toEqual({ needsSetup: true });
  });

  test("creates the admin as the first person, who can sign in", async () => {
    const vault = createTestApp();

    const admin = await vault.client.setup.createAdmin({ ...testAdmin, email: " Max@Example.com " });

    expect(admin).toMatchObject({ name: testAdmin.name, email: "max@example.com", role: "admin" });
    expect(await vault.client.setup.status()).toEqual({ needsSetup: false });
    const { client } = await vault.signIn(testAdmin.email, testAdmin.password);
    expect(await client.me.get()).toEqual(admin);
    expect(await client.persons.list()).toEqual([{ id: admin.id, name: testAdmin.name }]);
  });

  test("works only once", async () => {
    const vault = createTestApp();
    await vault.client.setup.createAdmin(testAdmin);

    await expect(vault.client.setup.createAdmin(testMember)).rejects.toMatchObject({
      code: "CONFLICT",
      defined: true,
    });
    expect(await vault.signInRequest(testMember.email, testMember.password)).toHaveProperty("status", 401);
  });

  test("lets exactly one of two racing setups through", async () => {
    const vault = createTestApp();

    const results = await Promise.allSettled([
      vault.client.setup.createAdmin(testAdmin),
      vault.client.setup.createAdmin(testMember),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected?.reason).toMatchObject({ code: "CONFLICT", defined: true });
  });

  test("refuses a password that is too short", async () => {
    const { client } = createTestApp();
    await expect(client.setup.createAdmin({ ...testAdmin, password: "short" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await client.setup.status()).toEqual({ needsSetup: true });
  });
});
