import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import BeforeAfter from '../src/components/resume-game/BeforeAfter';
import ProofLine from '../src/components/resume-game/ProofLine';
import { createBulletRecord } from '../src/lib/resume-game';
import { scoreParts } from '../src/lib/resume-game/scoring';

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

it('renders a resume pasted on one long line without allocating a word matrix', () => {
  const original = `Organized ${'campus '.repeat(8399)}collections.`;
  const current = original.replace('Organized', 'Cataloged');
  const parts = scoreParts(current);
  const from = Array.from;
  vi.spyOn(Array, 'from').mockImplementation((...args) => {
    if ('length' in Object(args[0]) && (args[0] as ArrayLike<unknown>).length === 8402) {
      throw new Error('Allocated the long word matrix');
    }
    return Reflect.apply(from, Array, args);
  });

  const { rerender } = render(
    <ProofLine original={original} current={original} parts={scoreParts(original)} />
  );
  expect(screen.getByTestId('line-as-written')).toBeVisible();
  rerender(<ProofLine original={original} current={current} parts={parts} />);
  const proof = screen.getByTestId('proof-line');
  expect(proof).toBeVisible();
  expect(screen.getByRole('textbox', { name: 'As written' })).toHaveValue(original);
  expect(screen.getByRole('textbox', { name: 'Your line now' })).toHaveValue(current);
  expect(proof.querySelector('del, ins')).toBeNull();

  const bullet = createBulletRecord(original, 0);
  render(<BeforeAfter bullets={[{ ...bullet, improved: current }]} />);
  expect(screen.getByRole('textbox', { name: 'Before' })).toHaveValue(original);
  expect(screen.getByRole('textbox', { name: 'After' })).toHaveValue(current);
});

it('draws a bracket once, not again on each key typed in its word', () => {
  const original = 'Helped at the library desk';
  const typing = 'Organized returns for the librar';
  const typed = `${typing}y`;
  const lastBracket = () =>
    [...screen.getByTestId('proof-line').querySelectorAll('[data-bracket="work"]')].at(-1);

  const { rerender } = render(
    <ProofLine original={original} current={typing} parts={scoreParts(typing)} />
  );
  const drawn = lastBracket();
  expect(drawn).toBeDefined();
  rerender(<ProofLine original={original} current={typed} parts={scoreParts(typed)} />);
  expect(lastBracket()).toBe(drawn);
});
