/**
 * A delete that stays quiet until it is armed. Every override is scoped to the
 * resting state, so the second press still shows in the destructive color that
 * `shared/ConfirmButton` gives it.
 */
export const QUIET_DELETE =
  'not-data-armed:border-border not-data-armed:bg-transparent not-data-armed:text-muted-foreground not-data-armed:hover:bg-destructive/10 not-data-armed:hover:text-destructive';
