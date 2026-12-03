import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePosting } from '../src/lib/posting';
import { extractTermsWithClauses } from '../src/lib/posting/match';
import { SAMPLE_POSTING } from '../src/lib/posting/sample';

// A posting pasted as one long paragraph used to freeze the tab: the term
// extractor compared every keyword hit with every token.
const TOKENS = 100_000;
const longLines: [string, string][] = [
  ['one keyword', 'python '.repeat(TOKENS)],
  ['one word', 'form '.repeat(TOKENS)],
  ['capitalized list', 'Excel, '.repeat(TOKENS)],
  ['clauses', 'Python and SQL; '.repeat(TOKENS / 3)],
  ['duties', 'Manage budgets and track invoices, '.repeat(TOKENS / 5)],
];

/** The faster of up to two runs, so a busy test machine does not fail a linear parse. */
function timed(run: () => void): number {
  let best = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < 2 && best >= 2000; attempt++) {
    const started = performance.now();
    run();
    best = Math.min(best, performance.now() - started);
  }
  return best;
}

describe('a posting pasted as one long line', () => {
  for (const [name, text] of longLines) {
    it(`parses ${TOKENS.toLocaleString('en-US')} tokens of ${name} in well under 2 seconds`, () => {
      expect(timed(() => parsePosting(text))).toBeLessThan(2000);
      expect(timed(() => extractTermsWithClauses(text))).toBeLessThan(2000);
    });
  }
});

const fixtureDir = path.join(import.meta.dirname, 'fixtures', 'postings');
const postings: [string, string][] = [
  ['sample', SAMPLE_POSTING],
  ...readdirSync(fixtureDir)
    .filter((name) => name.endsWith('.txt'))
    .sort()
    .map((name): [string, string] => [name, readFileSync(path.join(fixtureDir, name), 'utf8')]),
];

/**
 * What each fixture reads as. Per requirement: where it starts in the
 * posting, its section, its clauses as start-end offsets in the requirement
 * ("?" when the clause offers alternatives), and its terms as key@offset.
 */
type Expected = { setAside: number; requirements: [number | null, string, string, string][] };
const EXPECTED: Record<string, Expected> = {
  sample: {
    setAside: 7,
    requirements: [
      [93, 'unclassified', '0-61 61-94', 'mobile pantry@47 volunteers informed@74'],
      [208, 'responsibility', '0-52', 'schedule@0 confirm@13 volunteers@32'],
      [263, 'responsibility', '0-65', 'volunteer update@17 social media@53'],
      [331, 'responsibility', '0-73', 'pantry visits@6'],
      [407, 'responsibility', '', ''],
      [459, 'required', '', ''],
      [515, 'required', '0-87?', 'events@30 schedules@41 club@64 volunteer@78'],
      [605, 'required', '', ''],
      [635, 'required', '0-54?', 'spreadsheets@17 excel@31 google sheets@40'],
      [692, 'required', '0-57', 'mornings@49'],
      [766, 'preferred', '0-44?', 'canva@16 design@33'],
      [813, 'preferred', '0-23', 'spanish@0'],
      [839, 'preferred', '0-45', 'food access@15'],
    ],
  },
  'changer-operations-coordinator.txt': {
    setAside: 11,
    requirements: [
      [
        478,
        'responsibility',
        '0-90',
        'outbound shipment@29 shipment schedules@38 warehouse leads@75',
      ],
      [
        571,
        'responsibility',
        '0-66 66-107',
        'kpis@6 on-time shipping@12 order accuracy@30 reports@85',
      ],
      [681, 'responsibility', '0-69', 'sops@9'],
      [753, 'responsibility', '0-33 33-71', 'inventory reconciliation@8 resolve discrepancies@37'],
      [827, 'responsibility', '0-75', 'client escalations@30'],
      [905, 'responsibility', '0-80', 'item masters@57 warehouse management system@77'],
      [1002, 'required', '0-81', 'supply chain@49'],
      [1086, 'required', '0-87', "bachelor's@0 supply chain@31"],
      [1176, 'required', '0-53', 'excel@9 pivot tables@23 vlookup/xlookup@37'],
      [1232, 'required', '0-94', 'warehouse management system@18 manhattan@60 blue yonder@71'],
      [1329, 'required', '', ''],
      [1383, 'required', '', ''],
      [1477, 'preferred', '0-56', 'transportation management system@18'],
      [1536, 'preferred', '0-29?', 'lean@0 six sigma yellow belt@8'],
      [1568, 'preferred', '0-35?', 'power bi@16 tableau@28'],
      [1606, 'preferred', '0-33', 'electronic data interchange@17'],
    ],
  },
  'changer-project-coordinator.txt': {
    setAside: 11,
    requirements: [
      [
        546,
        'responsibility',
        '0-51 51-110',
        'project schedules@19 smartsheet@40 concurrent store@85',
      ],
      [659, 'responsibility', '0-85', 'install dates@53 site readiness@71'],
      [
        747,
        'responsibility',
        '0-41 41-80',
        'project budgets@6 purchase orders@26 flag variances@43',
      ],
      [830, 'responsibility', '0-23 23-37 37-66', 'meeting agendas@8 notes@30 action items@54'],
      [899, 'responsibility', '0-55', 'project documentation@9 lessons-learned logs@35'],
      [982, 'required', '', ''],
      [1040, 'required', '0-76', 'smartsheet@17 ms project@29 project management tools@52'],
      [1119, 'required', '', ''],
      [1196, 'required', '', ''],
      [1241, 'required', '0-48', 'microsoft office@14 excel@43'],
      [1306, 'preferred', '0-48?', 'capm@0 pmp@8 certification@12'],
      [1357, 'preferred', '0-34', 'retail store@0'],
      [1394, 'preferred', '0-63?', 'general contractors@24 facilities@47'],
    ],
  },
  'changer-resume.txt': {
    setAside: 23,
    requirements: [
      [479, 'unclassified', '0-89', 'm-volume@9 department leads@72'],
      [
        571,
        'unclassified',
        '0-102',
        'labor schedule@17 kronos@35 kept payroll@46 straight quarters@84',
      ],
      [676, 'unclassified', '0-104', 'planogram reset@29 skus@55'],
      [
        783,
        'unclassified',
        '0-103',
        'cut shrink@0 fixing receiving@41 receiving checks@48 back-of-house crew@84',
      ],
      [
        889,
        'unclassified',
        '0-72 72-117',
        'district walk-throughs@8 corporate audits@32 osha@54 safety checks@59 zero recordable@74 recordable incidents@79',
      ],
      [
        1009,
        'unclassified',
        '0-59 59-105',
        'dc@21 truck schedules@27 freight flow@47 got trucks@61',
      ],
      [
        1117,
        'unclassified',
        '0-38 38-103?',
        'coached associates@20 promoted@40 associates@51 key holder@67 department lead@81',
      ],
      [1312, 'unclassified', '0-99', 'receiving side@20 inventory counts@66 vendor returns@84'],
      [
        1414,
        'unclassified',
        '0-46 46-139',
        "store's cycle@10 cycle count@18 count routine@24 excel@41 store passed@52 passed annual@58 annual inventory@65",
      ],
      [1556, 'unclassified', '0-80', 'covered@0 leave@47 kept@57 plan@75'],
      [
        1639,
        'unclassified',
        '0-53 53-95',
        'point of sale@21 handheld scanner@29 scanner rollout@38 trained@55 associates@66',
      ],
      [
        1819,
        'unclassified',
        '0-44 44-85',
        'supervised@0 produce@23 deli@35 wrote@46 schedule@63 ordering@76',
      ],
      [
        1907,
        'unclassified',
        '0-70',
        'cut produce@0 produce waste@4 reworking order@21 order quantities@31 sales history@56',
      ],
      [1989, 'unclassified', '0-89', "associate's degree@0"],
      [
        2087,
        'unclassified',
        '0-187',
        'kronos@0 excel@14 vlookup@31 pivot tables@40 microsoft outlook@55 sap@64 retail handheld@68 point of sale@85 p&l@110 loss prevention@122 safety compliance@139 conflict resolution@168',
      ],
      [
        2732,
        'unclassified',
        '0-96 96-146',
        'district scheduling@0 scheduling pilot@9 self-scheduling feature@46 kronos@73 how-to guide@108 stores used@134',
      ],
    ],
  },
  'entry-level-analyst.txt': {
    setAside: 13,
    requirements: [
      [301, 'responsibility', '0-82', 'clinical operations@63'],
      [387, 'responsibility', '0-53', 'power bi@45'],
      [
        444,
        'responsibility',
        '0-18 18-67',
        'sql@6 reconcile claims@22 claims data@32 data warehouse@53',
      ],
      [515, 'responsibility', '0-28 28-54', 'document business@0 recommend improvements@32'],
      [573, 'responsibility', '0-59', 'jira@23 sprint planning@44'],
      [659, 'required', '0-70', "bachelor's@0"],
      [732, 'required', '0-68', 'analyst@33'],
      [803, 'required', '0-44', 'sql@21 excel@29'],
      [850, 'required', '', ''],
      [932, 'preferred', '0-35?', 'power bi@16 tableau@28'],
      [970, 'preferred', '0-57?', 'healthcare billing@17 hipaa@39'],
      [1030, 'preferred', '0-32?', 'agile@12 scrum@21'],
    ],
  },
  'larkfield-project-coordinator.txt': {
    setAside: 11,
    requirements: [
      [
        546,
        'responsibility',
        '0-51 51-110',
        'project schedules@19 smartsheet@40 concurrent store@85',
      ],
      [659, 'responsibility', '0-85', 'install dates@53 site readiness@71'],
      [
        747,
        'responsibility',
        '0-41 41-80',
        'project budgets@6 purchase orders@26 flag variances@43',
      ],
      [830, 'responsibility', '0-23 23-37 37-66', 'meeting agendas@8 notes@30 action items@54'],
      [899, 'responsibility', '0-55', 'project documentation@9 lessons-learned logs@35'],
      [982, 'required', '', ''],
      [1040, 'required', '0-76', 'smartsheet@17 ms project@29 project management tools@52'],
      [1119, 'required', '', ''],
      [1196, 'required', '', ''],
      [1241, 'required', '0-48', 'microsoft office@14 excel@43'],
      [1306, 'preferred', '0-48?', 'capm@0 pmp@8 certification@12'],
      [1357, 'preferred', '0-34', 'retail store@0'],
      [1394, 'preferred', '0-63?', 'general contractors@24 facilities@47'],
    ],
  },
  'nested-bullets.txt': {
    setAside: 6,
    requirements: [
      [
        82,
        'responsibility',
        '0-85',
        'schedule social@9 social media@18 media posts@25 instagram@58 tiktok@69 linkedin@77',
      ],
      [237, 'responsibility', '0-63', 'dates@34 staffing@41 supplies@55'],
      [307, 'responsibility', '0-49', 'design flyers@0 canva@29'],
      [363, 'responsibility', '0-59', 'collect sign-ups@0 send follow-up@21 follow-up emails@26'],
      [
        425,
        'responsibility',
        '0-93',
        'write product@0 product descriptions@6 online store@35 brand voice@82',
      ],
      [537, 'required', '0-75', 'canva@46 adobe photoshop@53 figma@70'],
      [631, 'required', '0-33', 'writing@7 editing@19'],
      [667, 'required', '0-92', "bachelor's@0"],
      [776, 'preferred', '0-57', 'email marketing@16 mailchimp@39 klaviyo@50'],
      [847, 'preferred', '0-24', 'photography@6'],
    ],
  },
  'no-headings.txt': {
    setAside: 3,
    requirements: [
      [77, 'unclassified', '0-73', 'walking tours@5'],
      [151, 'unclassified', '0-84', 'answer questions@0'],
      [236, 'required', '0-61', 'bellmont@18'],
      [298, 'required', '0-76', 'tour@35'],
      [375, 'preferred', '0-37', 'public speaking@0'],
      [413, 'preferred', '0-59', 'social media@16 media content@23 content creation@29'],
      [473, 'responsibility', '0-94', 'tour groups@40 recording attendance@56'],
      [568, 'unclassified', '0-53', 'welcome desk@15 open house@35 house events@40'],
      [622, 'preferred', '0-52?', 'spanish@0'],
    ],
  },
  'northgate-operations-coordinator.txt': {
    setAside: 11,
    requirements: [
      [
        478,
        'responsibility',
        '0-90',
        'outbound shipment@29 shipment schedules@38 warehouse leads@75',
      ],
      [
        571,
        'responsibility',
        '0-66 66-107',
        'kpis@6 on-time shipping@12 order accuracy@30 reports@85',
      ],
      [681, 'responsibility', '0-69', 'sops@9'],
      [753, 'responsibility', '0-33 33-71', 'inventory reconciliation@8 resolve discrepancies@37'],
      [827, 'responsibility', '0-75', 'client escalations@30'],
      [905, 'responsibility', '0-80', 'item masters@57 warehouse management system@77'],
      [1002, 'required', '0-81', 'supply chain@49'],
      [1086, 'required', '0-87', "bachelor's@0 supply chain@31"],
      [1176, 'required', '0-53', 'excel@9 pivot tables@23 vlookup/xlookup@37'],
      [1232, 'required', '0-94', 'warehouse management system@18 manhattan@60 blue yonder@71'],
      [1329, 'required', '', ''],
      [1383, 'required', '', ''],
      [1477, 'preferred', '0-56', 'transportation management system@18'],
      [1536, 'preferred', '0-29?', 'lean@0 six sigma yellow belt@8'],
      [1568, 'preferred', '0-35?', 'power bi@16 tableau@28'],
      [1606, 'preferred', '0-33', 'electronic data interchange@17'],
    ],
  },
  'one-paragraph.txt': {
    setAside: 4,
    requirements: [
      [
        97,
        'unclassified',
        '0-35 35-61 61-89 89-114 114-155',
        'check materials@9 patrons find@42 find books@50 public computers@73 shelve returned@91 returned items@98 process holds@118 interlibrary loans@136',
      ],
      [253, 'unclassified', '0-96', 'public@44 computer@81'],
      [350, 'required', '0-68?', 'high school diploma@41'],
      [419, 'required', '0-49', 'customer service@9'],
      [469, 'preferred', '0-111', 'integrated library@19 koha@53 spanish@73'],
    ],
  },
  'research-technician.txt': {
    setAside: 9,
    requirements: [
      [0, 'unclassified', '0-45', 'research technician@0 molecular biology core@23'],
      [346, 'responsibility', '0-76', 'media following@31 standard operating@47'],
      [
        425,
        'responsibility',
        '0-78',
        'pcr@4 gel electrophoresis@19 samples submitted@42 research groups@63',
      ],
      [506, 'responsibility', '0-56', 'dna@8 rna@16 cell culture@36 culture samples@41'],
      [
        565,
        'responsibility',
        '0-81',
        'accurate records@5 electronic lab@29 lab notebook@40 sample tracking@57 database@73',
      ],
      [649, 'responsibility', '0-22 22-64', 'lab equipment@9 place supply@45 supply orders@51'],
      [
        716,
        'responsibility',
        '0-80',
        'chemical safety@21 safety procedures@30 proper waste@59 waste disposal@66',
      ],
      [799, 'responsibility', '', ''],
      [850, 'required', '0-88?', "bachelor's@0 biology@21 biochemistry@30 expected@67"],
      [941, 'required', '0-46 46-71?', 'hands-on laboratory@0 research@48 employment@61'],
      [1015, 'required', '0-53', 'careful record@31 record keeping@39'],
      [1071, 'required', '0-79', 'written protocols@18 ask questions@40'],
      [1153, 'required', '0-39?', 'excel@17 google sheets@26'],
      [1220, 'preferred', '0-36?', 'qpcr@16 cell culture@24'],
      [1259, 'preferred', '0-33', 'research@14'],
      [1295, 'preferred', '0-43', 'electronic lab@20 lab notebook@31'],
    ],
  },
  'retail-part-time.txt': {
    setAside: 12,
    requirements: [
      [283, 'responsibility', '0-49', 'greet customers@0'],
      [335, 'responsibility', '0-26 26-55', 'cash handling@12 returns@37'],
      [393, 'responsibility', '0-16 16-60', 'restock shelves@0 sales floor@29 floor clean@35'],
      [456, 'responsibility', '0-41', 'process online@0 online orders@8 in-store pickup@26'],
      [500, 'responsibility', '0-63', 'answer phone@0 phone calls@7'],
      [566, 'responsibility', '', ''],
      [607, 'required', '', ''],
      [635, 'required', '', ''],
      [680, 'preferred', '0-54', 'customer service@0'],
      [737, 'preferred', '0-34', 'cash handling@0'],
      [774, 'required', '', ''],
      [834, 'unclassified', '0-35 35-54', 'retail@9 train@45'],
    ],
  },
  'student-internship.txt': {
    setAside: 15,
    requirements: [
      [
        398,
        'responsibility',
        '0-72',
        'combine ridership@10 ridership data@18 on-board counters@55',
      ],
      [473, 'responsibility', '0-64', 'tableau@27 service planning@43'],
      [540, 'responsibility', '0-57', 'sql@6 answer questions@21 route planners@43'],
      [600, 'responsibility', '0-57', 'present findings@0'],
      [660, 'responsibility', '', ''],
      [711, 'required', '0-112', "bachelor's@24 computer science@76"],
      [826, 'required', '0-57', 'excel@16 pivot tables@33'],
      [886, 'required', '0-38?', 'class projects@14 sql@35'],
      [927, 'required', '', ''],
      [976, 'required', '', ''],
      [1058, 'preferred', '0-29?', 'python@0 r@10 data analysis@16'],
      [1090, 'preferred', '0-26', 'gis@17'],
      [1119, 'preferred', '0-36', 'public transportation@15'],
    ],
  },
  'student-operations-intern.txt': {
    setAside: 11,
    requirements: [
      [236, 'responsibility', '0-53', 'verify shipment@10 shipment data@17'],
      [292, 'responsibility', '0-52', 'excel@17'],
      [347, 'responsibility', '0-50', 'answer calls@0'],
      [400, 'responsibility', '0-31 31-50', 'reconcile@5 invoices@22 flag mismatches@35'],
      [453, 'responsibility', '0-52', 'scheduling@42'],
      [518, 'required', '', ''],
      [581, 'required', '0-30', 'excel@15'],
      [614, 'required', '', ''],
      [636, 'required', '', ''],
      [696, 'preferred', '0-26', 'data entry@16'],
      [725, 'preferred', '0-27', 'customer service@0'],
      [755, 'preferred', '0-48?', 'inventory@17 logistics@30'],
    ],
  },
  'student-resume.txt': {
    setAside: 7,
    requirements: [
      [66, 'unclassified', '0-60', "bachelor's@24 economics@32"],
      [127, 'unclassified', '0-50', 'gpa@42'],
      [221, 'unclassified', '0-64', 'cash handling@0 card payments@17'],
      [288, 'unclassified', '0-62', 'greeted customers@0 answered questions@22'],
      [353, 'unclassified', '0-54', 'point of sale@34'],
      [409, 'unclassified', '0-43', 'research assistant@0 department@20 economics@34'],
      [
        455,
        'unclassified',
        '0-71',
        'cleaned survey@0 survey data@8 excel@23 pivot tables@39 faculty study@58',
      ],
      [529, 'unclassified', '0-44', 'presented findings@0'],
      [576, 'unclassified', '0-62', 'sql@6 database@54'],
      [684, 'unclassified', '0-55', 'planned@0 activities@15 middle@33'],
      [748, 'unclassified', '0-45', 'excel@0 sql@7 tableau@12 spanish@21'],
    ],
  },
};

describe('term extraction on ordinary postings', () => {
  it.each(postings)('reads %s the same way as before', (name, text) => {
    const parsed = parsePosting(text);
    const read = parsed.requirements.map((r): Expected['requirements'][number] => {
      const extracted = extractTermsWithClauses(r.text);
      for (const term of extracted.terms) {
        expect(r.text.slice(term.span.start, term.span.end)).toBe(term.label);
      }
      return [
        r.span?.start ?? null,
        r.section,
        extracted.clauses
          .map((c) => `${c.span.start}-${c.span.end}${c.alternatives ? '?' : ''}`)
          .join(' '),
        extracted.terms.map((t) => `${t.key}@${t.span.start}`).join(' '),
      ];
    });
    expect({ setAside: parsed.setAside.length, requirements: read }).toEqual(EXPECTED[name]);
  });
});
