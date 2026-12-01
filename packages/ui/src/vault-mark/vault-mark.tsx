import styles from "./vault-mark.module.css";

export interface VaultMarkProps {
  /** Its width and height in pixels. Defaults to 26, the size in the island. */
  size?: number;
  /**
   * What it sits on, which the cut between its sheets takes the colour of:
   * the island's glass (the default) or the page.
   */
  on?: "glass" | "page";
  /** Fans its sheets open once as it appears, as on the sign-in screen. */
  arrive?: boolean;
}

/**
 * The Vault mark: two sheets leaning apart. They fan wider while the link or
 * button around the mark is under the pointer.
 */
export function VaultMark(props: VaultMarkProps) {
  return (
    <svg
      class={styles.mark}
      data-on={props.on ?? "glass"}
      data-arrive={props.arrive ? "" : undefined}
      width={props.size ?? 26}
      height={props.size ?? 26}
      viewBox="0 0 26 26"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="9" y="4.5" width="8" height="16.5" rx="2.2" />
      <rect x="9" y="4.5" width="8" height="16.5" rx="2.2" />
    </svg>
  );
}
