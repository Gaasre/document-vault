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
import { createSignal, Show } from "solid-js";
import buttonStyles from "../button/button.module.css";
import { FieldGroup, TextField } from "../text-field";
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
  /** Leaves out Cancel, for a dialog that only tells something and has one answer, such as "OK". */
  notice?: boolean;
  /** The button that closes without doing anything. Defaults to "Cancel". */
  cancelLabel?: string;
  /** Room for a long text to read, such as what was read from a document. */
  wide?: boolean;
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
      <DialogContent
        class={styles.dialog}
        data-wide={props.wide ? "" : undefined}
        initialFocus="input, button[type=submit]"
      >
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
            <Show when={!props.notice}>
              <DialogClose class={buttonStyles.button} data-variant="ghost" data-size="md">
                {props.cancelLabel ?? "Cancel"}
              </DialogClose>
            </Show>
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

export interface NameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Such as "New type" or "Rename Invoice". */
  title: string;
  /** The field's name, such as "Type". */
  label: string;
  /** The confirming button, such as "Add type" or "Rename". */
  submitLabel: string;
  /** The name to start from, when renaming. */
  value?: string;
  maxLength?: number;
  /**
   * Saves the name, trimmed and never empty. The dialog closes once it
   * settles; if it rejects, the error's message shows under the field.
   */
  onSubmit: (name: string) => Promise<unknown>;
}

/** Asks for one name, such as a new type's or a person's new one. */
export function NameDialog(props: NameDialogProps) {
  const [problem, setProblem] = createSignal<string>();
  const [attempt, setAttempt] = createSignal(0);
  const [pending, setPending] = createSignal(false);

  function fail(message: string) {
    setProblem(message);
    setAttempt((count) => count + 1);
  }

  async function submit(form: HTMLFormElement) {
    const name = String(new FormData(form).get("name") ?? "").trim();
    if (!name) return fail("Type a name first.");
    setPending(true);
    try {
      await props.onSubmit(name);
      setProblem(undefined);
      props.onOpenChange(false);
    } catch (error) {
      fail(error instanceof Error ? error.message : "That did not work. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        setProblem(undefined);
        props.onOpenChange(open);
      }}
      title={props.title}
      submitLabel={props.submitLabel}
      pending={pending()}
      onSubmit={submit}
    >
      <FieldGroup surface="dialog" error={problem()} attempt={attempt()}>
        <TextField
          label={props.label}
          name="name"
          value={props.value}
          maxLength={props.maxLength ?? 40}
          invalid={problem() !== undefined}
          onInput={() => setProblem(undefined)}
        />
      </FieldGroup>
    </Dialog>
  );
}
