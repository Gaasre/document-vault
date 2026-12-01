import {
  Combobox,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxContent,
  ComboboxCreate,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxValue,
} from "@ui-sdk/solid/combobox";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/solid/field";
import { For, Show } from "solid-js";
import styles from "../choice-field/choice-field.module.css";
import { CheckIcon, CloseIcon } from "../icons";

export interface TagsFieldProps {
  label: string;
  /** The tags chosen so far, in order. */
  value: readonly string[];
  onChange: (tags: string[]) => void;
  /** Tags already in use, offered while typing. */
  suggestions: readonly string[];
  placeholder?: string;
  description?: string;
}

/**
 * Free words, each shown as a chip. Typing offers tags already in use, or adds
 * what was typed as a new one; Backspace in the empty input removes the last.
 */
export function TagsField(props: TagsFieldProps) {
  const has = (tag: string) => props.value.some((chosen) => chosen.toLowerCase() === tag.toLowerCase());

  return (
    <Field class={styles.field}>
      <FieldLabel class={styles.label}>{props.label}</FieldLabel>
      <Combobox<string, true>
        multiple
        value={[...props.value]}
        onValueChange={(tags) => props.onChange([...tags])}
        itemToLabel={(tag) => tag}
        autoHighlight
      >
        <div class={styles.control}>
          <ComboboxChips class={styles.chips}>
            <ComboboxValue>
              {(state) => (
                <For each={state.value as string[]}>
                  {(tag) => (
                    <ComboboxChip class={styles.chip} value={tag}>
                      {tag}
                      <ComboboxChipRemove class={styles.chipRemove} aria-label={`Remove ${tag}`}>
                        <CloseIcon />
                      </ComboboxChipRemove>
                    </ComboboxChip>
                  )}
                </For>
              )}
            </ComboboxValue>
            <ComboboxInput class={styles.input} placeholder={props.placeholder} />
          </ComboboxChips>
        </div>
        <ComboboxContent class={styles.popup} sideOffset={4}>
          <ComboboxList class={styles.list}>
            <For each={props.suggestions}>
              {(tag) => (
                <ComboboxItem class={styles.item} value={tag}>
                  {tag}
                  <ComboboxItemIndicator class={styles.check}>
                    <CheckIcon />
                  </ComboboxItemIndicator>
                </ComboboxItem>
              )}
            </For>
            <ComboboxCreate
              class={styles.item}
              minLength={1}
              onCreate={(query) => {
                const tag = query.replace(/\s+/gu, " ").trim();
                if (tag && !has(tag)) props.onChange([...props.value, tag]);
              }}
            >
              {(state) => <span class={styles.create}>Add “{state.query.trim()}”</span>}
            </ComboboxCreate>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <Show when={props.description}>
        <FieldDescription class={styles.description}>{props.description}</FieldDescription>
      </Show>
    </Field>
  );
}
