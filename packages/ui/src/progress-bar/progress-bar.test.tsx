import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, test } from "vitest";
import { ProgressBar } from "./progress-bar";

describe("ProgressBar", () => {
  afterEach(cleanup);

  test("tells screen readers what is progressing and how far", () => {
    render(() => <ProgressBar label="Uploading payslip.pdf" value={40} />);
    const bar = screen.getByRole("progressbar", { name: "Uploading payslip.pdf" });
    expect(bar.getAttribute("aria-valuenow")).toBe("40");
  });

  test("shows work under way when how far is unknown", () => {
    render(() => <ProgressBar label="Saving" value={null} />);
    const bar = screen.getByRole("progressbar", { name: "Saving" });
    expect(bar.hasAttribute("aria-valuenow")).toBe(false);
    expect(bar.hasAttribute("data-indeterminate")).toBe(true);
  });
});
