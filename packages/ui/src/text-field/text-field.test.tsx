import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, test, vi } from "vitest";
import { FieldGroup, TextField } from "./text-field";

describe("TextField", () => {
  afterEach(cleanup);

  test("names its input by its label and submits it under its name", () => {
    render(() => (
      <form>
        <FieldGroup>
          <TextField label="Email" name="email" type="email" autocomplete="email" />
        </FieldGroup>
      </form>
    ));
    const input = screen.getByLabelText("Email") as HTMLInputElement;
    expect(input.type).toBe("email");
    expect(input.placeholder).toBe("Email");

    input.value = "max@example.com";
    expect(new FormData(input.form ?? undefined).get("email")).toBe("max@example.com");
  });

  test("hides a password until asked to show it", async () => {
    render(() => <TextField label="Password" name="password" type="password" />);
    const input = screen.getByLabelText("Password") as HTMLInputElement;
    expect(input.type).toBe("password");

    screen.getByRole("button", { name: "Show password" }).click();
    await vi.waitFor(() => expect(input.type).toBe("text"));
  });

  test("a group announces what is wrong under its fields", () => {
    render(() => (
      <FieldGroup error="Enter your password.">
        <TextField label="Password" name="password" type="password" invalid />
      </FieldGroup>
    ));
    expect(screen.getByRole("alert").textContent).toBe("Enter your password.");
    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe("true");
  });
});
