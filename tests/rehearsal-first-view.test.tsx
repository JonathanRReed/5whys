import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { marginMarks } from '../src/components/rehearsal/margin';
import RehearsalRoom from '../src/components/rehearsal/RehearsalRoom';
import { answerNotes } from '../src/lib/glowup-banks';
import { deliveryFacts } from '../src/lib/speech/facts';

const downloads: AbortSignal[] = [];

vi.mock('../src/lib/models', () => ({
  hostedModelsSupported: () => ({ supported: true }),
  hostedModelCatalogue: async () => [
    {
      id: 'whisper-tiny-en',
      purpose: 'transcription',
      displayName: 'Whisper tiny',
      downloadBytes: 1000,
    },
  ],
  getModelState: async () => 'not-downloaded',
  // A download that never finishes, until it is cancelled.
  downloadModel: (_id: string, { signal }: { signal: AbortSignal }) => {
    downloads.push(signal);
    return new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(signal.reason))
    );
  },
}));

beforeEach(() => {
  localStorage.clear();
  downloads.length = 0;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('opens on the first question, ready to answer, and writes nothing', async () => {
  vi.stubGlobal('MediaRecorder', { isTypeSupported: () => true });
  const getUserMedia = vi.fn();
  vi.stubGlobal('navigator', { language: 'en-US', mediaDevices: { getUserMedia } });
  const setItem = vi.spyOn(Storage.prototype, 'setItem');
  render(<RehearsalRoom />);
  const question = await screen.findByTestId('rehearsal-question', {}, { timeout: 8000 });
  expect(question).toHaveTextContent('Tell me about yourself.');
  const write = screen.getByRole('button', { name: 'Write answer' });
  expect(screen.getByRole('button', { name: 'Record my answer' })).toBeEnabled();
  const settings = screen.getByTestId('rehearsal-setup');
  expect(settings).not.toHaveAttribute('open');
  // The question and its answer come before anything there is to configure.
  expect(write.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(setItem).not.toHaveBeenCalled();
  // The microphone waits for a press.
  expect(getUserMedia).not.toHaveBeenCalled();
});

it('keeps a running download, and its Cancel, when the visitor moves on', async () => {
  render(<RehearsalRoom />);
  fireEvent.click(
    await screen.findByRole('button', { name: 'Download 1000 B' }, { timeout: 8000 })
  );
  await vi.waitFor(() => expect(downloads).toHaveLength(1));
  fireEvent.click(screen.getByRole('button', { name: 'Skip to the next question' }));
  expect(downloads[0].aborted).toBe(false);
  const settings = screen.getByTestId('rehearsal-setup');
  await act(async () => {
    fireEvent.click(within(settings).getByRole('button', { name: 'Cancel' }));
  });
  expect(downloads[0].aborted).toBe(true);
  expect(within(settings).getByText('Download cancelled.')).toBeInTheDocument();
});

it('keeps focus on the one button from Download to Cancel and back', async () => {
  render(<RehearsalRoom />);
  const button = await screen.findByRole('button', { name: 'Download 1000 B' }, { timeout: 8000 });
  button.focus();
  fireEvent.click(button);
  await vi.waitFor(() => expect(downloads).toHaveLength(1));
  expect(button).toHaveAccessibleName('Cancel');
  expect(button).toHaveFocus();
  // The second half of a double click does not cancel what the first one started.
  fireEvent.click(button, { detail: 2 });
  expect(downloads[0].aborted).toBe(false);
  await act(async () => {
    fireEvent.click(button, { detail: 1 });
  });
  expect(downloads[0].aborted).toBe(true);
  expect(button).toHaveAccessibleName('Download 1000 B');
  expect(button).toHaveFocus();
});

it('stops offering to change the question list once the run is under way', async () => {
  render(<RehearsalRoom />);
  await screen.findByRole(
    'checkbox',
    { name: 'What are your salary expectations?' },
    { timeout: 8000 }
  );
  fireEvent.click(screen.getByRole('button', { name: 'Skip to the next question' }));
  expect(screen.queryByRole('checkbox', { name: 'What are your salary expectations?' })).toBeNull();
});

const marked = (text: string, countDelivery = true) =>
  marginMarks(
    text,
    deliveryFacts({ text, durationSeconds: 20, fillers: countDelivery ? undefined : [] }),
    answerNotes(text, { askAboutJob: false }),
    countDelivery
  ).map((mark) => [mark.kind, text.slice(mark.start, mark.end)]);

it('puts each count on the exact words it came from', () => {
  // A combining accent and a line break before the fillers must not shift them.
  const text = 'Renée asked.\nUm, you know, I fixed\nthe form.';
  expect(marked(text)).toEqual([
    ['filler', 'Um'],
    ['found', 'Um, you know, I fixed\nthe form.'],
    ['filler', 'you know'],
  ]);
  expect(marked(text, false)).toEqual([['found', 'Um, you know, I fixed\nthe form.']]);
});

it('marks the word a transcript paused before, and none once the words are edited', () => {
  const segments = [
    { text: 'I ran it.', start: 0, end: 2 },
    { text: 'Then stopped.', start: 7, end: 9 },
  ];
  const at = (text: string) =>
    marginMarks(text, deliveryFacts({ text, segments, durationSeconds: 10 }), [], true).map(
      (mark) => [mark.label, text.slice(mark.start, mark.end)]
    );
  expect(at('I ran it. Then stopped.')).toEqual([['5 second pause before', 'Then']]);
  expect(at('I ran it all. Then stopped.')).toEqual([]);
});

it('opens straight on the answer box where the browser cannot record', async () => {
  render(<RehearsalRoom />);
  await screen.findByTestId('rehearsal-question', {}, { timeout: 8000 });
  expect(screen.getByRole('textbox', { name: 'Your answer' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Record my answer/ })).toBeNull();
  expect(screen.getByText(/This browser cannot record audio/)).toBeInTheDocument();
});

it('never offers to record over words already typed', async () => {
  vi.stubGlobal('MediaRecorder', { isTypeSupported: () => true });
  vi.stubGlobal('navigator', { language: 'en-US', mediaDevices: { getUserMedia: vi.fn() } });
  render(<RehearsalRoom />);
  fireEvent.click(await screen.findByRole('button', { name: 'Write answer' }, { timeout: 8000 }));
  expect(screen.getByRole('button', { name: 'Record my answer instead' })).toBeEnabled();
  fireEvent.change(screen.getByRole('textbox', { name: 'Your answer' }), {
    target: { value: 'I ran the schedule.' },
  });
  expect(screen.queryByRole('button', { name: 'Record my answer instead' })).toBeNull();
});
