import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { letterDocx } from '../src/lib/letter-docx';
import { toDocx } from '../src/lib/resume-doc/export';
import { fromText } from '../src/lib/resume-doc/model';

const documentXml = async (bytes: Uint8Array) =>
  (await JSZip.loadAsync(bytes)).file('word/document.xml')?.async('string') ?? '';

const parses = (xml: string) =>
  new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('parsererror')
    .length === 0;

const names = [
  'Jo\u0000nes',
  'Jo\u0008nes',
  'Jo\u000Bnes',
  'Jo\u000Cnes',
  'Jo\u001Fnes',
  'Jo￾ nes',
  'Jo￿nes',
  'Jo\uD800nes',
  'Jo\uDC00nes',
];

describe('Word files hold only characters XML 1.0 allows', () => {
  it.each(names)('the letter with %j is valid XML', async (name) => {
    const xml = await documentXml(await letterDocx(`Dear team,\n\nSincerely,\n${name}`));
    expect(parses(xml)).toBe(true);
    expect(xml).toContain('Jo');
  });

  it.each(names)('the resume clean copy with %j is valid XML', async (name) => {
    const xml = await documentXml(await toDocx(fromText(`${name}\nExperience\n- Led a drive`)));
    expect(parses(xml)).toBe(true);
  });

  it('a vertical tab or form feed that stood for a line break becomes a Word line break', async () => {
    const letter = await documentXml(await letterDocx('Sincerely,\u000BAmina\u000CTutor'));
    expect(letter).toContain(
      '<w:t xml:space="preserve">Sincerely,</w:t><w:br/><w:t xml:space="preserve">Amina</w:t><w:br/><w:t xml:space="preserve">Tutor</w:t>'
    );
    const resume = await documentXml(await toDocx(fromText('Amina Diallo\u000Bamina@example.edu')));
    expect(resume).toContain(
      'Amina Diallo</w:t><w:br/><w:t xml:space="preserve">amina@example.edu'
    );
    expect(parses(resume)).toBe(true);
  });

  it('keeps text XML can hold, emoji and all', async () => {
    const text = 'Zoë 中文 العربية 😀 & <tags>';
    const xml = await documentXml(await letterDocx(text));
    expect(parses(xml)).toBe(true);
    expect(
      new DOMParser().parseFromString(xml, 'application/xml').documentElement.textContent
    ).toBe(text);
  });
});
