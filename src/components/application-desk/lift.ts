const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 'smooth', unless the visitor asked for less motion. */
export const scrollBehavior = (): ScrollBehavior => (reducedMotion() ? 'auto' : 'smooth');

/**
 * After a decode the visitor pressed, each requirement travels from its
 * marked sentence in the posting to its row in the list, so they see where
 * the list came from. Transform and opacity only; nothing happens under
 * reduced motion, or in a browser without the Web Animations API.
 */
export function liftIntoList(root: HTMLElement | null): void {
  if (!root || reducedMotion()) return;
  const posting = root.querySelector<HTMLElement>('[data-testid="posting-specimen"]');
  if (!posting) return;
  const page = posting.getBoundingClientRect();
  let order = 0;
  for (const row of root.querySelectorAll<HTMLElement>('[data-lift]')) {
    if (typeof row.animate !== 'function') return;
    const mark = document.getElementById(`mark-${row.dataset.lift}`);
    const from = mark?.getClientRects()[0];
    const to = row.getBoundingClientRect();
    // Only lines the visitor can see leaving the posting and arriving.
    if (!from || from.top > page.bottom || to.top > window.innerHeight) continue;
    row.animate(
      [
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`, opacity: 0 },
        { opacity: 1, offset: 0.4 },
        { transform: 'none', opacity: 1 },
      ],
      {
        duration: 300,
        delay: Math.min(order, 7) * 30,
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
        fill: 'backwards',
      }
    );
    order += 1;
  }
}

/** Scroll one box, never the page, so `target` sits in its middle. */
export function centerWithin(box: HTMLElement, target: Element): void {
  if (box.scrollHeight <= box.clientHeight || typeof box.scrollBy !== 'function') return;
  const outer = box.getBoundingClientRect();
  const inner = target.getBoundingClientRect();
  box.scrollBy({
    top: inner.top - outer.top - (outer.height - inner.height) / 2,
    behavior: scrollBehavior(),
  });
}
