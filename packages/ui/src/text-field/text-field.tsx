import type { JSX } from "@solidjs/web";
import { Field, FieldLabel } from "@ui-sdk/solid/field";
import { Input } from "@ui-sdk/solid/input";
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/solid/password-input";
import { createEffect, Show } from "solid-js";
import { EyeIcon } from "../icons";
import styles from "./text-field.module.css";

export interface FieldGroupProps {
  /** The fields, one under the other, with a hairline between them. */
  children: JSX.Element;
  /** One short line under the group about what is wrong, such as "Use 12 characters or more." */
  error?: string | undefined;
  /**
   * Counts the attempts that failed. Each new count shakes the group once, so a
   * second press on a wrong form still answers.
   */
  attempt?: number;
  /** "dialog" is the quieter grey block inside a dialog. Defaults to "page", a white block. */
  surface?: "page" | "dialog";
}

/** A rounded block of text fields. The whole block shows focus, and shakes when a submit fails. */
export function FieldGroup(props: FieldGroupProps) {
  let group: HTMLDivElement | undefined;

  createEffect(
    () => props.attempt ?? 0,
    (attempt) => {
      if (attempt > 0 && group && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        group.animate?.(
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
    },
  );

  return (
    <div class={styles.wrap}>
      <div ref={(element) => (group = element)} class={styles.group} data-surface={props.surface ?? "page"}>
        {props.children}
      </div>
      <Show when={props.error}>
        <p class={styles.error} role="alert">
          {props.error}
        </p>
      </Show>
    </div>
  );
}

export interface TextFieldProps {
  /** Shown as the placeholder, and the input's name for screen readers. */
  label: string;
  /** The key the value is submitted under. */
  name: string;
  /** "password" adds an eye that shows what was typed; "date" picks a calendar day. Defaults to "text". */
  type?: "text" | "email" | "password" | "date";
  /** The browser's autofill hint, such as "email", "current-password" or "new-password". */
  autocomplete?: string;
  maxLength?: number;
  /** Marks the field as the one at fault: a red wash and a red placeholder. */
  invalid?: boolean;
  /** The text, when the app keeps it; leave it out to let the field keep its own. */
  value?: string;
  /** Called with the new text as it changes, for example to clear a mark that no longer applies. */
  onInput?: (value: string) => void;
}

/**
 * One line of text inside a FieldGroup. The placeholder is the label, which
 * screen readers hear as the input's name. The app checks the value when the
 * form is submitted, so the browser's own checks are off.
 */
export function TextField(props: TextFieldProps) {
  return (
    <Field class={styles.field} name={props.name} invalid={props.invalid ? true : undefined}>
      <FieldLabel class="visually-hidden">{props.label}</FieldLabel>
      <Show
        when={props.type === "password"}
        fallback={
          <Input
            class={styles.input}
            type={props.type ?? "text"}
            value={props.value}
            placeholder={props.label}
            autocomplete={props.autocomplete}
            maxlength={props.maxLength}
            spellcheck={false}
            onValueChange={(value) => props.onInput?.(value)}
          />
        }
      >
        <PasswordInput
          class={styles.password}
          autoComplete={props.autocomplete ?? "current-password"}
          onValueChange={(value) => props.onInput?.(value)}
        >
          <PasswordInputControl class={styles.input} placeholder={props.label} maxlength={props.maxLength} />
          <PasswordInputToggle class={styles.eye}>
            {(state) => (
              <>
                <EyeIcon />
                <span class="visually-hidden">{state.visible ? "Hide password" : "Show password"}</span>
              </>
            )}
          </PasswordInputToggle>
        </PasswordInput>
      </Show>
    </Field>
  );
}
