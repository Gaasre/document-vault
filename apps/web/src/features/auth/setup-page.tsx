import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@document-vault/contract";
import { Alert, Button, TextField } from "@document-vault/ui";
import { Match, Show, Switch, useContext } from "solid-js";
import { createFormSubmit, text } from "../../lib/form";
import { Redirect } from "../../lib/redirect";
import { SessionContext } from "../../lib/session";
import { createAdminAndSignIn } from "./auth.data";
import styles from "./auth-page.module.css";

/** First run: creates the admin account. Once a vault has its admin, this page sends people on. */
export function SetupPage() {
  const { session } = useContext(SessionContext);

  return (
    <Switch fallback={<SetupForm />}>
      <Match when={session().status === "signed-in"}>
        <Redirect to="/" />
      </Match>
      <Match when={session().status === "signed-out"}>
        <Redirect to="/sign-in" />
      </Match>
    </Switch>
  );
}

function SetupForm() {
  const { reload } = useContext(SessionContext);
  const submit = createFormSubmit(async (data) => {
    await createAdminAndSignIn({
      name: text(data, "name"),
      email: text(data, "email"),
      password: text(data, "password"),
    });
    // Signed in, the page moves on to the library. Should signing in fail, it moves to the sign-in form.
    await reload();
  });

  return (
    <main class={styles.page}>
      <div class={styles.card}>
        <div class={styles.heading}>
          <h1 class={styles.title}>Set up your vault</h1>
          <p class={styles.intro}>
            Create the admin account. The admin is a member like everyone else, and the only one who can add
            and remove the household's accounts.
          </p>
        </div>
        <form class={styles.form} onSubmit={submit.onSubmit}>
          <TextField label="Your name" name="name" autocomplete="name" required maxLength={100} />
          <TextField label="Email" name="email" type="email" autocomplete="email" required maxLength={254} />
          <TextField
            label="Password"
            name="password"
            type="password"
            autocomplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            description={`At least ${MIN_PASSWORD_LENGTH} characters. A few words in a row are easy to remember.`}
          />
          <Show when={submit.error()}>{(message) => <Alert>{message()}</Alert>}</Show>
          <Button
            type="submit"
            variant="primary"
            pending={submit.pending()}
            pendingLabel="Creating the account"
          >
            Create admin account
          </Button>
        </form>
      </div>
    </main>
  );
}
