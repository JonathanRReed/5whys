import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const { listeners, applyUpdate } = vi.hoisted(() => ({
  listeners: [] as ((status: string) => void)[],
  applyUpdate: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../src/lib/offline', () => ({
  subscribe: (listener: (status: string) => void) => {
    listeners.push(listener);
    listener('ready');
    return () => undefined;
  },
  applyUpdate,
}));

import UpdateNotice from '../src/components/UpdateNotice';

afterEach(() => {
  listeners.length = 0;
  applyUpdate.mockClear();
});

it('stays silent until an update is waiting, then never reloads on its own', async () => {
  render(<UpdateNotice />);
  await vi.waitFor(() => expect(listeners.length).toBe(1));
  expect(screen.queryByRole('status')).toBeNull();

  fireEvent.click(document.body);
  listeners[0]('update-waiting');
  expect(await screen.findByRole('status')).toHaveTextContent(
    'A new version of the studio is ready'
  );
  expect(applyUpdate).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Update now' }));
  await vi.waitFor(() => expect(applyUpdate).toHaveBeenCalledTimes(1));
});

it('acknowledges a slow update, blocks repeat presses, and offers retry after timeout', async () => {
  let timeout: (reason: unknown) => void = () => {};
  applyUpdate.mockReturnValueOnce(
    new Promise((_, reject) => {
      timeout = reject;
    })
  );
  render(<UpdateNotice />);
  act(() => listeners[0]('update-waiting'));
  fireEvent.click(screen.getByRole('button', { name: 'Update now' }));
  const busy = screen.getByRole('button', { name: 'Updating' });
  expect(busy).toBeDisabled();
  fireEvent.click(busy);
  expect(applyUpdate).toHaveBeenCalledTimes(1);
  await act(async () => timeout(new DOMException('Timed out', 'TimeoutError')));
  expect(screen.getByRole('status')).toHaveTextContent('The update did not finish.');
  expect(screen.getByRole('button', { name: 'Update now' })).toBeEnabled();
});
