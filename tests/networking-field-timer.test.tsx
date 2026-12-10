import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import NetworkingPractice from '../src/components/NetworkingPractice';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const words = (count: number) => Array.from({ length: count }, () => 'word').join(' ');
const draftBox = () => screen.getByRole('textbox', { name: 'Draft' });
const filled = () =>
  screen.getAllByRole('button').filter((button) => button.dataset.variant === 'default');

function rateAllFour() {
  for (const group of screen.getAllByRole('radiogroup')) {
    fireEvent.click(within(group).getByRole('radio', { name: '4' }));
  }
}

it('marks where the draft ends on the ring, and never points past the end', () => {
  render(<NetworkingPractice />);
  fireEvent.click(screen.getByRole('radio', { name: '30s: Career fair, a line behind you' }));
  expect(screen.queryByTestId('draft-tick')).toBeNull();
  expect(screen.queryByTestId('draft-pace')).toBeNull();

  // 35 words at 140 a minute is 15 seconds, half of a 30 second rep.
  fireEvent.change(draftBox(), { target: { value: words(35) } });
  expect(screen.getByTestId('draft-tick')).toHaveAttribute('transform', 'rotate(180 50 50)');
  expect(screen.getByTestId('draft-pace')).toHaveTextContent('about 15s aloud');

  fireEvent.change(draftBox(), { target: { value: words(140) } });
  expect(screen.queryByTestId('draft-tick')).toBeNull();
  expect(screen.getByTestId('draft-pace')).toHaveTextContent(
    'about 60s aloud, longer than this rep'
  );
});

it('fills one button at a time: Start until the rep is rated, then Save', () => {
  render(<NetworkingPractice />);
  fireEvent.change(draftBox(), { target: { value: words(20) } });
  expect(filled().map((button) => button.textContent)).toEqual(['Start']);

  rateAllFour();
  expect(filled().map((button) => button.textContent)).toEqual(['Save this rep']);

  // A running clock is not a moment to save, and Start has become "Running".
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  expect(filled()).toEqual([]);
});

it('pins a stopped rep as an unsaved slip, and writes nothing until it is saved', async () => {
  render(<NetworkingPractice />);
  fireEvent.change(draftBox(), { target: { value: words(20) } });
  expect(screen.queryByText('Your reps side by side')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  await new Promise((resolve) => setTimeout(resolve, 1300));
  fireEvent.click(screen.getByRole('button', { name: /Pause/ }));
  const strip = screen.getByRole('region', { name: 'Your reps side by side' });
  expect(within(strip).getByText('Not saved yet')).toBeInTheDocument();
  expect(within(strip).getByText('0:01')).toBeInTheDocument();
  expect(localStorage.getItem('networking-practice-sessions')).toBeNull();

  rateAllFour();
  fireEvent.click(screen.getByRole('button', { name: 'Save this rep' }));
  expect(within(strip).queryByText('Not saved yet')).toBeNull();
  expect(within(strip).getByText('Saved')).toBeInTheDocument();
});
