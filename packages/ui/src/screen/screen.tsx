import type { JSX } from "@solidjs/web";
import { onSettled, Show } from "solid-js";
import { BackIcon } from "../icons";
import styles from "./screen.module.css";

export interface TopBarProps {
  children: JSX.Element;
  /** The widest the row's content gets: "page" for the library, "wide" or "narrow" for a screen. */
  width?: "page" | "wide" | "narrow";
  /** Set once the page has scrolled, so what floats in the row lifts a little more. */
  scrolled?: boolean;
}

/**
 * The sticky row at the top of a page, behind a veil of the page colour that
 * fades out below it, so nothing scrolls sharply through the gap above what floats there.
 */
export function TopBar(props: TopBarProps) {
  return (
    <div class={styles.bar} data-scrolled={props.scrolled ? "" : undefined}>
      <div class={styles.inner} data-width={props.width ?? "page"}>
        {props.children}
      </div>
    </div>
  );
}

/** The page's side gutters and its widest line, for content under a TopBar. */
export function PageWidth(props: { children: JSX.Element; width?: "page" | "wide" | "narrow" }) {
  return (
    <div class={styles.gutter}>
      <div class={styles.inner} data-width={props.width ?? "page"}>
        {props.children}
      </div>
    </div>
  );
}

export interface ScreenProps {
  /** Where Back goes. Escape goes there too. */
  backHref: string;
  /** What Back says. Defaults to "Library". */
  backLabel?: string;
  /** The right end of the top bar: an ActionCapsule. */
  actions?: JSX.Element;
  /** "wide" for a document and adding one, "narrow" for settings. */
  width?: "wide" | "narrow";
  /** The screen's name for screen readers, such as the document's title. */
  label: string;
  children: JSX.Element;
}

/**
 * A screen that opens over the library, which stays where it was scrolled
 * underneath. A glass Back capsule floats at the top left. The page behind
 * stops scrolling while the screen is open.
 */
export function Screen(props: ScreenProps) {
  let back: HTMLAnchorElement | undefined;
  let screen: HTMLElement | undefined;

  onSettled(() => {
    const root = document.documentElement;
    root.dataset.screenOpen = "";
    screen?.focus({ preventScroll: true });

    // Escape goes back, unless a menu, dialog or field used it first.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("[role=dialog], [role=alertdialog], [role=menu], [role=listbox]")) return;
      back?.click();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      delete root.dataset.screenOpen;
    };
  });

  return (
    <section
      ref={(element) => (screen = element)}
      class={styles.screen}
      tabindex="-1"
      aria-label={props.label}
    >
      <TopBar width={props.width ?? "wide"}>
        <a ref={(element) => (back = element)} class={styles.back} href={props.backHref}>
          <BackIcon />
          {props.backLabel ?? "Library"}
        </a>
        <Show when={props.actions}>{props.actions}</Show>
      </TopBar>
      <div class={styles.gutter}>
        <main class={styles.inner} data-width={props.width ?? "wide"}>
          {props.children}
        </main>
      </div>
    </section>
  );
}

/**
 * The glass capsule at the right of a screen's top bar, holding its actions.
 * `solo` drops the glass around a single ink button, such as "Add to vault".
 */
export function ActionCapsule(props: { children: JSX.Element; solo?: boolean }) {
  return (
    <div class={styles.actions} data-solo={props.solo ? "" : undefined}>
      {props.children}
    </div>
  );
}
