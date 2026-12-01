import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/solid/field";
import { Input } from "@ui-sdk/solid/input";
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/solid/password-input";
import { Show } from "solid-js";
import styles from "./text-field.module.css";

export interface TextFieldProps {
  label: string;
  /** The key the value is submitted under. */
  name: string;
  /** "password" adds a button that shows what was typed; "date" picks a calendar day. Defaults to "text". */
  type?: "text" | "email" | "password" | "date";
  /** The browser's autofill hint, such as "email", "current-password" or "new-password". */
  autocomplete?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  /** A line under the field, such as the rule a value must follow. */
  description?: string;
  /**
   * A problem the app found with the value, such as one the server refused.
   * It shows at once; the browser's own checks show after a submit attempt.
   */
  error?: string | undefined;
  /** The text, when the app keeps it; leave it out to let the field keep its own. */
  value?: string;
  /** Called with the new text as it changes, for example to clear an error that no longer applies. */
  onInput?: (value: string) => void;
}

/** One labelled line of text in a form. Labelling, descriptions and validation come from ui-sdk. */
export function TextField(props: TextFieldProps) {
  return (
    <Field class={styles.field} name={props.name} invalid={props.error ? true : undefined}>
      <FieldLabel class={styles.label}>{props.label}</FieldLabel>
      <Show
        when={props.type === "password"}
        fallback={
          <Input
            class={styles.input}
            type={props.type ?? "text"}
            value={props.value}
            autocomplete={props.autocomplete}
            required={props.required}
            minlength={props.minLength}
            maxlength={props.maxLength}
            onValueChange={(value) => props.onInput?.(value)}
          />
        }
      >
        <PasswordInput
          class={styles.password}
          autoComplete={props.autocomplete ?? "current-password"}
          required={props.required}
          onValueChange={(value) => props.onInput?.(value)}
        >
          <PasswordInputControl
            class={styles.input}
            minlength={props.minLength}
            maxlength={props.maxLength}
          />
          <PasswordInputToggle class={styles.toggle}>
            {(state) => (state.visible ? "Hide" : "Show")}
          </PasswordInputToggle>
        </PasswordInput>
      </Show>
      <Show when={props.description}>
        <FieldDescription class={styles.description}>{props.description}</FieldDescription>
      </Show>
      <FieldError class={styles.error}>{(state) => props.error || state.message}</FieldError>
    </Field>
  );
}
