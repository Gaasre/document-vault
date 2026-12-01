import { Button, Toasts } from "@document-vault/ui";
import { Errored, Loading } from "solid-js";
import styles from "./app.module.css";
import { errorMessage } from "./lib/errors";
import { SessionProvider } from "./lib/session";
import { applyTheme } from "./lib/theme";
import { TransitionLinks } from "./lib/view-transition";
import { Router } from "./router";

applyTheme();

/**
 * The whole app. The root layout loads the session once; lazy routes and
 * async reads below it settle inside its boundary.
 */
export function App() {
  return (
    <Router>
      {(props) => (
        <Errored fallback={(error, retry) => <Failure message={errorMessage(error())} retry={retry} />}>
          <SessionProvider>
            <TransitionLinks />
            <Loading>{props.children}</Loading>
            <Toasts />
          </SessionProvider>
        </Errored>
      )}
    </Router>
  );
}

function Failure(props: { message: string; retry: () => void }) {
  return (
    <main class={styles.failure}>
      <h1 class={styles.failureTitle}>Something went wrong</h1>
      <p class={styles.failureLine}>{props.message}</p>
      <Button variant="primary" onClick={() => props.retry()}>
        Try again
      </Button>
    </main>
  );
}
