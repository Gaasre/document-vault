import { screen } from "@solidjs/testing-library";

/**
 * Types into a field as a person would. ui-sdk watches programmatic writes to
 * `value`, so this goes through the native setter and fires the input event.
 */
export function type(label: string | RegExp, text: string): HTMLInputElement {
  return typeInto(screen.getByLabelText(label) as HTMLInputElement, text);
}

export function typeInto(input: HTMLInputElement, text: string): HTMLInputElement {
  input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
  return input;
}

/** Picks a list option, such as a person, by typing part of its name first. */
export async function pick(label: string, text: string, option: string | RegExp): Promise<void> {
  typeInto(screen.getByRole("combobox", { name: label }) as HTMLInputElement, text);
  (await screen.findByRole("option", { name: option })).click();
}

/** Chooses files in the system's file picker, as the file input in `place` reports them. */
export function chooseFiles(files: File[], place: ParentNode = document): void {
  const input = place.querySelector<HTMLInputElement>("input[type=file]");
  if (!input) throw new Error("The page has no file input.");
  Object.defineProperty(input, "files", { configurable: true, value: files });
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

/** A small file as the browser hands it over. Only its name and size matter to the page. */
export function fakeFile(name: string, size = 1024): File {
  return new File([new Uint8Array(size)], name);
}
