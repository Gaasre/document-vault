import { expect, test } from "@playwright/test";
import { admin, newMember, signIn } from "./household";

// One admin flow is enough; the phone project covers the screens' layout through the other specs.
test.skip(({ isMobile }) => isMobile, "runs on the desktop project");

test("the admin adds a person who signs in, then stops their sign-in and removes them", async ({
  page,
  browser,
}) => {
  const member = newMember();
  const options = page.getByRole("button", { name: `Options for ${member.name}` });
  const toasts = page.getByRole("region", { name: "Notifications" });

  await page.goto("/");
  await page.getByRole("button", { name: `Account of ${admin.name}` }).click();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();

  await page.getByRole("button", { name: "Add person" }).click();
  const add = page.getByRole("dialog", { name: "Add a person" });
  await add.getByLabel("Name").fill(member.name);
  await add.getByRole("switch", { name: "Can sign in" }).click();
  await add.getByLabel("Email").fill(member.email);
  await add.getByLabel(/^Password/).fill(member.password);
  await add.getByRole("button", { name: "Add", exact: true }).click();
  await expect(toasts).toContainText(`${member.name} can now sign in`);
  const row = page
    .getByRole("list", { name: "People" })
    .getByRole("listitem")
    .filter({ hasText: member.name });
  await expect(row).toContainText(member.email);

  await options.click();
  await page.getByRole("menuitem", { name: "Set a new password" }).click();
  const password = page.getByRole("dialog", { name: `New password for ${member.name}` });
  await password.getByLabel(/^New password/).fill("a brand new passphrase");
  await password.getByRole("button", { name: "Set password" }).click();
  await expect(toasts).toContainText("Password changed");

  // The member signs in with the new password.
  const memberContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const memberPage = await memberContext.newPage();
  await memberPage.goto("/sign-in");
  await signIn(memberPage, member.email, "a brand new passphrase");
  await expect(memberPage.getByRole("button", { name: `Account of ${member.name}` })).toBeVisible();

  // The member changes it to one of their own, which needs the current one.
  await memberPage.getByRole("button", { name: `Account of ${member.name}` }).click();
  await memberPage.getByRole("menuitem", { name: "Settings" }).click();
  await memberPage.getByRole("button", { name: `Options for ${member.name}` }).click();
  await memberPage.getByRole("menuitem", { name: "Change password" }).click();
  const change = memberPage.getByRole("dialog", { name: "Change your password" });
  await change.getByLabel("Current password").fill("a brand new passphrase");
  await change.getByLabel(/^New password/).fill("a passphrase of their own");
  await change.getByRole("button", { name: "Change password" }).click();
  await expect(memberPage.getByRole("region", { name: "Notifications" })).toContainText("Password changed");

  await options.click();
  await page.getByRole("menuitem", { name: "Stop sign-in…" }).click();
  const stop = page.getByRole("alertdialog", { name: `Stop ${member.name} signing in?` });
  await stop.getByRole("button", { name: "Stop sign-in" }).click();
  await expect(stop).toBeHidden();
  await expect(row).not.toContainText(member.email);

  // Stopping sign-in ended the member's session at once.
  await memberPage.reload();
  await expect(memberPage.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await memberContext.close();

  await options.click();
  await page.getByRole("menuitem", { name: "Remove…" }).click();
  const remove = page.getByRole("alertdialog", { name: `Remove ${member.name}?` });
  await remove.getByRole("button", { name: "Remove" }).click();
  await expect(remove).toBeHidden();
  await expect(row).toHaveCount(0);
});
