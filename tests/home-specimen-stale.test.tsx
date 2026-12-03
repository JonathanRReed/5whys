import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HomeSpecimen from '../src/components/HomeSpecimen';

// The parser chunk arrives only when the test lets it.
const gate = vi.hoisted(() => {
  let release = () => {};
  const loaded = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { loaded, release: () => release() };
});
vi.mock('../src/lib/posting', async (importOriginal) => {
  await gate.loaded;
  return importOriginal();
});

describe('the home posting sample while the parser loads', () => {
  it('drops a decode whose sample changed before the parser arrived', async () => {
    render(<HomeSpecimen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Decode this posting' }));
    fireEvent.click(screen.getByRole('radio', { name: 'A coordinator role' }));
    await act(async () => {
      gate.release();
      await import('../src/lib/posting');
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByRole('button', { name: 'Put it back' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'A coordinator role' })).toBeChecked();
    // A press for the text that is there now decodes it.
    fireEvent.click(screen.getByRole('button', { name: 'Decode this posting' }));
    expect(await screen.findByRole('button', { name: 'Put it back' })).toBeInTheDocument();
    expect(document.body).toHaveTextContent('Experience working with vendors');
  });
});
