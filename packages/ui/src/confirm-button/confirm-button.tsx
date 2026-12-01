import type { JSX } from "@solidjs/web";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/solid/alert-dialog";
import { Show } from "solid-js";
import type { ButtonVariant } from "../button";
import buttonStyles from "../button/button.module.css";
import styles from "./confirm-button.module.css";

export interface ConfirmButtonProps {
  /** The button's own label. */
  children: JSX.Element;
  /** How the button that opens the question looks. Defaults to "secondary". */
  variant?: ButtonVariant;
  /** The question, such as "Remove Erika Mustermann?". */
  title: string;
  /** What happens if the person agrees. */
  description: JSX.Element;
  /** The agreeing answer, such as "Remove". */
  confirmLabel: string;
  /** Defaults to "Cancel". */
  cancelLabel?: string;
  /** What screen readers hear while the action runs, such as "Removing". */
  pendingLabel?: string;
  /**
   * Runs when the person agrees. The question stays open until it settles; if
   * it rejects, the error's message shows and the person can try again.
   */
  onConfirm: () => Promise<unknown>;
  "aria-label"?: string;
}

/** A button that asks before it runs an action that cannot be undone. */
export function ConfirmButton(props: ConfirmButtonProps) {
  return (
    <AlertDialog pendingAnnouncement={props.pendingLabel}>
      <AlertDialogTrigger
        class={buttonStyles.button}
        data-variant={props.variant ?? "secondary"}
        aria-label={props["aria-label"]}
      >
        {props.children}
      </AlertDialogTrigger>
      <AlertDialogBackdrop class={styles.backdrop} />
      <AlertDialogContent class={styles.dialog}>
        <AlertDialogTitle class={styles.title}>{props.title}</AlertDialogTitle>
        <AlertDialogDescription class={styles.description}>{props.description}</AlertDialogDescription>
        <AlertDialogClose
          value="confirm"
          action={() => props.onConfirm()}
          render={(confirmProps, state) => (
            <>
              <Show when={state.error}>
                <p class={styles.error} role="alert">
                  {state.error instanceof Error ? state.error.message : "That did not work. Try again."}
                </p>
              </Show>
              <div class={styles.actions}>
                <AlertDialogClose class={buttonStyles.button} data-variant="secondary">
                  {props.cancelLabel ?? "Cancel"}
                </AlertDialogClose>
                <button {...confirmProps} class={buttonStyles.button} data-variant="danger">
                  {props.confirmLabel}
                </button>
              </div>
            </>
          )}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}
