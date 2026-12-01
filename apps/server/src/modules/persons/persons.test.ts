import { describe, expect, test } from "bun:test";
import { createTestApp } from "../../test/harness";

describe("persons", () => {
  test("start empty, and a member adds them while uploading", async () => {
    const vault = createTestApp();
    const { memberSession } = await vault.setUpHousehold();
    const { client } = memberSession;
    expect(await client.persons.list()).toEqual([]);

    const leo = await client.persons.create({ name: "  Leo Mustermann " });
    const car = await client.persons.create({ name: "Car" });

    expect(leo.name).toBe("Leo Mustermann");
    expect(await client.persons.list()).toEqual([car, leo]);
  });

  test("never share a name, ignoring case", async () => {
    const vault = createTestApp();
    const { client } = await vault.setUpAdmin();
    await client.persons.create({ name: "Flat" });

    await expect(client.persons.create({ name: "FLAT" })).rejects.toMatchObject({
      code: "CONFLICT",
      defined: true,
      message: "This person is already in the vault.",
    });
  });

  test("need a name", async () => {
    const vault = createTestApp();
    const { client } = await vault.setUpAdmin();
    await expect(client.persons.create({ name: "   " })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  test("are only for members who are signed in", async () => {
    const vault = createTestApp();
    await vault.setUpAdmin();
    await expect(vault.client.persons.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(vault.client.persons.create({ name: "Leo" })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});
