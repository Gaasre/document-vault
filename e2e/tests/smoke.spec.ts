import { expect, test } from "@playwright/test";

test("the vault answers its health check", async ({ request }) => {
  const response = await request.get("/healthz");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("the web app loads under the strict security policy and reaches the API", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Document Vault" })).toBeVisible();
  await expect(page.getByText(/^Server version /)).toBeVisible();
  expect(errors).toEqual([]);
});
