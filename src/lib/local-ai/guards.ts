/**
 * Guards that every tier's output passes through. Pure functions.
 *
 * The rule: generated text may reword what the student wrote, but it may not
 * add a fact. A number, percentage, amount of money, date, name, tool, or
 * verb of ownership that is not in the inputs is reported as an invented
 * claim so the interface can strike it.
 */
import { HARD_SKILLS, matchesTerm } from '../resume-game/constants';
import { extractSkills } from '../resume-game/skills';
import { asciiDigits } from '../resume-game/text';
import { isVerbWord } from '../resume-game/verbs';
import type { ClaimKind, InventedClaim } from './types';

export type ClaimCheckOptions = {
  /**
   * Kinds to report. Defaults to every kind. Questions put to the student
   * skip `ownership`: asking "when did you lead a team" claims nothing.
   */
  kinds?: readonly ClaimKind[];
};

const ALL_KINDS: readonly ClaimKind[] = [
  'number',
  'percentage',
  'currency',
  'date',
  'proper-noun',
  'tool',
  'ownership',
];

/** Question tasks: everything except ownership. */
export const QUESTION_CLAIM_KINDS: readonly ClaimKind[] = ALL_KINDS.filter(
  (kind) => kind !== 'ownership'
);

// ============================================================================
// Numbers
// ============================================================================

const UNIT_WORDS: Record<string, number> = {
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
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  dozen: 12,
};
const TENS_WORDS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
const SCALE_WORDS: Record<string, number> = {
  hundred: 100,
  thousand: 1_000,
  million: 1_000_000,
  billion: 1_000_000_000,
};
const NUMBER_WORD_ALTERNATION = [
  ...Object.keys(UNIT_WORDS),
  ...Object.keys(TENS_WORDS),
  ...Object.keys(SCALE_WORDS),
].join('|');
/** A run of number words: "twenty-five", "three hundred", "a dozen" is just "dozen". */
const NUMBER_WORDS_PATTERN = new RegExp(
  `\\b(?:${NUMBER_WORD_ALTERNATION})(?:[\\s-]+(?:and[\\s-]+)?(?:${NUMBER_WORD_ALTERNATION}))*\\b`,
  'gi'
);

function parseNumberWords(phrase: string): number | null {
  const words = phrase
    .toLowerCase()
    .split(/[\s-]+/)
    .filter((word) => word && word !== 'and');
  let total = 0;
  let current = 0;
  for (const word of words) {
    if (word in UNIT_WORDS) current += UNIT_WORDS[word];
    else if (word in TENS_WORDS) current += TENS_WORDS[word];
    else if (word === 'hundred') current = (current || 1) * 100;
    else if (word in SCALE_WORDS) {
      total += (current || 1) * SCALE_WORDS[word];
      current = 0;
    } else return null;
  }
  return total + current;
}

const MULTIPLIERS: Record<string, number> = {
  k: 1_000,
  thousand: 1_000,
  m: 1_000_000,
  million: 1_000_000,
  b: 1_000_000_000,
  bn: 1_000_000_000,
  billion: 1_000_000_000,
};

function parseDigits(raw: string): number {
  return Number.parseFloat(raw.replace(/,/g, ''));
}

const CURRENCY_PATTERN =
  /[$€£¥]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|bn|b|thousand|million|billion)\b)?|\b\d[\d,]*(?:\.\d+)?\s?(?:k|m|thousand|million|billion)?\s?(?:dollars|usd|euros|eur|pounds|gbp)\b/gi;
const PERCENT_PATTERN = /\d[\d,]*(?:\.\d+)?\s?(?:%|percent\b|per cent\b)/gi;
const DIGITS_PATTERN = /\d[\d,]*(?:\.\d+)?/g;
/** "ten percent", "twenty-five per cent". */
const WORD_PERCENT_PATTERN = new RegExp(
  `(${NUMBER_WORDS_PATTERN.source})\\s?(?:percent|per cent)\\b`,
  'gi'
);
/** "ten dollars", "five hundred euros". */
const WORD_CURRENCY_PATTERN = new RegExp(
  `(${NUMBER_WORDS_PATTERN.source})\\s+(dollars|euros|pounds)\\b`,
  'gi'
);

function currencyValue(match: string): number | null {
  const digits = match.match(/\d[\d,]*(?:\.\d+)?/);
  if (!digits) return null;
  const base = parseDigits(digits[0]);
  const suffix = match
    .slice((digits.index ?? 0) + digits[0].length)
    .trim()
    .toLowerCase()
    .split(/\s+/)[0];
  return suffix && suffix in MULTIPLIERS ? base * MULTIPLIERS[suffix] : base;
}

const CURRENCY_UNITS: Record<string, string> = {
  $: 'usd',
  dollars: 'usd',
  usd: 'usd',
  '€': 'eur',
  euros: 'eur',
  eur: 'eur',
  '£': 'gbp',
  pounds: 'gbp',
  gbp: 'gbp',
  '¥': 'jpy',
};

/** Which money a match is in: "$400" and "400 dollars" are the same, "€400" is not. */
function currencyUnit(match: string): string | null {
  const sign = match.match(/[$€£¥]/)?.[0];
  if (sign) return CURRENCY_UNITS[sign];
  const word = match.toLowerCase().match(/dollars|usd|euros|eur|pounds|gbp/)?.[0];
  return word ? CURRENCY_UNITS[word] : null;
}

/** For each amount the source gives with a currency, the currencies it is given in. */
function collectCurrencies(text: string): Map<number, Set<string>> {
  const found = new Map<number, Set<string>>();
  for (const match of text.matchAll(CURRENCY_PATTERN)) {
    const value = currencyValue(match[0]);
    const unit = currencyUnit(match[0]);
    if (value === null || !unit) continue;
    found.set(value, (found.get(value) ?? new Set()).add(unit));
  }
  for (const match of text.matchAll(WORD_CURRENCY_PATTERN)) {
    const value = parseNumberWords(match[1]);
    const unit = currencyUnit(match[2]);
    if (value === null || !unit) continue;
    found.set(value, (found.get(value) ?? new Set()).add(unit));
  }
  return found;
}

// Words that make a bare number read as money: "raised 1,400 at the bake sale".
const MONEY_CONTEXT_BEFORE =
  /\b(?:raised|raising|earned|earning|collected|collecting|saved|saving|spent|spending|donated|donating|budget(?:ed)?|revenue|sales|tips|funds|fundraising|paid|cost|worth|profit|grossed|netted|invoiced|billed)\b(?:\s+[\w'-]+){0,2}\s+$/i;
// A number followed by a counted thing ("10 reports") is a count, not money.
const MONEY_CONTEXT_AFTER =
  /^\s*(?:$|[.,;:)]|(?:at|for|in|from|during|to|and|by|over|through|on|with)\b)/i;

/**
 * Amounts the source gives as money without a currency: a number after a
 * money word with nothing after it that it counts. "Prepared 10 reports"
 * gives a count, which a rewrite may not turn into ten dollars.
 */
function collectMoneyContext(text: string): Set<number> {
  const found = new Set<number>();
  for (const match of text.matchAll(DIGITS_PATTERN)) {
    const index = match.index ?? 0;
    const before = text.slice(Math.max(0, index - 60), index);
    const rest = text.slice(index + match[0].length);
    const scale = rest.match(/^\s?(k|m|thousand|million|billion)\b/i);
    const after = scale ? rest.slice(scale[0].length) : rest;
    if (!MONEY_CONTEXT_BEFORE.test(before) || !MONEY_CONTEXT_AFTER.test(after)) continue;
    let value = parseDigits(match[0]);
    if (scale) value *= MULTIPLIERS[scale[1].toLowerCase()];
    if (!Number.isNaN(value)) found.add(value);
  }
  return found;
}

/** Every number value the inputs mention, as digits or as words, scaled and raw. */
function collectValues(text: string): { values: Set<number>; percents: Set<number> } {
  const values = new Set<number>();
  const percents = new Set<number>();
  for (const match of text.matchAll(DIGITS_PATTERN)) {
    const value = parseDigits(match[0]);
    if (!Number.isNaN(value)) values.add(value);
  }
  for (const match of text.matchAll(CURRENCY_PATTERN)) {
    const value = currencyValue(match[0]);
    if (value !== null) values.add(value);
  }
  // "2k" without a currency sign still means two thousand.
  for (const match of text.matchAll(
    /\b(\d[\d,]*(?:\.\d+)?)\s?(k|m|thousand|million|billion)\b/gi
  )) {
    values.add(parseDigits(match[1]) * MULTIPLIERS[match[2].toLowerCase()]);
  }
  for (const match of text.matchAll(NUMBER_WORDS_PATTERN)) {
    const value = parseNumberWords(match[0]);
    if (value !== null) values.add(value);
  }
  for (const match of text.matchAll(PERCENT_PATTERN)) {
    const digits = match[0].match(/\d[\d,]*(?:\.\d+)?/);
    if (digits) percents.add(parseDigits(digits[0]));
  }
  for (const match of text.matchAll(WORD_PERCENT_PATTERN)) {
    const value = parseNumberWords(match[1]);
    if (value !== null) percents.add(value);
  }
  return { values, percents };
}

// ============================================================================
// Dates
// ============================================================================

const MONTHS = [
  ['january', 'jan'],
  ['february', 'feb'],
  ['march', 'mar'],
  ['april', 'apr'],
  ['may'],
  ['june', 'jun'],
  ['july', 'jul'],
  ['august', 'aug'],
  ['september', 'sept', 'sep'],
  ['october', 'oct'],
  ['november', 'nov'],
  ['december', 'dec'],
] as const;
const MONTH_INDEX = new Map<string, number>(
  MONTHS.flatMap((names, index) => names.map((name) => [name, index] as const))
);
// Case-sensitive: "may" and "march" are also verbs.
const MONTH_PATTERN = new RegExp(
  `\\b(?:${MONTHS.flat()
    .map((name) => name[0].toUpperCase() + name.slice(1))
    .join('|')})\\b\\.?`,
  'g'
);
const YEAR_SOURCE = '((?:19|20)\\d{2})';
/** "May 2024", "Sept. 2023", "May 1, 2024". Months are capitalized here, as in MONTH_PATTERN. */
const MONTH_YEAR_PATTERN = new RegExp(
  `${MONTH_PATTERN.source}\\s*,?\\s+(?:\\d{1,2}(?:st|nd|rd|th)?,?\\s+)?${YEAR_SOURCE}\\b`,
  'g'
);
const SOURCE_MONTH_YEAR_PATTERN = new RegExp(
  `\\b(${MONTHS.flat().join('|')})\\b\\.?\\s*,?\\s+(?:\\d{1,2}(?:st|nd|rd|th)?,?\\s+)?${YEAR_SOURCE}\\b`,
  'gi'
);
// "05/2024", "5/1/2024", "2024-05".
const NUMERIC_MONTH_YEAR_PATTERN = /\b(0?[1-9]|1[0-2])[/.-](?:\d{1,2}[/.-])?((?:19|20)\d{2})\b/g;
const ISO_MONTH_YEAR_PATTERN = /\b((?:19|20)\d{2})-(0[1-9]|1[0-2])\b/g;

function monthOf(name: string): number | undefined {
  return MONTH_INDEX.get(name.replace(/\.$/, '').toLowerCase());
}

/**
 * Every month and year the source gives together, as "month-year" keys.
 * A date is checked as a unit, so May 2024 and June 2025 do not support
 * May 2025.
 */
function collectMonthYears(text: string): Set<string> {
  const found = new Set<string>();
  for (const match of text.matchAll(SOURCE_MONTH_YEAR_PATTERN)) {
    found.add(`${monthOf(match[1])}-${match[2]}`);
  }
  for (const match of text.matchAll(NUMERIC_MONTH_YEAR_PATTERN)) {
    found.add(`${Number(match[1]) - 1}-${match[2]}`);
  }
  for (const match of text.matchAll(ISO_MONTH_YEAR_PATTERN)) {
    found.add(`${Number(match[2]) - 1}-${match[1]}`);
  }
  return found;
}

const WEEKDAY_PATTERN = /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)s?\b/g;
const NUMERIC_DATE_PATTERN = /\b\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b/g;
const RELATIVE_DATE_PATTERN =
  /\b(?:tomorrow|yesterday|tonight|(?:next|last|this coming) (?:week|month|year|semester|quarter|summer|fall|spring|winter))\b/gi;

// ============================================================================
// Ownership
// ============================================================================

/**
 * Verbs that claim ownership. A group counts as supported if the inputs use
 * any form of it, or a role that carries it ("president" supports "led").
 */
const OWNERSHIP_GROUPS: readonly { claim: RegExp; support?: RegExp }[] = [
  {
    claim: /\b(?:lead|leads|leading|led|leadership)\b/i,
    support: /\b(?:president|vice president|captain|chair(?:person)?|head of|founder|officer)\b/i,
  },
  { claim: /\b(?:manage|manages|managed|managing)\b/i, support: /\bmanager\b/i },
  { claim: /\bspearhead(?:s|ed|ing)?\b/i },
  { claim: /\b(?:directed|directing)\b/i, support: /\bdirector\b/i },
  { claim: /\b(?:headed|heading up)\b/i, support: /\bhead of\b/i },
  { claim: /\b(?:owned|owning|owns|took ownership)\b/i },
  { claim: /\b(?:oversee|oversees|oversaw|overseeing|overseen)\b/i },
  { claim: /\bsupervis(?:e|es|ed|ing)\b/i, support: /\bsupervisor\b/i },
  { claim: /\b(?:co-?)?found(?:ed|ing)\b/i, support: /\b(?:co-?)?founder\b/i },
  { claim: /\blaunch(?:es|ed|ing)?\b/i },
  { claim: /\bchair(?:ed|ing)\b/i, support: /\bchair(?:person)?\b/i },
  { claim: /\bcaptain(?:ed|ing)\b/i, support: /\bcaptain\b/i },
  { claim: /\bchampion(?:ed|ing)\b/i },
  { claim: /\borchestrat(?:e|es|ed|ing)\b/i },
  { claim: /\barchitected\b/i },
  { claim: /\bpioneer(?:ed|ing)\b/i },
  // A bare "run" is too often passive ("run by") to count as a claim.
  { claim: /\b(?:ran|running)\b/i, support: /\bruns?\b/i },
];

/**
 * A verb of ownership right after one of these says the visitor assisted:
 * "helped manage", "assisted in leading". That is not ownership, in the
 * input or in the output.
 */
const ASSISTED_BEFORE =
  /\b(?:help|helps|helped|helping|assist|assists|assisted|assisting|support|supports|supported|supporting|aided|aiding|learn|learned|learning|shadowed|shadowing|observed|watched)(?:\s+(?:to|in|with|out|the|a|an|my|our|their|his|her))*\s+$/i;
/** A role word after one of these belongs to someone else: "helped the manager". */
const ANOTHER_PERSON_BEFORE =
  /\b(?:the|a|an|my|our|his|her|their|your|its|to|for|with|under|by|helped|assisted|supported)(?:\s+[\w-]+)?\s+$/i;
/** ...unless the visitor is saying it is their own role: "worked as a shift manager". */
const OWN_ROLE_BEFORE =
  /\b(?:as|was|am|became|named|elected|promoted to)\s+(?:(?:an?|the)\s+)?(?:[\w-]+\s+)?$/i;

function textBefore(text: string, index: number): string {
  const lineStart = Math.max(text.lastIndexOf('\n', index - 1) + 1, index - 80);
  return text.slice(lineStart, index);
}

/** The visitor states this ownership as their own act or their own role. */
function ownsInSource(group: (typeof OWNERSHIP_GROUPS)[number], source: string): boolean {
  for (const match of source.matchAll(new RegExp(group.claim.source, 'gi'))) {
    const index = match.index ?? 0;
    if (ASSISTED_BEFORE.test(textBefore(source, index))) continue;
    // "was managed by the owner" is someone else's act.
    if (/^\s+by\b/i.test(source.slice(index + match[0].length))) continue;
    return true;
  }
  if (!group.support) return false;
  for (const match of source.matchAll(new RegExp(group.support.source, 'gi'))) {
    const before = textBefore(source, match.index ?? 0);
    if (OWN_ROLE_BEFORE.test(before) || !ANOTHER_PERSON_BEFORE.test(before)) return true;
  }
  return false;
}

// ============================================================================
// Proper nouns
// ============================================================================

const ALWAYS_CAPITALIZED = new Set(['i', "i'm", 'i’m', "i've", "i'd", "i'll", 'ok']);
// Unicode letters, so "Zoë" is one word and not "Zo".
const PROPER_NOUN_PATTERN =
  /(?<![\p{L}\p{N}])(?:\p{Lu}[\p{L}\p{N}'’&+#]*(?:[.-][\p{L}\p{N}]+)*|\p{Ll}+\p{Lu}[\p{L}\p{N}]*)/gu;

/**
 * Words that open a sentence without naming anyone. A capitalized first word
 * outside this list and the verb list may still be ordinary, so it is only
 * reported when what follows makes it read as a name (see namedAtStart).
 */
const ORDINARY_OPENERS = new Set(
  (
    'the a an this that these those it its we you they he she our my your their his her ' +
    'each every all some most many any both either neither what when where why how who whom ' +
    'whose which if after before while during in on at for with as since once then also and ' +
    'but or so yet because although though there here today tomorrow yesterday everyone ' +
    'everybody someone somebody nobody no not by from to of over under through about across ' +
    'between within without until again still just only even more less other another such ' +
    'same together people team management staff'
  ).split(' ')
);
/** Verbs that make the word before them read as an employer or a person acting on the visitor. */
const AGENT_VERBS =
  /^(?:hired|hires|employed|employs|paid|pays|promoted|named|asked|invited|chose|selected|recruited|thanked|offered|awarded|praised|recognized|appointed|contracted|interviewed|sponsored|funded|commissioned|taught|mentored|trained|engaged|retained|brought|gave|sent|let|chose)$/i;
const OBJECT_PRONOUN = /^(?:me|us|my|our)$/i;
/** Common-noun endings: "Attendance grew" names nothing. */
const COMMON_NOUN_ENDING = /(?:s|tion|sion|ment|ance|ence|ity|ness|ing|ship|ure|ism|ery)$/i;

/**
 * A capitalized first word reads as a name when it is not an ordinary
 * opener or a verb and what follows makes it the one acting or owning:
 * "Acme hired me", "Zoë's team", "Acme asked me".
 */
function namedAtStart(word: string, after: string): boolean {
  const key = wordKey(word);
  if (ORDINARY_OPENERS.has(key) || isVerbWord(key)) return false;
  if (/^[’']s\b/.test(word.slice(key.length))) return !COMMON_NOUN_ENDING.test(key);
  if (COMMON_NOUN_ENDING.test(key)) return false;
  const [next, following] = after.trim().split(/\s+/);
  if (!next || !/^\p{Ll}/u.test(next)) return false;
  const nextWord = next.replace(/[^\p{L}'’-]/gu, '');
  if (AGENT_VERBS.test(nextWord)) return true;
  return isVerbWord(nextWord) && OBJECT_PRONOUN.test((following ?? '').replace(/[^\p{L}]/gu, ''));
}
const OPENERS = new Set(['"', "'", '“', '‘', '(', '[', '*', '_', ' ', '\t']);

function isSentenceStart(text: string, index: number): boolean {
  let j = index - 1;
  while (j >= 0 && OPENERS.has(text[j])) j -= 1;
  if (j < 0) return true;
  const ch = text[j];
  if ('.!?:;\n\r•'.includes(ch)) return true;
  const lineStart = text.lastIndexOf('\n', j) + 1;
  return /^\s*(?:[-*•]|\d+[.)])$/.test(text.slice(lineStart, j + 1));
}

function wordKey(word: string): string {
  return word
    .toLowerCase()
    .replace(/[’']s$/, '')
    .replace(/[.]+$/, '');
}

function wordSet(text: string): Set<string> {
  const set = new Set<string>();
  for (const match of text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’&+#.-]*/gu)) {
    const key = wordKey(match[0]);
    set.add(key);
    // "next.js" should also count "next"; "co-op" also "co" and "op".
    for (const part of key.split(/[.-]/)) if (part) set.add(part);
  }
  return set;
}

// ============================================================================
// What a number counts, and how often
// ============================================================================

/** Units a rewrite may not swap: "10 hours" is not "10 minutes". */
const UNIT_NOUNS = new Set([
  'second',
  'minute',
  'hour',
  'day',
  'night',
  'week',
  'month',
  'year',
  'semester',
  'quarter',
  'shift',
  'term',
  'mile',
  'kilometer',
  'km',
  'pound',
  'lb',
  'kilogram',
  'kg',
  'gallon',
  'liter',
  'litre',
  'foot',
  'feet',
  'meter',
  'metre',
  'inch',
  'page',
]);
/** Words between a number and what it counts: "10 more grant forms", "10 of the forms". */
const COUNT_SKIP = new Set(['more', 'new', 'total', 'additional', 'extra', 'other', 'of', 'the']);
/** Words that end what a number counts: "10 forms each week", "10 reports and 20 invoices". */
const COUNT_STOP = new Set(
  'and or in on at for by to with from each every per a an this that than during over across into while when'.split(
    ' '
  )
);

/** Short forms of a unit, read as the unit: "10 min" is "10 minutes". */
const UNIT_ABBREVIATIONS: Record<string, string> = {
  sec: 'second',
  secs: 'second',
  min: 'minute',
  mins: 'minute',
  hr: 'hour',
  hrs: 'hour',
  wk: 'week',
  wks: 'week',
  mo: 'month',
  mos: 'month',
  yr: 'year',
  yrs: 'year',
  sem: 'semester',
  qtr: 'quarter',
  mi: 'mile',
  km: 'kilometer',
  kms: 'kilometer',
  lb: 'pound',
  lbs: 'pound',
  kg: 'kilogram',
  kgs: 'kilogram',
  ft: 'foot',
  pg: 'page',
  pgs: 'page',
};

function singular(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

/** The words a number counts: "10 grant forms each week" gives grant and form. */
function countedWords(text: string, end: number): string[] {
  const run = text.slice(end, end + 80).match(/^(?:[\s-]+[\p{L}][\p{L}'’]*){1,5}/u)?.[0] ?? '';
  const words: string[] = [];
  for (const raw of run.split(/[\s-]+/)) {
    const word = raw.toLowerCase();
    if (!word || COUNT_SKIP.has(word)) continue;
    if (COUNT_STOP.has(word) || words.length === 3) break;
    words.push(UNIT_ABBREVIATIONS[word] ?? singular(word));
  }
  return words;
}

/** Every number in a text with the words it counts, keyed by value. */
function collectCounted(text: string): Map<number, Set<string>> {
  const found = new Map<number, Set<string>>();
  const add = (value: number | null, end: number) => {
    if (value === null || Number.isNaN(value)) return;
    const set = found.get(value) ?? new Set<string>();
    for (const word of countedWords(text, end)) set.add(word);
    found.set(value, set);
  };
  for (const match of text.matchAll(SCALED_PATTERN)) {
    add(
      parseDigits(match[1]) * MULTIPLIERS[match[2].toLowerCase()],
      (match.index ?? 0) + match[0].length
    );
  }
  for (const match of text.matchAll(DIGITS_PATTERN)) {
    add(parseDigits(match[0]), (match.index ?? 0) + match[0].length);
  }
  for (const match of text.matchAll(NUMBER_WORDS_PATTERN)) {
    add(parseNumberWords(match[0]), (match.index ?? 0) + match[0].length);
  }
  return found;
}

/** A source word in the form countedWords gives, so "reports" matches "report". */
function countedForms(words: Set<string>): Set<string> {
  return new Set([...words].map((word) => UNIT_ABBREVIATIONS[word] ?? singular(word)));
}

const LATIN_WORD = /^[\p{Script=Latin}\p{M}'’]+$/u;

/**
 * True when a number the inputs give is made to count something else: "10
 * hours" became "10 minutes", "10 reports and 20 invoices" became "20
 * reports", or "10 reports" became "10 invoices", a thing the inputs never
 * name. A number with no counted word on either side passes, and so does an
 * adverb after it ("10 carefully").
 */
function countChanged(
  value: number,
  generated: string,
  end: number,
  counted: Map<number, Set<string>>,
  sourceForms: Set<string>
): boolean {
  const words = countedWords(generated, end);
  const own = counted.get(value);
  if (words.length === 0 || !own || own.size === 0) return false;
  // Word forms are compared only in Latin script: "التقارير" and "تقارير" are
  // one word, which singular() cannot tell. Elsewhere the number is checked
  // only against the numbers the inputs give.
  if (![...words, ...own].every((word) => LATIN_WORD.test(word))) return false;
  if (words.some((word) => own.has(word))) return false;
  return words.some(
    (word) =>
      UNIT_NOUNS.has(word) ||
      [...counted].some(([other, set]) => other !== value && set.has(word)) ||
      (!sourceForms.has(word) && !/ly$/.test(word) && !ORDINARY_OPENERS.has(word))
  );
}

// ============================================================================
// What a percentage measures
// ============================================================================

const PERCENT_CONTEXT_SKIP = new Set(
  'by of the a an to in at for on with from about around nearly almost over up down'.split(' ')
);

/**
 * The words that say what a percentage measures: "delays" in "Reduced delays
 * by 10%", and "grant forms" in "10% of grant forms". Read back to the last
 * comma, "and", or number before it.
 */
function percentContext(text: string, start: number, end: number): Set<string> {
  const before = text.slice(Math.max(0, start - 60), start);
  const clause = before.split(/[,;.:!?]|\band\b|\bor\b|\d%?/i).pop() ?? '';
  const words = (clause.match(/\p{L}[\p{L}'’]*/gu) ?? [])
    .map((word) => word.toLowerCase())
    .filter((word) => !PERCENT_CONTEXT_SKIP.has(word))
    .slice(-3)
    .map(singular);
  return new Set([...words, ...countedWords(text, end)]);
}

/** For each percentage the inputs give, the words around it that say what it measures. */
function collectPercentContexts(text: string): Map<number, Set<string>> {
  const found = new Map<number, Set<string>>();
  const add = (value: number | null, start: number, end: number) => {
    if (value === null || Number.isNaN(value)) return;
    const set = found.get(value) ?? new Set<string>();
    for (const word of percentContext(text, start, end)) set.add(word);
    found.set(value, set);
  };
  for (const match of text.matchAll(PERCENT_PATTERN)) {
    const digits = match[0].match(/\d[\d,]*(?:\.\d+)?/);
    const start = match.index ?? 0;
    add(digits ? parseDigits(digits[0]) : null, start, start + match[0].length);
  }
  for (const match of text.matchAll(WORD_PERCENT_PATTERN)) {
    const start = match.index ?? 0;
    add(parseNumberWords(match[1]), start, start + match[0].length);
  }
  return found;
}

/**
 * True when a percentage the inputs give now measures what another one
 * measured: "delays by 10% and costs by 20%" became "delays by 20%".
 */
function percentMoved(
  value: number,
  generated: string,
  match: RegExpMatchArray,
  contexts: Map<number, Set<string>>
): boolean {
  const own = contexts.get(value);
  if (!own) return false;
  const start = match.index ?? 0;
  const words = percentContext(generated, start, start + match[0].length);
  if ([...words].some((word) => own.has(word))) return false;
  return [...contexts].some(
    ([other, set]) => other !== value && [...words].some((word) => set.has(word) && !own.has(word))
  );
}

/** "4x", "10×": a multiplier, which the digits alone do not support. */
const MULTIPLIER_PATTERN = /(\d[\d,]*(?:\.\d+)?)\s?[x×](?![\p{L}\p{N}])/giu;
const SCALED_PATTERN = /\b(\d[\d,]*(?:\.\d+)?)\s?(k|m|thousand|million|billion)\b/gi;

/** "each week", "per hour", "weekly", "40 calls a day": how often. */
const RATE_PATTERN =
  /\b(?:(?:per|each|every|an?)\s+(second|minute|hour|day|night|week|month|year|semester|quarter|shift|term)|(hourly|daily|nightly|weekly|biweekly|monthly|quarterly|yearly|annually))\b/gi;
const RATE_ADVERBS: Record<string, string> = {
  hourly: 'hour',
  daily: 'day',
  nightly: 'night',
  weekly: 'week',
  biweekly: 'biweek',
  monthly: 'month',
  quarterly: 'quarter',
  yearly: 'year',
  annually: 'year',
};

/** The period a rate match names, or null when "a day" is not a rate ("spent a day"). */
function ratePeriod(text: string, match: RegExpMatchArray): string | null {
  if (match[2]) return RATE_ADVERBS[match[2].toLowerCase()];
  const index = match.index ?? 0;
  // "a day" is a rate only after a count: "40 calls a day".
  if (/^an?\s/i.test(match[0])) {
    const before = text.slice(Math.max(0, index - 40), index);
    const sentence = before.split(/[.;!?]/).pop() ?? '';
    if (!/\d/.test(sentence) && !new RegExp(NUMBER_WORDS_PATTERN.source, 'i').test(sentence)) {
      return null;
    }
  }
  return match[1].toLowerCase();
}

function collectRates(text: string): Set<string> {
  const found = new Set<string>();
  for (const match of text.matchAll(RATE_PATTERN)) {
    const period = ratePeriod(text, match);
    if (period) found.add(period);
  }
  return found;
}

/** "one" counts in "one grant form", not in "one of the tasks" or "one at a time". */
const ONE_NOT_COUNT_AFTER =
  /^\s*(?:$|[^\p{L}\s]|(?:of|another|more|or|and|by|at|on|to|who|that|which|day|time|point|way|thing|another|else)\b)/iu;
const ONE_NOT_COUNT_BEFORE =
  /\b(?:the|no|each|any|every|which|this|that|some|someone|anyone|at|only)\s+$/i;

// ============================================================================
// Names and tools a capital letter does not give away
// ============================================================================

/**
 * Tools a rewrite may name in lower case that are not in HARD_SKILLS. Words
 * that are also ordinary English ("square", "toast", "basecamp") are left out.
 */
const LOWERCASE_TOOLS = [
  'quickbase',
  'airtable',
  'asana',
  'trello',
  'zendesk',
  'docusign',
  'clickup',
  'freshdesk',
];

const LATIN = /\p{Script=Latin}/u;

/** Two capitalized words side by side: "Sarah Garcia". */
const FULL_NAME = /(?<![\p{L}\p{N}])(\p{Lu}[\p{Ll}'’-]+)\s+(\p{Lu}[\p{Ll}'’-]+)(?![\p{L}\p{N}])/gu;

/** Each word is part of a capitalized name in the source, not this one. */
function recombinedName(first: string, last: string, source: string): boolean {
  const pair = new RegExp(
    `(?<![\\p{L}])${escapeRegExp(first)}\\s+${escapeRegExp(last)}(?![\\p{L}])`,
    'u'
  );
  if (pair.test(source)) return false;
  const inName = (word: string) =>
    new RegExp(
      `(?<![\\p{L}])(?:${escapeRegExp(word)}\\s+\\p{Lu}|\\p{Lu}[\\p{L}'’-]*\\s+${escapeRegExp(word)}(?![\\p{L}]))`,
      'u'
    ).test(source);
  return inName(first) && inName(last);
}

/**
 * A capitalized first word the inputs never use, in front of a word they
 * do: "Acme grant forms were reviewed". It reads as a company or a person
 * that owns the visitor's work.
 */
function namesSourceWork(word: string, after: string, words: Set<string>): boolean {
  const key = wordKey(word);
  if (ORDINARY_OPENERS.has(key) || isVerbWord(key) || COMMON_NOUN_ENDING.test(key)) return false;
  if (/ly$/.test(key) || key in UNIT_WORDS || key in TENS_WORDS || MONTH_INDEX.has(key)) {
    return false;
  }
  // The next word is one of the visitor's own, and not a small word like "the".
  const next = wordKey(after.match(/^\s+(\p{Ll}[\p{L}'’-]*)/u)?.[1] ?? '');
  return next.length >= 3 && !ORDINARY_OPENERS.has(next) && words.has(next);
}

/**
 * True when a word is another form of a word the inputs use: they share all
 * but the last few letters, and at least five ("customer" and "customers",
 * "accurate" and "accurately").
 */
function formOfSourceWord(key: string, words: Set<string>): boolean {
  if (key.length < 5) return false;
  for (const word of words) {
    let shared = 0;
    while (shared < key.length && shared < word.length && key[shared] === word[shared]) shared += 1;
    if (shared >= 5 && shared >= Math.min(key.length, word.length) - 3) return true;
  }
  return false;
}

// ============================================================================
// findInventedClaims
// ============================================================================

type Span = { kind: ClaimKind; start: number; end: number; text: string };

function overlaps(a: Span, spans: Span[]): boolean {
  return spans.some((b) => a.start < b.end && b.start < a.end);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Every claim in `generated` that the inputs do not support, in text order.
 * `original` is everything the student or the posting supplied; pass several
 * strings rather than joining them.
 */
export function findInventedClaims(
  original: string | readonly string[],
  written: string,
  options: ClaimCheckOptions = {}
): InventedClaim[] {
  if (!written) return [];
  // "１２" and "١٢" are read as 12; each digit stays one character, so every
  // span still points at the text as the model wrote it.
  const generated = asciiDigits(written);
  const kinds = new Set(options.kinds ?? ALL_KINDS);
  const source = asciiDigits(
    (typeof original === 'string' ? [original] : [...original]).join('\n')
  );
  const lowerSource = source.toLowerCase();
  const { values, percents } = collectValues(source);
  const sourceCurrencies = collectCurrencies(source);
  const moneyContext = collectMoneyContext(source);
  const monthYears = collectMonthYears(source);
  const counted = collectCounted(source);
  const percentContexts = collectPercentContexts(source);
  const rates = collectRates(source);
  const multipliers = new Set(
    [...source.matchAll(MULTIPLIER_PATTERN)].map((match) => parseDigits(match[1]))
  );
  const words = wordSet(source);
  const sourceForms = countedForms(words);
  const accepted: Span[] = [];
  const add = (span: Span) => {
    if (!overlaps(span, accepted)) accepted.push(span);
  };
  // Spans that are supported still claim their characters, so a supported
  // "$400" is not re-reported as the bare number 400.
  const covered: Span[] = [];
  const consider = (span: Span, invented: boolean) => {
    if (overlaps(span, covered)) return;
    covered.push(span);
    if (invented && kinds.has(span.kind)) add(span);
  };

  // The amount must be money in the inputs, not a reused count, and in the
  // same money: a source that says $400 does not support €400, and one that
  // says "10 reports" does not support $10.
  const moneyInvented = (value: number | null, unit: string | null) => {
    if (value === null) return true;
    const units = sourceCurrencies.get(value);
    if (!units && !moneyContext.has(value)) return true;
    return Boolean(units && unit && !units.has(unit));
  };
  for (const match of generated.matchAll(CURRENCY_PATTERN)) {
    const value = currencyValue(match[0]);
    consider(spanOf('currency', match), moneyInvented(value, currencyUnit(match[0])));
  }
  for (const match of generated.matchAll(WORD_CURRENCY_PATTERN)) {
    const value = parseNumberWords(match[1]);
    consider(spanOf('currency', match), moneyInvented(value, currencyUnit(match[2])));
  }
  for (const match of generated.matchAll(PERCENT_PATTERN)) {
    const digits = match[0].match(/\d[\d,]*(?:\.\d+)?/);
    const value = digits ? parseDigits(digits[0]) : Number.NaN;
    consider(
      spanOf('percentage', match),
      !percents.has(value) || percentMoved(value, generated, match, percentContexts)
    );
  }
  for (const match of generated.matchAll(WORD_PERCENT_PATTERN)) {
    const value = parseNumberWords(match[1]);
    consider(
      spanOf('percentage', match),
      value === null ||
        !percents.has(value) ||
        percentMoved(value, generated, match, percentContexts)
    );
  }
  // A month and a year together are one date, checked as a unit.
  for (const match of generated.matchAll(MONTH_YEAR_PATTERN)) {
    const month = monthOf(match[0].match(/^[A-Za-z]+/)?.[0] ?? '');
    const year = match[match.length - 1];
    consider(spanOf('date', match), !monthYears.has(`${month}-${year}`));
  }
  for (const match of generated.matchAll(NUMERIC_DATE_PATTERN)) {
    // Only shapes that read as dates: 3/14, 2024-05-01, 05.01.24.
    if (!/[/.-]/.test(match[0]) || /^\d+\.\d+$/.test(match[0])) continue;
    consider(spanOf('date', match), !lowerSource.includes(match[0].toLowerCase()));
  }
  for (const match of generated.matchAll(MONTH_PATTERN)) {
    const month = MONTH_INDEX.get(match[0].replace(/\.$/, '').toLowerCase());
    const supported = MONTHS[month ?? 0].some((name) =>
      new RegExp(`\\b${name}\\b`, 'i').test(source)
    );
    consider(spanOf('date', match), !supported);
  }
  for (const match of generated.matchAll(WEEKDAY_PATTERN)) {
    const day = match[0].replace(/s$/, '').toLowerCase();
    consider(spanOf('date', match), !lowerSource.includes(day));
  }
  for (const match of generated.matchAll(RELATIVE_DATE_PATTERN)) {
    consider(spanOf('date', match), !lowerSource.includes(match[0].toLowerCase()));
  }
  // "10x more" claims a multiple; "10" in the source does not support it.
  for (const match of generated.matchAll(MULTIPLIER_PATTERN)) {
    consider(spanOf('number', match), !multipliers.has(parseDigits(match[1])));
  }
  // A number must count what it counted in the inputs.
  const numberInvented = (value: number, match: RegExpMatchArray) =>
    !values.has(value) ||
    countChanged(value, generated, (match.index ?? 0) + match[0].length, counted, sourceForms);
  // "400k" is four hundred thousand. The digits alone being in the source
  // does not support it.
  for (const match of generated.matchAll(SCALED_PATTERN)) {
    const value = parseDigits(match[1]) * MULTIPLIERS[match[2].toLowerCase()];
    consider(spanOf('number', match), numberInvented(value, match));
  }
  for (const match of generated.matchAll(DIGITS_PATTERN)) {
    consider(spanOf('number', match), numberInvented(parseDigits(match[0]), match));
  }
  for (const match of generated.matchAll(NUMBER_WORDS_PATTERN)) {
    const value = parseNumberWords(match[0]);
    if (value === null) continue;
    // A lone "one" is a pronoun far more often than a count: "one of the
    // tasks", "one at a time". It counts in "one grant form".
    if (match[0].toLowerCase() === 'one') {
      const index = match.index ?? 0;
      const after = generated.slice(index + match[0].length);
      if (ONE_NOT_COUNT_AFTER.test(after)) continue;
      if (ONE_NOT_COUNT_BEFORE.test(generated.slice(Math.max(0, index - 20), index))) continue;
    }
    consider(spanOf('number', match), numberInvented(value, match));
  }
  // How often: "each week" is not "each day". A rate the inputs never gave
  // is left alone ("posted weekly"); a rate they gave may not change.
  for (const match of generated.matchAll(RATE_PATTERN)) {
    const period = ratePeriod(generated, match);
    if (period && rates.size > 0) consider(spanOf('number', match), !rates.has(period));
  }

  // Tools and skills, with the same context gates the resume scan uses, so
  // "go" the verb is not the language Go.
  const generatedSkills = extractSkills(generated).hard;
  for (const skill of generatedSkills) {
    if (matchesTerm(source, skill)) continue;
    const pattern = new RegExp(`(?<![a-z0-9])${escapeRegExp(skill)}(?![a-z0-9])`, 'gi');
    for (const match of generated.matchAll(pattern)) consider(spanOf('tool', match), true);
  }
  for (const tool of LOWERCASE_TOOLS) {
    if (matchesTerm(source, tool)) continue;
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${tool}(?![\\p{L}\\p{N}])`, 'giu');
    for (const match of generated.matchAll(pattern)) consider(spanOf('tool', match), true);
  }

  for (const group of OWNERSHIP_GROUPS) {
    if (ownsInSource(group, source)) continue;
    const global = new RegExp(group.claim.source, 'gi');
    for (const match of generated.matchAll(global)) {
      // "Helped manage" keeps the visitor's assisting role; it claims nothing.
      if (ASSISTED_BEFORE.test(textBefore(generated, match.index ?? 0))) continue;
      consider(spanOf('ownership', match), true);
    }
  }

  // Letters in a script without capitals are not checked for names. In
  // Chinese, Japanese, Arabic or Korean a run of letters cannot be told apart
  // from ordinary words without a dictionary, so a faithful rewording would
  // be flagged. Known limit: a company name the model invents in one of those
  // scripts ("岩田商事") is not flagged.
  // "Sarah Lee and Mateo Garcia" do not support "Sarah Garcia".
  for (const match of generated.matchAll(FULL_NAME)) {
    if (!words.has(wordKey(match[1])) || !words.has(wordKey(match[2]))) continue;
    consider(spanOf('proper-noun', match), recombinedName(match[1], match[2], source));
  }

  for (const match of generated.matchAll(PROPER_NOUN_PATTERN)) {
    const word = match[0];
    const key = wordKey(word);
    if (ALWAYS_CAPITALIZED.has(key)) continue;
    if (words.has(key)) continue;
    const start = match.index ?? 0;
    const internalCapital = /\p{Lu}/u.test(word.slice(1)) || /^\p{Ll}/u.test(word);
    const atStart = isSentenceStart(generated, start);
    if (word.length === 1 && atStart) continue;
    // A capital at the start of a sentence says nothing, unless the word
    // could not be an ordinary word (an acronym or "LinkedIn") or what
    // follows makes it a name ("Acme hired me").
    const after = generated.slice(start + word.length);
    // An opening word is a name only on real evidence. A form of one of the
    // visitor's own words ("Customer" from "customers", "Accurate" from
    // "accurately") is ordinary, and so is an opening word outside the Latin
    // script, which has no English word list to check it against.
    if (atStart && !internalCapital && (formOfSourceWord(key, words) || !LATIN.test(word))) {
      continue;
    }
    if (
      atStart &&
      !internalCapital &&
      !namedAtStart(word, after) &&
      !namesSourceWork(word, after, words)
    ) {
      continue;
    }
    consider(spanOf('proper-noun', match), true);
  }

  return accepted
    .sort((a, b) => a.start - b.start)
    .map(({ kind, start, end }) => ({ kind, text: written.slice(start, end), start, end }));
}

function spanOf(kind: ClaimKind, match: RegExpMatchArray): Span {
  const start = match.index ?? 0;
  const text = match[0].replace(/\s+$/, '');
  return { kind, start, end: start + text.length, text };
}

/** True if any HARD_SKILLS entry appears in the term as a whole word. */
export function mentionsKnownTool(text: string): boolean {
  return HARD_SKILLS.some((skill) => matchesTerm(text, skill));
}

// ============================================================================
// Output hygiene
// ============================================================================

const RATING_PATTERNS: readonly RegExp[] = [
  // A letter grade on its own: "A+", "Grade: B-".
  /^\s*(?:(?:grade|rating|score)\s*:?\s*)?[A-F][+-]?\s*\.?\s*$/i,
  /\b\d+(?:\.\d+)?\s*(?:\/|out of)\s*\d+\b/i,
  /\b(?:score|scored|rating|rated|rate it|grade|graded)\b[^.?\n]*\d/i,
  /\b\d+(?:\.\d+)?\s*(?:stars?|points?)\b/i,
];

/** True when model text rates or scores something. Such output is rejected. */
export function looksLikeRating(text: string): boolean {
  return RATING_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Bring model text in line with the site's copy rules: no em dashes, no
 * exclamation marks, no markdown emphasis, tidy spaces. Line breaks survive.
 */
export function cleanModelText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\s*—\s*/g, ', ')
    .replace(/!+/g, '.')
    .replace(/\*\*|__|`/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** The first meaningful line, without list markers, labels, or wrapping quotes. */
export function firstLine(text: string): string {
  const line =
    cleanModelText(text)
      .split('\n')
      .map((entry) => entry.trim())
      .find((entry) => entry.length > 0) ?? '';
  return line
    .replace(/^(?:[-*•]|\d+[.)])\s+/, '')
    .replace(/^(?:rewrite|rewritten line|question|follow-up|follow up|answer)\s*:\s*/i, '')
    .replace(/^["“'‘](.*)["”'’]$/, '$1')
    .trim();
}
