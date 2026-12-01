import { describe, expect, test } from "bun:test";
import { createTestApp } from "../../test/harness";
import { setUpLibrary, typeNamed } from "../../test/library";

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

  test("keep their documents when renamed, found under the new name", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    await library.addDocument();

    await library.admin.client.types.rename({ id: typeNamed(library.types, "Contract").id, name: "Lease" });

    const found = await library.admin.client.documents.list({ q: "lease" });
    expect(found.items.map((item) => item.type.name)).toEqual(["Lease"]);
  });

  test("are removed only once no document has them", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const { client } = library.admin;
    const contract = typeNamed(library.types, "Contract");
    const saved = await library.addDocument();

    await expect(client.types.remove({ id: contract.id })).rejects.toMatchObject({ code: "CONFLICT" });
    await client.documents.update({ id: saved.id, typeId: typeNamed(library.types, "Other").id });
    await client.types.remove({ id: contract.id });

    expect(await client.types.list()).not.toContainEqual(contract);
  });
});
