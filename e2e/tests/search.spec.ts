import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { admin } from "./household";

/**
 * A scanned letter whose words exist only as pixels, drawn by the browser on
 * an A4 page at 150 dots per inch. Real documents never enter the repository.
 */
async function drawScan(page: Page, lines: string[]): Promise<Buffer> {
  const bytes = await page.evaluate(async (lines) => {
    const canvas = new OffscreenCanvas(1240, 1754);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser cannot draw.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#1a1a1a";
    context.font = "36px sans-serif";
    lines.forEach((line, index) => {
      context.fillText(line, 120, 200 + index * 64);
    });
    const blob = await canvas.convertToBlob({ type: "image/png" });
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }, lines);
  return Buffer.from(bytes);
}

test("a scan is found by a word that exists only in its picture, and downloads unchanged", async ({
  page,
}) => {
  // Reruns against the same vault need a title no earlier run used.
  const title = `Dentist ${Date.now()}${Math.round(Math.random() * 1e6)}`;

  await page.goto("/new");
  const scan = await drawScan(page, [
    "Zahnarztpraxis Musterstadt",
    "Rechnung für Max Mustermann",
    "Kontrolle und Reinigung",
  ]);
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "scan.png", mimeType: "image/png", buffer: scan });
  await expect(page.getByText("Uploaded")).toBeVisible();
  await page.getByLabel("Title").fill(title);
  await page.getByRole("combobox", { name: "Person" }).fill(admin.name);
  await page.getByRole("option", { name: admin.name, exact: true }).click();
  await page.getByRole("combobox", { name: "Type" }).fill("Medi");
  await page.getByRole("option", { name: "Medical" }).click();
  await page.getByRole("button", { name: "Save document" }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();

  // The vault reads the text in the background; search finds the scan once it has.
  const card = page.getByRole("link", { name: new RegExp(title) });
  await expect(async () => {
    await page.goto("/?q=zahnarztpraxis");
    await expect(card).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await expect(card.locator("mark")).toHaveText("Zahnarztpraxis");

  await card.click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download scan.png" }).click();
  expect(Buffer.compare(await readFile(await (await download).path()), scan)).toBe(0);
});
