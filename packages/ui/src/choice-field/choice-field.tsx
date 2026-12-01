import {
  Combobox,
  ComboboxContent,
  ComboboxCreate,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
} from "@ui-sdk/solid/combobox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/solid/field";
import { For, Show } from "solid-js";
import { CheckIcon, ChevronIcon } from "../icons";
import styles from "./choice-field.module.css";

export interface ChoiceOption {
  value: string;
  label: string;
}

export interface ChoiceFieldProps {
  label: string;
  options: readonly ChoiceOption[];
  /** The chosen option's value, or null for none. */
  value: string | null;
  onChange: (value: string | null) => void;
  /**
   * Lets people add an option by typing a new name. Resolves with the new
   * option's value once saved, and the field chooses it; rejects with an
   * Error whose message the list shows.
   */
  onCreate?: (name: string) => Promise<string>;
  /** The line that offers to add what was typed. Defaults to `Add “name”`. */
  createLabel?: (name: string) => string;
  placeholder?: string;
  description?: string;
  /** Shown when nothing matches what was typed and nothing can be added. */
  emptyText?: string;
  error?: string | undefined;
}

/** Choose one option from a list by typing to filter it, and add a new one when allowed. */
export function ChoiceField(props: ChoiceFieldProps) {
  const labelOf = (value: string) => props.options.find((option) => option.value === value)?.label ?? "";
  const createLabel = (name: string) => (props.createLabel ? props.createLabel(name) : `Add “${name}”`);

  return (
    <Field class={styles.field} invalid={props.error ? true : undefined}>
      <FieldLabel class={styles.label}>{props.label}</FieldLabel>
      <Combobox<string>
        value={props.value}
        onValueChange={(value) => props.onChange(value)}
        itemToLabel={labelOf}
        autoHighlight
      >
        <div class={styles.control}>
          <ComboboxInput class={styles.input} placeholder={props.placeholder} />
          <ComboboxTrigger class={styles.trigger} aria-label={`Show every ${props.label.toLowerCase()}`}>
            <ChevronIcon />
          </ComboboxTrigger>
        </div>
        <ComboboxContent class={styles.popup} sideOffset={4}>
          <Show when={!props.onCreate}>
            <ComboboxEmpty class={styles.empty}>{props.emptyText ?? "Nothing matches."}</ComboboxEmpty>
          </Show>
          <ComboboxList class={styles.list}>
            <For each={props.options}>
              {(option) => (
                <ComboboxItem class={styles.item} value={option.value} label={option.label}>
                  {option.label}
                  <ComboboxItemIndicator class={styles.check}>
                    <CheckIcon />
                  </ComboboxItemIndicator>
                </ComboboxItem>
              )}
            </For>
            <Show when={props.onCreate}>
              {(create) => (
                <ComboboxCreate
                  class={styles.item}
                  minLength={1}
                  onCreate={async (query) => props.onChange(await create()(query.trim()))}
                >
                  {(state) => (
                    <span class={styles.create}>
                      {state.pending ? `Adding “${state.query.trim()}”…` : createLabel(state.query.trim())}
                      <Show when={state.error}>
                        <span class={styles.createError}>
                          {state.error instanceof Error
                            ? state.error.message
                            : "That did not work. Try again."}
                        </span>
                      </Show>
                    </span>
                  )}
                </ComboboxCreate>
              )}
            </Show>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <Show when={props.description}>
        <FieldDescription class={styles.description}>{props.description}</FieldDescription>
      </Show>
      <FieldError class={styles.error} match={Boolean(props.error)}>
        {props.error}
      </FieldError>
    </Field>
  );
}
