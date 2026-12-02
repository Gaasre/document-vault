import { useNavigate } from "@solidjs/router";
import { onSettled } from "solid-js";

/**
 * Every animated change of the page goes through here. It runs the update
 * inside a View Transition, or simply runs it where the browser has none or the
 * person asked for less motion. Nothing may depend on a transition having run.
 *
 * - "page": another screen opens or closes; the old one fades, the new one rises.
 * - "document": a card's picture grows into its document's first page, or back.
 * - none: the library rearranges its cards, which glide to their places.
 *
 * While it runs the root carries `data-view-transition`, which strips the
 * cards' and the island's own names for screen changes.
 *
 * While the update runs the browser draws nothing, so requestAnimationFrame
 * never fires there: an update that waited for a frame froze the page until
 * the browser gave up on the transition, four seconds later. Updates wait with
 * timers instead.
 */
export function transition(update: () => unknown, kind?: "page" | "document"): Promise<void> {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduced) {
    return Promise.resolve(update()).then(() => undefined);
  }
  const root = document.documentElement;
  if (kind) root.dataset.viewTransition = kind;
  const running = document.startViewTransition(async () => {
    await update();
  });
  // A skipped or interrupted transition rejects these; the update still happened.
  running.ready.catch(() => {});
  return running.finished
    .then(
      () => undefined,
      () => undefined,
    )
    .finally(() => {
      if (root.dataset.viewTransition === kind) delete root.dataset.viewTransition;
    });
}

/**
 * Changes what the library shows, such as another person, and lets the cards
 * on screen glide to their new places. The transition waits until the cards in
 * `watched` have changed, or half a second at most.
 */
export function rearrange(update: () => void, watched: Element | undefined): Promise<void> {
  markCardsOnScreen(watched);
  return transition(
    () =>
      new Promise<void>((resolve) => {
        const done = () => {
          observer.disconnect();
          clearTimeout(timer);
          // One task more, so the rest of the same change lands before the picture is taken.
          setTimeout(() => {
            markCardsOnScreen(watched, { keep: true });
            resolve();
          });
        };
        const observer = new MutationObserver(done);
        const timer = setTimeout(done, 500);
        if (watched) observer.observe(watched, { childList: true, subtree: true, characterData: true });
        update();
      }),
  );
}

/**
 * Marks the cards on screen with `data-glides`, which gives them their names
 * for the transition. The browser takes a picture of every named card, even
 * far below the screen, and the page stays frozen while it does: with every
 * card named, a long library froze for a moment at each change. `keep` keeps
 * the cards marked before, so a card leaving the screen glides out of it.
 */
function markCardsOnScreen(watched: Element | undefined, options: { keep?: boolean } = {}): void {
  for (const card of watched?.querySelectorAll<HTMLElement>("[data-card]") ?? []) {
    const { top, bottom } = card.getBoundingClientRect();
    if (bottom > 0 && top < innerHeight) card.dataset.glides = "";
    else if (!options.keep) delete card.dataset.glides;
  }
}

/** Waits until a change the router started has landed on screen, or a few seconds at most. */
function settled(): Promise<void> {
  return new Promise((resolve) => {
    const fallback = setTimeout(resolve, 3000);
    try {
      onSettled(() => {
        clearTimeout(fallback);
        resolve();
      });
    } catch {
      setTimeout(resolve);
    }
  });
}

/** Waits for the first page's picture to be drawable, so the card grows into a picture and not an empty box. */
async function firstPageReady(): Promise<void> {
  const page = document.querySelector<HTMLImageElement>("img[data-first-page]");
  if (!page) return;
  await Promise.race([page.decode().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 600))]);
}

const documentPath = /^\/documents\/([^/]+)$/;

/** The picture of the library card of a document, if it is on the page. */
function cardPicture(id: string): { card: HTMLElement; picture: HTMLElement } | undefined {
  const card = document.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`);
  const picture = card?.querySelector<HTMLElement>("img");
  if (!card || !picture || card.getClientRects().length === 0) return undefined;
  return { card, picture };
}

/**
 * Moves to another path of the app with the right transition: a document
 * grows out of its card and shrinks back into it, any other screen change
 * fades. `plain` fades always, as when the document was just deleted. The
 * library keeps its scroll position under the screens.
 */
export function useGo() {
  const navigate = useNavigate();

  return function go(to: string, options: { plain?: boolean } = {}): Promise<void> {
    const target = new URL(to, location.href);
    const path = `${target.pathname}${target.search}${target.hash}`;
    const from = location.pathname;
    const arrive = async () => {
      navigate(path, { scroll: false });
      await settled();
    };

    if (target.pathname === from) return arrive();
    if (options.plain) return transition(arrive, "page");

    const opening = documentPath.exec(target.pathname);
    if (opening && from === "/") {
      const found = cardPicture(decodeURIComponent(opening[1] ?? ""));
      if (found) {
        found.picture.style.viewTransitionName = "document-page";
        return transition(async () => {
          found.picture.style.viewTransitionName = "";
          await arrive();
          await firstPageReady();
        }, "document");
      }
    }

    const closing = documentPath.exec(from);
    if (closing && target.pathname === "/") {
      const found = cardPicture(decodeURIComponent(closing[1] ?? ""));
      if (found) {
        return transition(async () => {
          await arrive();
          found.picture.style.viewTransitionName = "document-page";
        }, "document").finally(() => {
          found.picture.style.viewTransitionName = "";
          found.card.focus({ preventScroll: true });
        });
      }
    }

    return transition(arrive, "page");
  };
}

/**
 * Sends presses on the app's own links through `go`, ahead of the router, so
 * they move with a transition and keep the library's scroll. Render it once,
 * inside the router.
 */
export function TransitionLinks() {
  const go = useGo();

  onSettled(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target || link.hasAttribute("download") || link.origin !== location.origin) return;
      if (link.pathname.startsWith("/api/")) return;
      event.preventDefault();
      void go(link.href);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  });

  return null;
}
