import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ConfirmButton } from "./confirm-button";

function renderRemove(onConfirm: () => Promise<unknown>) {
  render(() => (
    <ConfirmButton
      title="Remove Erika Mustermann?"
      description="She can no longer sign in."
      confirmLabel="Remove"
      onConfirm={onConfirm}
    >
      Remove
    </ConfirmButton>
  ));
  screen.getByRole("button", { name: "Remove" }).click();
}

describe("ConfirmButton", () => {
  afterEach(cleanup);

  test("asks first, and does nothing when the person cancels", async () => {
    const onConfirm = vi.fn(() => Promise.resolve());
    renderRemove(onConfirm);

    const dialog = await screen.findByRole("alertdialog", { name: "Remove Erika Mustermann?" });
    expect(dialog.textContent).toContain("She can no longer sign in.");
    screen.getByRole("button", { name: "Cancel" }).click();

    await vi.waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test("runs the action when the person agrees, then closes", async () => {
    const onConfirm = vi.fn(() => Promise.resolve());
    renderRemove(onConfirm);

    const dialog = await screen.findByRole("alertdialog");
    const confirm = [...dialog.querySelectorAll("button")].find((button) => button.textContent === "Remove");
    confirm?.click();

    await vi.waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  test("stays open and shows why when the action fails", async () => {
    const onConfirm = vi.fn(() => Promise.reject(new Error("This account no longer exists.")));
    renderRemove(onConfirm);

    const dialog = await screen.findByRole("alertdialog");
    const confirm = [...dialog.querySelectorAll("button")].find((button) => button.textContent === "Remove");
    confirm?.click();

    expect((await screen.findByRole("alert")).textContent).toBe("This account no longer exists.");
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });
});
