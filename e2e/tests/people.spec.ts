import { expect, test } from "@playwright/test";
import { newMember, signIn } from "./household";

// One admin flow is enough; the phone project covers the screens' layout through the other specs.
test.skip(({ isMobile }) => isMobile, "runs on the desktop project");

test("the admin adds a person who signs in, then stops their sign-in and removes them", async ({
  page,
  browser,
}) => {
  const member = newMember();

  await page.goto("/");
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();

  const addForm = page.getByRole("form", { name: "Add a person" });
  await addForm.getByLabel("Name").fill(member.name);
  await addForm.getByRole("switch", { name: "Can sign in" }).click();
  await addForm.getByLabel("Email").fill(member.email);
  await addForm.getByLabel("Password", { exact: true }).fill(member.password);
  await addForm.getByRole("button", { name: "Add person" }).click();
  await expect(addForm.getByRole("status")).toHaveText(`${member.name} can now sign in.`);
  const row = page.getByRole("listitem").filter({ hasText: member.email });
  await expect(row).toBeVisible();

  await row.getByRole("button", { name: `Set a new password for ${member.name}` }).click();
  await row.getByLabel(`New password for ${member.name}`, { exact: true }).fill("a brand new passphrase");
  await row.getByRole("button", { name: "Save password" }).click();
  await expect(row.getByRole("status")).toHaveText(`Password changed for ${member.name}.`);

  // The member signs in with the new password and sees no settings.
  const memberContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const memberPage = await memberContext.newPage();
  await memberPage.goto("/sign-in");
  await signIn(memberPage, member.email, "a brand new passphrase");
  await expect(memberPage.getByRole("heading", { name: "Library" })).toBeVisible();
  await expect(memberPage.getByRole("link", { name: "Settings" })).toHaveCount(0);

  await row.getByRole("button", { name: `Stop ${member.name} signing in` }).click();
  const stop = page.getByRole("alertdialog", { name: `Stop ${member.name} signing in?` });
  await stop.getByRole("button", { name: "Stop sign-in" }).click();
  await expect(stop).toBeHidden();
  const person = page.getByRole("listitem").filter({ hasText: member.name });
  await expect(person).toContainText("Cannot sign in");

  // Stopping sign-in ended the member's session at once.
  await memberPage.reload();
  await expect(memberPage.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await memberContext.close();

  await person.getByRole("button", { name: `Remove ${member.name}` }).click();
  const remove = page.getByRole("alertdialog", { name: `Remove ${member.name}?` });
  await remove.getByRole("button", { name: "Remove" }).click();
  await expect(remove).toBeHidden();
  await expect(person).toHaveCount(0);
});
