import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../lib/api", () => import("../../test/fake-api"));

const { App } = await import("../../app");
const { addAccount, addDocument, addPerson, finishPreviews, resetVault, signInAs } = await import(
  "../../test/fake-api"
);
const { PREVIEW_POLL_MS } = await import("../../lib/poll");

const max = { name: "Max Mustermann", email: "max@example.com", password: "correct horse battery staple" };

function visit(path: string) {
  window.history.replaceState(null, "", path);
  render(() => <App />);
}

beforeEach(() => {
  addAccount(max, "admin");
  signInAs(max.email);
  addPerson("Max Mustermann");
});

afterEach(() => {
  cleanup();
  resetVault();
});

describe("a document", () => {
  test("shows its details and every page of every file, with each original to download", async () => {
    const document = addDocument(
      { title: "Rental contract", date: "2025-03-14", tags: ["flat", "contract 2025"] },
      [
        { name: "contract.pdf", preview: "ready", pages: 2, size: 3 * 1024 * 1024 },
        { name: "notes.txt", preview: "none", pages: 0 },
      ],
    );
    visit(`/documents/${document.id}`);

    await screen.findByRole("heading", { name: "Rental contract", level: 1 });
    expect(screen.getByText("14 Mar 2025").getAttribute("datetime")).toBe("2025-03-14");
    expect(
      within(screen.getByRole("list", { name: "Tags" }))
        .getAllByRole("listitem")
        .map((tag) => tag.textContent),
    ).toEqual(["contract 2025", "flat"]);
    expect(screen.getByText(/Added .* by Max Mustermann/)).toBeTruthy();

    const [pdf, text] = document.files;
    const pages = within(screen.getByRole("region", { name: "contract.pdf" })).getAllByRole("img");
    expect(pages.map((page) => [page.getAttribute("alt"), page.getAttribute("src")])).toEqual([
      ["contract.pdf, page 1 of 2", `/api/files/${pdf?.id}/pages/1`],
      ["contract.pdf, page 2 of 2", `/api/files/${pdf?.id}/pages/2`],
    ]);
    expect(screen.getByText("File 1 of 2 · 3.0 MB")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Download contract.pdf" }).getAttribute("href")).toBe(
      `/api/files/${pdf?.id}/original`,
    );
    expect(screen.getByRole("link", { name: "Download notes.txt" }).getAttribute("href")).toBe(
      `/api/files/${text?.id}/original`,
    );
    expect(screen.getByText("TXT files have no preview. Download it to open it.")).toBeTruthy();
  });

  test("shows the pages once the vault has made them", async () => {
    const document = addDocument({ title: "Scan" }, [{ name: "scan.png", preview: "pending", pages: 0 }]);
    visit(`/documents/${document.id}`);

    await screen.findByText(/The vault is making the preview/);
    finishPreviews(1);

    expect(
      await screen.findByRole("img", { name: "scan.png, page 1 of 1" }, { timeout: PREVIEW_POLL_MS * 2 }),
    ).toBeTruthy();
  });

  test("says when a preview could not be made", async () => {
    const document = addDocument({ title: "Broken scan" }, [
      { name: "broken.pdf", preview: "failed", pages: 0 },
    ]);
    visit(`/documents/${document.id}`);

    expect(
      await screen.findByText("The vault could not make a preview of this file. Download it to open it."),
    ).toBeTruthy();
  });

  test("says when the document is gone", async () => {
    visit("/documents/no-such-document");

    await screen.findByRole("heading", { name: "Document not available" });
    expect(screen.getByText("This document is no longer in the vault.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "← Library" }).getAttribute("href")).toBe("/");
  });
});
