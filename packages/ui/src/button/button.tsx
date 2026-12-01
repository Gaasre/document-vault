import type { JSX } from "@solidjs/web";
import { Button as ButtonBehavior } from "@ui-sdk/solid/button";
import { Show } from "solid-js";
import styles from "./button.module.css";

/**
 * - primary: ink ground, the one action that moves things on.
 * - ghost: no ground until the pointer is over it, for Cancel and Keep.
 * - danger: red ground, only to confirm removing something.
 * - quiet: grey icon and label, for "Add person" and "Add files" under a list.
 */
export type ButtonVariant = "primary" | "ghost" | "danger" | "quiet";

/**
 * - md: 40px, 44px on touch screens.
 * - capsule: 50px, for a button that floats over the page with a shadow.
 * - lg: 54px and full width, under a group of fields on sign in and first run.
 */
export type ButtonSize = "md" | "capsule" | "lg";

interface ButtonLook {
  /** Defaults to "ghost". */
  variant?: ButtonVariant;
  /** Defaults to "md". */
  size?: ButtonSize;
  /** An icon before the label, such as a plus. */
  icon?: JSX.Element;
  /**
   * Shows only the icon on phones, as Download does in the document's top bar.
   * The label stays the button's name for screen readers.
   */
  compact?: boolean;
}

export interface ButtonProps extends ButtonLook {
  children: JSX.Element;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  /**
   * Set while work the button started elsewhere runs, such as its form's submit
   * handler: the button keeps focus but ignores presses.
   */
  pending?: boolean;
  /** Return a Promise to keep the button pending until it settles; it ignores presses meanwhile. */
  onClick?: (event: MouseEvent) => unknown;
  /** What screen readers hear while a slow action runs. Defaults to "Loading". */
  pendingLabel?: string;
  "aria-label"?: string;
}

/** Runs an action. Keyboard, focus, pending and disabled behavior come from ui-sdk. */
export function Button(props: ButtonProps) {
  return (
    <ButtonBehavior
      class={styles.button}
      data-variant={props.variant ?? "ghost"}
      data-size={props.size ?? "md"}
      data-compact={props.compact ? "" : undefined}
      type={props.type}
      disabled={props.disabled || props.pending}
      focusableWhenDisabled={props.pending}
      onClick={(event) => props.onClick?.(event)}
      pendingAnnouncement={props.pendingLabel}
      aria-label={props["aria-label"]}
    >
      <Label icon={props.icon}>{props.children}</Label>
    </ButtonBehavior>
  );
}

export interface ButtonLinkProps extends ButtonLook {
  children: JSX.Element;
  href: string;
  /** Saves the target instead of opening it, under this name if given. */
  download?: string | boolean;
  "aria-label"?: string;
}

/** A link that looks like a Button, for going somewhere rather than doing something. */
export function ButtonLink(props: ButtonLinkProps) {
  return (
    <a
      class={styles.button}
      data-variant={props.variant ?? "ghost"}
      data-size={props.size ?? "md"}
      data-compact={props.compact ? "" : undefined}
      href={props.href}
      download={props.download === true ? "" : props.download || undefined}
      aria-label={props["aria-label"]}
    >
      <Label icon={props.icon}>{props.children}</Label>
    </a>
  );
}

function Label(props: { icon: JSX.Element | undefined; children: JSX.Element }) {
  return (
    <>
      <Show when={props.icon}>{props.icon}</Show>
      <span class={styles.label}>{props.children}</span>
    </>
  );
}

export interface IconButtonProps {
  /** What the button does, for screen readers, such as "Download passport.jpg". */
  label: string;
  /** The icon. */
  children: JSX.Element;
  onClick?: (event: MouseEvent) => unknown;
  /** Makes it a link instead, such as to download a file. */
  href?: string;
  /** With `href`: saves the target under this name instead of opening it. */
  download?: string;
  /** "sm" is 34px, inside rows of files. Defaults to "md", 40px. */
  size?: "md" | "sm";
}

/** A round button that shows only an icon. */
export function IconButton(props: IconButtonProps) {
  return (
    <Show
      when={props.href}
      fallback={
        <ButtonBehavior
          class={styles.iconButton}
          data-size={props.size ?? "md"}
          onClick={(event) => props.onClick?.(event)}
          aria-label={props.label}
        >
          {props.children}
        </ButtonBehavior>
      }
    >
      {(href) => (
        <a
          class={styles.iconButton}
          data-size={props.size ?? "md"}
          href={href()}
          download={props.download}
          aria-label={props.label}
        >
          {props.children}
        </a>
      )}
    </Show>
  );
}
