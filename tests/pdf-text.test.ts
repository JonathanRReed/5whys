import { File as NodeFile } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { extractPdf } from '../src/lib/resume-doc';
import { logicalText, pdfGlyphText } from '../src/lib/resume-doc/pdf-text';

// pdf.js runs its worker in the same thread outside a window, as in resume-doc.test.ts.
beforeAll(() => {
  vi.stubGlobal('File', NodeFile);
  vi.stubGlobal('window', undefined);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe('text read from a PDF', () => {
  it('turns compatibility forms back into ordinary letters and nothing else', () => {
    expect(pdfGlyphText('中⽂')).toBe('中文');
    expect(pdfGlyphText('ﬁle')).toBe('file');
    expect(pdfGlyphText('ﺔﺑﻟ')).toBe('ةبل');
    // Written on purpose; NFKC would change each of these.
    const kept = '½ cup, Acme™, x² and （full width）';
    expect(pdfGlyphText(kept)).toBe(kept);
  });

  it('puts a right-to-left run back in reading order', () => {
    const visual = [
      { text: 'in English and ', rtl: false },
      ...[...'ةيبرعلا'].map((text) => ({ text, rtl: true })),
    ];
    expect(logicalText(visual)).toBe('in English and العربية');
  });

  it('keeps a number and the spaces inside a right-to-left run with it', () => {
    // "عملت 3 سنوات" as drawn: the last word first.
    const visual = [
      { text: 'Note: ', rtl: false },
      { text: 'سنوات', rtl: true },
      { text: ' ', rtl: false },
      { text: '3', rtl: false },
      { text: ' ', rtl: false },
      { text: 'عملت', rtl: true },
    ];
    expect(logicalText(visual)).toBe('Note: عملت 3 سنوات');
  });

  it('keeps the digits of a number in order when the PDF splits it', () => {
    // "راتب 12,000 دولار" as drawn, with the number given as three items.
    const visual = [
      { text: 'دولار', rtl: true },
      { text: ' ', rtl: false },
      { text: '12', rtl: false },
      { text: ',', rtl: false },
      { text: '000', rtl: false },
      { text: ' ', rtl: false },
      { text: 'راتب', rtl: true },
    ];
    expect(logicalText(visual)).toBe('راتب 12,000 دولار');
  });

  it('reads the audit PDF as written', async () => {
    const file = new File(
      [new Uint8Array(readFileSync('tests/fixtures/resume-unicode.pdf'))],
      'resume-unicode.pdf',
      { type: 'application/pdf' }
    );
    const doc = await extractPdf(file);
    expect(doc.plainText).toContain('中文');
    expect(doc.plainText).not.toMatch(/[⼀-⿟ﭐ-﷿ﹰ-﻾]/);
    // The font draws a medial yeh that could be Arabic or Persian; both read in order.
    expect(doc.plainText).toMatch(/العرب[يی]ة/);
  });
});
