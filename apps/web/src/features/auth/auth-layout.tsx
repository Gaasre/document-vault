import { Button, FieldGroup, VaultMark } from "@document-vault/ui";
import type { JSX } from "@solidjs/web";
import { createSignal } from "solid-js";
import { errorMessage } from "../../lib/errors";
import styles from "./auth-page.module.css";

/** Sign in and first run share one quiet page: the mark, a heading, one group of fields, one button. */
export function AuthLayout(props: {
  title: string;
  /** The form's fields, from `form.fields`. */
  children: JSX.Element;
  form: AuthForm;
  submitLabel: string;
  pendingLabel: string;
  note: string;
}) {
  return (
    <main class={styles.page}>
      <div class={styles.box}>
        <VaultMark size={60} on="page" arrive />
        <h1 class={styles.title}>{props.title}</h1>
        <form class={styles.form} novalidate onSubmit={props.form.onSubmit}>
          <FieldGroup error={props.form.problem()?.message} attempt={props.form.attempt()}>
            {props.children}
          </FieldGroup>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            pending={props.form.pending()}
            pendingLabel={props.pendingLabel}
          >
            {props.submitLabel}
          </Button>
        </form>
        <p class={styles.note}>{props.note}</p>
      </div>
    </main>
  );
}

export type AuthForm = ReturnType<typeof createAuthForm>;

/**
 * A form checked when it is submitted: `check` names the first field at fault
 * and why, and `send` returns a message when the server refused. Each failure
 * shakes the group once.
 */
export function createAuthForm(options: {
  check: (data: FormData) => { field: string; message: string } | undefined;
  send: (data: FormData) => Promise<string | undefined>;
}) {
  const [problem, setProblem] = createSignal<{ field: string; message: string }>();
  const [attempt, setAttempt] = createSignal(0);
  const [pending, setPending] = createSignal(false);

  function fail(field: string, message: string) {
    setProblem({ field, message });
    setAttempt((count) => count + 1);
  }

  async function onSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    if (pending()) return;
    const data = new FormData(event.currentTarget);
    const wrong = options.check(data);
    if (wrong) return fail(wrong.field, wrong.message);
    setPending(true);
    try {
      const refused = await options.send(data);
      if (refused) fail("", refused);
      else setProblem(undefined);
    } catch (error) {
      fail("", errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return {
    problem,
    attempt,
    pending,
    onSubmit,
    /** Whether this field is the one at fault. */
    invalid: (field: string) => problem()?.field === field,
    clear: () => setProblem(undefined),
  };
}

export const EMAIL = /^\S+@\S+\.\S+$/;
