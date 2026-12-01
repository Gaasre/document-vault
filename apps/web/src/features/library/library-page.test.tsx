import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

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
  addPerson("Max Mustermann");
});

afterEach(() => {
  cleanup();
  resetVault();
});

describe("the library", () => {
  test("invites to add the first document", async () => {
    visit("/");
    expect(await screen.findByText("No documents yet")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add document" }).getAttribute("href")).toBe("/new");
  });

  test("shows each document as a card with its first page, newest first", async () => {
    addDocument({ title: "Payslip March", typeId: "type-payslip", date: "2025-03-31" });
    const contract = addDocument({ title: "Rental contract" }, [
      { name: "contract.pdf", preview: "ready" },
      { name: "annex.pdf" },
    ]);
    visit("/");

    const list = await screen.findByRole("list", { name: "Documents" });
    const cards = within(list).getAllByRole("link");
    expect(cards.map((card) => card.querySelector(":scope > span")?.textContent)).toEqual([
      "Rental contract",
      "Payslip March",
    ]);
    expect(cards[0]?.getAttribute("href")).toBe(`/documents/${contract.id}`);
    expect(cards[0]?.textContent).toContain("Max Mustermann · Contract");
    expect(cards[0]?.textContent).toContain("2 files");
    expect(cards[1]?.textContent).toContain("31 Mar 2025");
    expect(cards[0]?.querySelector("img")?.getAttribute("src")).toBe(
      `/api/files/${contract.files[0]?.id}/thumb`,
    );
  });

  test("shows the first page once the vault has made it", async () => {
    addDocument({ title: "New scan" }, [{ name: "scan.png", preview: "pending" }]);
    visit("/");

    const card = await screen.findByRole("link", { name: /New scan/ });
    expect(card.querySelector("img")).toBeNull();
    expect(card.textContent).toContain("Preview coming");

    finishPreviews();
    await vi.waitFor(() => expect(card.querySelector("img")).not.toBeNull(), {
      timeout: PREVIEW_POLL_MS * 2,
    });
  });

  test("loads more documents on request", async () => {
    for (let index = 1; index <= 50; index++) addDocument({ title: `Letter ${index}` });
    visit("/");

    const first = await screen.findByRole("list", { name: "Documents" });
    expect(within(first).getAllByRole("link")).toHaveLength(48);
    screen.getByRole("button", { name: "Show more" }).click();

    const more = await screen.findByRole("list", { name: "More documents" });
    expect(
      within(more)
        .getAllByRole("link")
        .map((card) => card.textContent),
    ).toEqual([expect.stringContaining("Letter 2"), expect.stringContaining("Letter 1")]);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    expect(vault.documents).toHaveLength(50);
  });
});
