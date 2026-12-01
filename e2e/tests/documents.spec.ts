import { readFile } from "node:fs/promises";
import { fakePdf } from "@document-vault/fixtures";
import { expect, test } from "@playwright/test";

/** A two-page fake contract, generated here: real documents never enter the repository. */
const contract = Buffer.from(
  fakePdf([
    { lines: ["Rental contract", "Landlord: Max Mustermann", "Flat: Musterstrasse 1, 12345 Musterstadt"] },
    { lines: ["Signatures", "Max Mustermann", "Erika Mustermann"] },
  ]),
);

test("a document is uploaded, previewed, downloaded and listed", async ({ page }) => {
  // Reruns against the same vault need names no earlier run used.
  const id = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
  const title = `Rental contract ${id}`;
  const person = `Flat ${id}`;

  await page.goto("/");
  await page.getByRole("link", { name: "Add document" }).click();
  await expect(page.getByRole("heading", { name: "Add a document" })).toBeVisible();

  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "rental-contract.pdf", mimeType: "application/pdf", buffer: contract });
  await expect(page.getByText("Uploaded")).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("rental-contract");

  await page.getByLabel("Title").fill(title);
  await page.getByRole("combobox", { name: "Person" }).fill(person);
  await page.getByRole("option", { name: `Add “${person}”` }).click();
  await expect(page.getByRole("combobox", { name: "Person" })).toHaveValue(person);
  await page.getByRole("combobox", { name: "Type" }).fill("Contr");
  await page.getByRole("option", { name: "Contract" }).click();
  await page.getByRole("button", { name: "Save document" }).click();

  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/documents\/[0-9a-f-]+$/);
  // The vault makes the page images in the background; the page shows them when they are ready.
  for (const number of [1, 2]) {
    const image = page.getByRole("img", { name: `rental-contract.pdf, page ${number} of 2` });
    await expect(image).toBeVisible({ timeout: 30_000 });
    // A broken image would be visible too, as an empty box: check the browser decoded it.
    expect(
      await image.evaluate((element) => (element as unknown as { naturalWidth: number }).naturalWidth),
    ).toBeGreaterThan(0);
  }

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download rental-contract.pdf" }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe("rental-contract.pdf");
  expect(Buffer.compare(await readFile(await saved.path()), contract)).toBe(0);

  await page.getByRole("link", { name: "← Library" }).click();
  const card = page.getByRole("link", { name: new RegExp(title) });
  await expect(card).toBeVisible();
  // The cover is decorative (the card names the document), so it has no role to find it by.
  await expect(card.locator("img")).toHaveJSProperty("complete", true);
});
