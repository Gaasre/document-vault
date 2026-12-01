import { For } from "solid-js";
import styles from "./segmented-control.module.css";

export interface SegmentedControlProps<Value extends string> {
  /** Names the group for screen readers, such as "Appearance". */
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
}

/** A few choices side by side in one track; the chosen one is pressed. */
export function SegmentedControl<Value extends string>(props: SegmentedControlProps<Value>) {
  return (
    <div class={styles.track} role="group" aria-label={props.label}>
      <For each={props.options}>
        {(option) => (
          <button
            type="button"
            class={styles.segment}
            aria-pressed={option.value === props.value ? "true" : "false"}
            onClick={() => props.onChange(option.value)}
          >
            {option.label}
          </button>
        )}
      </For>
    </div>
  );
}
