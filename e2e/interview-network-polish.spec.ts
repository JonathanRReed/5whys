import { expect, type Page, test } from '@playwright/test';
import { waitForHydration } from './helpers';

const story = (id: string, trigger: string) => ({
  id,
  createdAt: 1,
  updatedAt: 1,
  primarySkillId: 'communication',
  otherSkillIds: [],
  trigger,
  hook: 'Volunteers kept missing shifts at the campus pantry.',
  play: 'I moved sign-ups to one form and sent a reminder the day before each shift.',
  proof: 'Missed shifts dropped from 5 a week to 1.',
  proofSnippet: '',
  confidence: 70,
  questionPrompts: [],
  tags: [],
});

/** A decoded role with two packed stories and something for the HUD's side column. */
async function openWorkspace(page: Page, tab: string) {
  const data = {
    version: 1,
    roles: [
      {
        id: 'role',
        jobTitle: 'Library aide',
        company: 'City Library',
        rawJdText: '',
        bullets: [],
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    stories: [story('one', 'Pantry sign-up fix'), story('two', 'Group project rescue')],
    packets: [
      {
        id: 'packet',
        roleId: 'role',
        mode: 'prep',
        topStoryIds: ['one', 'two'],
        customQuestions: ['What would a good first month look like?'],
        notes: '',
        panicAnswer: 'The pantry sign-up fix.',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    currentRoleId: 'role',
    currentPacketId: 'packet',
  };
  await page.addInitScript(
    (saved) => localStorage.setItem('interview-glow-up-data', saved),
    JSON.stringify(data)
  );
  await page.goto(`/interview-glow-up/workspace/?tab=${tab}`);
  await waitForHydration(page);
}

test('an armed delete is drawn as a delete, not left as quiet as it was', async ({ page }) => {
  await openWorkspace(page, 'vault');
  const background = (name: string) =>
    page
      .getByRole('button', { name })
      .evaluate((button) => getComputedStyle(button).backgroundColor);
  const resting = 'Delete story: Pantry sign-up fix';
  expect(await background(resting)).toBe('rgba(0, 0, 0, 0)');
  await page.getByRole('button', { name: resting }).click();
  await expect.poll(() => background('Delete for good?')).not.toBe('rgba(0, 0, 0, 0)');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the cheat sheet gives the stories the whole screen and scrolls as one column', async ({
    page,
  }) => {
    await openWorkspace(page, 'stories');
    await page.getByRole('button', { name: 'Open the cheat sheet (HUD)' }).click();
    const dialog = page.getByRole('dialog');
    const body = dialog.getByTestId('hud-body');
    // Most of the screen is the sheet, not a strip left over above the side column.
    expect((await body.boundingBox())?.height).toBeGreaterThan(500);
    const questions = dialog.getByRole('heading', { name: 'Questions to ask them' });
    await expect(questions).not.toBeInViewport();
    await body.evaluate((node) => node.scrollTo(0, node.scrollHeight));
    await expect(questions).toBeInViewport();
    // The fallback story opens at the top, so it must come back into view.
    await dialog.getByRole('button', { name: /fallback story/ }).click();
    await expect(dialog.getByText('The pantry sign-up fix.')).toBeInViewport();
  });
});
