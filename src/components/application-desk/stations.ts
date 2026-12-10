import type { DeskStation } from '../../lib/application-desk';

/** The desk's stations, in the order the strip shows them. */
export const STATIONS: { id: DeskStation; label: string }[] = [
  { id: 'posting', label: 'Posting' },
  { id: 'qualifications', label: 'Qualifications' },
  { id: 'bullets', label: 'Bullets' },
  { id: 'resume', label: 'Resume' },
  { id: 'letter', label: 'Letter' },
  { id: 'send', label: 'Before you send' },
];

/**
 * The strip wraps instead of scrolling, so every station stays in view. The
 * "started" dot sits in a tab's corner, so a tab keeps its width and the
 * strip never reflows as work is saved.
 */
export const STATION_STRIP = 'flex w-full flex-wrap justify-start gap-1';

export const STATION_TAB =
  'relative inline-flex h-auto min-h-10 max-w-full flex-none items-center rounded-lg border border-transparent px-3 py-1.5 text-left text-sm font-medium text-muted-foreground max-sm:min-h-11';
