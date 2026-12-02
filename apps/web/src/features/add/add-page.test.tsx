import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { chooseFiles, fakeFile, typeInto } from "../../test/dom";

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

/** Chooses files with the add screen's own picker; the library underneath has one too. */
function choose(files: File[]) {
  chooseFiles(files, screen.getByRole("region", { name: "Add a document" }));
}

function fileNames() {
  const list = screen.getByRole("list", { name: "Files" });
  return within(list)
    .getAllByRole("listitem")
    .map((item) => item.querySelector("[dir=auto]")?.textContent);
}

async function uploaded() {
  await vi.waitFor(() => expect(screen.queryAllByRole("progressbar")).toHaveLength(0));
}

/** Opens the type menu and chooses one. */
async function chooseType(name: string) {
  screen.getByRole("button", { name: "Choose a type" }).click();
  (await screen.findByRole("menuitemradio", { name })).click();
}

/** Types into a small field that takes its value on Enter, such as a new tag. */
async function enter(label: string, text: string) {
  const field = await screen.findByLabelText(label, { selector: "input" });
  fireEvent.keyDown(typeInto(field as HTMLInputElement, text), { key: "Enter" });
}

function save() {
  screen.getByRole("button", { name: "Add to vault" }).click();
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
  test("uploads the files, saves the details and returns to the library", async () => {
    visit("/new");
    await screen.findByRole("heading", { name: "Drop files here" });

    choose([fakeFile("rental_contract.pdf"), fakeFile("rental_contract_annex.pdf")]);
    await uploaded();
    // The title starts from the first file's name.
    expect((screen.getByLabelText("Title") as HTMLTextAreaElement).value).toBe("Rental contract");

    // A document can belong to several people.
    screen.getByRole("button", { name: max.name }).click();
    screen.getByRole("button", { name: "New person" }).click();
    await enter("New person", "Flat");
    await vi.waitFor(() =>
      expect(screen.getByRole("button", { name: "Flat" }).getAttribute("aria-pressed")).toBe("true"),
    );
    expect(screen.getByRole("button", { name: max.name }).getAttribute("aria-pressed")).toBe("true");
    await chooseType("Contract");
    screen.getByRole("button", { name: "Add date on the document" }).click();
    await enter("Date on the document", "2025-03-14");
    await enter("Add a tag", "landlord");
    save();

    await screen.findByText("Added to the vault");
    expect(window.location.pathname).toBe("/");
    const [saved] = vault.documents;
    expect(saved).toMatchObject({
      title: "Rental contract",
      persons: [{ name: "Flat" }, { name: max.name }],
      type: { name: "Contract" },
      date: "2025-03-14",
      tags: ["landlord"],
    });
    expect(saved?.fileIds.map((id) => vault.files.get(id)?.name)).toEqual([
      "rental_contract.pdf",
      "rental_contract_annex.pdf",
    ]);
  });

  test("keeps the files in the order chosen, after moving and removing some", async () => {
    addPerson("Erika Mustermann");
    visit("/new");
    await screen.findByRole("heading", { name: "Drop files here" });

    choose([fakeFile("front.jpg"), fakeFile("back.jpg"), fakeFile("wrong.jpg")]);
    await uploaded();
    fireEvent.keyDown(screen.getByRole("button", { name: "Remove back.jpg" }), {
      key: "ArrowUp",
      altKey: true,
    });
    screen.getByRole("button", { name: "Remove wrong.jpg" }).click();
    await vi.waitFor(() => expect(fileNames()).toEqual(["back.jpg", "front.jpg"]));

    screen.getByRole("button", { name: "Erika Mustermann" }).click();
    await chooseType("ID");
    save();

    await vi.waitFor(() => expect(vault.documents).toHaveLength(1));
    expect(vault.documents[0]?.fileIds.map((id) => vault.files.get(id)?.name)).toEqual([
      "back.jpg",
      "front.jpg",
    ]);
  });

  test("marks what is missing instead of saving", async () => {
    visit("/new");
    await screen.findByRole("heading", { name: "Drop files here" });

    choose([fakeFile("payslip.pdf")]);
    await uploaded();
    save();

    await vi.waitFor(() =>
      expect(screen.getByRole("group", { name: "Person" }).closest("[data-invalid]")).not.toBeNull(),
    );
    expect(screen.getByRole("button", { name: "Choose a type" }).closest("[data-invalid]")).not.toBeNull();
    expect(vault.documents).toHaveLength(0);
  });

  test("waits for uploads still going", async () => {
    vault.holdUploads = true;
    visit("/new");
    await screen.findByRole("heading", { name: "Drop files here" });

    choose([fakeFile("payslip.pdf")]);
    await screen.findByRole("progressbar", { name: "Uploading payslip.pdf" });
    screen.getByRole("button", { name: "Max Mustermann" }).click();
    await chooseType("Payslip");
    save();
    await screen.findByText("Still uploading, one moment");
    expect(vault.documents).toHaveLength(0);

    releaseUploads();
    await uploaded();
    save();
    await vi.waitFor(() => expect(vault.documents).toHaveLength(1));
  });

  test("refuses files larger than the vault takes", async () => {
    vault.maxUploadBytes = 100;
    visit("/new");
    await screen.findByRole("heading", { name: "Drop files here" });

    choose([fakeFile("small.pdf", 50), fakeFile("huge.pdf", 101)]);

    expect(await screen.findByText(/^Larger than/)).toBeTruthy();
    await uploaded();
    expect([...vault.files.values()].map((file) => file.name)).toEqual(["small.pdf"]);
  });

  test("lets a failed upload be tried again", async () => {
    vault.refuseUploadsWith = "Files can be up to 95 MB.";
    visit("/new");
    await screen.findByRole("heading", { name: "Drop files here" });

    choose([fakeFile("scan.png")]);
    expect(await screen.findByText("Files can be up to 95 MB.")).toBeTruthy();

    vault.refuseUploadsWith = undefined;
    screen.getByRole("button", { name: "Upload scan.png again" }).click();
    await vi.waitFor(() => expect(screen.queryByText("Files can be up to 95 MB.")).toBeNull());
    expect([...vault.files.values()].map((file) => file.name)).toEqual(["scan.png"]);
  });
});
