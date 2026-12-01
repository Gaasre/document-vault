import { cleanup, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import { TagsField } from "./tags-field";

function type(input: HTMLElement, text: string) {
  (input as HTMLInputElement).focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
}

function renderTags(initial: string[] = []) {
  const [tags, setTags] = createSignal(initial);
  render(() => (
    <TagsField label="Tags" value={tags()} onChange={setTags} suggestions={["car purchase", "tax 2025"]} />
  ));
  return tags;
}

describe("TagsField", () => {
  afterEach(cleanup);

  test("offers tags already in use", async () => {
    const tags = renderTags();
    type(screen.getByRole("combobox", { name: "Tags" }), "tax");
    (await screen.findByRole("option", { name: "tax 2025" })).click();
    await vi.waitFor(() => expect(tags()).toEqual(["tax 2025"]));
  });

  test("adds a new tag from what was typed", async () => {
    const tags = renderTags(["car purchase"]);
    type(screen.getByRole("combobox", { name: "Tags" }), "  insurance   claim ");
    (await screen.findByRole("option", { name: "Add “insurance claim”" })).click();
    await vi.waitFor(() => expect(tags()).toEqual(["car purchase", "insurance claim"]));
  });

  test("shows each tag as a chip that removes it", async () => {
    const tags = renderTags(["car purchase", "tax 2025"]);
    screen.getByRole("button", { name: "Remove car purchase" }).click();
    await vi.waitFor(() => expect(tags()).toEqual(["tax 2025"]));
  });
});
