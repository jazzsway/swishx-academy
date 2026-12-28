/** Brings an element's top back under the sticky header if it has scrolled past it. */
export function revealTop(el: HTMLElement | null, offset = 84) {
  const top = el?.getBoundingClientRect().top;
  if (top !== undefined && top < offset) window.scrollTo({ top: window.scrollY + top - offset, behavior: "smooth" });
}

/** The nearest scroller around `el`; the page's own when nothing closer scrolls. */
export function scrollerOf(el: Element): Element {
  let box = el.parentElement;
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  return !box || box === document.body ? document.documentElement : box;
}

/**
 * Scrolls the nearest scroller around `el` so it sits `gap` px below its top. Unlike scrollIntoView it moves
 * nothing further out, so the desktop phone frame stays put.
 */
export function scrollNear(el: Element | null | undefined, gap: number, behavior: ScrollBehavior = "smooth") {
  if (!el) return;
  const box = scrollerOf(el);
  const page = box === document.documentElement;
  const top = el.getBoundingClientRect().top - (page ? 0 : box.getBoundingClientRect().top) - gap;
  (page ? window : box).scrollBy({ top, behavior });
}
