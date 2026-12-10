/**
 * The Desk starts from a posting. Nothing is saved until the visitor says so,
 * and a decode that fails keeps their text and can be tried again.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ApplicationDesk from '../src/components/application-desk/ApplicationDesk';
import { readPosting } from '../src/components/application-desk/decode';
import { APPLICATIONS_KEY } from '../src/lib/applications';
import { forgetDeskDrafts } from '../src/lib/desk-drafts';
import { POSTING_HANDOFF_KEY } from '../src/lib/posting-handoff';

vi.mock('../src/components/application-desk/decode', async (original) => {
  const real = await original<typeof import('../src/components/application-desk/decode')>();
  return { ...real, readPosting: vi.fn(real.readPosting) };
});

const POSTING = 'Front Desk Assistant\n\nRequirements\n• Comfortable answering phones';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  forgetDeskDrafts();
  window.history.replaceState(null, '', '/application/');
});
afterEach(cleanup);

describe('starting from a posting', () => {
  it('keeps the text and offers another try when the decode fails', async () => {
    vi.mocked(readPosting).mockRejectedValueOnce(new DOMException('slow', 'TimeoutError'));
    render(<ApplicationDesk />);
    const box = await screen.findByLabelText('Job description');
    fireEvent.change(box, { target: { value: POSTING } });
    fireEvent.click(screen.getByRole('button', { name: 'Decode the posting' }));
    expect(await screen.findByText(/Could not decode the posting/)).toBeInTheDocument();
    expect(box).toHaveValue(POSTING);

    fireEvent.click(screen.getByRole('button', { name: 'Decode the posting' }));
    expect(await screen.findByLabelText('Role')).toHaveValue('Front Desk Assistant');
    expect(localStorage.getItem(APPLICATIONS_KEY)).toBeNull();
  });

  it('opens a posting carried from the homepage, and keeps it in the tab until started', async () => {
    sessionStorage.setItem(POSTING_HANDOFF_KEY, POSTING);
    render(<ApplicationDesk />);
    expect(await screen.findByLabelText('Role')).toHaveValue('Front Desk Assistant');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.getItem(POSTING_HANDOFF_KEY)).toBe(POSTING);

    fireEvent.click(screen.getByRole('button', { name: 'Start this application' }));
    await waitFor(() => expect(sessionStorage.getItem(POSTING_HANDOFF_KEY)).toBeNull());
    expect(screen.getByTestId('posting-specimen')).toHaveTextContent('answering phones');
  });

  it('keeps a pasted posting on a job started by name', async () => {
    render(<ApplicationDesk />);
    fireEvent.change(await screen.findByLabelText('Job description'), {
      target: { value: POSTING },
    });
    fireEvent.click(screen.getByRole('button', { name: 'No posting yet? Name the job' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start this application' }));
    expect(await screen.findByLabelText('Job description')).toHaveValue(POSTING);
  });
});
