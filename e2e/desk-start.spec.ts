import { expect, test } from '@playwright/test';
import { readStorage, useStudentProfile, waitForHydration, watchConsoleErrors } from './helpers';

const STORES = ['career-applications', 'interview-glowup-data', 'career-application-desk'];

test('trying the sample keeps a pasted posting when you change it', async ({ page }) => {
  await useStudentProfile(page);
  await page.goto('/application/');
  await waitForHydration(page);
  const posting = page.getByLabel('Job description');
  const draft = 'Library Assistant\n\nHelp students find books and shelve returned materials.';
  await posting.fill(draft);
  await page.getByRole('button', { name: 'Try it with this sample' }).click();
  await expect(page.getByLabel('Role', { exact: true })).toHaveValue(
    'Community Programs Intern (Summer)'
  );
  await page.getByRole('button', { name: 'Change the posting' }).click();
  await expect(posting).toBeFocused();
  await expect(posting).toHaveValue(draft);
});

test('a posting opens the desk: nothing is saved until Start, then the first line takes focus', async ({
  page,
}) => {
  const errors = watchConsoleErrors(page);
  await useStudentProfile(page);
  await page.goto('/application/');
  await waitForHydration(page);

  await page.getByRole('button', { name: 'Try it with this sample' }).click();
  await expect(page.getByRole('heading', { name: 'Check the name, then start' })).toBeFocused();
  await expect(page.getByLabel('Role', { exact: true })).toHaveValue(
    'Community Programs Intern (Summer)'
  );
  await expect(page.getByLabel('Company or organization (optional)')).toHaveValue(
    'Harbor Street Food Bank'
  );
  for (const key of STORES) expect(await readStorage(page, key)).toBeNull();

  await page.getByLabel('Role', { exact: true }).fill('Programs intern');
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  await page.getByLabel('Deadline (optional)').fill(nextWeek.toLocaleDateString('en-CA'));
  await page.getByRole('button', { name: 'Start this application' }).dblclick();

  const confirm = page.getByRole('button', { name: /^Confirm\s*:/ }).first();
  await expect(confirm).toBeFocused();
  await expect(confirm).toBeInViewport();
  // The desk says when it is due, once.
  await expect(page.getByText('Due in 7 days', { exact: true })).toBeVisible();
  const saved = JSON.parse((await readStorage(page, 'career-applications')) ?? 'null');
  // A double press starts one application.
  expect(saved.applications).toHaveLength(1);
  expect(saved.applications[0]).toMatchObject({
    title: 'Programs intern',
    company: 'Harbor Street Food Bank',
  });
  expect(errors).toEqual([]);
});

test('the posting follows the focused requirement, and a pressed mark finds its row', async ({
  page,
}) => {
  await useStudentProfile(page);
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto('/application/');
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Try it with this sample' }).click();
  await page.getByRole('button', { name: 'Start this application' }).click();

  const specimen = page.getByTestId('posting-specimen');
  await expect(specimen).toHaveAttribute('tabindex', '0');
  const mark = specimen.locator('mark', { hasText: 'Spanish language skills' });
  const inside = () =>
    mark.evaluate((el) => {
      const box = el.closest('section') as HTMLElement;
      const outer = box.getBoundingClientRect();
      const inner = el.getBoundingClientRect();
      return inner.top >= outer.top && inner.bottom <= outer.bottom;
    });
  await specimen.evaluate((el) => el.scrollTo(0, 0));
  await expect(page.getByTestId('posting-more')).toHaveCSS('opacity', '1');
  expect(await inside()).toBe(false);

  await page.getByRole('button', { name: /^Confirm\s*: Spanish language skills/ }).focus();
  await expect.poll(inside).toBe(true);
  await expect(mark).toHaveAttribute('data-active', 'true');

  await specimen.locator('mark', { hasText: 'Experience with Canva' }).click();
  await expect(
    page.getByRole('button', { name: /^Confirm\s*: Experience with Canva/ })
  ).toBeFocused();
});

test('the one filled button confirms the list, and the send stamp lands on a press', async ({
  page,
}) => {
  await useStudentProfile(page);
  await page.goto('/application/');
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Try it with this sample' }).click();
  await page.getByRole('button', { name: 'Start this application' }).click();

  const filled = page.locator('main button[data-variant="default"]:visible');
  await expect(filled).toHaveCount(1);
  await expect(filled).toHaveText(/Confirm the required and preferred ones/);
  await filled.click();

  await page.getByRole('tab', { name: /Qualifications/ }).click();
  await expect(page.getByRole('textbox', { name: /^Plan for/ })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Have it' }).first().check();
  await expect(page.getByRole('textbox', { name: /^Plan for/ })).toHaveCount(1);

  await page.getByRole('tab', { name: /Before you send/ }).click();
  await expect(page.getByText('Nothing written yet.')).toHaveCount(0);
  await page
    .getByRole('button', { name: /^Mark as sent/ })
    .first()
    .click();
  const stamp = page.getByTestId('sent-on').first();
  await expect(stamp).toHaveText(/^Sent, /);
  await expect(stamp).toHaveAttribute('data-landing', 'true');
  // Coming back later shows the stamp without landing it again.
  await page.reload();
  await waitForHydration(page);
  await expect(stamp).toBeVisible();
  await expect(stamp).not.toHaveAttribute('data-landing', 'true');
});

test('a decoded posting stays inside a phone at 200 percent text in OpenDyslexic', async ({
  page,
}) => {
  await useStudentProfile(page);
  await page.addInitScript(() => localStorage.setItem('career-tools-font', 'dyslexic'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/application/');
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Try it with this sample' }).click();
  const cut = () =>
    page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return [...document.querySelectorAll('main *')]
        .filter((el) => {
          const box = el.getBoundingClientRect();
          return box.width > 0 && box.right > width + 2 && !el.closest('.sr-only');
        })
        .map((el) => `${el.tagName} ${(el.textContent ?? '').slice(0, 30)}`)
        .slice(0, 5);
    });
  await page.addStyleTag({ content: 'html{font-size:200% !important}' });
  await expect.poll(cut).toEqual([]);
  await page.getByRole('button', { name: 'Start this application' }).click();
  await expect(page.getByRole('combobox', { name: /^Section for/ }).first()).toBeVisible();
  await expect.poll(cut).toEqual([]);
});
