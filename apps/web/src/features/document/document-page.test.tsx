import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { chooseFiles, fakeFile } from "../../test/dom";

vi.mock("../../lib/api", () => import("../../test/fake-api"));

const { App } = await import("../../app");
const { addAccount, addDocument, addPerson, finishPreviews, resetVault, signInAs, vault } = await import(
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
    // The first page shows the library's small picture until the full page has loaded.
    const pages = screen.getAllByRole("img", { name: /^Rental contract, page/ });
    expect(pages.map((page) => page.getAttribute("src"))).toEqual([
      `/api/files/${pdf?.id}/thumb`,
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

    await screen.findByText("Preview coming");
    finishPreviews(1);

    expect(
      await screen.findByRole("img", { name: "Scan, page 1" }, { timeout: PREVIEW_POLL_MS * 2 }),
    ).toBeTruthy();
  });

  test("shows the text read from its files", async () => {
    const document = addDocument({ title: "Rental contract", text: "Mietvertrag\nMusterstraße 1" });
    visit(`/documents/${document.id}`);
    await screen.findByRole("heading", { name: "Rental contract", level: 1 });

    screen.getByRole("button", { name: "More" }).click();
    (await screen.findByRole("menuitem", { name: "Show the text inside" })).click();

    const panel = await screen.findByRole("dialog", { name: "Text inside" });
    expect(within(panel).getByText(/Mietvertrag\s+Musterstraße 1/).textContent).toBe(
      "Mietvertrag\nMusterstraße 1",
    );
  });

  test("says when the document is gone", async () => {
    visit("/documents/no-such-document");

    await screen.findByRole("heading", { name: "Document not available" });
    expect(screen.getByText("This document is no longer in the vault.")).toBeTruthy();
  });
});

describe("changing a document", () => {
  /** Opens a saved contract of two files and waits for it. */
  async function openContract() {
    const document = addDocument({ title: "Rental contract" }, [
      { name: "contract.pdf" },
      { name: "annex.pdf" },
    ]);
    visit(`/documents/${document.id}`);
    const region = await screen.findByRole("region", { name: "Rental contract" });
    const stored = () => vault.documents.find((candidate) => candidate.id === document.id);
    const fileNames = () => stored()?.fileIds.map((id) => vault.files.get(id)?.name);
    return { region, stored, fileNames };
  }

  test("saves each detail where it is changed", async () => {
    addPerson("Erika Mustermann");
    const { stored } = await openContract();

    const title = screen.getByLabelText("Title") as HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(title, "Lease");
    fireEvent.input(title);
    fireEvent.blur(title);
    screen.getByRole("button", { name: "Type: Contract" }).click();
    (await screen.findByRole("menuitemradio", { name: "Tax" })).click();
    screen.getByRole("button", { name: `Person: ${max.name}` }).click();
    (await screen.findByRole("menuitemcheckbox", { name: "Erika Mustermann" })).click();

    await vi.waitFor(() =>
      expect(stored()).toMatchObject({
        title: "Lease",
        type: { name: "Tax" },
        persons: [{ name: "Erika Mustermann" }, { name: max.name }],
      }),
    );
  });

  test("adds files after the ones it has, once they are uploaded", async () => {
    const { region, fileNames } = await openContract();

    chooseFiles([fakeFile("receipt.pdf")], region);

    await vi.waitFor(() => expect(fileNames()).toEqual(["contract.pdf", "annex.pdf", "receipt.pdf"]));
  });

  test("puts its files in a new order", async () => {
    const { fileNames } = await openContract();

    fireEvent.keyDown(screen.getByRole("button", { name: "Remove annex.pdf" }), {
      key: "ArrowUp",
      altKey: true,
    });

    await vi.waitFor(() => expect(fileNames()).toEqual(["annex.pdf", "contract.pdf"]));
  });

  test("removes a file after asking", async () => {
    const { fileNames } = await openContract();

    screen.getByRole("button", { name: "Remove contract.pdf" }).click();
    const question = await screen.findByRole("alertdialog", { name: "Remove contract.pdf?" });
    within(question).getByRole("button", { name: "Remove" }).click();

    await vi.waitFor(() => expect(fileNames()).toEqual(["annex.pdf"]));
    // The last file stays: a document without files is deleted instead.
    expect(screen.queryByRole("button", { name: "Remove annex.pdf" })).toBeNull();
  });

  test("deletes it after asking, and goes back to the library", async () => {
    await openContract();

    screen.getByRole("button", { name: "More" }).click();
    (await screen.findByRole("menuitem", { name: "Delete document…" })).click();
    const question = await screen.findByRole("alertdialog", { name: "Delete “Rental contract”?" });
    within(question).getByRole("button", { name: "Delete" }).click();

    await vi.waitFor(() => expect(window.location.pathname).toBe("/"));
    expect(vault.documents).toEqual([]);
  });
});
