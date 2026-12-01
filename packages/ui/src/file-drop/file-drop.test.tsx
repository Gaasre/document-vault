import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, test, vi } from "vitest";
import { FileDrop } from "./file-drop";

/** Chooses files in the system picker, as the hidden file input reports them. */
function choose(container: HTMLElement, files: File[]) {
  const input = container.querySelector<HTMLInputElement>("input[type=file]");
  if (!input) throw new Error("no file input");
  Object.defineProperty(input, "files", { configurable: true, value: files });
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

const pdf = (name: string, size = 10) => new File([new Uint8Array(size)], name, { type: "application/pdf" });

describe("FileDrop", () => {
  afterEach(cleanup);

  test("hands every choice to the app and keeps none", async () => {
    const onFiles = vi.fn();
    const { container } = render(() => <FileDrop title="Drop" buttonLabel="Choose" onFiles={onFiles} />);

    choose(container, [pdf("front.pdf"), pdf("back.pdf")]);
    choose(container, [pdf("front.pdf")]);

    await vi.waitFor(() => expect(onFiles).toHaveBeenCalledTimes(2));
    expect(onFiles.mock.calls.map(([files]) => files.map((file: File) => file.name))).toEqual([
      ["front.pdf", "back.pdf"],
      ["front.pdf"],
    ]);
  });
});
