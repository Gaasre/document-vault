import type { JSX } from "@solidjs/web";
import styles from "./alert.module.css";

/**
 * One short red line about what went wrong around it, such as "Could not sign
 * out. Check your connection and try again." Screen readers hear it at once.
 */
export function Alert(props: { children: JSX.Element }) {
  return (
    <p class={styles.alert} role="alert">
      {props.children}
    </p>
  );
}
