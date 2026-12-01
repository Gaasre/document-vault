import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/solid/file-input";
import { Show } from "solid-js";
import buttonStyles from "../button/button.module.css";
import styles from "./file-drop.module.css";

export interface FileRefusal {
  file: File;
  /** It is larger than `maxSize`. */
  tooLarge: boolean;
}

export interface FileDropProps {
  /** The zone's main line, such as "Drop files here". */
  title: string;
  /** The button that opens the file picker, which phones offer with the camera. */
  buttonLabel: string;
  /** A line under the title, such as which formats get a preview. */
  hint?: string;
  /** The largest file accepted, in bytes; larger ones go to `onRefuse`. */
  maxSize?: number;
  /** Receives the files dropped, pasted or chosen, each time, in order. The app keeps them. */
  onFiles: (files: File[]) => void;
  onRefuse?: (refused: FileRefusal[]) => void;
  disabled?: boolean;
}

/**
 * A zone to drop files on, with a button that opens the file picker for
 * keyboards and phones. It hands files to the app and holds none itself, so
 * the app can upload, order and remove them. Drag states, pasting and
 * announcements come from ui-sdk.
 */
export function FileDrop(props: FileDropProps) {
  return (
    <FileInput
      multiple
      value={[]}
      maxSize={props.maxSize}
      minSize={1}
      disabled={props.disabled}
      onValueChange={(_value, details) => {
        const added = [...details.added];
        // The app keeps the files, so the input's own list stays empty.
        details.cancel();
        if (added.length > 0) props.onFiles(added);
      }}
      onReject={(rejected) =>
        props.onRefuse?.(
          rejected.map(({ file, reasons }) => ({ file, tooLarge: reasons.includes("file-too-large") })),
        )
      }
    >
      <FileInputDropzone class={styles.zone}>
        <svg class={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 15V3m5 5-5-5-5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        </svg>
        <p class={styles.title}>{props.title}</p>
        <Show when={props.hint}>
          <p class={styles.hint}>{props.hint}</p>
        </Show>
        <FileInputTrigger class={buttonStyles.button} data-variant="primary">
          {props.buttonLabel}
        </FileInputTrigger>
      </FileInputDropzone>
    </FileInput>
  );
}
