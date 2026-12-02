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

/** Whether the page fits the screen, as a long word in a title once made it scroll sideways on phones. */
const fitsTheScreen = "document.documentElement.scrollWidth <= Math.ceil(visualViewport.width)";

test("a document is uploaded, listed, previewed, downloaded, changed and deleted", async ({ page }) => {
  // Reruns against the same vault need names no earlier run used. The id is one long word on purpose.
  const id = `${Date.now()}${Math.round(Math.random() * 1e6)}`;
  const title = `Rental contract ${id}`;
  const person = `Flat ${id}`;

  await page.goto("/");
  await page.getByRole("link", { name: "Add document" }).click();
  const add = page.getByRole("region", { name: "Add a document" });
  await expect(add.getByRole("heading", { name: "Drop files here" })).toBeVisible();

  await add
    .locator("input[type=file]")
    .setInputFiles({ name: "rental-contract.pdf", mimeType: "application/pdf", buffer: contract });
  // The file shows its type and size once it has uploaded.
  await expect(add.getByRole("list", { name: "Files" })).toContainText("PDF,");
  await expect(add.getByLabel("Title")).toHaveValue("Rental contract");

  await add.getByLabel("Title").fill(title);
  await add.getByRole("button", { name: "New person" }).click();
  await add.getByRole("textbox", { name: "New person" }).fill(person);
  await add.getByRole("textbox", { name: "New person" }).press("Enter");
  await expect(add.getByRole("button", { name: person })).toHaveAttribute("aria-pressed", "true");
  await add.getByRole("button", { name: "Choose a type" }).click();
  await page.getByRole("menuitemradio", { name: "Contract" }).click();
  await add.getByRole("button", { name: "Add to vault" }).click();

  await expect(page.getByRole("region", { name: "Notifications" })).toContainText("Added to the vault");
  await expect(page).toHaveURL(/\/$/);
  const card = page.getByRole("link", { name: new RegExp(title) });
  await expect(card).toBeVisible();
  expect(await page.evaluate(fitsTheScreen)).toBe(true);

  // Choosing the person keeps their document, and the page answers at once: it once froze for four seconds.
  await page
    .getByRole("navigation", { name: "Whose documents" })
    .getByRole("button", { name: person })
    .click();
  await card.click({ timeout: 2_000 });
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/documents\/[0-9a-f-]+$/);
  expect(await page.evaluate(fitsTheScreen)).toBe(true);
  // The vault makes the page images in the background; the page shows them when they are ready.
  for (const number of [1, 2]) {
    const image = page.getByRole("img", { name: `${title}, page ${number}` });
    await expect(image).toBeVisible({ timeout: 30_000 });
    // A broken image would be visible too, as an empty box: check the browser decoded it.
    await expect
      .poll(() => image.evaluate((element) => (element as unknown as { naturalWidth: number }).naturalWidth))
      .toBeGreaterThan(0);
  }

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download rental-contract.pdf" }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe("rental-contract.pdf");
  expect(Buffer.compare(await readFile(await saved.path()), contract)).toBe(0);

  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(card).toBeVisible();
  // The cover is decorative (the card names the document), so it has no role to find it by.
  await expect(card.locator("img")).toHaveJSProperty("complete", true);

  // Its details change where they stand and are saved at once.
  await card.click();
  const renamed = `Lease ${id}`;
  await page.getByLabel("Title").fill(renamed);
  await page.getByLabel("Title").blur();
  await expect(page.getByRole("heading", { name: renamed, level: 1 })).toBeAttached();
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue(renamed);

  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Delete document…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("region", { name: "Notifications" })).toContainText("Document deleted");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: new RegExp(id) })).toHaveCount(0);
});
