import type { JSX } from "@solidjs/web";
import { createSignal, onSettled, Show } from "solid-js";
import styles from "./hero.module.css";

/**
 * Three sheets, fanned: the app's one illustration. They fan wider while the
 * pointer is over the Hero around them, or while files are dragged over the window.
 */
export function Sheets() {
  return (
    <div class={styles.sheets} aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}

export interface HeroProps {
  /** One short heading, such as "Your vault is ready". */
  title: string;
  /** One line under it. */
  line: string;
  /** The one button. */
  children?: JSX.Element;
  /** Fills more of the window, for a screen with nothing else on it. */
  tall?: boolean;
}

/** The middle of an empty page: the sheets, a heading, a line and a button. */
export function Hero(props: HeroProps) {
  return (
    <div class={styles.hero} data-tall={props.tall ? "" : undefined}>
      <Sheets />
      <h1 class={styles.title}>{props.title}</h1>
      <p class={styles.line}>{props.line}</p>
      <Show when={props.children}>
        <div class={styles.action}>{props.children}</div>
      </Show>
    </div>
  );
}

export interface DropAnywhereProps {
  /** What dropping does, such as "Drop to add a document". */
  label: string;
  onFiles: (files: File[]) => void;
}

/**
 * Takes files dropped anywhere on the window. While files are dragged over
 * it, a glass panel covers the window and says what the drop will do. It
 * ignores drops while a dialog is open.
 */
export function DropAnywhere(props: DropAnywhereProps) {
  const [over, setOver] = createSignal(false);

  onSettled(() => {
    const root = document.documentElement;
    let depth = 0;
    const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    const blocked = () => document.querySelector("[role=dialog], [role=alertdialog]") !== null;
    const show = (on: boolean) => {
      setOver(on);
      if (on) root.dataset.draggingFiles = "";
      else delete root.dataset.draggingFiles;
    };

    const onEnter = (event: DragEvent) => {
      if (!carriesFiles(event) || blocked()) return;
      event.preventDefault();
      depth += 1;
      show(true);
    };
    const onOver = (event: DragEvent) => {
      if (carriesFiles(event) && !blocked()) event.preventDefault();
    };
    const onLeave = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) show(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      depth = 0;
      show(false);
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length > 0 && !blocked()) props.onFiles(files);
    };

    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
      show(false);
    };
  });

  return (
    <Show when={over()}>
      <div class={styles.drop} aria-hidden="true">
        <Sheets />
        <strong class={styles.dropLabel}>{props.label}</strong>
      </div>
    </Show>
  );
}
