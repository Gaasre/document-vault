import type { JSX } from "@solidjs/web";
import {
  MenuCheckboxItem,
  MenuContent,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  Menu as MenuRoot,
  MenuItem as MenuRow,
  MenuSeparator as MenuRule,
  MenuTrigger,
} from "@ui-sdk/solid/menu";
import { For, Show } from "solid-js";
import buttonStyles from "../button/button.module.css";
import { CheckIcon } from "../icons";
import { scrollFade } from "../scroll-fade";
import styles from "./menu.module.css";

/**
 * How the button that opens the menu looks:
 * - icon: a round button with only an icon, such as three dots.
 * - primary: an ink button with an icon and a label, the label hidden on phones.
 * - value: a detail's value, such as a document's type, that opens its choices.
 * - avatar: the round initial of the person signed in.
 * - chip: a white pill in a row of them, such as a type and how many documents have it.
 */
export type MenuTriggerLook = "icon" | "primary" | "value" | "avatar" | "chip";

export interface MenuProps {
  /** What the button shows. */
  trigger: JSX.Element;
  /**
   * The button's name. With the "primary" look it is the visible label next to
   * the icon; otherwise screen readers hear it, as the content is only an icon,
   * an initial or a value.
   */
  label?: string;
  look: MenuTriggerLook;
  /** Which edge of the button the menu lines up with. Defaults to "end". */
  align?: "start" | "end";
  /** MenuHeading, MenuNote, MenuItem, MenuChoices, MenuChecks and MenuSeparator. */
  children: JSX.Element;
}

/**
 * A glass menu that opens under its button. Keyboard, focus, typeahead and
 * closing on Escape, an outside press or a choice come from ui-sdk.
 */
export function Menu(props: MenuProps) {
  return (
    <MenuRoot modal="pointer">
      <Show
        when={props.look === "primary"}
        fallback={
          <MenuTrigger
            class={props.look === "icon" ? buttonStyles.iconButton : styles[props.look]}
            aria-label={props.label}
          >
            {props.trigger}
          </MenuTrigger>
        }
      >
        <MenuTrigger class={[buttonStyles.button, styles.primary]} data-compact="">
          {props.trigger}
          <span class={buttonStyles.label}>{props.label}</span>
        </MenuTrigger>
      </Show>
      <MenuContent class={styles.menu} align={props.align ?? "end"} sideOffset={8} collisionPadding={12}>
        <div ref={scrollFade("y")} class={styles.scroll}>
          {props.children}
        </div>
      </MenuContent>
    </MenuRoot>
  );
}

/** A first line naming who or what the menu is about, such as the account's name and email. */
export function MenuHeading(props: { title: string; detail?: string }) {
  return (
    <div class={styles.heading} role="presentation">
      <b dir="auto">{props.title}</b>
      <Show when={props.detail}>
        <small dir="auto">{props.detail}</small>
      </Show>
    </div>
  );
}

/** One quiet grey line at the top, such as "Added 12 Nov 2026 by Max". */
export function MenuNote(props: { children: JSX.Element }) {
  return (
    <div class={styles.note} role="presentation">
      {props.children}
    </div>
  );
}

export interface MenuItemProps {
  children: JSX.Element;
  onSelect: () => unknown;
  /** Red, for an action that removes something. It comes last, after a separator. */
  destructive?: boolean;
  /** A small grey note at the end of the row, such as a file's size. */
  note?: string;
}

/** One action. The menu closes when it is chosen. */
export function MenuItem(props: MenuItemProps) {
  return (
    <MenuRow class={styles.item} destructive={props.destructive} onSelect={() => props.onSelect()}>
      <span class={styles.text} dir="auto">
        {props.children}
      </span>
      <Show when={props.note}>
        <small class={styles.itemNote}>{props.note}</small>
      </Show>
    </MenuRow>
  );
}

export interface MenuChoicesProps {
  options: readonly { value: string; label: string }[];
  /** The chosen option's value, or null when none is chosen yet. */
  value: string | null;
  onChange: (value: string) => void;
}

/** A list of options, one of them chosen: it shows in bold with a check. Choosing one closes the menu. */
export function MenuChoices(props: MenuChoicesProps) {
  return (
    <MenuRadioGroup value={props.value} onValueChange={(value) => props.onChange(value as string)}>
      <For each={props.options}>
        {(option) => (
          <MenuRadioItem class={styles.item} value={option.value} closeOnSelect>
            <span class={styles.text} dir="auto">
              {option.label}
            </span>
            <MenuItemIndicator class={styles.check}>
              <CheckIcon />
            </MenuItemIndicator>
          </MenuRadioItem>
        )}
      </For>
    </MenuRadioGroup>
  );
}

export interface MenuChecksProps {
  options: readonly { value: string; label: string }[];
  /** The checked options' values. */
  value: readonly string[];
  onChange: (value: string[]) => void;
}

/**
 * A list of options, any number of them checked: each shows in bold with a
 * check. The menu stays open while options are checked and unchecked. At
 * least one stays checked: the last one cannot be unchecked.
 */
export function MenuChecks(props: MenuChecksProps) {
  return (
    <For each={props.options}>
      {(option) => {
        const checked = () => props.value.includes(option.value);
        return (
          <MenuCheckboxItem
            class={styles.item}
            value={option.value}
            checked={checked()}
            disabled={checked() && props.value.length === 1}
            onCheckedChange={(on) =>
              props.onChange(
                on ? [...props.value, option.value] : props.value.filter((value) => value !== option.value),
              )
            }
          >
            <span class={styles.text} dir="auto">
              {option.label}
            </span>
            <MenuItemIndicator class={styles.check}>
              <CheckIcon />
            </MenuItemIndicator>
          </MenuCheckboxItem>
        );
      }}
    </For>
  );
}

export function MenuSeparator() {
  return <MenuRule class={styles.separator} />;
}
