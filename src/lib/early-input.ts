/** What was typed and pressed before a server-drawn tool took over (see EarlyInput.astro). */
interface EarlyInput {
  typed: Map<string, string>;
  pressed: string | null;
}

type Holder = Element & { earlyInput?: EarlyInput };

/**
 * Give the tool what was typed and pressed before it was listening. Call once,
 * from a mount effect. It runs a moment later, after the saved work the same
 * effect read is on screen, so the visitor's input lands on top of it.
 */
export function replayEarlyInput(): () => void {
  const timer = window.setTimeout(() => {
    for (const island of document.querySelectorAll('astro-island')) {
      const root = island.parentElement as Holder | null;
      const early = root?.earlyInput;
      if (!root || !early) continue;
      delete root.earlyInput;
      for (const [selector, value] of early.typed) {
        const field = root.querySelector(selector);
        if (
          !(field instanceof HTMLInputElement) &&
          !(field instanceof HTMLTextAreaElement) &&
          !(field instanceof HTMLSelectElement)
        ) {
          continue;
        }
        // React tells an edit by comparing the field with the last value set
        // on it through the property it watches. Empty it that way, then fill
        // it through the element's own setter, so the event reads as an edit.
        // (A select has no such watch, and must keep its choice.)
        if (!(field instanceof HTMLSelectElement)) field.value = '';
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set?.call(
          field,
          value
        );
        field.dispatchEvent(
          new Event(field instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })
        );
      }
      if (early.pressed) {
        root.querySelector<HTMLElement>(`[data-early="${early.pressed}"]`)?.click();
      }
    }
  }, 0);
  return () => window.clearTimeout(timer);
}
