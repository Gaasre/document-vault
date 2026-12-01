import type { JSX } from "@solidjs/web";
import type { ButtonVariant } from "./button";
import styles from "./button.module.css";

export interface ButtonLinkProps {
  children: JSX.Element;
  href: string;
  /** Defaults to "secondary", as for Button. */
  variant?: ButtonVariant;
  /** Saves the target instead of opening it, under this name if given. */
  download?: string | boolean;
  "aria-label"?: string;
}

/** A link that looks like a Button, for going somewhere rather than doing something. */
export function ButtonLink(props: ButtonLinkProps) {
  return (
    <a
      class={styles.button}
      data-variant={props.variant ?? "secondary"}
      href={props.href}
      download={props.download === true ? "" : props.download || undefined}
      aria-label={props["aria-label"]}
    >
      {props.children}
    </a>
  );
}
