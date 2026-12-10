import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import GuideCoach from '../src/components/shared/GuideCoach';
import { loadGuideProgress } from '../src/lib/guide';

afterEach(() => {
  // Unmount first: the coach lives in a portal on <body>.
  cleanup();
  window.localStorage.clear();
  document.body.innerHTML = '';
});

it('offers the guide and stays out of the way until asked', () => {
  render(<GuideCoach tool="resume-game" />);
  expect(screen.getByText(/New here\? Walk through it in 4 steps\./)).toBeInTheDocument();
  expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
  expect(loadGuideProgress('resume-game')).toBeNull();
});

it('can skip a step and be ended, and remembers the choice', () => {
  render(<GuideCoach tool="resume-game" />);
  fireEvent.click(screen.getByRole('button', { name: 'Guide me' }));
  fireEvent.click(screen.getByRole('button', { name: 'Skip this step' }));
  expect(screen.getByRole('complementary', { name: 'Guide' })).toHaveTextContent('Step 2 of 4');
  fireEvent.click(screen.getByRole('button', { name: 'End guide' }));
  expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
  expect(loadGuideProgress('resume-game')?.mode).toBe('free');
  expect(screen.getByRole('switch', { name: 'Guide' })).not.toBeChecked();
  expect(screen.queryByRole('button', { name: 'Guide me' })).toBeNull();
});

it.each(['guided', 'free'] as const)(
  'honours an offer pressed before it had loaded: %s',
  (choice) => {
    // The header's inline script leaves the press here for the guide to find.
    const header = document.createElement('div');
    header.dataset.guideQueued = choice;
    document.body.append(header);
    render(<GuideCoach tool="resume-game" />, { container: header });
    expect(loadGuideProgress('resume-game')?.mode).toBe(choice);
    expect(screen.queryByRole('button', { name: 'Guide me' })).toBeNull();
    expect(screen.queryAllByRole('complementary', { name: 'Guide' })).toHaveLength(
      choice === 'guided' ? 1 : 0
    );
  }
);
