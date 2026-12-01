import type { JSX } from "@solidjs/web";
import { Button as ButtonBehavior } from "@ui-sdk/solid/button";
import styles from "./button.module.css";

export type ButtonVariant = "primary" | "secondary" | "danger";

export interface ButtonProps {
  children: JSX.Element;
  /** How much the button stands out; "danger" for actions that remove something. Defaults to "secondary". */
  variant?: ButtonVariant;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  /**
   * Set while work the button started elsewhere runs, such as its form's submit
   * handler: the button keeps focus but ignores presses.
   */
  pending?: boolean;
  /** Return a Promise to keep the button pending until it settles; it ignores presses meanwhile. */
  onClick?: (event: MouseEvent) => unknown;
  /** What screen readers hear while a slow action runs. Defaults to "Loading". */
  pendingLabel?: string;
  "aria-label"?: string;
}

/** Runs an action. Keyboard, focus, pending and disabled behavior come from ui-sdk. */
export function Button(props: ButtonProps) {
  return (
    <ButtonBehavior
      class={styles.button}
      data-variant={props.variant ?? "secondary"}
      type={props.type}
      disabled={props.disabled || props.pending}
      focusableWhenDisabled={props.pending}
      onClick={(event) => props.onClick?.(event)}
      pendingAnnouncement={props.pendingLabel}
      aria-label={props["aria-label"]}
    >
      {props.children}
    </ButtonBehavior>
  );
}
