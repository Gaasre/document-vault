import { describe, expect, test } from "bun:test";
import { fileUrls, STATS_PATH, type Stats } from "@document-vault/contract";
import { createTestApp } from "../../test/harness";
import { rentalContract, setUpLibrary } from "../../test/library";

type TestVault = ReturnType<typeof createTestApp>;

/** Asks for the stats as a dashboard does, with this key, at this address. */
function askStats(vault: TestVault, key: string | undefined, origin?: string) {
  const headers: Record<string, string> = key ? { authorization: `Bearer ${key}` } : {};
  return vault.request(STATS_PATH, { headers }, origin ? { origin } : {});
}

async function readStats(vault: TestVault, key: string): Promise<Stats> {
  const response = await askStats(vault, key);
  if (response.status !== 200) throw new Error(`the stats answered ${response.status}`);
  return (await response.json()) as Stats;
}

/** A library with the admin's API key. */
async function libraryWithKey(vault: TestVault) {
  const library = await setUpLibrary(vault);
  const { key } = await library.admin.client.apiKey.generate();
  return { ...library, key };
}

test("a dashboard reads the vault's numbers with the API key", async () => {
  const vault = createTestApp();
  const { key, addDocument } = await libraryWithKey(vault);
  await addDocument(undefined, { title: "Rental contract", tags: ["flat", "lease"] });
  const payslip = await addDocument(undefined, { title: "Payslip November" });

  const stats = await readStats(vault, key);

  expect(stats).toMatchObject({
    documents: 2,
    storageBytes: 2 * rentalContract.byteLength,
    tags: 2,
    types: 8,
    people: 1,
  });
  expect(stats.addedLast7Days.map((day) => day.count)).toEqual([0, 0, 0, 0, 0, 0, 2]);
  expect(stats.recent.map((document) => document.title)).toEqual(["Payslip November", "Rental contract"]);
  expect(stats.recent[0]?.url).toBe(`http://localhost:8080/documents/${payslip.id}`);
});

test("counts a document as processing until its previews and text are made", async () => {
  const vault = createTestApp();
  const { key, addDocument } = await libraryWithKey(vault);
  await addDocument();

  expect((await readStats(vault, key)).processing).toBe(1);
  await vault.runJobs();
  expect((await readStats(vault, key)).processing).toBe(0);
});

test("answers a dashboard on any address, and links to the vault's own", async () => {
  const vault = createTestApp({ allowedOrigins: ["https://vault.example.com", "http://nas.local:8080"] });
  const { key, addDocument } = await libraryWithKey(vault);
  const saved = await addDocument();

  const response = await askStats(vault, key, "http://document-vault:8080");

  expect(response.status).toBe(200);
  const stats = (await response.json()) as Stats;
  expect(stats.recent[0]?.url).toBe(`https://vault.example.com/documents/${saved.id}`);
});

describe("the API key", () => {
  test("only the current key reads the stats", async () => {
    const vault = createTestApp();
    const { key, admin } = await libraryWithKey(vault);
    expect(await admin.client.apiKey.get()).toEqual({ key });

    const { key: newKey } = await admin.client.apiKey.generate();

    expect(newKey).not.toBe(key);
    for (const refused of [undefined, key, `${newKey}x`]) {
      expect((await askStats(vault, refused)).status).toBe(401);
    }
    expect((await askStats(vault, newKey)).status).toBe(200);
  });

  test("opens nothing but the stats", async () => {
    const vault = createTestApp();
    const { key, addDocument } = await libraryWithKey(vault);
    const saved = await addDocument();
    const authorization = `Bearer ${key}`;

    const procedure = await vault.request("/rpc/documents/list", {
      method: "POST",
      headers: { authorization, "x-csrf-token": "orpc" },
    });
    const file = await vault.get(undefined, fileUrls.allFiles(saved.id), { authorization });

    expect(procedure.status).toBe(401);
    expect(file.status).toBe(401);
  });

  test("only the admin sees it and makes a new one", async () => {
    const vault = createTestApp();
    const { memberSession } = await vault.setUpHousehold();

    await expect(memberSession.client.apiKey.get()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(memberSession.client.apiKey.generate()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
