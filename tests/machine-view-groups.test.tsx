import { File as NodeFile } from 'node:buffer';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import MachineView from '../src/components/resume-game/MachineView';
import { extractDocx, toEditorText } from '../src/lib/resume-doc';
import { docxBytes, wordNamespace, xmlParagraph } from './fixtures/resume-doc';

beforeAll(() => {
  vi.stubGlobal('File', NodeFile);
});
afterAll(() => {
  vi.unstubAllGlobals();
});
afterEach(cleanup);

/** Contact details split over two header lines: one claim, read twice. */
async function headerContact() {
  const header = `<w:hdr xmlns:w="${wordNamespace}">${xmlParagraph('jordan@example.edu')}${xmlParagraph('(555) 201-4477')}</w:hdr>`;
  const body = ['Jordan Lee', 'EXPERIENCE', '• Built forms for 10 campus clubs.']
    .map((line) => xmlParagraph(line))
    .join('');
  const doc = await extractDocx(
    await docxBytes(body, { 'word/header1.xml': header }),
    'header.docx'
  );
  return { ...doc, sourceText: toEditorText(doc) };
}

it('puts one claim on one card, with its lines and a single outline repair', async () => {
  const doc = await headerContact();
  expect(doc.findings.filter((f) => f.detector === 'contact-placement')).toHaveLength(2);
  const { container } = render(<MachineView doc={doc} onChange={vi.fn()} text={doc.sourceText} />);

  const cards = container.querySelectorAll('[data-finding="contact-placement"]');
  expect(cards).toHaveLength(1);
  const card = within(cards[0] as HTMLElement);
  expect(card.getByText('jordan@example.edu')).toBeVisible();
  expect(card.getByText('(555) 201-4477')).toBeVisible();
  const repair = card.getByRole('button', { name: 'Move contact details into the body' });
  expect(repair).toHaveAttribute('data-variant', 'outline');
});

it('highlights the lines of a finding on focus, without a press', async () => {
  const doc = await headerContact();
  const { container } = render(<MachineView doc={doc} onChange={vi.fn()} text={doc.sourceText} />);
  const highlighted = () =>
    [...container.querySelectorAll('ol li[data-active]')].map((line) => line.textContent);
  expect(highlighted()).toEqual([]);

  const repair = screen.getByRole('button', { name: 'Move contact details into the body' });
  fireEvent.focus(repair);
  expect(highlighted()).toHaveLength(2);
  expect(highlighted().join(' ')).toContain('jordan@example.edu');

  fireEvent.blur(repair);
  expect(highlighted()).toEqual([]);
});
