import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { nameTheJob, useStudentProfile, waitForHydration } from './helpers';

const resume = readFileSync(
  new URL('../tests/fixtures/postings/student-resume.txt', import.meta.url),
  'utf8'
);
const posting = readFileSync(
  new URL('../tests/fixtures/postings/student-internship.txt', import.meta.url),
  'utf8'
);

test('a posting is pasted once and worked through the desk, and it survives a reload', async ({
  page,
}) => {
  await useStudentProfile(page);
  await page.goto('/application/');
  await waitForHydration(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await nameTheJob(page);
  await page.getByLabel('Role').fill('Data Analytics Intern');
  await page.getByLabel('Company or organization').fill('Larkspur Transit Authority');
  await page.getByRole('button', { name: 'Start this application' }).click();

  // Posting: decoded into requirements that stay next to their sentence.
  await page.getByLabel('Job description').fill(posting);
  await page.getByRole('button', { name: 'Decode the posting' }).click();
  const specimen = page.getByTestId('posting-specimen');
  await expect(specimen.locator('mark').first()).toBeVisible();
  await expect(page.getByTestId('posting-count')).toContainText('0 confirmed');
  await expect(page.getByRole('heading', { name: 'Worth asking about' })).toBeVisible();
  await page.getByRole('button', { name: /^Confirm the required and preferred ones/ }).click();
  await expect(page.getByTestId('posting-count')).not.toContainText('0 confirmed');

  // Qualifications: one row per confirmed requirement, and a dated step.
  await page.getByRole('tab', { name: /Qualifications/ }).click();
  await page.getByRole('radio', { name: 'Have it' }).first().check();
  await page.getByLabel('Next step').fill('Finish the SQL course project');
  await page.getByLabel('Do it by').fill('2027-01-15');
  await page.getByRole('button', { name: 'Add step' }).click();
  await expect(
    page.getByRole('checkbox', { name: 'Done: Finish the SQL course project' })
  ).toBeVisible();

  // Letter: the generic opener is flagged, a specific one is not.
  await page.getByRole('tab', { name: /Letter/ }).click();
  const hook = page.getByLabel(/Name the role with a hook/);
  await hook.fill('I am writing to apply for the Data Analytics Intern position.');
  await expect(page.getByText('This opens the way most letters do.')).toBeVisible();
  await hook.fill(
    'Last spring I cleaned three semesters of survey data for my capstone, and I would like to do that work as Data Analytics Intern at Larkspur Transit Authority.'
  );
  await expect(page.getByText('This opens the way most letters do.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Write the three messages' }).click();
  await expect(page.getByLabel('LinkedIn message')).toHaveValue(/Larkspur Transit Authority/);
  await expect(page.getByText('From the built-in rules').first()).toBeVisible();

  // Before you send: computed from the letter, never guessed.
  await page.getByRole('tab', { name: /Before you send/ }).click();
  await expect(
    page.getByText('Mentions Data Analytics Intern and Larkspur Transit Authority.')
  ).toBeVisible();
  await expect(page.getByText('No closing written yet.')).toBeVisible();

  await page.reload();
  await waitForHydration(page);
  await expect(
    page.getByText('Data Analytics Intern at Larkspur Transit Authority', { exact: true })
  ).toBeVisible();
  await page.getByRole('tab', { name: /Qualifications/ }).click();
  await expect(page.getByRole('radio', { name: 'Have it' }).first()).toBeChecked();

  // The Resume Game compares the resume with this posting: a count, no percentage.
  await page.goto('/resume-game/');
  await waitForHydration(page);
  await page.getByLabel('Paste resume text').fill(resume);
  const match = page.getByRole('region', { name: 'Match it to a posting' });
  await expect(match.getByTestId('match-summary')).toHaveText(
    /^\d+ of \d+ confirmed requirements? ha(s|ve) evidence in your resume\.$/
  );
  await expect(match).not.toContainText('%');
  await expect(match.getByText('Your line:').first()).toBeVisible();

  const languages = match
    .getByRole('listitem')
    .filter({ hasText: 'Python or R for data analysis' });
  await expect(languages.getByText('Not shown yet', { exact: true })).toBeVisible();
  await page.getByLabel('Paste resume text').fill('Built a Python script to analyze survey data');
  await expect(languages.getByText('Shown', { exact: true })).toBeVisible();
  await expect(languages.getByText(/Built a Python script to analyze survey data/)).toBeVisible();

  const origin = new URL(page.url()).origin;
  expect(requests.every((url) => new URL(url).origin === origin)).toBe(true);
});

test('the highlighted posting gets keyboard focus and scrolls with Page Down', async ({ page }) => {
  await useStudentProfile(page);
  await page.goto('/application/');
  await waitForHydration(page);
  await nameTheJob(page);
  await page.getByLabel('Role').fill('Data Analytics Intern');
  await page.getByRole('button', { name: 'Start this application' }).click();
  await page.getByLabel('Job description').fill(posting);
  await page.getByRole('button', { name: 'Decode the posting' }).click();
  const specimen = page.getByRole('region', { name: 'The posting, highlighted' });
  await expect(specimen).toHaveAttribute('tabindex', '0');
  await specimen.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(specimen).toBeFocused();
  await expect(specimen).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('PageDown');
  await expect.poll(() => specimen.evaluate((region) => region.scrollTop)).toBeGreaterThan(0);
});

test('Before you send asks whether the letter says why, and keeps the saved reason folded', async ({
  page,
}) => {
  const reason = 'I like being the person who makes a busy counter calm.';
  await useStudentProfile(page);
  await page.addInitScript((saved) => {
    window.localStorage.setItem(
      'career-why-history',
      JSON.stringify([
        {
          id: 'saved',
          timestamp: '2026-09-01T00:00:00Z',
          updatedAt: '2026-09-01T00:00:00Z',
          version: 2,
          track: 'career',
          topic: 'Why I want to work in retail',
          responses: ['One.', 'Two.', 'Three.', 'Four.', 'Five.'],
          whyStatement: 'A statement.',
          rootReason: saved,
          nextStep: 'A step.',
        },
      ])
    );
  }, reason);
  await page.goto('/application/');
  await waitForHydration(page);
  await nameTheJob(page);
  await page.getByLabel('Role').fill('Cashier');
  await page.getByRole('button', { name: 'Start this application' }).click();
  await page.getByRole('tab', { name: /Before you send/ }).click();

  const check = page.getByRole('checkbox', { name: 'It says why I want this, in my own words' });
  await expect(check).not.toBeChecked();
  await expect(page.getByText(reason)).toBeHidden();
  await page.getByText('Show my saved reason').click();
  await expect(page.getByText(reason)).toBeVisible();
  await expect(
    page.getByText('From your Five Whys on "Why I want to work in retail":')
  ).toBeVisible();
  await check.check();
  await page.reload();
  await waitForHydration(page);
  await expect(
    page.getByRole('checkbox', { name: 'It says why I want this, in my own words' })
  ).toBeChecked();
  await expect(page.getByText(reason)).toBeHidden();
});

test('a denied clipboard leaves the removed Desk text selectable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')),
      },
    });
  });
  await page.goto('/application/');
  await waitForHydration(page);
  await nameTheJob(page);
  await page.getByLabel('Role', { exact: true }).fill('Library assistant');
  await page.getByRole('button', { name: 'Start this application' }).click();
  await page
    .getByLabel('Job description')
    .fill('Help students find books and reserve study rooms.');
  const dashboard = await page.context().newPage();
  await dashboard.goto('/dashboard/');
  await waitForHydration(dashboard);
  await dashboard.getByRole('button', { name: 'Remove', exact: true }).click();
  await dashboard.getByRole('button', { name: /^Remove it\?/ }).press('Enter');

  const text = page.getByRole('textbox', {
    name: 'What you had written for the removed application',
  });
  await expect(text).toHaveValue(/Help students find books/);
  await page.getByRole('button', { name: 'Copy the text' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Could not copy' })).toBeVisible();
  await expect(text).toBeEditable({ editable: false });
  const selected = await text.evaluate((field: HTMLTextAreaElement) => {
    field.select();
    return field.value.slice(field.selectionStart, field.selectionEnd);
  });
  expect(selected).toContain('Help students find books');
});
