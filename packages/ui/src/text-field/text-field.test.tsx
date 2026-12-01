import { cleanup, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import { TextField } from "./text-field";

/** Types as a person would: ui-sdk watches programmatic writes to `value`, so go around them. */
function type(input: HTMLInputElement, text: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
}

describe("TextField", () => {
  afterEach(cleanup);

  test("labels its input and submits it under its name", () => {
    render(() => (
      <form>
        <TextField label="Email" name="email" type="email" autocomplete="email" required />
      </form>
    ));
    const input = screen.getByLabelText("Email") as HTMLInputElement;
    expect(input.type).toBe("email");
    expect(input.required).toBe(true);
    expect(input.autocomplete).toBe("email");

    input.value = "max@example.com";
    expect(new FormData(input.form ?? undefined).get("email")).toBe("max@example.com");
  });

  test("describes the input with its description", () => {
    render(() => <TextField label="Password" name="password" description="At least 12 characters." />);
    const input = screen.getByLabelText("Password");
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(describedBy.split(" ")[0] ?? "")?.textContent).toBe(
      "At least 12 characters.",
    );
  });

  test("shows an error from the app at once, and clears it when told to", async () => {
    const [error, setError] = createSignal<string | undefined>("An account with this email already exists.");
    const onInput = vi.fn(() => setError(undefined));
    render(() => <TextField label="Email" name="email" error={error()} onInput={onInput} />);

    const input = screen.getByLabelText("Email");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("An account with this email already exists.")).toBeTruthy();

    type(input as HTMLInputElement, "max@example.org");
    await vi.waitFor(() => expect(onInput).toHaveBeenCalled());
    await vi.waitFor(() =>
      expect(screen.queryByText("An account with this email already exists.")).toBeNull(),
    );
  });

  test("hides a password until asked to show it", async () => {
    render(() => <TextField label="Password" name="password" type="password" minLength={12} />);
    const input = screen.getByLabelText("Password") as HTMLInputElement;
    expect(input.type).toBe("password");
    expect(input.minLength).toBe(12);

    screen.getByRole("button", { name: "Show" }).click();
    await vi.waitFor(() => expect(input.type).toBe("text"));
  });

  test("shows the text the app keeps, and reports what is typed", async () => {
    const [title, setTitle] = createSignal("scan_0001");
    render(() => <TextField label="Title" name="title" value={title()} onInput={setTitle} />);
    const input = screen.getByLabelText("Title") as HTMLInputElement;
    expect(input.value).toBe("scan_0001");

    type(input, "Rental contract");
    await vi.waitFor(() => expect(title()).toBe("Rental contract"));

    setTitle("Payslip");
    await vi.waitFor(() => expect(input.value).toBe("Payslip"));
  });

  test("picks a calendar day", () => {
    render(() => <TextField label="Date" name="date" type="date" />);
    expect((screen.getByLabelText("Date") as HTMLInputElement).type).toBe("date");
  });
});
