import { expect, test } from "@playwright/test";
import { admin, signIn } from "./household";

test.describe("someone signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("signs in, returns to the page they asked for, and signs out", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fsettings$/);

    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password", { exact: true }).fill("not the right password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That email and password do not match.")).toBeVisible();

    await signIn(page, admin.email, admin.password);
    await expect(page.getByRole("heading", { name: "People" })).toBeVisible();
    await expect(page).toHaveURL(/\/settings$/);

    const cookies = await page.context().cookies();
    expect(cookies.find((cookie) => cookie.name === "vault.session_token")).toMatchObject({
      httpOnly: true,
      sameSite: "Lax",
    });

    await page.goto("/");
    await page.getByRole("button", { name: `Account of ${admin.name}` }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await page.goto("/");
    await expect(page).toHaveURL(/\/sign-in$/);
  });
});
