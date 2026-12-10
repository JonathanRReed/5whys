/** One look for the same control on every tab of the workspace. */

/** A box the visitor writes in. Their words are set in the serif, our hints are not. */
export const FIELD =
  'w-full rounded-lg border border-border bg-overlay/30 px-3 py-2 font-display text-base text-foreground placeholder:font-sans placeholder:text-sm placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

/** A text-sized action beside the thing it acts on. */
export const SMALL_ACTION =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:bg-overlay/40 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8';

/** The one filled button, drawn as an outline until there is something for it to do. */
export const PRIMARY_WHEN_READY =
  'min-h-11 border border-transparent disabled:border-border disabled:bg-transparent disabled:text-muted-foreground disabled:opacity-100 sm:min-h-9';

/** An action on a story card, the same on Build stories and in the Library. */
export const CARD_BUTTON =
  'min-h-11 rounded-lg border border-border px-3 py-1 text-sm text-foreground transition-colors hover:bg-overlay/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8';
