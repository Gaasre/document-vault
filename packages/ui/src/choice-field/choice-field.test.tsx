import { cleanup, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ChoiceField, type ChoiceOption } from "./choice-field";

function type(input: HTMLElement, text: string) {
  (input as HTMLInputElement).focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
}

const people: ChoiceOption[] = [
  { value: "p1", label: "Max Mustermann" },
  { value: "p2", label: "Erika Mustermann" },
  { value: "p3", label: "Car" },
];

describe("ChoiceField", () => {
  afterEach(cleanup);

  test("filters the options by what is typed, and reports the one chosen", async () => {
    const onChange = vi.fn();
    render(() => <ChoiceField label="Person" options={people} value={null} onChange={onChange} />);

    type(screen.getByLabelText("Person"), "eri");
    const option = await screen.findByRole("option", { name: "Erika Mustermann" });
    expect(screen.queryByRole("option", { name: "Car" })).toBeNull();
    option.click();

    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith("p2"));
  });

  test("shows the chosen option's name", async () => {
    render(() => <ChoiceField label="Person" options={people} value="p3" onChange={() => {}} />);
    await vi.waitFor(() => expect((screen.getByLabelText("Person") as HTMLInputElement).value).toBe("Car"));
  });

  test("adds what was typed as a new option, then chooses it", async () => {
    const [options, setOptions] = createSignal(people);
    const [value, setValue] = createSignal<string | null>(null);
    const onCreate = vi.fn(async (name: string) => {
      setOptions((list) => [...list, { value: "p4", label: name }]);
      return "p4";
    });
    render(() => (
      <ChoiceField
        label="Person"
        options={options()}
        value={value()}
        onChange={setValue}
        onCreate={onCreate}
        createLabel={(name) => `Add “${name}” as a person`}
      />
    ));

    type(screen.getByLabelText("Person"), "Leo ");
    (await screen.findByRole("option", { name: "Add “Leo” as a person" })).click();

    await vi.waitFor(() => expect(value()).toBe("p4"));
    expect(onCreate).toHaveBeenCalledWith("Leo");
    await vi.waitFor(() => expect((screen.getByLabelText("Person") as HTMLInputElement).value).toBe("Leo"));
  });

  test("shows an error from the app", () => {
    render(() => (
      <ChoiceField label="Type" options={[]} value={null} onChange={() => {}} error="Choose a type." />
    ));
    expect(screen.getByText("Choose a type.")).toBeTruthy();
    expect(screen.getByLabelText("Type").getAttribute("aria-invalid")).toBe("true");
  });
});
