import { cleanup, render, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../lib/api", () => import("../../test/fake-api"));

const { App } = await import("../../app");
const { addAccount, addDocument, addPerson, resetVault, signInAs } = await import("../../test/fake-api");
const { type } = await import("../../test/dom");

const max = { name: "Max Mustermann", email: "max@example.com", password: "correct horse battery staple" };

function cardTitles() {
  const list = screen.queryByRole("list", { name: "Documents" });
  if (!list) return [];
  return within(list)
    .getAllByRole("link")
    .map((card) => card.querySelector("[dir=auto]")?.textContent);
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
    await screen.findByRole("heading", { name: "Your vault is ready" });
    expect(screen.getByRole("button", { name: "Choose files" })).toBeTruthy();
  });

  test("shows each document as a card with its first page, newest first", async () => {
    addDocument({ title: "Payslip March" });
    const contract = addDocument({ title: "Rental contract" });
    visit("/");

    const cards = within(await screen.findByRole("list", { name: "Documents" })).getAllByRole("link");
    expect(cardTitles()).toEqual(["Rental contract", "Payslip March"]);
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

    type("Search documents", "musterstr");

    await waitFor(() => expect(cardTitles()).toEqual(["Rental contract"]));
    expect(window.location.search).toBe("?q=musterstr");
    expect(screen.getByText("Musterstraße").tagName).toBe("MARK");
  });

  test("starts from the search in the address, and says when nothing matches", async () => {
    addDocument({ title: "Payslip March" });
    visit("/?q=zahnarzt");

    expect(await screen.findByText("No document contains “zahnarzt”.")).toBeTruthy();
    expect((screen.getByLabelText("Search documents") as HTMLInputElement).value).toBe("zahnarzt");
  });

  test("shows only the documents of the person chosen in the heading", async () => {
    const leo = addPerson("Leo");
    addDocument({ title: "Payslip March" });
    addDocument({ title: "School report", personIds: [leo.id] });
    visit("/");
    await screen.findByRole("list", { name: "Documents" });

    within(screen.getByRole("navigation", { name: "Whose documents" }))
      .getByRole("button", { name: /^Leo/ })
      .click();

    await waitFor(() => expect(cardTitles()).toEqual(["School report"]));
    expect(window.location.search).toBe(`?person=${leo.id}`);
  });

  test("filters by a type picked from the search field's list", async () => {
    addDocument({ title: "Payslip March", typeId: "type-payslip" });
    addDocument({ title: "Rental contract" });
    visit("/");
    await screen.findByRole("list", { name: "Documents" });

    screen.getByLabelText("Search documents").focus();
    (await screen.findByRole("option", { name: /^Type/ })).click();
    (await screen.findByRole("option", { name: /^Payslip/ })).click();

    await waitFor(() => expect(cardTitles()).toEqual(["Payslip March"]));
    expect(screen.getByRole("button", { name: "Type Payslip, remove this filter" })).toBeTruthy();
  });
});
