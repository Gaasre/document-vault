import { createSignal, For, onSettled, Show } from "solid-js";
import { SheetIcon } from "../icons";
import styles from "./page-stage.module.css";

export interface StagePage {
  /** Stays the same for the same page, so it is not redrawn when the list changes. */
  key: string;
  /** The page's picture. Leave it out for a file the vault has no pictures of. */
  src?: string;
  /** A picture to show until `src` has loaded, such as the small one the library already holds. */
  placeholder?: string;
  /** Describes the picture, such as "Passport, page 2". */
  alt: string;
  /** The file's name, on the tile of a file without pictures. */
  fileName: string;
  /** One line under the name on that tile, such as "Preview coming". */
  note?: string;
}

export interface PageStageProps {
  pages: readonly StagePage[];
  /**
   * The first page is the one a library card grows into when its document
   * opens. Only one page on screen may carry this.
   */
  morph?: boolean;
  /** Smaller tiles in a short row on phones, while a document is being added. */
  small?: boolean;
}

/**
 * The pages of a document, one under the other at full width. With several
 * pages, a small counter floats at the bottom and follows the scroll; on
 * phones and narrow windows they become a row to swipe through.
 */
export function PageStage(props: PageStageProps) {
  let list: HTMLDivElement | undefined;
  const [current, setCurrent] = createSignal(1);

  onSettled(() => {
    // Whichever page holds the middle of the window is the current one.
    const spy = () => {
      if (!list) return;
      let best = 0;
      list.querySelectorAll<HTMLElement>("[data-page]").forEach((page, index) => {
        const box = page.getBoundingClientRect();
        if (box.left <= innerWidth / 2 && box.top <= innerHeight / 2) best = index;
      });
      setCurrent(best + 1);
    };
    document.addEventListener("scroll", spy, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", spy, { capture: true });
  });

  return (
    <div class={styles.stage} data-small={props.small ? "" : undefined}>
      <div
        ref={(element) => (list = element)}
        class={styles.pages}
        data-many={props.pages.length > 1 ? "" : undefined}
      >
        <For each={props.pages} keyed={(page) => page.key}>
          {(page, index) => (
            <div class={styles.page} data-page>
              <Show
                when={page().src}
                fallback={
                  <div class={styles.tile}>
                    <SheetIcon />
                    <strong class={styles.tileName}>{page().fileName}</strong>
                    <Show when={page().note}>
                      <span>{page().note}</span>
                    </Show>
                  </div>
                }
              >
                {(src) => (
                  <PageImage
                    src={src()}
                    placeholder={page().placeholder}
                    alt={page().alt}
                    morph={props.morph === true && index() === 0}
                  />
                )}
              </Show>
            </div>
          )}
        </For>
      </div>
      <Show when={props.pages.length > 1}>
        <span class={styles.counter} aria-hidden="true">
          {current()} / {props.pages.length}
        </span>
      </Show>
    </div>
  );
}

function PageImage(props: { src: string; placeholder?: string; alt: string; morph: boolean }) {
  const [loaded, setLoaded] = createSignal(() => !props.placeholder);

  onSettled(() => {
    if (!props.placeholder) return;
    const full = new Image();
    full.onload = () => setLoaded(true);
    full.src = props.src;
  });

  return (
    <img
      class={styles.image}
      src={loaded() ? props.src : props.placeholder}
      alt={props.alt}
      draggable={false}
      data-first-page={props.morph ? "" : undefined}
    />
  );
}
