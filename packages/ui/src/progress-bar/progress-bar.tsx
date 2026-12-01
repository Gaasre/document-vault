import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/solid/progress";
import styles from "./progress-bar.module.css";

export interface ProgressBarProps {
  /** What is progressing, for screen readers, such as "Uploading payslip.pdf". */
  label: string;
  /** From 0 to 100, or null while the work is under way but how far is unknown. */
  value: number | null;
}

/** A thin bar that fills as work, such as an upload, goes on. */
export function ProgressBar(props: ProgressBarProps) {
  return (
    <Progress class={styles.progress} value={props.value} aria-label={props.label}>
      <ProgressTrack class={styles.track}>
        <ProgressIndicator class={styles.indicator} />
      </ProgressTrack>
    </Progress>
  );
}
