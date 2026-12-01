import { createMemo, Loading } from "solid-js";
import { api } from "../../lib/api";
import styles from "./library-page.module.css";

/**
 * Placeholder for the library screen: search, filters and the document list
 * arrive with their own features, and the look with the design pass.
 */
export function LibraryPage() {
  const info = createMemo(() => api.system.info());

  return (
    <main class={styles.page}>
      <h1>Library</h1>
      <p class={styles.version}>
        <Loading fallback="Connecting to the server…">Server version {info().version}</Loading>
      </p>
    </main>
  );
}
