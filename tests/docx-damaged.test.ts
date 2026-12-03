import { File as NodeFile } from 'node:buffer';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { extractTextFromFile } from '../src/lib/resume-game/extractors';
import { docxBytes, xmlParagraph } from './fixtures/resume-doc';

beforeAll(() => vi.stubGlobal('File', NodeFile));
afterAll(() => vi.unstubAllGlobals());

const DAMAGED =
  'Could not open this Word file. It may be damaged, or it may not be a .docx. Save it again from Word or Google Docs, or paste the resume text.';

it.each([
  ['not a zip', async () => new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])],
  [
    'the first half of a real file',
    async () => {
      const bytes = await docxBytes(xmlParagraph('Led a club fundraiser for the food bank.'));
      return bytes.slice(0, Math.floor(bytes.length / 2));
    },
  ],
])('a damaged .docx (%s) gets a message a student can act on', async (_name, make) => {
  const file = new File([await make()], 'resume.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  await expect(extractTextFromFile(file)).rejects.toThrow(DAMAGED);
});
