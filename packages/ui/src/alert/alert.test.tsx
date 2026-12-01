import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, test } from "vitest";
import { Alert } from "./alert";

describe("Alert", () => {
  afterEach(cleanup);

  test("announces a problem right away", () => {
    render(() => <Alert>Could not reach the vault.</Alert>);
    expect(screen.getByRole("alert").textContent).toBe("Could not reach the vault.");
  });

  test("announces a success politely", () => {
    render(() => <Alert tone="success">Password changed.</Alert>);
    expect(screen.getByRole("status").textContent).toBe("Password changed.");
  });
});
