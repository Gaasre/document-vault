import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, test, vi } from "vitest";
import { type } from "./test/dom";

vi.mock("./lib/api", () => import("./test/fake-api"));
vi.mock("./lib/page", () => ({ loadPage: vi.fn() }));

const { App } = await import("./app");
const { addAccount, resetVault, signInAs, vault } = await import("./test/fake-api");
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
    expect(vault.accounts).toMatchObject([{ email: max.email, role: "admin" }]);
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
    await screen.findByRole("heading", { name: "Household members" });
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

describe("the admin's household settings", () => {
  test("list everyone, the admin first", async () => {
    householdWithAdminSignedIn();
    visit("/settings");
    const list = await screen.findByRole("list");
    const rows = within(list).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining(max.name),
      expect.stringContaining(erika.name),
    ]);
    expect(rows[0]?.textContent).toContain("Admin");
    expect(within(list).queryByRole("button", { name: `Remove ${max.name}` })).toBeNull();
  });

  test("add a member, who can then sign in", async () => {
    addAccount(max, "admin");
    signInAs(max.email);
    visit("/settings");
    await screen.findByRole("heading", { name: "Add a member" });

    type("Name", erika.name);
    type("Email", erika.email);
    type("Password", erika.password);
    submit("Add member");

    expect((await screen.findByRole("status")).textContent).toBe("Erika Mustermann can now sign in.");
    await within(screen.getByRole("list")).findByText(erika.email);
    expect(vault.accounts).toMatchObject([{ email: max.email }, { email: erika.email, role: "member" }]);
  });

  test("refuse an email that already has an account, on the email field", async () => {
    householdWithAdminSignedIn();
    visit("/settings");
    await screen.findByRole("heading", { name: "Add a member" });

    type("Name", "Erika Again");
    type("Email", erika.email);
    type("Password", "another long passphrase");
    submit("Add member");

    await screen.findByText("An account with this email already exists.");
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(vault.accounts).toHaveLength(2);
  });

  test("set a new password for a member", async () => {
    const { member } = householdWithAdminSignedIn();
    visit("/settings");
    (await screen.findByRole("button", { name: `Set a new password for ${erika.name}` })).click();
    await screen.findByLabelText(`New password for ${erika.name}`);
    type(`New password for ${erika.name}`, "a brand new passphrase");
    submit("Save password");

    expect((await screen.findByRole("status")).textContent).toBe(`Password changed for ${erika.name}.`);
    expect(vault.accounts.find((account) => account.id === member.id)?.password).toBe(
      "a brand new passphrase",
    );
  });

  test("remove a member after asking", async () => {
    householdWithAdminSignedIn();
    visit("/settings");
    (await screen.findByRole("button", { name: `Remove ${erika.name}` })).click();
    const dialog = await screen.findByRole("alertdialog", { name: `Remove ${erika.name}?` });
    within(dialog).getByRole("button", { name: "Remove" }).click();

    await vi.waitFor(() => expect(screen.queryByText(erika.email)).toBeNull());
    expect(vault.accounts).toHaveLength(1);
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
