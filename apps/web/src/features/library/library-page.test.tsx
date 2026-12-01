import { render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, test, vi } from "vitest";

vi.mock("../../lib/api", () => ({
  api: { system: { info: () => Promise.resolve({ name: "Document Vault", version: "1.2.3" }) } },
}));

const { LibraryPage } = await import("./library-page");

describe("LibraryPage", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  test("shows the server version once the API answers", async () => {
    render(() => <LibraryPage />);
    expect(screen.getByRole("heading", { name: "Document Vault" })).toBeTruthy();
    expect(await screen.findByText("Server version 1.2.3")).toBeTruthy();
  });
});
