import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ResumeGame from '../src/components/ResumeGame';

const { extract } = vi.hoisted(() => ({ extract: vi.fn() }));
vi.mock('../src/lib/resume-game/extractors', () => ({ extractTextFromFile: extract }));

beforeEach(() => {
  localStorage.clear();
  extract.mockReset();
});
afterEach(cleanup);

it('does not overwrite newer typed work when an earlier upload finishes', async () => {
  let finish: (text: string) => void = () => {};
  extract.mockReturnValue(
    new Promise<string>((resolve) => {
      finish = resolve;
    })
  );
  render(<ResumeGame />);
  fireEvent.change(screen.getByLabelText('Upload resume file (PDF, DOCX, TXT, or Markdown)'), {
    target: { files: [new File(['old'], 'resume.pdf', { type: 'application/pdf' })] },
  });
  // The layout reader is tried first and rejects this stand-in file before
  // the plain extractor is called, so allow it time to load.
  await waitFor(() => expect(extract).toHaveBeenCalledOnce(), { timeout: 8000 });
  fireEvent.change(screen.getByLabelText('Paste resume text'), {
    target: { value: 'Newer work that must stay' },
  });
  await act(async () => finish('Older uploaded text'));
  expect(screen.getByLabelText('Paste resume text')).toHaveValue('Newer work that must stay');
});

it('keeps the previous resume on import failure and provides a persistent error', async () => {
  extract.mockRejectedValue(new Error('This PDF has no selectable text.'));
  render(<ResumeGame />);
  fireEvent.change(screen.getByLabelText('Paste resume text'), {
    target: { value: 'Keep this resume' },
  });
  fireEvent.change(screen.getByLabelText('Upload resume file (PDF, DOCX, TXT, or Markdown)'), {
    target: { files: [new File(['bad'], 'resume.pdf', { type: 'application/pdf' })] },
  });
  await expect(screen.findByRole('alert')).resolves.toHaveTextContent('no selectable text');
  expect(screen.getByLabelText('Paste resume text')).toHaveValue('Keep this resume');
  fireEvent.click(screen.getByRole('button', { name: 'Paste resume text' }));
  expect(screen.getByLabelText('Paste resume text')).toHaveFocus();
});

it.each(['resolve', 'reject'])(
  'keeps a pending upload canceled after confirmed Clear when it later %ss',
  async (outcome) => {
    let finish!: (text: string) => void;
    let fail!: (error: Error) => void;
    extract.mockReturnValue(
      new Promise<string>((resolve, reject) => {
        finish = resolve;
        fail = reject;
      })
    );
    render(<ResumeGame />);
    fireEvent.change(screen.getByLabelText('Upload resume file (PDF, DOCX, TXT, or Markdown)'), {
      target: { files: [new File(['synthetic'], 'resume.pdf', { type: 'application/pdf' })] },
    });
    await waitFor(() => expect(extract).toHaveBeenCalledOnce());
    expect(screen.getByLabelText('Paste resume text')).toHaveValue('');
    const clear = screen.getByRole('button', { name: 'Clear' });
    expect(clear).toBeEnabled();
    fireEvent.click(clear);
    expect(screen.getByText('Reading resume.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear resume and scores?' }));
    expect(screen.queryByText('Reading resume.pdf')).toBeNull();
    await act(async () => {
      if (outcome === 'resolve') finish('Older uploaded text');
      else fail(new Error('Older upload failed'));
    });
    expect(screen.getByLabelText('Paste resume text')).toHaveValue('');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Workspace cleared.');
    const stored = JSON.parse(localStorage.getItem('resume-game-session-v2') ?? 'null');
    expect(stored.resumeText).toBe('');
    expect(stored.bullets).toEqual([]);
  }
);

it('keeps a size-limit rejection final instead of trying the plain reader', async () => {
  const { docxBytes, xmlParagraph } = await import('./fixtures/resume-doc');
  const bytes = await docxBytes(
    ['Jordan Lee', 'jordan@example.edu', 'A'.repeat(200_001)]
      .map((line) => xmlParagraph(line))
      .join('')
  );
  extract.mockResolvedValue('Should never be used');
  render(<ResumeGame />);
  fireEvent.change(screen.getByLabelText('Upload resume file (PDF, DOCX, TXT, or Markdown)'), {
    target: { files: [new File([bytes as BlobPart], 'over-text-limit.docx')] },
  });
  await expect(screen.findByRole('alert', {}, { timeout: 8000 })).resolves.toHaveTextContent(
    'too much text'
  );
  expect(extract).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Paste resume text')).toHaveValue('');
});

it('names and cancels a held import without changing the last resume', async () => {
  const previous = 'Keep the previous answer';
  extract.mockReturnValue(new Promise(() => {}));
  render(<ResumeGame />);
  const paste = screen.getByLabelText('Paste resume text');
  fireEvent.change(paste, { target: { value: previous } });
  fireEvent.change(screen.getByLabelText(/Upload resume file/), {
    target: { files: [new File(['new'], 'student-resume.txt')] },
  });
  expect(screen.getByText('Reading student-resume.txt')).toBeVisible();
  await waitFor(() => expect(extract).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole('button', { name: 'Cancel import' }));
  expect(extract.mock.calls[0][1]?.aborted).toBe(true);
  expect(screen.getByText('Import cancelled.')).toBeVisible();
  expect(paste).toHaveValue(previous);
  expect(screen.getByRole('button', { name: 'Analyze resume' })).toBeEnabled();
});

it('ends a held extraction at the import deadline and leaves paste available', async () => {
  const deadline = new AbortController();
  const timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal);
  try {
    extract.mockReturnValue(new Promise(() => {}));
    render(<ResumeGame />);
    const paste = screen.getByLabelText('Paste resume text');
    fireEvent.change(paste, { target: { value: 'Built a student website.' } });
    fireEvent.change(screen.getByLabelText(/Upload resume file/), {
      target: { files: [new File(['new'], 'resume.txt')] },
    });
    await waitFor(() => expect(extract).toHaveBeenCalledOnce());
    await act(async () => deadline.abort(new DOMException('Timed out', 'TimeoutError')));
    expect(screen.getByRole('alert')).toHaveTextContent('Reading the file took too long.');
    expect(screen.queryByRole('button', { name: 'Cancel import' })).toBeNull();
    expect(paste).toHaveValue('Built a student website.');
  } finally {
    timer.mockRestore();
  }
});
