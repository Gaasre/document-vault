import { describe, expect, test } from "bun:test";
import { createTestApp } from "../../test/harness";

describe("persons", () => {
  test("are added by any member while adding a document, and listed by name", async () => {
    const vault = createTestApp();
    const { memberSession } = await vault.setUpHousehold();
    const { client } = memberSession;

    const leo = await client.persons.create({ name: "  Leo Mustermann " });
    await client.persons.create({ name: "Car" });

    expect(leo.name).toBe("Leo Mustermann");
    expect((await client.persons.list()).map(({ name }) => name)).toEqual([
      "Car",
      "Erika Mustermann",
      "Leo Mustermann",
      "Max Mustermann",
    ]);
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
});
