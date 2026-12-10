import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import HistoryPanel from '../src/components/career-5whys/HistoryPanel';
import { snapshotKey, type WhySnapshot } from '../src/components/career-5whys/shared';

afterEach(() => {
  cleanup();
});

const snapshot = (id: string, timestamp = '2026-10-24T12:30:15.000Z'): WhySnapshot => ({
  id,
  timestamp,
  track: 'career',
  topic: 'Engineering',
  whyStatement: 'Build useful tools.',
  rootReason: 'Private root reason',
  nextStep: 'Private next step',
  responses: ['Private answer', '', '', '', ''],
  updatedAt: timestamp,
  version: 3,
});

function panelProps(history: WhySnapshot[]) {
  return {
    history,
    historyKey: JSON.stringify(history.map(snapshotKey)),
    historyLimit: 12,
    historyIsFull: false,
    historyError: null,
    hasWork: false,
    pendingLimit: null,
    onCancelLimit: vi.fn(),
    onExportOpen: vi.fn(),
    onLimitChange: vi.fn(),
    onExportHistory: vi.fn(),
    onClearHistory: vi.fn(),
    onRestoreSnapshot: vi.fn(),
    onExportSnapshot: vi.fn(),
    onDeleteSnapshot: vi.fn(),
  };
}

/** The list sits behind its heading until the visitor opens it. */
const openHistory = () => fireEvent.click(screen.getByText('Saved snapshots'));

it('distinguishes actual visible records even when topics and saved minutes or timestamps match', () => {
  const history = [
    snapshot('private-one'),
    snapshot('private-two', '2026-10-24T12:30:45.000Z'),
    snapshot('private-three', '2026-10-24T12:30:45.000Z'),
  ];
  const props = panelProps(history);
  render(<HistoryPanel {...props} />);
  expect(screen.getByText(/Snapshot 1 of 3/)).not.toBeVisible();
  openHistory();

  for (const action of ['Load', 'Export', 'Delete']) {
    const buttons = screen.getAllByRole('button', { name: new RegExp(`^${action} snapshot:`) });
    expect(buttons).toHaveLength(3);
    expect(new Set(buttons.map((button) => button.getAttribute('aria-label'))).size).toBe(3);
    for (const [index, button] of buttons.entries()) {
      expect(button).toHaveAccessibleName(new RegExp(`snapshot ${index + 1} of 3`));
      expect(screen.getByText(new RegExp(`Snapshot ${index + 1} of 3`))).toBeVisible();
    }
  }

  fireEvent.click(screen.getByRole('button', { name: /^Load snapshot: .*snapshot 2 of 3/ }));
  expect(props.onRestoreSnapshot).toHaveBeenCalledExactlyOnceWith(history[1]);
  fireEvent.click(screen.getByRole('button', { name: /^Export snapshot: .*snapshot 3 of 3/ }));
  expect(props.onExportSnapshot).toHaveBeenCalledExactlyOnceWith(history[2]);
  const target = screen.getByRole('button', { name: /^Delete snapshot: .*snapshot 2 of 3/ });
  const restingName = target.getAttribute('aria-label');
  fireEvent.click(target);
  expect(target).toHaveAccessibleName(`${restingName}?`);
  expect(target).toHaveTextContent(`${restingName}?`);
  expect(props.onDeleteSnapshot).not.toHaveBeenCalled();
  fireEvent.click(target);
  expect(props.onDeleteSnapshot).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: 'private-two' })
  );
});

it('keeps untitled and legacy timestamp fallbacks in resting and armed names', () => {
  const props = panelProps([{ ...snapshot('private-id', 'legacy time'), topic: '' }]);
  render(<HistoryPanel {...props} />);
  const name = 'Delete snapshot: Untitled session (legacy time, snapshot 1 of 1)';
  const button = screen.getByRole('button', { name });
  fireEvent.click(button);
  expect(button).toHaveAccessibleName(`${name}?`);
  expect(props.onDeleteSnapshot).not.toHaveBeenCalled();
});

it('keeps an armed target bound to its record when another visible snapshot is removed', () => {
  const first = snapshot('private-one');
  const second = snapshot('private-two');
  const props = panelProps([first, second]);
  const { rerender } = render(<HistoryPanel {...props} />);
  openHistory();
  fireEvent.click(screen.getByRole('button', { name: /^Delete snapshot: .*snapshot 2 of 2/ }));
  rerender(<HistoryPanel {...props} history={[second]} />);
  const target = screen.getByRole('button', {
    name: /^Delete snapshot: Engineering \(.+, snapshot 1 of 1\)\?$/,
  });
  expect(screen.getByText(/Snapshot 1 of 1/)).toBeVisible();
  fireEvent.click(target);
  expect(props.onDeleteSnapshot).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: 'private-two' })
  );
});

it('opens itself when there is a question or a failure to show', () => {
  const props = panelProps([snapshot('private-one')]);
  const { rerender } = render(<HistoryPanel {...props} />);
  rerender(<HistoryPanel {...props} historyError="Could not save the snapshot history." />);
  expect(screen.getByRole('alert')).toBeVisible();
});
