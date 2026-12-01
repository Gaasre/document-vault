import type { JSX } from "@solidjs/web";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/solid/alert-dialog";
import { Button as ButtonBehavior } from "@ui-sdk/solid/button";
import {
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  Dialog as DialogRoot,
  DialogTitle,
} from "@ui-sdk/solid/dialog";
import { Show } from "solid-js";
import buttonStyles from "../button/button.module.css";
import styles from "./dialog.module.css";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Names the thing or asks, such as "Add a person" or "Rename Erika". */
  title: string;
  /** One optional line of grey text under the title. */
  description?: JSX.Element;
  /** Usually a FieldGroup, and anything that belongs with it. */
  children?: JSX.Element;
  /** The confirming button, such as "Add" or "Set password". */
  submitLabel: string;
  /** Set while the submit runs: the confirming button ignores presses. */
  pending?: boolean;
  /** Runs on Enter or the confirming button. The dialog stays open until the app closes it. */
  onSubmit: (form: HTMLFormElement) => void;
}

/**
 * A small dialog holding a form, centred on a desktop and a sheet from the
 * bottom on a phone. Escape, the backdrop or Cancel close it. Its first field
 * takes focus. Focus trapping and returning come from ui-sdk.
 */
export function Dialog(props: DialogProps) {
  return (
    <DialogRoot open={props.open} onOpenChange={(open) => props.onOpenChange(open)}>
      <DialogBackdrop class={styles.backdrop} />
      <DialogContent class={styles.dialog} initialFocus="input, button[type=submit]">
        <form
          class={styles.form}
          novalidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!props.pending) props.onSubmit(event.currentTarget);
          }}
        >
          <DialogTitle class={styles.title}>{props.title}</DialogTitle>
          <Show when={props.description}>
            <DialogDescription class={styles.description}>{props.description}</DialogDescription>
          </Show>
          <Show when={props.children}>
            <div class={styles.body}>{props.children}</div>
          </Show>
          <div class={styles.actions}>
            <DialogClose class={buttonStyles.button} data-variant="ghost" data-size="md">
              Cancel
            </DialogClose>
            <ButtonBehavior
              class={buttonStyles.button}
              data-variant="primary"
              data-size="md"
              type="submit"
              disabled={props.pending}
              focusableWhenDisabled
            >
              {props.submitLabel}
            </ButtonBehavior>
          </div>
        </form>
      </DialogContent>
    </DialogRoot>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The question, such as "Stop Erika signing in?". */
  title: string;
  /** What happens if the person agrees, such as "Erika stays in the vault, with every document." */
  description: JSX.Element;
  /** The agreeing answer, such as "Remove". */
  confirmLabel: string;
  /** The safe answer, named for what it keeps, such as "Keep it". Defaults to "Cancel". */
  cancelLabel?: string;
  /** What screen readers hear while the action runs, such as "Removing". */
  pendingLabel?: string;
  /**
   * Runs when the person agrees. The question stays open until it settles; if
   * it rejects, the error's message shows and the person can try again.
   */
  onConfirm: () => Promise<unknown>;
}

/** Asks before an action that cannot be undone. The agreeing button is red. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  return (
    <AlertDialog
      open={props.open}
      onOpenChange={(open) => props.onOpenChange(open)}
      pendingAnnouncement={props.pendingLabel}
    >
      <AlertDialogBackdrop class={styles.backdrop} />
      <AlertDialogContent class={styles.dialog}>
        <div class={styles.form}>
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
                  <AlertDialogClose class={buttonStyles.button} data-variant="ghost" data-size="md">
                    {props.cancelLabel ?? "Cancel"}
                  </AlertDialogClose>
                  <button {...confirmProps} class={buttonStyles.button} data-variant="danger" data-size="md">
                    {props.confirmLabel}
                  </button>
                </div>
              </>
            )}
          />
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
