import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, test, vi } from "vitest";
import { type } from "./test/dom";

vi.mock("./lib/api", () => import("./test/fake-api"));
vi.mock("./lib/page", () => ({ loadPage: vi.fn() }));

const { App } = await import("./app");
const { addAccount, addPerson, resetVault, signInAs, vault } = await import("./test/fake-api");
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

function householdWithAdminSignedIn() {
  addAccount(max, "admin");
  const member = addAccount(erika, "member");
  signInAs(max.email);
  return { member };
}

afterEach(() => {
  cleanup();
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
    type("Password", max.password);
    submit("Create admin account");

    await screen.findByRole("heading", { name: "Library" });
    expect(here()).toBe("/");
    expect(screen.getByText(max.name)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Settings" })).toBeTruthy();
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
    expect((await screen.findByRole("alert")).textContent).toBe("The email or password is not right.");

    type("Password", max.password);
    submit("Sign in");
    await screen.findByRole("heading", { name: "People" });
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
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Too many attempts. Try again in 42 seconds.",
    );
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

    submit("Sign out");
    await vi.waitFor(() => expect(loadPage).toHaveBeenCalledWith("/sign-in"));
    expect(vault.signedInId).toBeUndefined();
  });
});

describe("a member who is not the admin", () => {
  test("has no settings link, and cannot use the settings page", async () => {
    addAccount(max, "admin");
    addAccount(erika, "member");
    signInAs(erika.email);

    visit("/");
    await screen.findByRole("heading", { name: "Library" });
    expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();

    visit("/settings");
    await screen.findByText("Only the admin can change settings.");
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
      expect.stringContaining("Cannot sign in"),
      expect.stringContaining(erika.email),
      expect.stringContaining(max.email),
    ]);
    expect(rows[2]?.textContent).toContain("Admin");
    expect(within(list).queryByRole("button", { name: `Remove ${max.name}` })).toBeNull();
  });

  test("adds a person who can sign in", async () => {
    addAccount(max, "admin");
    signInAs(max.email);
    visit("/settings");
    await screen.findByRole("heading", { name: "Add a person" });

    type("Name", erika.name);
    screen.getByRole("switch", { name: "Can sign in" }).click();
    await screen.findByLabelText("Email");
    type("Email", erika.email);
    type("Password", erika.password);
    submit("Add person");

    expect((await screen.findByRole("status")).textContent).toBe("Erika Mustermann can now sign in.");
    await within(screen.getByRole("list", { name: "People" })).findByText(erika.email);
    expect(vault.persons).toMatchObject([
      { name: max.name },
      { name: erika.name, signIn: { email: erika.email, role: "member" } },
    ]);
  });

  test("marks an email that already signs in on the email field", async () => {
    householdWithAdminSignedIn();
    visit("/settings");
    await screen.findByRole("heading", { name: "Add a person" });

    type("Name", "Erika Again");
    screen.getByRole("switch", { name: "Can sign in" }).click();
    await screen.findByLabelText("Email");
    type("Email", erika.email);
    type("Password", "another long passphrase");
    submit("Add person");

    await screen.findByText("An account with this email already exists.");
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(vault.persons).toHaveLength(2);
  });

  test("lets a person sign in later", async () => {
    householdWithAdminSignedIn();
    const leo = addPerson("Leo Mustermann");
    visit("/settings");
    (await screen.findByRole("button", { name: "Let Leo Mustermann sign in" })).click();
    const form = await screen.findByRole("form", { name: "Let Leo Mustermann sign in" });

    type("Email", "leo@example.com");
    type("Password", "leos long passphrase");
    within(form).getByRole("button", { name: "Allow sign-in" }).click();

    expect((await screen.findByRole("status")).textContent).toBe("Leo Mustermann can now sign in.");
    expect(vault.persons.find((person) => person.id === leo.id)?.signIn).toMatchObject({
      email: "leo@example.com",
    });
  });

  test("sets a new password for someone", async () => {
    const { member } = householdWithAdminSignedIn();
    visit("/settings");
    (await screen.findByRole("button", { name: `Set a new password for ${erika.name}` })).click();
    await screen.findByLabelText(`New password for ${erika.name}`);
    type(`New password for ${erika.name}`, "a brand new passphrase");
    submit("Save password");

    expect((await screen.findByRole("status")).textContent).toBe(`Password changed for ${erika.name}.`);
    expect(vault.persons.find((person) => person.id === member.id)?.signIn?.password).toBe(
      "a brand new passphrase",
    );
  });

  test("removes a person after asking", async () => {
    householdWithAdminSignedIn();
    visit("/settings");
    (await screen.findByRole("button", { name: `Remove ${erika.name}` })).click();
    const dialog = await screen.findByRole("alertdialog", { name: `Remove ${erika.name}?` });
    within(dialog).getByRole("button", { name: "Remove" }).click();

    await vi.waitFor(() => expect(screen.queryByText(erika.email)).toBeNull());
    expect(vault.persons).toHaveLength(1);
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
