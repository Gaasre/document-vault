import { dismissToasts } from "@document-vault/ui";
import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, test, vi } from "vitest";
import { type } from "./test/dom";

vi.mock("./lib/api", () => import("./test/fake-api"));
vi.mock("./lib/page", () => ({ loadPage: vi.fn() }));

const { App } = await import("./app");
const { addAccount, addDocument, addPerson, resetVault, signInAs, vault } = await import("./test/fake-api");
const { loadPage } = await import("./lib/page");

const max = { name: "Max Mustermann", email: "max@example.com", password: "correct horse battery staple" };
const erika = { name: "Erika Mustermann", email: "erika@example.com", password: "erikas long passphrase" };

/** Opens the app at a path, as typing it into the address bar would. */
function visit(path: string) {
  window.history.replaceState(null, "", path);
  render(() => <App />);
}

function here() {
  return `${window.location.pathname}${window.location.search}`;
}

function submit(name: string) {
  screen.getByRole("button", { name }).click();
}

/** Opens a menu by its button and chooses one of its items. */
async function choose(menu: string, item: string) {
  screen.getByRole("button", { name: menu }).click();
  (await screen.findByRole("menuitem", { name: item })).click();
}

function householdWithAdminSignedIn() {
  addAccount(max, "admin");
  const member = addAccount(erika, "member");
  signInAs(max.email);
  return { member };
}

afterEach(() => {
  cleanup();
  // Toasts live outside the page; one left over would answer the next test's search for it.
  dismissToasts();
  resetVault();
  vi.mocked(loadPage).mockClear();
});

describe("a fresh install", () => {
  test("asks for the admin account, then opens the library signed in", async () => {
    visit("/");
    await screen.findByRole("heading", { name: "Set up your vault" });
    expect(here()).toBe("/setup");

    type("Your name", max.name);
    type("Email", max.email);
    type(/^Password/, max.password);
    submit("Create vault");

    await screen.findByRole("heading", { name: "Library" });
    expect(here()).toBe("/");
    expect(screen.getByRole("button", { name: `Account of ${max.name}` })).toBeTruthy();
    expect(vault.persons).toMatchObject([{ name: max.name, signIn: { email: max.email, role: "admin" } }]);
  });

  test("sends the sign-in page to setup", async () => {
    visit("/sign-in");
    await screen.findByRole("heading", { name: "Set up your vault" });
  });
});

describe("signing in", () => {
  test("sends someone signed out to sign in, then back to the page they asked for", async () => {
    addAccount(max, "admin");
    visit("/settings");
    await screen.findByRole("heading", { name: "Sign in" });
    expect(here()).toBe("/sign-in?next=%2Fsettings");

    type("Email", max.email);
    type("Password", "not the password");
    submit("Sign in");
    await screen.findByText("That email and password do not match.");

    type("Password", max.password);
    submit("Sign in");
    await screen.findByRole("heading", { name: "Settings" });
    expect(here()).toBe("/settings");
  });

  test("says how long to wait after too many attempts", async () => {
    addAccount(max, "admin");
    vault.rateLimitedFor = 42;
    visit("/sign-in");
    await screen.findByRole("heading", { name: "Sign in" });

    type("Email", max.email);
    type("Password", max.password);
    submit("Sign in");
    await screen.findByText("Too many tries. Wait 42 seconds and try again.");
  });

  test("never sends someone to another site afterwards", async () => {
    addAccount(max, "admin");
    visit("/sign-in?next=//evil.example.com");
    await screen.findByRole("heading", { name: "Sign in" });

    type("Email", max.email);
    type("Password", max.password);
    submit("Sign in");
    await screen.findByRole("heading", { name: "Library" });
    expect(here()).toBe("/");
  });

  test("sends someone already signed in on to the library", async () => {
    householdWithAdminSignedIn();
    visit("/sign-in");
    await screen.findByRole("heading", { name: "Library" });
    visit("/setup");
    await screen.findByRole("heading", { name: "Library" });
  });
});

describe("signing out", () => {
  test("ends the session and reloads at the sign-in page", async () => {
    householdWithAdminSignedIn();
    visit("/");
    await screen.findByRole("heading", { name: "Library" });

    await choose(`Account of ${max.name}`, "Sign out");
    await vi.waitFor(() => expect(loadPage).toHaveBeenCalledWith("/sign-in"));
    expect(vault.signedInId).toBeUndefined();
  });
});

describe("a member who is not the admin", () => {
  test("sees settings without the People list", async () => {
    addAccount(max, "admin");
    addAccount(erika, "member");
    signInAs(erika.email);

    visit("/settings");
    await screen.findByRole("heading", { name: "Settings" });
    expect(screen.queryByRole("list", { name: "People" })).toBeNull();
    expect(screen.queryByRole("region", { name: "API key" })).toBeNull();
  });

  test("changes their own password with the current one", async () => {
    addAccount(max, "admin");
    const member = addAccount(erika, "member");
    signInAs(erika.email);
    visit("/settings");
    await screen.findByRole("button", { name: `Options for ${erika.name}` });
    await choose(`Options for ${erika.name}`, "Change password");
    const dialog = await screen.findByRole("dialog", { name: "Change your password" });

    type("Current password", erika.password);
    type(/^New password, /, "a brand new passphrase");
    within(dialog).getByRole("button", { name: "Change password" }).click();

    await screen.findByText("Password changed");
    expect(vault.persons.find((person) => person.id === member.id)?.signIn?.password).toBe(
      "a brand new passphrase",
    );
  });
});

describe("the admin's People list", () => {
  test("shows everyone, with who can sign in", async () => {
    householdWithAdminSignedIn();
    addPerson("Car");
    visit("/settings");

    const list = await screen.findByRole("list", { name: "People" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Car",
      expect.stringContaining(erika.email),
      expect.stringContaining(max.email),
    ]);
    expect(rows[2]?.textContent).toContain("Admin");
  });

  test("adds a person who can sign in", async () => {
    addAccount(max, "admin");
    signInAs(max.email);
    visit("/settings");
    (await screen.findByRole("button", { name: "Add person" })).click();
    const dialog = await screen.findByRole("dialog", { name: "Add a person" });

    type("Name", erika.name);
    within(dialog).getByRole("switch", { name: "Can sign in" }).click();
    await screen.findByLabelText("Email");
    type("Email", erika.email);
    type(/^Password/, erika.password);
    within(dialog).getByRole("button", { name: "Add" }).click();

    await screen.findByText("Erika Mustermann can now sign in");
    expect(vault.persons).toMatchObject([
      { name: max.name },
      { name: erika.name, signIn: { email: erika.email, role: "member" } },
    ]);
  });

  test("marks an email that already signs in on the email field", async () => {
    householdWithAdminSignedIn();
    visit("/settings");
    (await screen.findByRole("button", { name: "Add person" })).click();
    const dialog = await screen.findByRole("dialog", { name: "Add a person" });

    type("Name", "Erika Again");
    within(dialog).getByRole("switch", { name: "Can sign in" }).click();
    await screen.findByLabelText("Email");
    type("Email", erika.email);
    type(/^Password/, "another long passphrase");
    within(dialog).getByRole("button", { name: "Add" }).click();

    await screen.findByText("An account with this email already exists.");
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(vault.persons).toHaveLength(2);
  });

  test("lets a person sign in later", async () => {
    householdWithAdminSignedIn();
    const leo = addPerson("Leo Mustermann");
    visit("/settings");
    await screen.findByRole("list", { name: "People" });
    await choose("Options for Leo Mustermann", "Let them sign in…");
    const dialog = await screen.findByRole("dialog", { name: "Let Leo Mustermann sign in?" });

    type("Email", "leo@example.com");
    type(/^Password/, "leos long passphrase");
    within(dialog).getByRole("button", { name: "Allow" }).click();

    await screen.findByText("Leo Mustermann can now sign in");
    expect(vault.persons.find((person) => person.id === leo.id)?.signIn).toMatchObject({
      email: "leo@example.com",
    });
  });

  test("sets a new password for someone", async () => {
    const { member } = householdWithAdminSignedIn();
    visit("/settings");
    await screen.findByRole("list", { name: "People" });
    await choose(`Options for ${erika.name}`, "Set a new password");
    const dialog = await screen.findByRole("dialog", { name: `New password for ${erika.name}` });

    type(/^New password, /, "a brand new passphrase");
    within(dialog).getByRole("button", { name: "Set password" }).click();

    await screen.findByText("Password changed");
    expect(vault.persons.find((person) => person.id === member.id)?.signIn?.password).toBe(
      "a brand new passphrase",
    );
  });

  test("removes a person after asking", async () => {
    householdWithAdminSignedIn();
    visit("/settings");
    await screen.findByRole("list", { name: "People" });
    await choose(`Options for ${erika.name}`, "Remove…");
    const dialog = await screen.findByRole("alertdialog", { name: `Remove ${erika.name}?` });
    within(dialog).getByRole("button", { name: "Remove" }).click();

    await vi.waitFor(() => expect(screen.queryByText(erika.email)).toBeNull());
    expect(vault.persons).toHaveLength(1);
  });

  test("cannot remove the admin", async () => {
    householdWithAdminSignedIn();
    visit("/settings");
    await screen.findByRole("list", { name: "People" });
    screen.getByRole("button", { name: `Options for ${max.name}` }).click();
    await screen.findByRole("menuitem", { name: "Rename" });
    expect(screen.queryByRole("menuitem", { name: "Remove…" })).toBeNull();
  });
});

describe("the types list", () => {
  test("renames a type", async () => {
    householdWithAdminSignedIn();
    visit("/settings");
    await screen.findByRole("button", { name: "Invoice, 0 documents" });
    await choose("Invoice, 0 documents", "Rename");
    const dialog = await screen.findByRole("dialog", { name: "Rename Invoice" });
    type("Type", "Bill");
    within(dialog).getByRole("button", { name: "Rename" }).click();

    await screen.findByRole("button", { name: "Bill, 0 documents" });
    expect(vault.types.map((type) => type.name)).toContain("Bill");
  });

  test("removes a type only once no document has it", async () => {
    householdWithAdminSignedIn();
    addDocument({ title: "Rental contract", typeId: "type-contract" });
    visit("/settings");
    await screen.findByRole("button", { name: "Contract, 1 document" });

    await choose("Contract, 1 document", "Remove…");
    const notice = await screen.findByRole("dialog", { name: "Contract is still in use" });
    within(notice).getByRole("button", { name: "OK" }).click();
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await choose("Invoice, 0 documents", "Remove…");
    const question = await screen.findByRole("alertdialog", { name: "Remove Invoice?" });
    within(question).getByRole("button", { name: "Remove" }).click();
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: /^Invoice,/ })).toBeNull());
    expect(vault.types.map((type) => type.name)).toContain("Contract");
  });
});

describe("the admin's API key", () => {
  test("is created, then shown and copied", async () => {
    householdWithAdminSignedIn();
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    visit("/settings");

    (await screen.findByRole("button", { name: "Create key" })).click();
    await screen.findByText("API key hidden");
    const key = vault.apiKey ?? "";
    expect(screen.queryByText(key)).toBeNull();
    screen.getByRole("button", { name: "Show API key" }).click();
    await screen.findByText(key);
    screen.getByRole("button", { name: "Copy API key" }).click();

    await screen.findByText("Key copied");
    expect(writeText).toHaveBeenCalledWith(key);
    Reflect.deleteProperty(navigator, "clipboard");
  });

  test("is regenerated after asking, and the old one is gone", async () => {
    householdWithAdminSignedIn();
    vault.apiKey = "dv_old-key";
    visit("/settings");

    (await screen.findByRole("button", { name: "Regenerate key" })).click();
    const dialog = await screen.findByRole("alertdialog", { name: "Regenerate the API key?" });
    within(dialog).getByRole("button", { name: "Regenerate" }).click();
    await screen.findByText("New key created");

    expect(vault.apiKey).not.toBe("dv_old-key");
    screen.getByRole("button", { name: "Show API key" }).click();
    await screen.findByText(vault.apiKey ?? "");
  });
});

describe("when something goes wrong", () => {
  test("an unknown page says so", async () => {
    householdWithAdminSignedIn();
    visit("/no-such-page");
    await screen.findByRole("heading", { name: "Page not found" });
  });

  test("an unreachable server is explained, and trying again recovers", async () => {
    householdWithAdminSignedIn();
    vault.unreachable = true;
    visit("/");
    await screen.findByText("Could not reach the vault. Check your connection and try again.");

    vault.unreachable = false;
    submit("Try again");
    await screen.findByRole("heading", { name: "Library" });
  });
});
