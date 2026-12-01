import { screen } from "@solidjs/testing-library";

/**
 * Types into a field as a person would. ui-sdk watches programmatic writes to
 * `value`, so this goes through the native setter and fires the input event.
 */
export function type(label: string | RegExp, text: string): HTMLInputElement {
  const input = screen.getByLabelText(label) as HTMLInputElement;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
  return input;
}
