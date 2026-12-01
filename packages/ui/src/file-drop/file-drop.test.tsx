import { cleanup, render, screen } from "@solidjs/testing-library";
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

  test("offers a button that opens the file picker", () => {
    const { container } = render(() => (
      <FileDrop title="Drop files here" buttonLabel="Choose files" onFiles={() => {}} />
    ));
    expect(screen.getByRole("button", { name: "Choose files" })).toBeTruthy();
    expect(screen.getByText("Drop files here")).toBeTruthy();
    expect(container.querySelector<HTMLInputElement>("input[type=file]")?.multiple).toBe(true);
  });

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

  test("refuses files over the size limit, and empty ones", async () => {
    const onFiles = vi.fn();
    const onRefuse = vi.fn();
    const { container } = render(() => (
      <FileDrop title="Drop" buttonLabel="Choose" maxSize={100} onFiles={onFiles} onRefuse={onRefuse} />
    ));

    choose(container, [pdf("small.pdf"), pdf("huge.pdf", 101), pdf("empty.pdf", 0)]);

    await vi.waitFor(() => expect(onRefuse).toHaveBeenCalled());
    expect(onFiles.mock.calls[0]?.[0].map((file: File) => file.name)).toEqual(["small.pdf"]);
    expect(
      onRefuse.mock.calls[0]?.[0].map(({ file, tooLarge }: { file: File; tooLarge: boolean }) => [
        file.name,
        tooLarge,
      ]),
    ).toEqual([
      ["huge.pdf", true],
      ["empty.pdf", false],
    ]);
  });
});
