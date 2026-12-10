/**
 * Whether a resume shows what one requirement asks for, and how strongly.
 *
 * A requirement is read as one of four kinds:
 * - `years`: "2+ years of experience in operations or logistics". Counted
 *   from the date ranges the resume gives, never guessed.
 * - `education`: a degree level and its fields. Only education and
 *   certification lines can show it.
 * - `tool`: names tools ("such as Manhattan, Blue Yonder, or similar").
 *   Only one of the tools, or the category phrase, can show it.
 * - `task`: a duty or skill, cut into the separate things it asks for.
 *
 * Contact lines, headings, and summary or objective sentences are never
 * evidence: they say what the person wants, not what they did.
 */

import { synonymsOf } from './aliases';
import { fieldOf, fieldSignIn } from './field-signs';
import {
  alternativeJoins,
  type EvidenceExcerpt,
  extractTermsWithClauses,
  findTermMatches,
  findVariant,
  groupIntoExcerpts,
  isStopWord,
  type RequirementTerm,
  type TermOptions,
  tokenize,
  tokenRoles,
} from './match';
import {
  type DatedRole,
  type DocumentLineKind,
  datePoints,
  educationInProgress,
  type MonthStamp,
  monthsCovered,
  notDoneSpans,
  readDocument,
  startsWithAction,
} from './resume-lines';
import { findCues } from './sections';
import { normalizePunctuation } from './text';
import type { SourceSpan } from './types';

/** A requirement that names managing or leading, not only a field of work. */
const ASKS_FOR_MANAGING = /\b(?:manag\w*|supervis\w*|leadership|leading)\b/i;
/** A job title that says the holder managed or led. */
const MANAGING_TITLE =
  /\b(?:manager|management|supervisor|lead|leader|director|head|chief|owner|foreman|superintendent|captain|principal|president|coordinator)\b/i;

export type RequirementKind = 'years' | 'education' | 'tool' | 'task';

/**
 * - `evidence`: a distinctive term or phrase appears in a work, project,
 *   skills, or (for education) education line.
 * - `partial`: some of the separate things asked for are shown, not all.
 * - `none`: the requirement names things a resume could show, and none are.
 * - `not-checkable`: nothing a line of text can show ("Must be 18 or older",
 *   "Strong communication skills"), or the dates needed to count years
 *   could not be read.
 */
export type EvidenceState = 'evidence' | 'partial' | 'none' | 'not-checkable';

/**
 * One of the separate things a requirement asks for. Any named term or
 * phrase shows it. When it is only single words ("schedule and confirm
 * volunteers"), two of them must share a line, unless they are listed as
 * alternatives ("inventory or logistics").
 */
export interface RequirementAsk {
  label: string;
  terms: RequirementTerm[];
  alternatives?: boolean;
  /**
   * `degree`: a degree level, shown by a finished degree (or, when the
   * posting asks for study in progress, by one not yet finished).
   * `enrollment`: shown by any education line for study not yet finished.
   */
  role?: 'degree' | 'enrollment';
}

export interface YearsAsk {
  /** The fewest years the posting asks for. */
  min: number;
  /** "2+ years", "1 to 3 years". */
  label: string;
  /** The same, in whole months: 18 for "1.5 years", 3 for "3 months". */
  minMonths: number;
  /** Fields that count, any one of them ("operations", "logistics"). Empty for "2+ years of experience". */
  fields: RequirementTerm[];
  /** True when every field is asked for ("Python and SQL"), not any one of them. */
  allFields?: boolean;
}

export interface RequirementAnalysis {
  kind: RequirementKind;
  /** Terms a resume line can show. */
  terms: RequirementTerm[];
  /** Umbrella words, places, and names: never evidence alone. */
  weakTerms: RequirementTerm[];
  asks: RequirementAsk[];
  years?: YearsAsk;
  /** "or equivalent experience" */
  acceptsEquivalent: boolean;
  /** "Currently enrolled in", "pursuing a degree": study in progress is what is asked for. */
  enrollment?: boolean;
}

export interface RequirementPart {
  label: string;
  shown: boolean;
  terms: RequirementTerm[];
  /** True when any one of `terms` shows it; false when they must share a line. */
  alternatives?: boolean;
  /** The best line that shows it. */
  excerpt?: EvidenceExcerpt;
}

export interface RequirementEvidence {
  terms: RequirementTerm[];
  /** Lines that show the requirement, work lines before skills lists. */
  excerpts: EvidenceExcerpt[];
  /** Terms with at least one match in a line that can show them. */
  foundTerms: RequirementTerm[];
  missingTerms: RequirementTerm[];
  state: EvidenceState;
  kind: RequirementKind;
  /** The separate things asked for and whether each is shown. */
  parts: RequirementPart[];
  weakTerms: RequirementTerm[];
  /** A plain sentence the interface can show: years found, or why a row cannot be checked. */
  note?: string;
}

export interface EvidenceOptions extends TermOptions {
  /** What "present" means in a date range. Defaults to now. */
  today?: Date;
}

const WORK_LINES: ReadonlySet<DocumentLineKind> = new Set([
  'experience',
  'skills',
  'title',
  'certification',
  'other',
]);

const EDUCATION_LINES: ReadonlySet<DocumentLineKind> = new Set(['education', 'certification']);

const DEGREE_KEYS = new Set([
  "bachelor's",
  "master's",
  'high school diploma',
  "associate's degree",
  'phd',
  'mba',
]);

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  eighteen: 18,
};
const NUM =
  '(\\d{1,2}(?:\\.\\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|eighteen)';
// Groups: 1 the least, 2 "+", 3 the most, 4 the unit, 5 the connector.
const YEARS_PATTERN = new RegExp(
  `\\b${NUM}\\s*(\\+|plus|or more)?\\s*(?:(?:-|–|to)\\s*${NUM}\\s*\\+?\\s*)?(?:full[- ]time\\s+)?(years?|months?)['’]?\\s*(?:\\+\\s*)?(of|in|as|with)?\\b\\s*`,
  'i'
);
/** "within 6 months of hire", "over the past 3 years": a deadline or a window, not experience. */
const WINDOW_BEFORE = /\b(?:within|after|first|every|per|each|next|last|past)\s+(?:the\s+)?$/i;
const WINDOW_AFTER =
  /^(?:old|or\s+older|and\s+older|of\s+age|age|hire|hiring|employment|starting|joining|graduation|the\s+start)\b/i;

function toNumber(value: string): number {
  return NUMBER_WORDS[value.toLowerCase()] ?? Number(value);
}

const STRIP_LEADING =
  /^(?:(?:professional|relevant|related|prior|previous|paid|hands-on|direct|progressive|demonstrated)\s+)*(?:work(?:ing)?\s+)?experience\s*(?:(?:working\s+)?(?:in|with|as|at|doing|within)\b)?\s*/i;
const CUT_AT =
  /[.;(]|,\s*(?:including|preferably|ideally|with|plus|especially|such as)\b|\s+(?:including|preferably|ideally|is|are|required|preferred|a plus|desired|in a\b|in an\b|within\b)\b/i;
const TRAILING =
  /\s*,?\s*(?:or|and)\s+(?:a\s+|an\s+|other\s+)?(?:related|similar|equivalent|comparable|relevant)\b.*$|\s+(?:(?:work|professional)\s+)?experience\s*$|\s+(?:field|fields|role|roles|position|positions|setting|environment)\s*$/i;

const FIELD_TAIL = new Set([
  'role',
  'roles',
  'position',
  'positions',
  'field',
  'fields',
  'area',
  'areas',
  'setting',
  'settings',
  'environment',
  'environments',
  'industry',
  'experience',
  'work',
]);

function trimItem(item: string): string {
  const words = item.trim().split(/\s+/).filter(Boolean);
  while (words.length && /^(?:a|an|the|any|related|relevant|similar|other)$/i.test(words[0]))
    words.shift();
  while (words.length && FIELD_TAIL.has(words[words.length - 1].toLowerCase())) words.pop();
  if (words.length === 1 && isStopWord(words[0].toLowerCase())) return '';
  return words.join(' ');
}

/** The field list of a years requirement, with leading and trailing filler removed. */
function fieldText(text: string): string {
  let rest = text;
  for (let i = 0; i < 3; i++)
    rest = rest.replace(STRIP_LEADING, '').replace(/^(?:in|as|with|of)\s+/i, '');
  const cut = rest.search(CUT_AT);
  if (cut >= 0) rest = rest.slice(0, cut);
  for (let i = 0; i < 3; i++) rest = rest.replace(TRAILING, '').trim();
  return rest;
}

/**
 * A generic verb in front of the work it is done to: "coordinating schedules",
 * "managing vendors". The object alone, in any form ("schedules",
 * "scheduling"), is the same work said plainly. Only verbs that say nothing
 * about the work on their own are listed.
 */
const LIGHT_VERB =
  /^(?:coordinating|managing|handling|overseeing|organizing|maintaining|creating|building|preparing|planning|making|running|supporting|tracking)\s+((?:[a-z-]+\s+){0,2}[a-z-]{4,})$/;

/** Splits "operations, logistics, supply chain, or a related field" into its alternatives. */
export function fieldList(text: string, offset: number, source: string): RequirementTerm[] {
  const rest = fieldText(text);
  const terms: RequirementTerm[] = [];
  for (const raw of rest.split(/\s*,\s*(?:(?:and|or)\s+)?|\s+or\s+|\s+and\s+|\s*\/\s*|\s+&\s+/)) {
    const item = trimItem(raw);
    if (!item || item.length < 2) continue;
    const lower = item.toLowerCase();
    if (terms.some((t) => t.key === lower)) continue;
    const at = source.toLowerCase().indexOf(lower, offset);
    const start = at >= 0 ? at : offset;
    // "coordinating schedules": the verb is generic, the schedules are the work.
    // "Created weekly schedules" and "Duties included scheduling" both show it.
    const object = lower.match(LIGHT_VERB)?.[1];
    terms.push({
      key: lower,
      label: item,
      source: 'phrase',
      shape: item.includes(' ') ? 'phrase' : 'word',
      variants: [
        ...new Set([
          lower,
          ...synonymsOf(lower),
          ...(object ? [object, ...synonymsOf(object)] : []),
        ]),
      ],
      span: { start, end: start + item.length },
    });
  }
  return terms;
}

/**
 * "2+ years of experience in operations, logistics, or supply chain" read as
 * a duration and fields. "1.5 years" stays one and a half; "3 months" is a
 * quarter of a year. Fields joined by "and" ("Python and SQL") are each
 * asked for; only "or" offers alternatives.
 */
export function parseYears(requirementText: string): YearsAsk | null {
  const text = normalizePunctuation(requirementText);
  const match = text.match(YEARS_PATTERN);
  if (!match || match.index === undefined) return null;
  const after = text.slice(match.index + match[0].length);
  if (WINDOW_AFTER.test(after) || WINDOW_BEFORE.test(text.slice(0, match.index))) return null;
  const connector = match[5];
  if (!connector && !/\bexperience\b/i.test(after)) return null;
  const inMonths = /^month/i.test(match[4]);
  const least = toNumber(match[1]);
  const most = match[3] ? toNumber(match[3]) : null;
  const unit = (n: number) =>
    inMonths ? (n === 1 ? 'month' : 'months') : n === 1 ? 'year' : 'years';
  const label =
    most !== null
      ? `${least} to ${most} ${unit(most)}`
      : `${least}${match[2] ? '+' : ''} ${unit(least)}`;
  const minMonths = Math.round(inMonths ? least : least * 12);
  const fields = fieldList(after, match.index + match[0].length, text);
  const rest = fieldText(after);
  const allFields = fields.length > 1 && /\band\b/i.test(rest) && !/\bor\b|\//i.test(rest);
  return {
    min: minMonths / 12,
    minMonths,
    label,
    fields,
    ...(allFields ? { allFields: true } : {}),
  };
}

function aboutDuration(months: number): string {
  if (months < 1) return 'less than a month';
  if (months < 12) return `about ${months} ${months === 1 ? 'month' : 'months'}`;
  const years = Math.round(months / 12);
  return `about ${years} ${years === 1 ? 'year' : 'years'}`;
}

function orList(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? '';
  if (labels.length === 2) return `${labels[0]} or ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')}, or ${labels[labels.length - 1]}`;
}

function andList(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? '';
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`;
}

/** "such as Manhattan, Blue Yonder": the names are examples of one thing. */
const EXAMPLES =
  /\b(?:such as|e\.g|for example|like|similar|including|especially|any of|one of|at least one)\b/i;

/**
 * Conditions a resume line cannot show: age, availability, the ability to
 * lift, authorization, enrollment status, an interest. Read as not checkable
 * unless the line also names a tool.
 */
const ELIGIBILITY =
  /^(?:must\s+(?:be\s+)?(?:able\s+to\s+(?:lift|stand|sit|walk|work|travel|commute)|available|willing|eligible|authorized|legally|at\s+least\s+\d|\d+|a\s+current|currently|enrolled|18|16|21)|availab|willing(?:ness)?\s+to|able\s+to\s+(?:lift|stand|work\s+(?:weekends|evenings|nights))|(?:an?\s+)?(?:interest|passion|enthusiasm)\s+(?:in|for)\b|(?:must\s+)?(?:have|possess)\s+reliable\s+transportation)/i;

/**
 * Study in progress: "Currently enrolled in a college program", "Pursuing a
 * bachelor's degree". An education line with an expected date shows it. "A
 * current Bellmont student" is left out: a resume cannot show which school
 * a posting means by a name alone.
 */
const ENROLLMENT =
  /\b(?:currently\s+(?:enrolled|attending|pursuing|studying|working\s+toward)|enrolled\s+(?:in|at)\b|pursuing\s+(?:an?\s+|your\s+)?(?:[\w'.-]+\s+){0,4}?(?:degree|diploma|program|studies|major)|working\s+towards?\s+(?:an?\s+)?(?:[\w'.-]+\s+){0,4}?(?:degree|diploma))\b/i;

/** A line that names a degree of its own. */
const DEGREE_WORDS =
  /\b(?:bachelor|master|associate|doctor|diploma|degree|ph\.?d|ged)\b|\b(?:B\.?\s?[AS]|M\.?\s?[AS]|MBA|AAS|A\.A\.S?)(?![A-Za-z])/i;

/** "associate or bachelor's", "associate degree", "associate's program": the degree, not the job title. */
const ASSOCIATE_LEVEL =
  /\bassociate(?:['’]?s)?(?=\s+(?:degree|program|diploma)\b|\s*(?:,|or|and|\/)\s*(?:an?\s+)?(?:bachelor|master|4-year|four-year)\b)/i;

/** Words that name a kind of school, not a field of study. */
const INSTITUTION_WORDS =
  /^(?:college|university|community|community college|school|high school|program|institution|accredited|undergraduate|graduate)$/i;

function isDuty(text: string): boolean {
  return (
    startsWithAction(text) ||
    /^(?:you(?:'ll|\s+will)|in\s+this\s+role)\b/i.test(text) ||
    /\bresponsible\s+for\b/i.test(text)
  );
}
const CATEGORY_NOUNS = new Set([
  'software',
  'system',
  'systems',
  'tool',
  'tools',
  'platform',
  'platforms',
  'application',
  'applications',
  'apps',
]);

/** "inventory or logistics software" names two kinds of software: "inventory software", "logistics software". */
function categoryTerms(text: string): RequirementTerm[] {
  const tokens = tokenize(text);
  const roles = tokenRoles(text, tokens);
  const terms: RequirementTerm[] = [];
  tokens.forEach((token, k) => {
    if (!CATEGORY_NOUNS.has(token.lower) || k === 0) return;
    const nouns: number[] = [];
    let j = k - 1;
    while (j >= 0 && nouns.length < 2 && (roles[j] === 'content' || roles[j] === 'weak')) {
      if (!/^[\s-]+$/.test(text.slice(tokens[j].end, tokens[j + 1].start))) break;
      nouns.unshift(j);
      j--;
    }
    if (!nouns.some((n) => roles[n] === 'content')) return;
    const heads = [nouns];
    // "inventory or logistics software": the word before "or" shares the noun.
    const joiner = tokens[nouns[0] - 1];
    const other = tokens[nouns[0] - 2];
    if (joiner && other && /^(?:or|and)$/.test(joiner.lower) && roles[nouns[0] - 2] === 'content') {
      heads.push([nouns[0] - 2]);
    }
    for (const head of heads) {
      const words = head.map((n) => tokens[n].lower).join(' ');
      const key = `${words} ${token.lower.replace(/s$/, '')}`;
      if (terms.some((t) => t.key === key)) continue;
      const span = { start: tokens[head[0]].start, end: token.end };
      terms.push({
        key,
        label: head === nouns ? text.slice(span.start, span.end) : `${words} ${token.text}`,
        source: 'phrase',
        shape: 'phrase',
        variants: [key],
        span,
      });
    }
  });
  return terms;
}

function clauseLabel(text: string, span: SourceSpan): string {
  return text
    .slice(span.start, span.end)
    .replace(/^[\s,;]*(?:and|or)?\s*/i, '')
    .replace(/[\s,;.]+$/, '')
    .trim();
}

/** The options around "or", without the preceding duty or trailing purpose. */
function choiceTerms(text: string, span: SourceSpan, terms: RequirementTerm[]): RequirementTerm[] {
  const clause = text.slice(span.start, span.end);
  const joins = [...alternativeJoins(clause)];
  if (joins.length === 0) return [];
  const first = span.start + joins[0].index;
  const last = span.start + joins[joins.length - 1].index;
  let start = span.start;
  let end = span.end;
  for (const cue of clause.matchAll(/\b(?:for|to|using|with|in|on|by|across|within)\b/gi)) {
    const at = span.start + cue.index;
    if (terms.some((t) => t.span.start < at && at < t.span.end)) continue;
    if (at < first) start = at + cue[0].length;
    if (at > last) {
      end = at;
      break;
    }
  }
  // A parenthesis after a complete option describes it ("R (data analysis)").
  const annotation = text.indexOf('(', last);
  if (
    annotation >= 0 &&
    annotation < end &&
    terms.some((t) => t.span.start > last && t.span.end <= annotation)
  ) {
    end = annotation;
  }
  const choices = terms.filter((t) => t.span.start >= start && t.span.end <= end);
  // "Python or R scripting": the shared activity is part of the option it follows.
  return choices.filter(
    (term, index) =>
      term.shape !== 'word' ||
      choices[index - 1]?.shape !== 'named' ||
      !/^[\s-]*$/.test(text.slice(choices[index - 1].span.end, term.span.start))
  );
}

/** Groups named asks joined by "and", keeping each local "or" list together. */
function namedAsks(
  text: string,
  span: SourceSpan,
  terms: RequirementTerm[],
  named: RequirementTerm[]
): RequirementAsk[] {
  const spans: SourceSpan[] = [];
  let start = span.start;
  for (const join of text.slice(span.start, span.end).matchAll(/\band\b(?!\s*\/\s*or\b)/gi)) {
    const at = span.start + join.index;
    if (terms.some((t) => t.span.start < at && at < t.span.end)) continue;
    spans.push({ start, end: at });
    start = at + join[0].length;
  }
  spans.push({ start, end: span.end });
  return spans.flatMap((part) => {
    const options = choiceTerms(text, part, terms);
    if (options.length > 0)
      return [{ label: orList(options.map((t) => t.label)), terms: options, alternatives: true }];
    return named
      .filter((t) => t.span.start >= part.start && t.span.end <= part.end)
      .map((t) => ({ label: t.label, terms: [t], alternatives: true }));
  });
}

/** Reads one requirement: its kind, terms, weak words, and the separate things it asks for. */
export function analyzeRequirement(
  requirementText: string,
  options: TermOptions = {}
): RequirementAnalysis {
  const text = normalizePunctuation(requirementText);
  const { terms, weakTerms, clauses } = extractTermsWithClauses(text, options);
  const acceptsEquivalent = /\bor\s+equivalent\b/i.test(text);
  const named = terms.filter((t) => t.shape === 'named');

  // "No prior experience required", "Must be 18 or older", "Availability to
  // work weekends": nothing a line of a resume can show.
  const cues = findCues(text);
  const negated = Boolean(cues.negated) && !cues.required && !cues.preferred;
  // A capitalized name ("Bellmont") does not make "Must be a current Bellmont student" checkable; a tool would.
  const explicitTools = named.filter(
    (t) => t.source !== 'phrase' || /^[A-Z][A-Z&]{1,5}s?$/.test(t.label)
  );
  const enrollment = ENROLLMENT.test(text);
  const eligibility = !enrollment && ELIGIBILITY.test(text.trim()) && explicitTools.length === 0;
  if (negated || eligibility) {
    return { kind: 'task', terms: [], weakTerms, asks: [], acceptsEquivalent };
  }

  const years = parseYears(text);
  if (years) {
    return {
      kind: 'years',
      terms: years.fields,
      weakTerms,
      asks: [],
      years,
      acceptsEquivalent,
    };
  }

  const levels = terms.filter((t) => DEGREE_KEYS.has(t.key));
  // "an associate or bachelor's program": "associate" names a degree here,
  // though alone it is a job title. Either level is accepted.
  const associate = text.match(ASSOCIATE_LEVEL);
  if (associate?.index !== undefined && !levels.some((t) => t.key === "associate's degree")) {
    const start = associate.index;
    levels.push({
      key: "associate's degree",
      label: 'associate',
      source: 'phrase',
      shape: 'named',
      variants: [
        ...new Set([
          "associate's degree",
          ...synonymsOf("associate's degree"),
          'associate in',
          "associate's in",
          'associates in',
          'associate of',
          'associates of',
          'a.a.s.',
          'a.a.',
          'a.s.',
          'aas',
        ]),
      ],
      span: { start, end: start + associate[0].length },
    });
    levels.sort((a, b) => a.span.start - b.span.start);
  }
  if (enrollment || levels.length > 0 || /\b(?:degree|diploma)\b/i.test(text)) {
    const asks: RequirementAsk[] = [];
    if (levels.length > 0) {
      const levelLabel = orList(
        levels.map((l) => l.label.replace(/\s+(?:degree|diploma)$/i, '')).filter(Boolean)
      );
      const kept = levels.length === 1 ? levels[0].label : levelLabel;
      asks.push({
        label: /degree|diploma/i.test(kept) ? kept : `${kept} degree`,
        terms: levels,
        alternatives: true,
        role: 'degree',
      });
    } else if (enrollment) {
      asks.push({ label: 'Currently enrolled', terms: [], alternatives: true, role: 'enrollment' });
    }
    const fieldStart = text.search(
      /\b(?:degree|diploma|bachelor'?s|master'?s|associate'?s|b\.?[as]\.?|m\.?[as]\.?)(?:\s+program)?\s+(?:in|of)\s+/i
    );
    let fields: RequirementTerm[] = [];
    if (fieldStart >= 0) {
      const lead = text
        .slice(fieldStart)
        .match(/^\S+(?:\s+program)?\s+(?:in|of)\s+/i)?.[0] as string;
      const from = fieldStart + lead.length;
      fields = fieldList(text.slice(from).replace(/,?\s*or\s+equivalent\b.*$/i, ''), from, text);
    }
    // "Currently enrolled in a Computer Science program": the field, without the kind of school.
    if (fieldStart < 0 && enrollment)
      fields = terms.filter((t) => !levels.includes(t) && !INSTITUTION_WORDS.test(t.key));
    if (fields.length > 0)
      asks.push({ label: orList(fields.map((f) => f.label)), terms: fields, alternatives: true });
    return {
      kind: 'education',
      terms: [...levels, ...fields],
      weakTerms,
      asks,
      acceptsEquivalent,
      ...(enrollment ? { enrollment: true } : {}),
    };
  }

  const categories = categoryTerms(text).filter(
    (c) => !named.some((n) => n.span.start < c.span.end && c.span.start < n.span.end)
  );
  if ((named.length > 0 || categories.length > 0) && !isDuty(text)) {
    const example = text.match(EXAMPLES);
    const examples =
      example?.index !== undefined &&
      !/\band\b/i.test(text.slice(0, example.index)) &&
      alternativeJoins(text).next().done;
    // Examples name kinds of one thing, so only the tools and the category
    // count. Peers joined by "or" ("healthcare billing or HIPAA") can both
    // count, within that list.
    const tools = [...named, ...categories].sort((a, b) => a.span.start - b.span.start);
    const candidates = [
      ...terms.filter((t) => !categories.some((c) => overlapsSpan(c.span, t.span))),
      ...categories,
    ].sort((a, b) => a.span.start - b.span.start);
    const span = { start: 0, end: text.length };
    const asks = examples
      ? [{ label: orList(tools.map((t) => t.label)), terms: tools, alternatives: true }]
      : namedAsks(text, span, candidates, tools);
    return {
      kind: 'tool',
      terms: asks.flatMap((ask) => ask.terms),
      weakTerms,
      asks,
      acceptsEquivalent,
    };
  }

  const asks = clauses.flatMap((clause) => {
    const names = clause.terms.filter((t) => t.shape === 'named');
    if (
      names.length > 0 &&
      (clause.alternatives || /\band\b/i.test(text.slice(clause.span.start, clause.span.end)))
    ) {
      return namedAsks(text, clause.span, clause.terms, names);
    }
    return [
      {
        label: clauseLabel(text, clause.span),
        terms: clause.terms,
        alternatives: clause.alternatives,
      },
    ];
  });
  return {
    kind: 'task',
    terms: asks.flatMap((ask) => ask.terms),
    weakTerms,
    asks,
    acceptsEquivalent,
  };
}

function overlapsSpan(a: SourceSpan, b: SourceSpan): boolean {
  return a.start < b.end && b.start < a.end;
}

function byStrength(a: EvidenceExcerpt, b: EvidenceExcerpt): number {
  return Number(a.listedOnly) - Number(b.listedOnly) || a.start - b.start;
}

/**
 * Whether one line shows an ask. A named term or phrase is enough. Single
 * words need company: two different ones in the line, unless the ask lists
 * them as alternatives or has only one. A title line ("Volunteer, Riverside
 * After-School Program") shows a named term or a phrase, never a lone word.
 */
function lineShows(ask: RequirementAsk, excerpt: EvidenceExcerpt): boolean {
  const byKey = new Map(ask.terms.map((t) => [t.key, t]));
  const hits = [...new Set(excerpt.matches.map((m) => m.termKey))]
    .map((key) => byKey.get(key))
    .filter((t): t is RequirementTerm => Boolean(t));
  // Describing the work cannot stand in for a named tool in a duty.
  const namesTool = ask.terms.some((t) => t.shape === 'named');
  if (namesTool && !ask.alternatives && !hits.some((t) => t.shape === 'named')) return false;
  if (hits.some((t) => t.shape !== 'word')) return true;
  if (excerpt.kind === 'title' || hits.length === 0) return false;
  const words = ask.terms.filter((t) => t.shape === 'word').length;
  const needed = ask.alternatives || words <= 1 ? 1 : 2;
  return hits.length >= needed;
}

/** Strongest first: work lines before skills lists, named terms and more of them first. */
function rankFor(terms: RequirementTerm[]) {
  const named = new Set(terms.filter((t) => t.shape === 'named').map((t) => t.key));
  return (a: EvidenceExcerpt, b: EvidenceExcerpt) => {
    const score = (e: EvidenceExcerpt) => {
      const keys = new Set(e.matches.map((m) => m.termKey));
      return [...keys].filter((k) => named.has(k)).length * 10 + keys.size;
    };
    return Number(a.listedOnly) - Number(b.listedOnly) || score(b) - score(a) || a.start - b.start;
  };
}

type Range = { from: MonthStamp; to: MonthStamp };

const monthIndex = (stamp: MonthStamp) => stamp.year * 12 + stamp.month;

/**
 * "Started learning Python in Dec 2024": the tool counts from that date, not
 * from the start of the job. Without a date, nobody can say for how long.
 */
const LEARNING_START =
  /\b(?:(?:start(?:ed|ing)|began|begin(?:ning)?)\s+(?:to\s+)?(?:learn(?:ing)?|use|using|study(?:ing)?|work(?:ing)?\s+with)|(?:currently|now|still)\s+learning|new\s+to|picked\s+up|introduced\s+to)\b/i;

/** The months of `role` a line can vouch for, or null when it names no start date. */
function rangeFromLine(role: DatedRole, line: string): Range | null {
  if (!LEARNING_START.test(line)) return role;
  const start = datePoints(line)[0];
  if (!start) return null;
  const from = monthIndex(start) > monthIndex(role.from) ? start : role.from;
  return monthIndex(from) > monthIndex(role.to)
    ? { from: role.to, to: role.to }
    : { from, to: role.to };
}

const insideAny = (span: SourceSpan, spans: readonly SourceSpan[]) =>
  spans.some((s) => s.start <= span.start && span.end <= s.end);

function yearsEvidence(
  analysis: RequirementAnalysis & { years: YearsAsk },
  documentText: string,
  options: EvidenceOptions
): RequirementEvidence {
  const { years, weakTerms } = analysis;
  const base = {
    terms: years.fields,
    kind: 'years' as const,
    weakTerms,
  };
  const doc = readDocument(documentText, { today: options.today });
  if (doc.roles.length === 0) {
    return {
      ...base,
      excerpts: [],
      foundTerms: [],
      missingTerms: years.fields,
      state: 'not-checkable',
      parts: [],
      note: 'No date ranges next to a job title could be read in your resume, so the years cannot be counted.',
    };
  }
  const normalized = normalizePunctuation(documentText);
  const lower = normalized.toLowerCase();
  const total = monthsCovered(doc.roles);
  const enough = (months: number) => months >= years.minMonths && months > 0;

  if (years.fields.length === 0) {
    const shown = enough(total);
    return {
      ...base,
      excerpts: [],
      foundTerms: [],
      missingTerms: [],
      state: shown ? 'evidence' : 'none',
      parts: [{ label: years.label, shown, terms: [] }],
      note: shown
        ? `Your resume has ${aboutDuration(total)} of dated work.`
        : `Your resume has ${aboutDuration(total)} of dated work; the posting asks for ${years.label}.`,
    };
  }

  const denied = notDoneSpans(documentText);
  // Per field: the months each mention can vouch for, and whether a mention gave no start date.
  const ranges = new Map<RequirementTerm, Range[]>();
  const undated = new Set<RequirementTerm>();
  const matchSpans: { term: RequirementTerm; span: SourceSpan }[] = [];
  for (const role of doc.roles) {
    for (const term of years.fields) {
      for (const variant of term.variants) {
        const spans = findVariant(variant, normalized, lower).filter(
          (s) => s.start >= role.start && s.end <= role.end && !insideAny(s, denied)
        );
        for (const span of spans) {
          matchSpans.push({ term, span });
          const line = doc.lines.find((l) => l.start <= span.start && span.end <= l.end);
          const range = rangeFromLine(role, line?.text ?? '');
          if (range) ranges.set(term, [...(ranges.get(term) ?? []), range]);
          else undated.add(term);
        }
      }
    }
  }
  // "Store Manager, Brightline Home Goods": the title places the role in
  // retail, so the whole role counts toward "retail management".
  const readAs: string[] = [];
  for (const role of doc.roles) {
    const heading = normalized.slice(role.headingSpan.start, role.headingSpan.end);
    for (const term of years.fields) {
      const field = fieldOf(term.key);
      const sign = field ? fieldSignIn(heading, field) : null;
      if (!sign) continue;
      // "Retail management" asks for managing, not for time in a store: a
      // cashier's years count only when the title itself says they led.
      if (ASKS_FOR_MANAGING.test(`${term.key} ${term.label}`) && !MANAGING_TITLE.test(heading)) {
        continue;
      }
      const span = {
        start: role.headingSpan.start + sign.start,
        end: role.headingSpan.start + sign.end,
      };
      if (matchSpans.some((m) => m.term === term && m.span.start === span.start)) continue;
      matchSpans.push({ term, span });
      ranges.set(term, [...(ranges.get(term) ?? []), role]);
      if (!readAs.some((said) => said.startsWith(`Read as ${term.label.toLowerCase()} `)))
        readAs.push(
          `Read as ${term.label.toLowerCase()} from the word "${sign.word}" in "${firstLine(heading)}".`
        );
    }
  }
  const found = years.fields.filter((f) => ranges.has(f) || undated.has(f));
  const missing = years.fields.filter((f) => !found.includes(f));
  const monthsFor = (fields: RequirementTerm[]) =>
    monthsCovered(fields.flatMap((f) => ranges.get(f) ?? []));
  // "Python and SQL": each needs the years. "Python or SQL": any one does.
  const fieldsShown = years.allFields ? missing.length === 0 : found.length > 0;
  const fieldMonths =
    years.allFields && missing.length === 0
      ? Math.min(...years.fields.map((f) => monthsFor([f])))
      : monthsFor(found);
  const matches = matchSpans.map(({ term, span }) => ({
    ...span,
    text: documentText.slice(span.start, span.end),
    termKey: term.key,
    variant: term.key,
  }));
  const excerpts = groupIntoExcerpts(documentText, matches, WORK_LINES).sort(byStrength);
  const foundLabels = andList(found.map((f) => f.label));
  const fieldsLabel = years.allFields
    ? andList(years.fields.map((f) => f.label))
    : orList(years.fields.map((f) => f.label));
  const excerptFor = (fields: RequirementTerm[]) => {
    const keys = new Set(fields.map((f) => f.key));
    return excerpts.find((e) => e.matches.some((m) => keys.has(m.termKey)));
  };
  const fieldParts = (): RequirementPart[] =>
    years.allFields
      ? years.fields.map((f) => ({
          label: `experience in ${f.label}`,
          shown: found.includes(f),
          terms: [f],
          excerpt: found.includes(f) ? excerptFor([f]) : undefined,
        }))
      : [
          {
            label: `experience in ${fieldsLabel}`,
            shown: found.length > 0,
            terms: years.fields,
            excerpt: found.length > 0 ? excerpts[0] : undefined,
          },
        ];
  const common = {
    ...base,
    excerpts: found.length > 0 ? excerpts : [],
    foundTerms: found,
    missingTerms: missing,
  };

  const readNote = readAs.length > 0 ? ` ${readAs.slice(0, 2).join(' ')}` : '';
  if (fieldsShown && enough(fieldMonths)) {
    return {
      ...common,
      state: 'evidence',
      parts: [{ label: years.label, shown: true, terms: [] }, ...fieldParts()],
      note: `${capitalize(aboutDuration(fieldMonths))} in roles mentioning ${foundLabels}.${readNote}`,
    };
  }
  if (found.length > 0) {
    const notes: string[] = [];
    if (fieldMonths === 0 && undated.size > 0) {
      notes.push(
        `Your resume mentions ${foundLabels} without saying since when, so whether it adds up to ${years.label} is for you to judge`
      );
    } else {
      notes.push(
        `${capitalize(aboutDuration(fieldMonths))} in roles mentioning ${foundLabels}; the posting asks for ${years.label}`
      );
    }
    if (years.allFields && missing.length > 0)
      notes.push(`no role names ${andList(missing.map((f) => f.label))}`);
    return {
      ...common,
      state: 'partial',
      parts: [{ label: years.label, shown: false, terms: [] }, ...fieldParts()],
      note: `${notes.join('; ')}.${readNote}`,
    };
  }
  if (enough(total)) {
    return {
      ...common,
      state: 'partial',
      parts: [{ label: years.label, shown: true, terms: [] }, ...fieldParts()],
      note: `Your resume has ${aboutDuration(total)} of dated work, but no role names ${fieldsLabel}.`,
    };
  }
  return {
    ...common,
    state: 'none',
    parts: [{ label: years.label, shown: false, terms: [] }, ...fieldParts()],
    note: `Your resume has ${aboutDuration(total)} of dated work, and no role names ${fieldsLabel}.`,
  };
}

/** The first line of a role heading, which is its title. */
function firstLine(heading: string): string {
  return (heading.split('\n')[0] ?? heading).replace(/^[\s•\-*]+/, '').trim();
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Looks for a requirement in a resume or letter. Each separate thing it
 * asks for is shown only by a distinctive term or phrase in a line that can
 * show it; umbrella words, places, and names never count on their own.
 * Offsets in the result point into `documentText`.
 */
export function findRequirementEvidence(
  requirementText: string,
  documentText: string,
  options: EvidenceOptions = {}
): RequirementEvidence {
  return matchRequirementEvidence(
    analyzeRequirement(requirementText, options),
    documentText,
    options
  );
}

/** Checks already parsed asks, for callers comparing the same requirement with several lines. */
export function matchRequirementEvidence(
  analysis: RequirementAnalysis,
  documentText: string,
  options: EvidenceOptions = {}
): RequirementEvidence {
  if (analysis.years) {
    return yearsEvidence(
      analysis as RequirementAnalysis & { years: YearsAsk },
      documentText,
      options
    );
  }
  const { kind, terms, weakTerms, asks } = analysis;
  if (asks.length === 0) {
    return {
      terms,
      excerpts: [],
      foundTerms: [],
      missingTerms: terms,
      state: 'not-checkable',
      kind,
      parts: [],
      weakTerms,
    };
  }
  const kinds = kind === 'education' ? EDUCATION_LINES : WORK_LINES;
  // "Never used Python", "Planning to learn SQL": a denial or a plan is not evidence.
  const denied = notDoneSpans(documentText);
  const allMatches = findTermMatches(terms, documentText).filter((m) => !insideAny(m, denied));
  const candidates = groupIntoExcerpts(documentText, allMatches, kinds).sort(rankFor(terms));
  const today = options.today ?? new Date();
  const docLines = kind === 'education' ? readDocument(documentText, { today }).lines : [];
  // "Associate in Business" over "Lakeshore Community College, expected 2027": the date may sit on the next line.
  const inProgress = (e: { start: number; end: number; text: string }) => {
    if (educationInProgress(e.text, today)) return true;
    const at = docLines.findIndex((l) => l.start <= e.start && e.end <= l.end);
    const next = at >= 0 ? docLines[at + 1] : undefined;
    return (
      next !== undefined &&
      next.kind === 'education' &&
      !DEGREE_WORDS.test(next.text) &&
      educationInProgress(next.text, today)
    );
  };
  // Job titles, for asks that name a field ("experience in retail").
  const titleLines =
    kind === 'education'
      ? []
      : readDocument(documentText, { today }).lines.filter((l) => l.kind === 'title');
  const readAs: string[] = [];
  /** A title line that places a job in a field the ask names: "Cashier, Valley Fresh Market" for retail. */
  const titleShows = (ask: RequirementAsk): EvidenceExcerpt | undefined => {
    if (ask.role || !(ask.alternatives || ask.terms.length === 1)) return undefined;
    for (const term of ask.terms) {
      const field = fieldOf(term.key);
      if (!field) continue;
      for (const line of titleLines) {
        const sign = fieldSignIn(line.text, field);
        if (!sign) continue;
        // The same guard the years check uses: "retail management" is shown
        // by a title that says they managed, not by any job in a store.
        if (
          ASKS_FOR_MANAGING.test(`${term.key} ${term.label}`) &&
          !MANAGING_TITLE.test(line.text)
        ) {
          continue;
        }
        readAs.push(
          `Read as ${term.label.toLowerCase()} from the word "${sign.word}" in "${line.text.replace(/^[\s•\-*]+/, '').trim()}".`
        );
        return {
          start: line.start,
          end: line.end,
          text: line.text,
          matches: [
            {
              start: line.start + sign.start,
              end: line.start + sign.end,
              text: sign.word,
              termKey: term.key,
              variant: sign.word,
            },
          ],
          listedOnly: false,
          kind: line.kind,
        };
      }
    }
    return undefined;
  };
  let unfinished: EvidenceExcerpt | undefined;
  const used = new Set<EvidenceExcerpt>();
  const shownKeys = new Set<string>();
  const parts: RequirementPart[] = asks.map((ask) => {
    if (ask.role === 'enrollment') {
      const line = docLines.find((l) => l.kind === 'education' && inProgress(l));
      const excerpt: EvidenceExcerpt | undefined = line && {
        start: line.start,
        end: line.end,
        text: line.text,
        matches: [],
        listedOnly: false,
        kind: line.kind,
      };
      if (excerpt) {
        candidates.unshift(excerpt);
        used.add(excerpt);
      }
      return { label: ask.label, shown: Boolean(excerpt), terms: [], excerpt };
    }
    const keys = new Set(ask.terms.map((t) => t.key));
    let showing = candidates.filter((e) => lineShows(ask, e));
    if (ask.role === 'degree') {
      // A degree asked for is a finished one, unless the posting asks for study in progress.
      const wanted = showing.filter((e) => inProgress(e) === Boolean(analysis.enrollment));
      if (!analysis.enrollment && wanted.length === 0) unfinished = showing.find(inProgress);
      showing = wanted;
    }
    if (showing.length === 0) {
      const title = titleShows(ask);
      if (title) {
        candidates.push(title);
        showing = [title];
      }
    }
    for (const e of showing) {
      used.add(e);
      for (const m of e.matches) if (keys.has(m.termKey)) shownKeys.add(m.termKey);
    }
    const excerpt = showing[0];
    return {
      label: ask.label,
      shown: Boolean(excerpt),
      terms: ask.terms,
      excerpt,
      alternatives: Boolean(ask.alternatives),
    };
  });
  const excerpts = candidates.filter((e) => used.has(e));
  if (unfinished) used.add(unfinished);
  const shownCount = parts.filter((p) => p.shown).length;
  const state: EvidenceState =
    shownCount === parts.length ? 'evidence' : shownCount > 0 || unfinished ? 'partial' : 'none';
  const notes = [
    unfinished
      ? `Your degree is in progress ("${unfinished.text.trim()}"); the posting asks for a finished one.`
      : '',
    kind === 'education' && state !== 'evidence' && analysis.acceptsEquivalent
      ? 'The posting also accepts equivalent experience.'
      : '',
    ...readAs,
  ].filter(Boolean);
  return {
    terms,
    excerpts,
    foundTerms: terms.filter((t) => shownKeys.has(t.key)),
    missingTerms: terms.filter((t) => !shownKeys.has(t.key)),
    state,
    kind,
    parts,
    weakTerms,
    note: notes.length > 0 ? notes.join(' ') : undefined,
  };
}
