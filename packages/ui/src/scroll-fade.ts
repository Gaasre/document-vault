/**
 * Lists that scroll show no scrollbar; their edges fade where more content
 * waits. This directive keeps `data-more-before` and `data-more-after` on the
 * element current, and the element's stylesheet fades those edges with a mask.
 *
 *   <div ref={scrollFade("y")} class={styles.list}>…</div>
 */
export function scrollFade(axis: "x" | "y") {
  return (element: HTMLElement) => {
    const update = () => {
      const start = axis === "y" ? element.scrollTop : Math.abs(element.scrollLeft);
      const size = axis === "y" ? element.clientHeight : element.clientWidth;
      const total = axis === "y" ? element.scrollHeight : element.scrollWidth;
      element.toggleAttribute("data-more-before", start > 2);
      element.toggleAttribute("data-more-after", start + size < total - 2);
    };
    element.addEventListener("scroll", update, { passive: true });
    // Content and size change after the first render: check again whenever either does.
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(update).observe(element);
    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(update).observe(element, { childList: true, subtree: true });
    }
    queueMicrotask(update);
  };
}
