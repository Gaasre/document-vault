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
  test("shows every page of every file, with each original to download", async () => {
    const document = addDocument({ title: "Rental contract" }, [
      { name: "contract.pdf", preview: "ready", pages: 2 },
      { name: "notes.txt", preview: "none", pages: 0 },
    ]);
    visit(`/documents/${document.id}`);
    await screen.findByRole("heading", { name: "Rental contract", level: 1 });

    const [pdf, text] = document.files;
    const pages = within(screen.getByRole("region", { name: "contract.pdf" })).getAllByRole("img");
    expect(pages.map((page) => page.getAttribute("src"))).toEqual([
      `/api/files/${pdf?.id}/pages/1`,
      `/api/files/${pdf?.id}/pages/2`,
    ]);
    expect(screen.getByRole("link", { name: "Download contract.pdf" }).getAttribute("href")).toBe(
      `/api/files/${pdf?.id}/original`,
    );
    expect(screen.getByRole("link", { name: "Download notes.txt" }).getAttribute("href")).toBe(
      `/api/files/${text?.id}/original`,
    );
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

  test("says when the document is gone", async () => {
    visit("/documents/no-such-document");

    await screen.findByRole("heading", { name: "Document not available" });
    expect(screen.getByText("This document is no longer in the vault.")).toBeTruthy();
  });
});
