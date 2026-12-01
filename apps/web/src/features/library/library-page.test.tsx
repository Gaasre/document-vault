import { cleanup, render, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../lib/api", () => import("../../test/fake-api"));

const { App } = await import("../../app");
const { addAccount, addDocument, resetVault, signInAs } = await import("../../test/fake-api");
const { type } = await import("../../test/dom");

const max = { name: "Max Mustermann", email: "max@example.com", password: "correct horse battery staple" };

function cardTitles() {
  const list = screen.queryByRole("list", { name: "Documents" });
  if (!list) return [];
  return within(list)
    .getAllByRole("link")
    .map((card) => card.querySelector(":scope > span")?.textContent);
}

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

describe("the library", () => {
  test("invites to add the first document", async () => {
    visit("/");
    expect(await screen.findByText("No documents yet")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add document" }).getAttribute("href")).toBe("/new");
  });

  test("shows each document as a card with its first page, newest first", async () => {
    addDocument({ title: "Payslip March" });
    const contract = addDocument({ title: "Rental contract" });
    visit("/");

    const cards = within(await screen.findByRole("list", { name: "Documents" })).getAllByRole("link");
    expect(cards.map((card) => card.querySelector(":scope > span")?.textContent)).toEqual([
      "Rental contract",
      "Payslip March",
    ]);
    expect(cards[0]?.getAttribute("href")).toBe(`/documents/${contract.id}`);
    expect(cards[0]?.querySelector("img")?.getAttribute("src")).toBe(
      `/api/files/${contract.files[0]?.id}/thumb`,
    );
  });

  test("loads more documents on request", async () => {
    for (let index = 1; index <= 50; index++) addDocument({ title: `Letter ${index}` });
    visit("/");

    const first = await screen.findByRole("list", { name: "Documents" });
    expect(within(first).getAllByRole("link")).toHaveLength(48);
    screen.getByRole("button", { name: "Show more" }).click();

    const more = await screen.findByRole("list", { name: "More documents" });
    expect(within(more).getAllByRole("link")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });
});

describe("searching the library", () => {
  test("lists the documents that contain the typed words, with where they were found", async () => {
    addDocument({ title: "Payslip March" });
    addDocument({ title: "Rental contract", text: "Mietvertrag, Musterstraße 1, Musterstadt" });
    visit("/");
    await screen.findByRole("list", { name: "Documents" });

    type("Search", "musterstr");

    await waitFor(() => expect(cardTitles()).toEqual(["Rental contract"]));
    expect(window.location.search).toBe("?q=musterstr");
    expect(screen.getByText("Musterstraße").tagName).toBe("MARK");
  });

  test("starts from the search in the address, and says when nothing matches", async () => {
    addDocument({ title: "Payslip March" });
    visit("/?q=zahnarzt");

    expect(await screen.findByText("No document contains “zahnarzt”")).toBeTruthy();
    expect((screen.getByLabelText("Search") as HTMLInputElement).value).toBe("zahnarzt");
  });
});
