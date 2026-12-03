import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HomeSpecimen from '../src/components/HomeSpecimen';
import { useFeatureFailure } from '../src/lib/lazy-feature';

// Offline: the parser chunk cannot be fetched.
vi.mock('../src/lib/posting', async () => {
  throw new Error('Failed to fetch dynamically imported module');
});

function Banner() {
  const message = useFeatureFailure();
  return message ? <p data-testid="banner">{message}</p> : null;
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

describe('warming the parser on the home page while offline', () => {
  it('stays silent on hover and focus, and reports only a press', async () => {
    render(
      <>
        <Banner />
        <HomeSpecimen />
      </>
    );
    const button = await screen.findByRole('button', { name: 'Decode this posting' });
    fireEvent.pointerEnter(button);
    fireEvent.focus(button);
    fireEvent.pointerDown(button);
    await settle();
    expect(screen.queryByTestId('banner')).toBeNull();
    fireEvent.click(button);
    await settle();
    expect(screen.getByTestId('banner')).toBeInTheDocument();
  });
});
