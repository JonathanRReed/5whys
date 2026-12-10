/** A story can be saved before its skill is chosen; the skill is picked on the way into a packet. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import InterviewGlowUpWorkspace from '../src/components/interview-glow-up/InterviewGlowUpWorkspace';
import { ReadinessPips } from '../src/components/interview-glow-up/StoryMarks';
import {
  createDefaultData,
  loadData,
  packStoryWithSkill,
  type Story,
} from '../src/lib/glowup-store';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

it('opens an empty story from the landing link, writes nothing, then saves it with no skill', async () => {
  window.history.replaceState(null, '', '/interview-glow-up/workspace/?tab=stories&new=1');
  const setItem = vi.spyOn(Storage.prototype, 'setItem');
  render(<InterviewGlowUpWorkspace />);

  const play = await screen.findByLabelText(/What you did/);
  expect(window.location.search).not.toContain('new=1');
  expect(setItem).not.toHaveBeenCalled();

  fireEvent.change(play, { target: { value: 'I rebuilt the sign-up sheet for the pantry.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save story' }));
  expect(screen.getByText('No skill yet')).toBeInTheDocument();
  await vi.waitFor(() => expect(loadData().stories).toHaveLength(1));
  expect(loadData().stories[0].primarySkillId).toBe('');
});

const story: Story = {
  id: 's',
  primarySkillId: '',
  otherSkillIds: [],
  trigger: 'Pantry sheet',
  hook: '',
  proofSnippet: '',
  play: 'I rebuilt the sign-up sheet.',
  proof: '',
  confidence: 30,
  readiness: 'rough',
  questionPrompts: [],
  tags: [],
  createdAt: 1,
  updatedAt: 1,
};

it('gives the story its skill as it goes into the packet, once', () => {
  const data = {
    ...createDefaultData(),
    stories: [story],
    packets: [
      {
        id: 'p',
        roleId: 'r',
        mode: 'prep' as const,
        topStoryIds: [],
        customQuestions: [],
        notes: '',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  };
  const packed = packStoryWithSkill(data, 'p', 's', 'scheduling');
  expect(packed.stories[0].primarySkillId).toBe('scheduling');
  expect(packed.packets[0].topStoryIds).toEqual(['s']);
  // A second pick must not toggle it back out.
  expect(packStoryWithSkill(packed, 'p', 's', 'scheduling').packets[0].topStoryIds).toEqual(['s']);
});

it.each([
  [{ readiness: 'rough' as const }, '1', 'Rough'],
  [{ readiness: 'solid' as const }, '2', 'Solid'],
  [{ readiness: 'rehearsed' as const }, '3', 'Rehearsed'],
  [{ readiness: 'rehearsed' as const, play: 'idk' }, '0', 'Not written yet'],
])('fills pips from the readiness rules: %o', (over, filled, label) => {
  const { container } = render(<ReadinessPips story={{ ...story, ...over }} />);
  expect(container.querySelector('[data-pips]')).toHaveAttribute('data-pips', filled);
  expect(container).toHaveTextContent(label);
  expect(container.textContent).not.toContain('%');
});
