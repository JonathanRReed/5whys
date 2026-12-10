import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import DisplayMenu from '../src/components/DisplayMenu';
import { TYPEFACE_STORAGE_KEY } from '../src/lib/typeface';

afterEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.font;
  delete document.documentElement.dataset.theme;
  vi.unstubAllGlobals();
});

const openMenu = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Aa, display settings' }));

it('applies and remembers a typeface, and clears the attribute for the default', () => {
  render(<DisplayMenu />);
  openMenu();
  fireEvent.click(screen.getByRole('radio', { name: 'OpenDyslexic' }));
  expect(document.documentElement.dataset.font).toBe('dyslexic');
  expect(window.localStorage.getItem(TYPEFACE_STORAGE_KEY)).toBe('dyslexic');

  fireEvent.click(screen.getByRole('radio', { name: 'Default' }));
  expect(document.documentElement.dataset.font).toBeUndefined();
  expect(window.localStorage.getItem(TYPEFACE_STORAGE_KEY)).toBe('default');
});

it('picks up the typeface the boot script already applied', () => {
  document.documentElement.dataset.font = 'readable';
  render(<DisplayMenu />);
  openMenu();
  expect(screen.getByRole('radio', { name: 'Readable sans' })).toBeChecked();
});

it('applies and remembers a theme', () => {
  render(<DisplayMenu />);
  openMenu();
  fireEvent.click(screen.getByRole('radio', { name: 'Dawn' }));
  expect(document.documentElement.dataset.theme).toBe('dawn');
  expect(window.localStorage.getItem('career-tools-theme')).toBe('dawn');
});

it('closes on Escape and returns focus to the button', () => {
  render(<DisplayMenu />);
  const button = screen.getByRole('button', { name: 'Aa, display settings' });
  openMenu();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(button).toHaveFocus();
});

it('offers no model download: asks only when opened, and never creates a session', async () => {
  const api = { availability: vi.fn(async () => 'downloadable'), create: vi.fn() };
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('LanguageModel', api);
  render(<DisplayMenu />);
  openMenu();
  expect(api.availability).not.toHaveBeenCalled();

  fireEvent.click(screen.getByText('On-device AI'));
  // The wait covers the lazy import on a busy machine.
  expect(
    await screen.findByText(/This site never downloads one\./, {}, { timeout: 10_000 })
  ).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /download/i })).toBeNull();
  expect(api.create).not.toHaveBeenCalled();
});
