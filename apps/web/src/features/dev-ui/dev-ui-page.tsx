import { Button } from "@document-vault/ui";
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
          <Button disabled>Disabled</Button>
          <Button variant="primary" onClick={() => wait(1500)}>
            Pending for 1.5 s
          </Button>
        </div>
      </section>
    </main>
  );
}
