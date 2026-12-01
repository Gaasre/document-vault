import { createSignal } from "solid-js";
import { errorMessage } from "./errors";

export interface FormSubmit {
  /** True while the handler runs; the form's button shows it and ignores presses. */
  pending: () => boolean;
  /** The last failure's message for the whole form, until the next submit. */
  error: () => string | undefined;
  onSubmit: (event: SubmitEvent & { currentTarget: HTMLFormElement }) => Promise<void>;
}

/**
 * Wires a form to an async handler: the browser checks the fields first, then
 * the handler gets the form's values. It runs once at a time, and a thrown
 * error becomes a message the form shows. A handler can return a message
 * of its own instead of throwing, for failures it expects.
 */
export function createFormSubmit(
  handler: (data: FormData, form: HTMLFormElement) => Promise<unknown>,
): FormSubmit {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string>();

  async function onSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    if (pending()) return;
    const form = event.currentTarget;
    setPending(true);
    setError(undefined);
    try {
      const message = await handler(new FormData(form), form);
      if (typeof message === "string") setError(message);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return { pending, error, onSubmit };
}

/** A form value as a string; FormData gives `null` for a missing field and a File for file inputs. */
export function text(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
}
