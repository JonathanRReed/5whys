import { expect, test } from '@playwright/test';
import {
  blockWrite,
  injectWriteFailure,
  readStorage,
  useStudentProfile,
  waitForHydration,
} from './helpers';

const ANSWERS = [
  'Not the memorization, the part where a tiny mechanism explains a huge visible thing.',
  'Chemistry has mechanisms too but I do not care until it connects to a living thing.',
  'Tenth grade, when a doctor drew the dopamine pathway on a napkin for my grandmother.',
  'I need work that turns confusing scary things into explanations people can act on.',
  'A path fits if I can trace a line from mechanism to a person. Bench work probably does not.',
];

test('rotating a full history in another tab cancels an armed limit change', async ({
  page,
  context,
}) => {
  const entries = Array.from({ length: 12 }, (_, index) => ({
    id: `snapshot-${index}`,
    timestamp: '2026-11-18T12:00:00Z',
    topic: `Reflection ${index}`,
  }));
  await page.goto('/career/');
  await waitForHydration(page);
  const other = await context.newPage();
  await other.goto('/about/');
  await other.evaluate((entries) => {
    localStorage.setItem('career-why-history', JSON.stringify(entries));
  }, entries);

  await page.getByText('Saved snapshots').click();
  const limit = page.locator('#history-limit');
  await limit.click();
  await page.getByRole('option', { name: '6', exact: true }).click();
  const armed = page.getByRole('button', { name: 'Delete the oldest 6 snapshots?' });
  await expect(armed).toBeVisible();

  const rotated = [
    { ...entries[0], id: 'replacement', topic: 'New reflection' },
    ...entries.slice(0, -1),
  ];
  await other.evaluate((entries) => {
    localStorage.setItem('career-why-history', JSON.stringify(entries));
  }, rotated);
  await expect(page.getByText('New reflection', { exact: true })).toBeVisible();
  await expect(armed).toHaveCount(0);
  expect(JSON.parse((await readStorage(page, 'career-why-history')) ?? '[]')).toEqual(rotated);
  await expect(limit).toHaveText('12');

  await limit.click();
  await page.getByRole('option', { name: '6', exact: true }).click();
  await expect(limit).toBeFocused();
  await armed.press('Enter');
  await expect(limit).toHaveText('6');
  expect(
    JSON.parse((await readStorage(page, 'career-why-history')) ?? '[]').map(
      (entry: { id: string }) => entry.id
    )
  ).toEqual(rotated.slice(0, 6).map((entry) => entry.id));
});

test('a student completes five whys and leaves with a statement and a next step', async ({
  page,
}) => {
  await useStudentProfile(page);
  await page.goto('/career/');
  await waitForHydration(page);

  await expect(page.getByRole('button', { name: /Interest Path/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  await page.locator('#career-topic').fill('I want to work in biology');
  await expect(page.locator('#career-topic-reads-as')).toContainText('biology');

  const answers = page.locator('textarea');
  for (let i = 0; i < ANSWERS.length; i += 1) {
    await answers.nth(i).fill(ANSWERS[i]);
  }

  await expect(page.getByText('You started with "I want to work in biology"')).toBeVisible();
  await expect(page.getByText(/Find one person who turned biology into work/)).toBeVisible();

  await page.getByRole('button', { name: 'Save snapshot' }).click();
  const history = JSON.parse((await readStorage(page, 'career-why-history')) ?? '[]');
  expect(history).toHaveLength(1);
  expect(history[0].version).toBe(3);
  expect(history[0].rootReason).toBe(
    'A path fits if I can trace a line from mechanism to a person.'
  );
  expect(history[0].nextStep).toMatch(/biology/);
});

test('a burst saves one snapshot and does not confirm a destructive action', async ({ page }) => {
  await page.goto('/career/');
  await waitForHydration(page);
  const topic = page.locator('#career-topic');
  await topic.fill('Work in biology');
  for (const [index, answer] of ANSWERS.entries())
    await page.locator('textarea').nth(index).fill(answer);

  await page.getByRole('button', { name: 'Save snapshot' }).dblclick();
  expect(JSON.parse((await readStorage(page, 'career-why-history')) ?? '[]')).toHaveLength(1);
  await page.getByText('Saved snapshots').click();
  const clear = page.getByRole('button', { name: 'Clear history' });
  const armed = page.getByRole('button', { name: 'Delete the snapshot?' });
  await clear.dblclick();
  await expect(armed).toBeVisible();
  expect(JSON.parse((await readStorage(page, 'career-why-history')) ?? '[]')).toHaveLength(1);
  await armed.press('Escape');

  await clear.focus();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(armed).toBeVisible();
  expect(JSON.parse((await readStorage(page, 'career-why-history')) ?? '[]')).toHaveLength(1);
  await armed.press('Enter');
  await expect(clear).toHaveCount(0);
  await expect(page.locator('#history-limit')).toBeFocused();
});

test('reducing the snapshot limit and replacing an open draft both ask first', async ({ page }) => {
  await page.addInitScript(() => {
    const timestamp = '2026-11-18T12:00:00Z';
    localStorage.setItem('career-why-history-limit', '12');
    localStorage.setItem(
      'career-why-history',
      JSON.stringify(
        Array.from({ length: 12 }, (_, index) => ({
          id: `test-${index}`,
          timestamp,
          topic: `Saved reflection ${index + 1}`,
          track: 'interest',
        }))
      )
    );
  });
  await page.goto('/career/');
  await waitForHydration(page);
  const topic = page.locator('#career-topic');
  await topic.fill('An unfinished reflection');
  await page.getByText('Saved snapshots').click();
  const select = page.locator('#history-limit');
  await select.click();
  await page.getByRole('option', { name: '6', exact: true }).click();
  await expect(select).toHaveText('12');
  expect(JSON.parse((await readStorage(page, 'career-why-history')) ?? '[]')).toHaveLength(12);
  await page.getByRole('button', { name: 'Delete the oldest 6 snapshots?' }).press('Enter');
  await expect(select).toHaveText('6');
  expect(JSON.parse((await readStorage(page, 'career-why-history')) ?? '[]')).toHaveLength(6);
  await expect(page.getByText('Saved reflection 6', { exact: true })).toBeVisible();
  await expect(page.getByText('Saved reflection 7', { exact: true })).toHaveCount(0);

  const load = page.getByRole('button', { name: /^Load snapshot: Saved reflection 1 \(/ });
  await load.click();
  await expect(topic).toHaveValue('An unfinished reflection');
  await page.getByRole('button', { name: 'Load and replace the open reflection?' }).press('Escape');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export open reflection' }).click(),
  ]);
  expect(download.suggestedFilename()).toContain('an-unfinished-reflection');
  await load.click();
  await page.getByRole('button', { name: 'Load and replace the open reflection?' }).press('Enter');
  await expect(topic).toHaveValue('Saved reflection 1');
});

test('a snapshot write failure stays visible until a retry succeeds', async ({ page }) => {
  await injectWriteFailure(page);
  await page.clock.install();
  await page.goto('/career/');
  await waitForHydration(page);
  await page.locator('#career-topic').fill('Work in biology');
  for (const [index, answer] of ANSWERS.entries())
    await page.locator('textarea').nth(index).fill(answer);

  await blockWrite(page, 'career-why-history');
  const save = page.getByRole('button', { name: 'Save snapshot' });
  await save.click();
  const failure = page
    .getByRole('alert')
    .filter({ hasText: 'Could not save the snapshot history' });
  await expect(failure).toBeVisible();
  await page.clock.fastForward(4000);
  await expect(failure).toBeVisible();
  expect(await readStorage(page, 'career-why-history')).toBeNull();
  await page.getByText('Saved snapshots').click();
  await page.locator('#history-limit').click();
  await page.getByRole('option', { name: '24', exact: true }).click();
  await expect(page.locator('#history-limit')).toHaveText('24');
  await expect(failure).toBeVisible();
  await blockWrite(page, null);
  await save.click();
  await expect(failure).toHaveCount(0);
  await expect(page.getByText('Saved to local dashboard', { exact: true }).last()).toBeVisible();
});
