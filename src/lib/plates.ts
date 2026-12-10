/**
 * The six plates, once. The homepage, the navigation, each tool's header and
 * margin column, the footer and the not-found page read from here, so a tool's
 * numeral, name, colour and address cannot drift apart.
 */
export type PlateAccent = 'foam' | 'gold' | 'iris' | 'love' | 'lichen' | 'madder';

export type PlateId =
  | 'five-whys'
  | 'resume-game'
  | 'networking'
  | 'interview'
  | 'application'
  | 'pay';

export interface Plate {
  id: PlateId;
  /** 1 to 6, the order the numerals follow. */
  order: number;
  numeral: 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI';
  /** The one word beside the numeral: "Plate II · Prove". */
  verb: string;
  name: string;
  href: string;
  accent: PlateAccent;
  /** What is on the plate, in the order a visitor meets it. */
  stations: readonly string[];
}

export const PLATES: readonly Plate[] = [
  {
    id: 'five-whys',
    order: 1,
    numeral: 'I',
    verb: 'Reflect',
    name: 'The Five Whys',
    href: '/career/',
    accent: 'foam',
    stations: ['Where you start', 'Five answers', 'Why Statement', 'Saved snapshots'],
  },
  {
    id: 'resume-game',
    order: 2,
    numeral: 'II',
    verb: 'Prove',
    name: 'The Resume Game',
    href: '/resume-game/',
    accent: 'gold',
    stations: ['Your resume', 'How it reads', 'One line at a time'],
  },
  {
    id: 'networking',
    order: 3,
    numeral: 'III',
    verb: 'Rehearse',
    name: 'Networking Practice',
    href: '/networking-practice/',
    accent: 'iris',
    stations: ['Scenario', 'Your intro', 'Rep timer', 'Rate the rep', 'Recent sessions'],
  },
  {
    id: 'interview',
    order: 4,
    numeral: 'IV',
    verb: 'Prepare',
    name: 'Interview Glow Up',
    href: '/interview-glow-up/',
    accent: 'love',
    stations: ['Decode the posting', 'Write stories', 'Build the packet', 'Rehearse'],
  },
  {
    id: 'application',
    order: 5,
    numeral: 'V',
    verb: 'Apply',
    name: 'The Application Desk',
    href: '/application/',
    accent: 'lichen',
    stations: ['Posting', 'Qualifications', 'Bullets', 'Resume', 'Letter', 'Before you send'],
  },
  {
    id: 'pay',
    order: 6,
    numeral: 'VI',
    verb: 'Weigh',
    name: 'Pay',
    href: '/pay/',
    accent: 'madder',
    stations: ['Offer worksheet', 'Side by side', 'Deciding'],
  },
];

export function plateById(id: PlateId): Plate {
  const plate = PLATES.find((entry) => entry.id === id);
  if (!plate) throw new Error(`No plate called ${id}`);
  return plate;
}

/** The plate a page belongs to: the tool itself or any page under it. */
export const plateForPath = (path: string): Plate | null =>
  PLATES.find((plate) => path.startsWith(plate.href)) ?? null;

export const plateTag = (plate: Plate): string => `Plate ${plate.numeral} · ${plate.verb}`;
