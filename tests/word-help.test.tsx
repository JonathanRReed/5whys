import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import WordHelp from '../src/components/shared/WordHelp';
import { GLOSSARY } from '../src/lib/glossary';

afterEach(cleanup);

it('says a word in the announced region when pressed, and closes on Escape', () => {
  const { container } = render(<WordHelp words={['hook', 'requirement']} />);
  const region = container.querySelector('[aria-live="polite"]');
  expect(region).toHaveTextContent('');
  const hook = screen.getByRole('button', { name: 'hook' });
  fireEvent.click(hook);
  expect(hook).toHaveAttribute('aria-expanded', 'true');
  // The region was there before the press, so the new text is read out.
  expect(container.querySelector('[aria-live="polite"]')).toBe(region);
  expect(region).toHaveTextContent(GLOSSARY.hook.means);
  fireEvent.keyDown(hook, { key: 'Escape' });
  expect(hook).toHaveAttribute('aria-expanded', 'false');
  expect(region).toHaveTextContent('');
});
