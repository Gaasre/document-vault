import { createSignal, Show } from "solid-js";
import { IconButton } from "../button";
import { CopyIcon, EyeIcon } from "../icons";
import styles from "./secret-field.module.css";

export interface SecretFieldProps {
  /** What the secret is, such as "API key", for the names of the buttons. */
  label: string;
  value: string;
  /** Called by the copy button. The app puts the value on the clipboard and says it did. */
  onCopy: () => unknown;
}

/**
 * A secret in a rounded block, hidden behind dots until the eye shows it,
 * with a button that copies it either way.
 */
export function SecretField(props: SecretFieldProps) {
  const [visible, setVisible] = createSignal(false);

  return (
    <div class={styles.field} data-visible={visible() ? "" : undefined}>
      <Show
        when={visible()}
        fallback={
          <span class={styles.dots}>
            <span aria-hidden="true">{"•".repeat(24)}</span>
            <span class="visually-hidden">{props.label} hidden</span>
          </span>
        }
      >
        <code class={styles.value}>{props.value}</code>
      </Show>
      <span class={styles.actions}>
        <IconButton
          size="sm"
          label={`${visible() ? "Hide" : "Show"} ${props.label}`}
          onClick={() => setVisible((shown) => !shown)}
        >
          <EyeIcon />
        </IconButton>
        <IconButton size="sm" label={`Copy ${props.label}`} onClick={() => props.onCopy()}>
          <CopyIcon />
        </IconButton>
      </span>
    </div>
  );
}
