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
  expect(screen.getByText(/New to this\?/)).toBeInTheDocument();
  expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
  expect(loadGuideProgress('resume-game')).toBeNull();
});

it('can skip a step and be ended, and remembers the choice', () => {
  render(<GuideCoach tool="resume-game" />);
  fireEvent.click(screen.getByRole('radio', { name: /^Guide/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Skip this step' }));
  expect(screen.getByRole('complementary', { name: 'Guide' })).toHaveTextContent('Step 2 of 4');
  fireEvent.click(screen.getByRole('button', { name: 'End guide' }));
  expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
  expect(loadGuideProgress('resume-game')?.mode).toBe('free');
  expect(screen.getByText(/working on your own/)).toBeInTheDocument();
});
