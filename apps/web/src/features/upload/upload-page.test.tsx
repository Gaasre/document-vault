import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { chooseFiles, fakeFile, pick, type } from "../../test/dom";

vi.mock("../../lib/api", () => import("../../test/fake-api"));

const { App } = await import("../../app");
const { addAccount, addPerson, releaseUploads, resetVault, signInAs, vault } = await import(
  "../../test/fake-api"
);

const max = { name: "Max Mustermann", email: "max@example.com", password: "correct horse battery staple" };

function visit(path: string) {
  window.history.replaceState(null, "", path);
  render(() => <App />);
}

function fileNames() {
  const list = screen.getByRole("list", { name: "Files to add" });
  return within(list)
    .getAllByRole("listitem")
    .map((item) => item.querySelector("span")?.textContent);
}

function save() {
  screen.getByRole("button", { name: "Save document" }).click();
}

beforeEach(() => {
  addAccount(max, "admin");
  signInAs(max.email);
});

afterEach(() => {
  cleanup();
  resetVault();
});

describe("adding a document", () => {
  test("uploads the files, saves the details and opens the new document", async () => {
    visit("/new");
    await screen.findByRole("heading", { name: "Add a document" });

    chooseFiles([fakeFile("rental_contract.pdf"), fakeFile("rental_contract_annex.pdf")]);
    await vi.waitFor(() => expect(screen.getAllByText("Uploaded")).toHaveLength(2));
    // The title starts from the first file's name.
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("rental contract");

    type("Title", "Rental contract");
    await pick("Person", "Max", "Add “Max”");
    await pick("Type", "contr", "Contract");
    type("Date", "2025-03-14");
    await pick("Tags", "flat", "Add “flat”");
    save();

    await screen.findByRole("heading", { name: "Rental contract", level: 1 });
    const [saved] = vault.documents;
    expect(window.location.pathname).toBe(`/documents/${saved?.id}`);
    expect(saved).toMatchObject({
      title: "Rental contract",
      person: { name: "Max" },
      type: { name: "Contract" },
      date: "2025-03-14",
      tags: ["flat"],
    });
    expect(saved?.fileIds.map((id) => vault.files.get(id)?.name)).toEqual([
      "rental_contract.pdf",
      "rental_contract_annex.pdf",
    ]);
    expect(screen.getAllByText(/The vault is making the preview/)).toHaveLength(2);
  });

  test("keeps the files in the order chosen, after moving and removing some", async () => {
    addPerson("Erika Mustermann");
    visit("/new");
    await screen.findByRole("heading", { name: "Add a document" });

    chooseFiles([fakeFile("front.jpg"), fakeFile("back.jpg")]);
    chooseFiles([fakeFile("wrong.jpg")]);
    await vi.waitFor(() => expect(fileNames()).toEqual(["front.jpg", "back.jpg", "wrong.jpg"]));

    screen.getByRole("button", { name: "Move back.jpg up" }).click();
    screen.getByRole("button", { name: "Remove wrong.jpg" }).click();
    await vi.waitFor(() => expect(fileNames()).toEqual(["back.jpg", "front.jpg"]));
    expect((screen.getByRole("button", { name: "Move back.jpg up" }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    type("Title", "ID card");
    await pick("Person", "erika", "Erika Mustermann");
    await pick("Type", "ID", "ID");
    save();

    await screen.findByRole("heading", { name: "ID card", level: 1 });
    expect(vault.documents[0]?.fileIds.map((id) => vault.files.get(id)?.name)).toEqual([
      "back.jpg",
      "front.jpg",
    ]);
  });

  test("says what is missing before saving", async () => {
    visit("/new");
    await screen.findByRole("heading", { name: "Add a document" });

    type("Title", "Payslip");
    save();

    expect(await screen.findByText("Add at least one file.")).toBeTruthy();
    expect(screen.getByText("Choose who or what the document is about.")).toBeTruthy();
    expect(screen.getByText("Choose a type.")).toBeTruthy();
    expect(vault.documents).toHaveLength(0);
  });

  test("waits for uploads still going", async () => {
    addPerson("Max Mustermann");
    vault.holdUploads = true;
    visit("/new");
    await screen.findByRole("heading", { name: "Add a document" });

    chooseFiles([fakeFile("payslip.pdf")]);
    await screen.findByRole("progressbar", { name: "Uploading payslip.pdf" });
    await pick("Person", "max", "Max Mustermann");
    await pick("Type", "pay", "Payslip");
    save();
    expect((await screen.findByRole("alert")).textContent).toBe("Wait until every file is uploaded.");

    releaseUploads();
    await screen.findByText("Uploaded");
    save();
    await screen.findByRole("heading", { name: "payslip", level: 1 });
  });

  test("refuses files larger than the vault takes", async () => {
    vault.maxUploadBytes = 100;
    visit("/new");
    await screen.findByText(/Each file can be up to 100 bytes/);

    chooseFiles([fakeFile("small.pdf", 50), fakeFile("huge.pdf", 101)]);

    expect(
      await screen.findByText("“huge.pdf” is larger than 100 bytes, the most the vault takes."),
    ).toBeTruthy();
    await vi.waitFor(() => expect(fileNames()).toEqual(["small.pdf"]));
  });

  test("lets a failed upload be tried again", async () => {
    vault.refuseUploadsWith = "Files can be up to 95 MB.";
    visit("/new");
    await screen.findByRole("heading", { name: "Add a document" });

    chooseFiles([fakeFile("scan.png")]);
    expect(await screen.findByText("Files can be up to 95 MB.")).toBeTruthy();

    vault.refuseUploadsWith = undefined;
    screen.getByRole("button", { name: "Upload scan.png again" }).click();
    expect(await screen.findByText("Uploaded")).toBeTruthy();
  });

  test("adds a type that is not in the list yet", async () => {
    addPerson("Max Mustermann");
    visit("/new");
    await screen.findByRole("heading", { name: "Add a document" });

    chooseFiles([fakeFile("statement.pdf")]);
    await pick("Type", "Bank statement", "Add “Bank statement”");
    await pick("Person", "max", "Max Mustermann");
    await screen.findByText("Uploaded");
    save();

    await screen.findByRole("heading", { name: "statement", level: 1 });
    expect(vault.documents[0]?.type.name).toBe("Bank statement");
    expect(vault.types.map((type) => type.name)).toContain("Bank statement");
  });
});
