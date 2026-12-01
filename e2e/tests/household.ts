import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";

/**
 * The placeholder household the end-to-end tests use. Never real people.
 *
 * The vault allows ten sign-ins a minute from one address, and every test runs
 * from the same one, so tests sign in sparingly: the setup project signs the
 * admin in once and the other projects reuse that session.
 */
export const admin = {
  name: "Max Mustermann",
  email: "max@example.com",
  password: "correct horse battery staple",
};

/** Where the setup project keeps the admin's session for the other projects. */
export const ADMIN_STATE = fileURLToPath(new URL("../.auth/admin.json", import.meta.url));

/** A member's details that no earlier run has used, so reruns against the same vault work. */
export function newMember() {
  const id = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
  return {
    name: `Erika Mustermann ${id}`,
    email: `erika-${id}@example.com`,
    password: "erikas long passphrase",
  };
}

/** Signs in through the sign-in page and waits until the vault has let the person in. */
export async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/sign-in/);
}
