import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ResumeGame from '../src/components/ResumeGame';

const oldText = 'Built 3 tools for a student team.';
const newText = 'Led 5 workshops for new students.';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function scan(text = oldText) {
  fireEvent.change(screen.getByLabelText('Paste resume text'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Analyze resume' }));
}

it('preserves the rescan warning across reload without discarding saved bullets', () => {
  const view = render(<ResumeGame />);
  scan();
  fireEvent.change(screen.getByLabelText('Paste resume text'), { target: { value: newText } });
  view.unmount();
  render(<ResumeGame />);

  expect(screen.getByLabelText('Paste resume text')).toHaveValue(newText);
  expect(screen.getByText('Resume updated. Rerun the analysis to refresh metrics.')).toBeVisible();
  const stored = JSON.parse(localStorage.getItem('resume-game-session-v2') ?? 'null');
  expect(stored.bullets[0].original).toBe(oldText);
});

it('clears a completed analysis', () => {
  render(<ResumeGame />);
  scan();
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  expect(screen.getByLabelText('Paste resume text')).toHaveValue(oldText);
  fireEvent.click(screen.getByRole('button', { name: 'Clear resume and scores?' }));

  expect(screen.getByLabelText('Paste resume text')).toHaveValue('');
  expect(screen.queryByRole('heading', { name: 'Your text, marked' })).toBeNull();
  expect(JSON.parse(localStorage.getItem('resume-game-session-v2') ?? 'null').bullets).toEqual([]);
});

it('scores immediately and marks the result stale when the text changes', () => {
  render(<ResumeGame />);
  scan();
  expect(screen.getByText(/^Scored 1 line/)).toBeVisible();
  fireEvent.change(screen.getByLabelText('Paste resume text'), { target: { value: newText } });

  expect(screen.getByLabelText('Paste resume text')).toHaveValue(newText);
  expect(screen.getByText('Resume updated. Rerun the analysis to refresh metrics.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Analyze resume' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Analyze resume' }));
  expect(
    JSON.parse(localStorage.getItem('resume-game-session-v2') ?? 'null').bullets[0].original
  ).toBe(newText);
});

it('marks the completed analysis stale when a sample replaces the input', () => {
  render(<ResumeGame />);
  scan();
  // The box holds the visitor's own resume, so the sample asks first.
  fireEvent.click(screen.getByRole('button', { name: 'College student' }));
  fireEvent.click(
    screen.getByRole('button', { name: 'Replace your resume with the college student sample?' })
  );

  expect(screen.getByLabelText('Paste resume text')).not.toHaveValue(oldText);
  expect(screen.getByText('Resume updated. Rerun the analysis to refresh metrics.')).toBeVisible();
});

it('does not mark a completed current analysis stale after reload', () => {
  const view = render(<ResumeGame />);
  scan();
  view.unmount();
  render(<ResumeGame />);

  expect(screen.getByRole('heading', { name: 'Your text, marked' })).toBeVisible();
  expect(screen.queryByText('Resume updated. Rerun the analysis to refresh metrics.')).toBeNull();
});

it('keeps legacy results but asks for a rescan when their freshness is unknown', () => {
  const view = render(<ResumeGame />);
  scan();
  const legacy = JSON.parse(localStorage.getItem('resume-game-session-v2') ?? 'null');
  delete legacy.needsRescan;
  view.unmount();
  localStorage.setItem('resume-game-session-v2', JSON.stringify(legacy));
  render(<ResumeGame />);

  expect(screen.getByText('Resume updated. Rerun the analysis to refresh metrics.')).toBeVisible();
  const restored = JSON.parse(localStorage.getItem('resume-game-session-v2') ?? 'null');
  expect(restored.bullets).toHaveLength(legacy.bullets.length);
  expect(restored.bullets).toMatchObject(legacy.bullets);
});

it('requires a new confirmation for every clear without overriding the armed styling', () => {
  render(<ResumeGame />);
  for (const text of [oldText, newText]) {
    fireEvent.change(screen.getByLabelText('Paste resume text'), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    const armed = screen.getByRole('button', { name: 'Clear resume and scores?' });
    expect(screen.getByLabelText('Paste resume text')).toHaveValue(text);
    fireEvent.click(armed);
    expect(screen.getByLabelText('Paste resume text')).toHaveValue('');
    // Nothing left to clear, so no button offers to, and typing can go on.
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear resume and scores?' })).toBeNull();
    expect(screen.getByLabelText('Paste resume text')).toHaveFocus();
  }
});

it.each(['Escape', 'blur'])(
  'keeps resume and scores when Clear is interrupted by %s',
  (interruption) => {
    render(<ResumeGame />);
    scan();
    const storedBefore = localStorage.getItem('resume-game-session-v2');
    const clear = screen.getByRole('button', { name: 'Clear' });
    clear.focus();
    fireEvent.click(clear);
    const armed = screen.getByRole('button', { name: 'Clear resume and scores?' });
    if (interruption === 'Escape') fireEvent.keyDown(armed, { key: 'Escape' });
    else if (interruption === 'blur') fireEvent.blur(armed);
    else act(() => vi.advanceTimersByTime(4000));

    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument();
    expect(screen.getByLabelText('Paste resume text')).toHaveValue(oldText);
    expect(screen.getByRole('heading', { name: 'Your text, marked' })).toBeVisible();
    expect(localStorage.getItem('resume-game-session-v2')).toBe(storedBefore);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('button', { name: 'Clear resume and scores?' })).toBeInTheDocument();
    expect(localStorage.getItem('resume-game-session-v2')).toBe(storedBefore);
  }
);

it('can clear retained analysis after the resume text has been erased', () => {
  render(<ResumeGame />);
  scan();
  fireEvent.change(screen.getByLabelText('Paste resume text'), { target: { value: '' } });
  expect(screen.getByRole('heading', { name: 'Your text, marked' })).toBeVisible();
  expect(JSON.parse(localStorage.getItem('resume-game-session-v2') ?? 'null').bullets).toHaveLength(
    1
  );

  const clear = screen.getByRole('button', { name: 'Clear' });
  expect(clear).toBeEnabled();
  fireEvent.click(clear);
  expect(screen.getByRole('heading', { name: 'Your text, marked' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Clear resume and scores?' }));
  expect(screen.queryByRole('heading', { name: 'Your text, marked' })).toBeNull();
  const stored = JSON.parse(localStorage.getItem('resume-game-session-v2') ?? 'null');
  expect(stored.bullets).toEqual([]);
  expect(stored.lastAnalyzedAt).toBeNull();
});

it('fills one button at a time: analyze while it is next, the download after', () => {
  render(<ResumeGame />);
  fireEvent.change(screen.getByLabelText('Paste resume text'), { target: { value: oldText } });
  const analyze = () => screen.getByRole('button', { name: 'Analyze resume' });
  const download = () => screen.getByRole('button', { name: 'Download .docx' });
  const variants = () => [analyze(), download()].map((button) => button.dataset.variant);

  expect(variants()).toEqual(['default', 'outline']);
  fireEvent.click(analyze());
  // The scorecard has its own outline download; take the file's.
  const file = screen.getByRole('heading', { name: 'Take it with you' }).closest('section');
  expect(analyze().dataset.variant).toBe('outline');
  expect(file?.querySelector('[data-variant="default"]')).not.toBeNull();
});
