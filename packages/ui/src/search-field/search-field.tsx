import { Portal } from "@solidjs/web";
import { createEffect, createMemo, createSignal, For, onSettled, Show, untrack } from "solid-js";
import { BackIcon, CloseIcon, ForwardIcon, SearchIcon, SmallCloseIcon } from "../icons";
import { scrollFade } from "../scroll-fade";
import styles from "./search-field.module.css";

/** One value a filter can take, such as the type "Invoice". */
export interface FilterValue {
  value: string;
  label: string;
  /** How many documents it would leave, counted within the other filters and the chosen person. */
  count: number;
}

/**
 * One kind of filter, such as Type, Tag or Year. Each kind is self-contained,
 * so a new one is one more entry and changes nothing else.
 */
export interface FilterKind {
  key: string;
  /** Its name, such as "Type". */
  label: string;
  /** Its values, most used first. */
  values: readonly FilterValue[];
  /** The chosen value, or null. At most one per kind. */
  chosen: string | null;
  /** Whether typed text can name one of its values; years only for two to four digits. Defaults to always. */
  offers?: (query: string) => boolean;
}

export interface SearchFieldProps {
  /** The text searched for. */
  query: string;
  /** Called with the text after a short pause in typing, so results do not jump on every key. */
  onQuery: (query: string) => void;
  /** The kinds of filter, in the order the list shows them. Chosen values show as tokens in this order. */
  kinds: readonly FilterKind[];
  /** Sets one kind's value, or removes it with null. */
  onFilter: (kind: string, value: string | null) => void;
  /** What screen readers hear after the results change, such as "3 of 14". */
  status?: string;
}

/** Waits this long after the last key before searching. */
const TYPING_PAUSE = 90;
/** Values offered per kind while typing at the first step. */
const OFFERED_PER_KIND = 4;

/**
 * Whether a value matches what was typed: one or two letters match the start
 * of a word, three or more match anywhere.
 */
export function matchesQuery(label: string, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  const text = label.toLocaleLowerCase();
  if (needle.length > 2) return text.includes(needle);
  return text.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(needle));
}

type Row =
  | { kind: "kind"; key: string; label: string; chosen?: string }
  | { kind: "value"; key: string; value: FilterValue };

/** Which row this is, the same across updates of the counts. */
function rowKey(row: Row): string {
  return row.kind === "kind" ? `kind:${row.key}` : `${row.key}:${row.value.value}`;
}

const valueOfRow = (row: Row) => (row.kind === "value" ? row.value : undefined);
const labelOf = (row: Row) => (row.kind === "kind" ? row.label : "");
const chosenOf = (row: Row) => (row.kind === "kind" ? row.chosen : undefined);

/**
 * The search field, which is also where filters are set. Focusing it opens a
 * short list of the kinds of filter; picking a kind shows its values; typing
 * searches and also offers a few matching values of each kind. A chosen value
 * becomes a token inside the field.
 */
export function SearchField(props: SearchFieldProps) {
  let input: HTMLInputElement | undefined;
  let box: HTMLDivElement | undefined;
  let tokens: HTMLDivElement | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // What is typed. It follows the query when that changes from outside, such as going back in history.
  let sent = untrack(() => props.query);
  const [text, setText] = createSignal(sent);
  createEffect(
    () => props.query,
    (query) => {
      if (query === sent) return;
      sent = query;
      setText(query);
    },
  );
  function send(value: string) {
    sent = value;
    props.onQuery(value);
  }
  const [open, setOpen] = createSignal(false);
  const [inside, setInside] = createSignal<string | null>(null);
  const [active, setActive] = createSignal(-1);
  const [place, setPlace] = createSignal({ left: 0, top: 0, width: 0, height: 0 });

  const chosen = createMemo(() =>
    props.kinds.flatMap((kind) => {
      const value = kind.values.find((candidate) => candidate.value === kind.chosen);
      return kind.chosen ? [{ kind, label: value?.label ?? kind.chosen }] : [];
    }),
  );
  const current = createMemo(() => props.kinds.find((kind) => kind.key === inside()));

  /** The rows of the list, as the step and the typed text make them. */
  const rows = createMemo<{ caption?: string; rows: Row[] }[]>(() => {
    const query = text().trim();
    const kind = current();
    if (kind) {
      const values = kind.values.filter(
        (value) => value.value !== kind.chosen && matchesQuery(value.label, query),
      );
      return [{ rows: values.map((value) => ({ kind: "value" as const, key: kind.key, value })) }];
    }
    if (!query) {
      return [
        {
          rows: props.kinds.map((each) => ({
            kind: "kind" as const,
            key: each.key,
            label: each.label,
            chosen: chosen().find((token) => token.kind.key === each.key)?.label,
          })),
        },
      ];
    }
    return props.kinds.flatMap((each) => {
      if (each.offers && !each.offers(query)) return [];
      const values = each.values
        .filter((value) => value.value !== each.chosen && matchesQuery(value.label, query))
        .slice(0, OFFERED_PER_KIND);
      return values.length
        ? [
            {
              caption: each.label,
              rows: values.map((value) => ({ kind: "value" as const, key: each.key, value })),
            },
          ]
        : [];
    });
  });
  const flat = createMemo(() => rows().flatMap((group) => group.rows));
  const showing = () => open() && (flat().length > 0 || inside() !== null);

  function place_() {
    const field = box?.getBoundingClientRect();
    const island = (box?.closest("[data-search-island]") ?? box)?.getBoundingClientRect();
    if (!field || !island) return;
    const phone = matchMedia("(max-width: 720px)").matches;
    const width = phone ? island.width : Math.min(400, field.width);
    const top = island.bottom + 8;
    const viewport = window.visualViewport?.height ?? innerHeight;
    const height = Math.max(150, Math.min(phone ? innerHeight * 0.46 : 430, viewport - top - 16));
    setPlace({ left: phone ? island.left : field.left + 2, top, width, height });
  }

  function show() {
    place_();
    setActive(-1);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setInside(null);
    setActive(-1);
  }

  function enter(kind: string) {
    setInside(kind);
    setActive(-1);
    input?.focus();
  }

  function search(value: string) {
    setText(value);
    clearTimeout(timer);
    timer = setTimeout(() => send(value), TYPING_PAUSE);
  }

  function pick(row: Row) {
    if (row.kind === "kind") {
      enter(row.key);
      return;
    }
    props.onFilter(row.key, row.value.value);
    clearTimeout(timer);
    setText("");
    send("");
    close();
    if (matchMedia("(pointer: coarse)").matches) input?.blur();
  }

  function clearAll() {
    clearTimeout(timer);
    setText("");
    send("");
    for (const token of chosen()) props.onFilter(token.kind.key, null);
    input?.focus();
  }

  function move(by: 1 | -1) {
    const count = flat().length;
    if (count === 0) return;
    const at = active();
    setActive(at < 0 ? (by > 0 ? 0 : count - 1) : (at + by + count) % count);
    queueMicrotask(() =>
      document.getElementById(`search-option-${active()}`)?.scrollIntoView({ block: "nearest" }),
    );
  }

  function onKey(event: KeyboardEvent) {
    const row = flat()[active()];
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
        event.preventDefault();
        if (!open()) show();
        move(event.key === "ArrowDown" ? 1 : -1);
        break;
      case "ArrowRight":
        if (row?.kind === "kind") {
          event.preventDefault();
          enter(row.key);
        }
        break;
      case "ArrowLeft":
        if (inside() && input?.selectionStart === 0) {
          event.preventDefault();
          setInside(null);
          setActive(-1);
        }
        break;
      case "Enter":
        if (open() && row) {
          event.preventDefault();
          pick(row);
        } else {
          close();
          if (matchMedia("(pointer: coarse)").matches) input?.blur();
        }
        break;
      case "Backspace":
        if (text() !== "") break;
        if (inside()) {
          event.preventDefault();
          setInside(null);
          setActive(-1);
        } else {
          const last = chosen().at(-1);
          if (last) props.onFilter(last.kind.key, null);
        }
        break;
      case "Escape":
        event.preventDefault();
        if (inside()) setInside(null);
        else if (open()) close();
        else if (text()) search("");
        else input?.blur();
        break;
    }
  }

  onSettled(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!open() || box?.contains(target) || document.getElementById("search-list")?.contains(target))
        return;
      close();
    };
    const scrolled = (event: Event) => {
      if (open() && event.target === document) close();
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", scrolled, { capture: true, passive: true });
    window.addEventListener("resize", place_);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", scrolled, { capture: true });
      window.removeEventListener("resize", place_);
      clearTimeout(timer);
    };
  });

  const placeholder = () => {
    const kind = current();
    if (kind) return `Filter by ${kind.label.toLocaleLowerCase()}`;
    if (chosen().length > 0) return "Search";
    return matchMedia("(max-width: 720px)").matches
      ? "Search documents"
      : "Search titles, tags and text in documents";
  };

  return (
    <div
      ref={(element) => {
        box = element;
      }}
      class={styles.search}
      data-has-text={text() ? "" : undefined}
      data-has-tokens={chosen().length > 0 ? "" : undefined}
    >
      <span class={styles.icon}>
        <SearchIcon />
      </span>
      <div
        ref={(element) => {
          tokens = element;
          scrollFade("x")(element);
        }}
        class={styles.tokens}
      >
        <For each={chosen()}>
          {(token) => (
            <button
              type="button"
              class={styles.token}
              aria-label={`${token.kind.label} ${token.label}, remove this filter`}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => props.onFilter(token.kind.key, null)}
            >
              <span dir="auto">{token.label}</span>
              <SmallCloseIcon />
            </button>
          )}
        </For>
      </div>
      <input
        ref={(element) => {
          input = element;
        }}
        class={styles.input}
        type="search"
        role="combobox"
        aria-label="Search documents"
        aria-expanded={showing() ? "true" : "false"}
        aria-controls="search-list"
        aria-autocomplete="list"
        aria-activedescendant={active() >= 0 ? `search-option-${active()}` : undefined}
        autocomplete="off"
        spellcheck={false}
        enterkeyhint="search"
        placeholder={placeholder()}
        value={text()}
        onInput={(event) => {
          search(event.currentTarget.value);
          if (!open()) show();
          setActive(-1);
        }}
        onFocus={() => {
          if (tokens) tokens.scrollLeft = tokens.scrollWidth;
          show();
        }}
        onClick={() => {
          if (!open()) show();
        }}
        onBlur={() =>
          setTimeout(() => {
            if (document.activeElement !== input) close();
          }, 140)
        }
        onKeyDown={onKey}
      />
      <Show when={text() || chosen().length > 0}>
        <button
          type="button"
          class={styles.clear}
          aria-label="Clear search and filters"
          onPointerDown={(event) => event.preventDefault()}
          onClick={clearAll}
        >
          <CloseIcon />
        </button>
      </Show>
      <Show when={props.status}>
        <span class="visually-hidden" role="status">
          {props.status}
        </span>
      </Show>
      <Show when={showing()}>
        <Portal>
          <div
            id="search-list"
            class={styles.list}
            style={{
              left: `${place().left}px`,
              top: `${place().top}px`,
              width: `${place().width}px`,
              "--list-height": `${place().height}px`,
            }}
            onPointerDown={(event) => event.preventDefault()}
          >
            <div ref={scrollFade("y")} class={styles.scroll} role="listbox" aria-label="Filters">
              <Show when={current()}>
                {(kind) => (
                  <div class={styles.header} role="presentation">
                    <button
                      type="button"
                      tabindex="-1"
                      class={styles.back}
                      aria-label="Back to the kinds of filter"
                      onClick={() => {
                        setInside(null);
                        setActive(-1);
                      }}
                    >
                      <BackIcon />
                    </button>
                    {kind().label}
                  </div>
                )}
              </Show>
              <Show when={current() && flat().length === 0}>
                <p class={styles.none}>Nothing to choose here</p>
              </Show>
              <For each={rows()} keyed={(group) => group.caption ?? ""}>
                {(group) => (
                  <>
                    <Show when={group().caption}>
                      <div class={styles.caption} role="presentation">
                        {group().caption}
                      </div>
                    </Show>
                    <For each={group().rows} keyed={rowKey}>
                      {(row) => {
                        const at = () => flat().findIndex((each) => rowKey(each) === rowKey(row()));
                        return (
                          // biome-ignore lint/a11y/useKeyWithClickEvents: keys are handled on the field, which points at the active option
                          // biome-ignore lint/a11y/useFocusableInteractive: focus stays in the field, as a combobox's options expect
                          <div
                            id={`search-option-${at()}`}
                            class={styles.option}
                            role="option"
                            aria-selected={active() === at() ? "true" : "false"}
                            onClick={() => pick(row())}
                          >
                            <Show
                              when={valueOfRow(row())}
                              fallback={
                                <>
                                  <span class={styles.label}>{labelOf(row())}</span>
                                  <Show when={chosenOf(row())}>
                                    {(chosen) => (
                                      <small class={styles.chosen} dir="auto">
                                        {chosen()}
                                      </small>
                                    )}
                                  </Show>
                                  <ForwardIcon />
                                </>
                              }
                            >
                              {(value) => (
                                <>
                                  <span class={styles.label} dir="auto">
                                    {value().label}
                                  </span>
                                  <small class={styles.count}>{value().count}</small>
                                </>
                              )}
                            </Show>
                          </div>
                        );
                      }}
                    </For>
                  </>
                )}
              </For>
            </div>
          </div>
        </Portal>
      </Show>
    </div>
  );
}
