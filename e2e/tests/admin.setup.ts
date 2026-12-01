import { expect, test as setup } from "@playwright/test";
import { ADMIN_STATE, admin, signIn } from "./household";

setup("the admin is signed in", async ({ page }) => {
  await page.goto("/");
  const setupHeading = page.getByRole("heading", { name: "Set up your vault" });
  const signInHeading = page.getByRole("heading", { name: "Sign in" });
  await expect(setupHeading.or(signInHeading)).toBeVisible();

  if (await setupHeading.isVisible()) {
    // A fresh vault: the first account becomes the admin, who is signed in straight away.
    await page.getByLabel("Your name").fill(admin.name);
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel(/^Password/).fill(admin.password);
    await page.getByRole("button", { name: "Create vault" }).click();
  } else {
    await signIn(page, admin.email, admin.password);
  }

  await expect(page.getByRole("button", { name: `Account of ${admin.name}` })).toBeVisible();
  await page.context().storageState({ path: ADMIN_STATE });
});
