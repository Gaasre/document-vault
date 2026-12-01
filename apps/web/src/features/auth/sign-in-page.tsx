import { Alert, Button, TextField } from "@document-vault/ui";
import { useSearchParams } from "@solidjs/router";
import { Match, Show, Switch, useContext } from "solid-js";
import { createFormSubmit, text } from "../../lib/form";
import { Redirect, safeNextPath } from "../../lib/redirect";
import { SessionContext } from "../../lib/session";
import { signIn, signInProblem } from "./auth.data";
import styles from "./auth-page.module.css";

/** Email and password. Once signed in, the person returns to the page they asked for. */
export function SignInPage() {
  const { session } = useContext(SessionContext);
  const [search] = useSearchParams();

  return (
    <Switch fallback={<SignInForm />}>
      <Match when={session().status === "needs-setup"}>
        <Redirect to="/setup" />
      </Match>
      <Match when={session().status === "signed-in"}>
        <Redirect to={safeNextPath(search.next)} />
      </Match>
    </Switch>
  );
}

function SignInForm() {
  const { reload } = useContext(SessionContext);
  const submit = createFormSubmit(async (data) => {
    const result = await signIn(text(data, "email"), text(data, "password"));
    if (!result.ok) return signInProblem(result);
    await reload();
  });

  return (
    <main class={styles.page}>
      <div class={styles.card}>
        <h1 class={styles.title}>Sign in</h1>
        <form class={styles.form} onSubmit={submit.onSubmit}>
          <TextField label="Email" name="email" type="email" autocomplete="email" required />
          <TextField
            label="Password"
            name="password"
            type="password"
            autocomplete="current-password"
            required
          />
          <Show when={submit.error()}>{(message) => <Alert>{message()}</Alert>}</Show>
          <Button type="submit" variant="primary" pending={submit.pending()} pendingLabel="Signing in">
            Sign in
          </Button>
        </form>
        <p class={styles.hint}>Forgot your password? Ask the household's admin to set a new one.</p>
      </div>
    </main>
  );
}
