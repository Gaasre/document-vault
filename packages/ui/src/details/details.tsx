import type { JSX } from "@solidjs/web";
import { createEffect, createSignal, For, Show } from "solid-js";
import { SmallCloseIcon, SmallPlusIcon } from "../icons";
import styles from "./details.module.css";

/** Shakes an element once sideways, as a required detail does when it is missing. */
export function shake(element: Element | null | undefined) {
  if (!element || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  element.animate?.(
    [
      { transform: "none" },
      { transform: "translateX(-7px)", offset: 0.2 },
      { transform: "translateX(6px)", offset: 0.45 },
      { transform: "translateX(-3px)", offset: 0.7 },
      { transform: "none" },
    ],
    { duration: 360, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
  );
}

/** A document's title as a heading, large, on the document screen. */
export function DetailTitle(props: { children: JSX.Element }) {
  return (
    <h1 class={styles.title} dir="auto">
      {props.children}
    </h1>
  );
}

export interface TitleFieldProps {
  /** Its name for screen readers, such as "Title". */
  label: string;
  /** Shown while it is empty, such as "Name this document". */
  placeholder: string;
  value: string;
  onInput: (value: string) => void;
  /** Turns the placeholder red, for a title that is required and missing. */
  invalid?: boolean;
  /** Runs when the title is done: it loses focus, as Enter makes it. */
  onCommit?: (value: string) => void;
}

/**
 * The title, typed where it stands: large text that wraps, with no box until
 * it has focus. Enter finishes instead of starting a new line.
 */
export function TitleField(props: TitleFieldProps) {
  let field: HTMLTextAreaElement | undefined;
  const fitHeight = () => {
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  };

  createEffect(
    () => props.value,
    () => queueMicrotask(fitHeight),
  );

  return (
    <textarea
      ref={(element) => {
        field = element;
      }}
      class={[styles.title, styles.titleField]}
      rows={1}
      aria-label={props.label}
      aria-invalid={props.invalid ? "true" : undefined}
      data-invalid={props.invalid ? "" : undefined}
      placeholder={props.placeholder}
      value={props.value}
      dir="auto"
      spellcheck={false}
      maxlength={200}
      onInput={(event) => {
        const value = event.currentTarget.value.replace(/\n/g, " ");
        props.onInput(value);
        fitHeight();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      onBlur={(event) => props.onCommit?.(event.currentTarget.value)}
    />
  );
}

/** The list of details under the title: each a label on the left and its value on the right. */
export function DetailList(props: { children: JSX.Element }) {
  return <dl class={styles.list}>{props.children}</dl>;
}

export interface DetailRowProps {
  label: string;
  children: JSX.Element;
  /** Turns the label and an empty value red, for a required detail that is missing. */
  invalid?: boolean;
  /** Lets the values wrap with a small gap, for tags. */
  wrap?: boolean;
}

export function DetailRow(props: DetailRowProps) {
  return (
    <div class={styles.row} data-invalid={props.invalid ? "" : undefined}>
      <dt class={styles.label}>{props.label}</dt>
      <dd class={styles.values} data-wrap={props.wrap ? "" : undefined}>
        {props.children}
      </dd>
    </div>
  );
}

/** A value that is only read here. */
export function DetailText(props: { children: JSX.Element; unset?: boolean }) {
  return (
    <span class={styles.text} data-unset={props.unset ? "" : undefined} dir="auto">
      {props.children}
    </span>
  );
}

export interface OptionRowProps {
  /** Names the row for screen readers, such as "Person". */
  label: string;
  options: readonly { value: string; label: string }[];
  /** The chosen options' values. */
  value: readonly string[];
  onChange: (value: string[]) => void;
  /**
   * Adds an option typed in place, behind a small plus named `addLabel`. It
   * resolves with the new option's value, which is then chosen too.
   */
  onAdd?: (name: string) => Promise<string>;
  /** Names the plus, such as "New person". */
  addLabel?: string;
}

/**
 * Every option in one row, so a single press picks one, and another press
 * drops it again; several can be chosen. The chosen ones turn to ink and the
 * others fade. A small plus at the end adds one in place.
 */
export function OptionRow(props: OptionRowProps) {
  const [adding, setAdding] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const chosen = (value: string) => props.value.includes(value);
  const toggle = (value: string) =>
    props.onChange(chosen(value) ? props.value.filter((other) => other !== value) : [...props.value, value]);

  async function commit(input: HTMLInputElement) {
    const name = input.value.trim();
    if (!name || busy() || !props.onAdd) {
      setAdding(false);
      return;
    }
    setBusy(true);
    try {
      const added = await props.onAdd(name);
      if (!chosen(added)) props.onChange([...props.value, added]);
      setAdding(false);
    } catch {
      input.setAttribute("aria-invalid", "true");
      input.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset
      class={styles.options}
      aria-label={props.label}
      data-chosen={props.value.length > 0 ? "" : undefined}
    >
      <For each={props.options}>
        {(option) => (
          <button
            type="button"
            class={styles.option}
            aria-pressed={chosen(option.value) ? "true" : "false"}
            onClick={() => toggle(option.value)}
            dir="auto"
          >
            {option.label}
          </button>
        )}
      </For>
      <Show when={props.onAdd}>
        <Show
          when={adding()}
          fallback={
            <button
              type="button"
              class={styles.option}
              data-add=""
              aria-label={props.addLabel}
              onClick={() => setAdding(true)}
            >
              <SmallPlusIcon />
            </button>
          }
        >
          <input
            ref={(element) => queueMicrotask(() => element.focus())}
            class={styles.inline}
            placeholder="Name"
            aria-label={props.addLabel}
            maxlength={60}
            autocomplete="off"
            enterkeyhint="done"
            disabled={busy()}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void commit(event.currentTarget);
              } else if (event.key === "Escape") {
                event.preventDefault();
                setAdding(false);
              }
            }}
            onBlur={(event) => void commit(event.currentTarget)}
          />
        </Show>
      </Show>
    </fieldset>
  );
}

export interface DateValueProps {
  /** Its name for screen readers, such as "Date on the document". */
  label: string;
  /** A calendar day such as "2025-03-14", or null. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** How a day reads, such as "14 Mar 2025". */
  format: (value: string) => string;
}

/**
 * A date read as text, or "Add". A press turns it into a date field in place
 * and opens the picker. Enter or leaving keeps it, Escape keeps the old one.
 */
export function DateValue(props: DateValueProps) {
  const [editing, setEditing] = createSignal(false);
  let done = false;

  function finish(input: HTMLInputElement, keep: boolean) {
    if (done) return;
    done = true;
    if (keep) props.onChange(input.value || null);
    setEditing(false);
  }

  return (
    <Show
      when={editing()}
      fallback={
        <button
          type="button"
          class={styles.value}
          data-unset={props.value ? undefined : ""}
          aria-label={
            props.value ? `${props.label}: ${props.format(props.value)}` : `Add ${props.label.toLowerCase()}`
          }
          onClick={() => {
            done = false;
            setEditing(true);
          }}
        >
          {props.value ? props.format(props.value) : "Add"}
        </button>
      }
    >
      <input
        ref={(element) =>
          queueMicrotask(() => {
            element.focus();
            try {
              element.showPicker?.();
            } catch {
              // Some browsers only open the picker on a direct press.
            }
          })
        }
        class={styles.inline}
        data-date=""
        type="date"
        aria-label={props.label}
        value={props.value ?? ""}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            finish(event.currentTarget, true);
          } else if (event.key === "Escape") {
            event.preventDefault();
            finish(event.currentTarget, false);
          }
        }}
        onBlur={(event) => finish(event.currentTarget, true)}
      />
    </Show>
  );
}

/** Tags as small grey pills, only to be read. */
export function TagList(props: { tags: readonly string[] }) {
  return (
    <For each={props.tags}>
      {(tag) => (
        <span class={styles.tag} dir="auto">
          {tag}
        </span>
      )}
    </For>
  );
}

export interface TagsInputProps {
  /** Its name for screen readers, such as "Add a tag". */
  label: string;
  value: readonly string[];
  onChange: (tags: string[]) => void;
}

/**
 * Tags as pills, each with a small cross, and a field after the last one.
 * Enter or a comma adds what was typed; Backspace in the empty field removes the last tag.
 */
export function TagsInput(props: TagsInputProps) {
  let input: HTMLInputElement | undefined;

  function add() {
    if (!input) return;
    const tag = input.value.replace(/,/g, " ").replace(/\s+/g, " ").trim();
    input.value = "";
    if (!tag) return;
    const folded = tag.toLocaleLowerCase();
    if (props.value.some((existing) => existing.toLocaleLowerCase() === folded)) return;
    props.onChange([...props.value, tag]);
  }

  return (
    <>
      <For each={props.value}>
        {(tag, index) => (
          <span class={styles.tag} data-removable="" dir="auto">
            {tag}
            <button
              type="button"
              class={styles.remove}
              aria-label={`Remove ${tag}`}
              onClick={() => props.onChange(props.value.filter((_, at) => at !== index()))}
            >
              <SmallCloseIcon />
            </button>
          </span>
        )}
      </For>
      <input
        ref={(element) => {
          input = element;
        }}
        class={styles.tagInput}
        placeholder="Add"
        aria-label={props.label}
        autocomplete="off"
        enterkeyhint="done"
        maxlength={40}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            add();
          } else if (
            event.key === "Backspace" &&
            event.currentTarget.value === "" &&
            props.value.length > 0
          ) {
            props.onChange(props.value.slice(0, -1));
          }
        }}
        onBlur={add}
      />
    </>
  );
}
