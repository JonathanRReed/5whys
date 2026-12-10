import type { PostingRequirement, PostingSection } from '../../lib/posting';

export const SECTION_LABEL: Record<PostingSection, string> = {
  required: 'Required',
  preferred: 'Preferred',
  responsibility: 'What you would do',
  unclassified: 'Not sorted yet',
};

/**
 * One mark color per section, so the specimen and the list read as one key.
 * Each section also has its own underline style, so the key does not depend
 * on telling the colors apart.
 */
export const SECTION_MARK: Record<PostingSection, string> = {
  required: 'bg-foam/22',
  preferred: 'bg-gold/22',
  responsibility: 'bg-iris/22',
  unclassified: 'bg-foreground/10',
};

export const SECTION_LINE: Record<PostingSection, string> = {
  required: 'decoration-foam decoration-solid',
  preferred: 'decoration-gold decoration-dashed',
  responsibility: 'decoration-iris decoration-dotted',
  unclassified: 'decoration-muted-foreground decoration-double',
};

export const SECTION_DOT: Record<PostingSection, string> = {
  required: 'bg-foam',
  preferred: 'bg-gold',
  responsibility: 'bg-iris',
  unclassified: 'bg-muted-foreground',
};

export const SECTION_ORDER: PostingSection[] = [
  'required',
  'preferred',
  'responsibility',
  'unclassified',
];

/** The order the list shows them in: by section, then as the posting has them. */
export const inSectionOrder = (requirements: readonly PostingRequirement[]) =>
  SECTION_ORDER.flatMap((section) => requirements.filter((r) => r.section === section));
