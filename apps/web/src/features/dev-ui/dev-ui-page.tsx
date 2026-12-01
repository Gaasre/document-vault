import { Alert, Button, ConfirmButton, TextField } from "@document-vault/ui";
import styles from "./dev-ui-page.module.css";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Development-only catalog of every ui component in every state. Not part of production builds. */
export function DevUiPage() {
  return (
    <main class={styles.page}>
      <h1>Components</h1>

      <section class={styles.section}>
        <h2>Button</h2>
        <div class={styles.row}>
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="danger">Danger</Button>
          <Button disabled>Disabled</Button>
          <Button pending>Pending</Button>
          <Button variant="primary" onClick={() => wait(1500)}>
            Pending for 1.5 s
          </Button>
        </div>
      </section>

      <section class={styles.section}>
        <h2>TextField</h2>
        <form class={styles.form} onSubmit={(event) => event.preventDefault()}>
          <TextField label="Name" name="name" required />
          <TextField
            label="Email"
            name="email"
            type="email"
            required
            description="Submit empty to see the check."
          />
          <TextField
            label="Password"
            name="password"
            type="password"
            autocomplete="new-password"
            minLength={12}
            description="At least 12 characters."
          />
          <TextField label="With an error" name="taken" error="An account with this email already exists." />
          <div>
            <Button type="submit" variant="primary">
              Submit
            </Button>
          </div>
        </form>
      </section>

      <section class={styles.section}>
        <h2>Alert</h2>
        <Alert>Could not reach the vault. Check your connection and try again.</Alert>
        <Alert tone="success">Password changed.</Alert>
      </section>

      <section class={styles.section}>
        <h2>ConfirmButton</h2>
        <div class={styles.row}>
          <ConfirmButton
            title="Remove Erika Mustermann?"
            description="She is signed out everywhere and can no longer sign in."
            confirmLabel="Remove"
            onConfirm={() => wait(1000)}
          >
            Remove after 1 s
          </ConfirmButton>
          <ConfirmButton
            title="Remove Erika Mustermann?"
            description="This one fails, to show the error."
            confirmLabel="Remove"
            onConfirm={() =>
              wait(800).then(() => Promise.reject(new Error("This account no longer exists.")))
            }
          >
            Remove and fail
          </ConfirmButton>
        </div>
      </section>
    </main>
  );
}
