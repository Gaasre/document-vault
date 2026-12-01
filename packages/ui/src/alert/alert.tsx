import type { JSX } from "@solidjs/web";
import styles from "./alert.module.css";

export type AlertTone = "danger" | "success";

export interface AlertProps {
  children: JSX.Element;
  /** "danger" for something that failed, "success" for something that worked. Defaults to "danger". */
  tone?: AlertTone;
}

/**
 * A message about the form or page around it. Screen readers announce it as
 * soon as it appears: right away for a problem, politely for a success.
 */
export function Alert(props: AlertProps) {
  const tone = () => props.tone ?? "danger";
  return (
    <p class={styles.alert} data-tone={tone()} role={tone() === "danger" ? "alert" : "status"}>
      {props.children}
    </p>
  );
}
