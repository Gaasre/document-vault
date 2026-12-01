import { describe, expect, test } from "bun:test";
import { createTestApp } from "../../test/harness";

describe("document types", () => {
  test("start with the defaults, by name", async () => {
    const vault = createTestApp();
    const { client } = await vault.setUpAdmin();

    const names = (await client.types.list()).map((type) => type.name);

    expect(names).toEqual(["Contract", "ID", "Insurance", "Invoice", "Medical", "Other", "Payslip", "Tax"]);
  });

  test("take a member's own type beside the defaults", async () => {
    const vault = createTestApp();
    const { memberSession } = await vault.setUpHousehold();

    const statement = await memberSession.client.types.create({ name: "Bank statement" });

    expect(await memberSession.client.types.list()).toContainEqual(statement);
  });

  test("never share a name, ignoring case", async () => {
    const vault = createTestApp();
    const { client } = await vault.setUpAdmin();
    await expect(client.types.create({ name: "payslip" })).rejects.toMatchObject({
      code: "CONFLICT",
      defined: true,
      message: "This type already exists.",
    });
  });

  test("are only for members who are signed in", async () => {
    const vault = createTestApp();
    await vault.setUpAdmin();
    await expect(vault.client.types.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
