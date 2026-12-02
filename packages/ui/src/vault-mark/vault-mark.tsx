import styles from "./vault-mark.module.css";

export interface VaultMarkProps {
  /** Its width and height in pixels. Defaults to 26, the size in the island. */
  size?: number;
  /**
   * What it sits on, which the cuts in the door (the groove and the wheel)
   * take the colour of: the island's glass (the default) or the page.
   */
  on?: "glass" | "page";
  /** Spins the wheel once to unlock as it appears, as on the sign-in screen. */
  arrive?: boolean;
}

/** The angles of the wheel's five spokes. */
const SPOKES = [0, 72, 144, 216, 288];

/**
 * The Vault mark: a round vault door on two hinges with a five-spoke wheel.
 * The wheel turns one spoke while the link or button around the mark is under
 * the pointer. The same door is drawn for the favicon and home-screen icons
 * (scripts/make-icons.ts) and for the screen shown while the app loads
 * (apps/web/index.html); change all three together.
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
      <rect x="2" y="7.2" width="2.6" height="3.4" rx="0.9" />
      <rect x="2" y="15.4" width="2.6" height="3.4" rx="0.9" />
      <circle cx="14" cy="13" r="10" />
      <circle class={styles.groove} cx="14" cy="13" r="7.8" />
      <g class={styles.wheel}>
        {SPOKES.map((angle) => (
          <g transform={`rotate(${angle} 14 13)`}>
            <rect x="13.475" y="8.1" width="1.05" height="4.9" rx="0.525" />
            <circle cx="14" cy="8.1" r="1" />
          </g>
        ))}
        <circle cx="14" cy="13" r="1.75" />
        <circle class={styles.hub} cx="14" cy="13" r="0.7" />
      </g>
    </svg>
  );
}
