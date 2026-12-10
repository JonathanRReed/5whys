import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { computeSynthesis } from '../src/components/career-5whys/shared';
import WhyTaproot from '../src/components/career-5whys/WhyTaproot';

afterEach(cleanup);

const root = (chain: string[], sequentialCount: number) => (
  <WhyTaproot chain={chain} sequentialCount={sequentialCount} grown={new Set()} why="" />
);

it.each([
  [0, ['Current step', 'Pending', 'Pending', 'Pending', 'Pending']],
  [2, ['Completed', 'Completed', 'Current step', 'Pending', 'Pending']],
  [5, ['Completed', 'Completed', 'Completed', 'Completed', 'Completed']],
] as const)('exposes depth status after %i sequential answers', (sequentialCount, statuses) => {
  const responses = Array.from({ length: 5 }, (_, index) =>
    index < sequentialCount ? `Answer ${index + 1}` : ''
  );
  render(root(responses.slice(0, sequentialCount), sequentialCount));

  expect(screen.getAllByRole('img')).toHaveLength(5);
  statuses.forEach((status, index) => {
    const indicator = screen.getByRole('img', { name: `Depth ${index + 1}: ${status}` });
    expect(indicator).toHaveTextContent(String(index + 1));
    expect(indicator).not.toHaveAttribute('tabindex');
    if (status === 'Current step') {
      expect(indicator).toHaveAttribute('aria-current', 'step');
    } else {
      expect(indicator).not.toHaveAttribute('aria-current');
    }
  });
});

it.each([
  { name: 'empty responses', responses: [], currentDepth: 1 },
  { name: 'whitespace-only first answer', responses: [' \t\n', 'A later answer'], currentDepth: 1 },
  {
    name: 'a gap before later answers',
    responses: ['My first answer', '', 'A later answer'],
    currentDepth: 2,
  },
])('keeps later answers pending for $name', ({ responses, currentDepth }) => {
  const { chain, sequentialCount } = computeSynthesis(responses, 'Teaching', 'career');
  render(root(chain, sequentialCount));

  expect(screen.getByRole('img', { name: `Depth ${currentDepth}: Current step` })).toHaveAttribute(
    'aria-current',
    'step'
  );
  expect(screen.getByRole('img', { name: 'Depth 3: Pending' })).not.toHaveAttribute('aria-current');
  expect(screen.getAllByRole('img', { current: 'step' })).toHaveLength(1);
});

it('labels a node only with words the chain has accepted', () => {
  render(root(['I like the lab days'], 1));
  expect(screen.getByText('I like the lab days')).toBeInTheDocument();
  expect(screen.queryByText('Your why')).toBeNull();
});
