import { expect, test } from '@playwright/test';
import { columnPdf, docxBytes, wordNamespace, xmlParagraph } from '../tests/fixtures/resume-doc';
import { useStudentProfile, waitForHydration } from './helpers';

const upload = async (file: File) => ({
  name: 'resume.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from(await file.arrayBuffer()),
});

test('a two-column resume is shown as read, repaired, and exported without leaving the device', async ({
  page,
}) => {
  await useStudentProfile(page);
  await page.goto('/resume-game/');
  await waitForHydration(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  const input = page.getByLabel('Upload resume file (PDF, DOCX, TXT, or Markdown)');
  await input.setInputFiles(await upload(columnPdf()));

  const view = page.getByRole('region', { name: 'Machine view' });
  await expect(view).toBeVisible({ timeout: 30_000 });
  // No score, only counted findings.
  await expect(view.getByTestId('machine-summary')).toContainText(/to (fix|check)/);
  await expect(view).not.toContainText(/%|\/100|score of/i);
  await expect(view.getByText('This looks like columns. Check the order below.')).toBeVisible();

  // Both the column and the reading-order findings offer this repair.
  await view.getByRole('button', { name: 'Put it in one column' }).first().click();
  await expect(view.getByRole('status')).toHaveText('Reordered into one column.');
  await expect(view.getByText('This looks like columns. Check the order below.')).toHaveCount(0);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    view.getByRole('button', { name: 'Download clean .docx' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('resume-clean.docx');
  await expect(view.getByRole('status')).toContainText('We read the new file back');

  const origin = new URL(page.url()).origin;
  expect(requests.every((url) => url.startsWith('blob:') || new URL(url).origin === origin)).toBe(
    true
  );
});

for (const width of [390, 1440]) {
  test(`the page specimen keeps every order number and draws columns at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await useStudentProfile(page);
    await page.goto('/resume-game/');
    await waitForHydration(page);
    await page
      .getByLabel('Upload resume file (PDF, DOCX, TXT, or Markdown)')
      .setInputFiles(await upload(columnPdf()));

    const view = page.getByRole('region', { name: 'Machine view' });
    await expect(view).toBeVisible({ timeout: 30_000 });
    const specimen = view.getByRole('img', { name: /^Page 1: / });
    await expect(specimen).toHaveAccessibleName(/in two columns/);
    await expect(specimen.getByTestId('column-gutter')).toBeAttached();
    // Columns are a fact about the page, so no bar is tinted for it.
    await expect(specimen.locator('[data-line][data-severity]')).toHaveCount(0);

    const clipped = await specimen.evaluate((pageBox) => {
      const box = pageBox.getBoundingClientRect();
      const numbers = [...pageBox.querySelectorAll('[data-order]')];
      return {
        count: numbers.length,
        outside: numbers
          .filter((number) => {
            const at = number.getBoundingClientRect();
            return at.left < box.left || at.right > box.right || at.bottom > box.bottom;
          })
          .map((number) => number.textContent),
      };
    });
    expect(clipped.count).toBeGreaterThanOrEqual(10);
    expect(clipped.outside).toEqual([]);

    // Pointing at a finding marks its lines; no press needed.
    await view.locator('[data-finding="reading-order"]').hover();
    await expect(view.locator('ol li[data-active]').first()).toBeVisible();
  });
}

test('pointing at a finding scrolls the read list to its line and leaves the page still', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await useStudentProfile(page);
  await page.goto('/resume-game/');
  await waitForHydration(page);
  // Forty lines, then contact details in the footer: far below the list's fold.
  const body = [
    'Jordan Lee',
    'EXPERIENCE',
    ...Array.from({ length: 40 }, (_, index) => `Built event guide number ${index + 1}.`),
  ]
    .map((line) => xmlParagraph(line))
    .join('');
  const footer = `<w:ftr xmlns:w="${wordNamespace}">${xmlParagraph('jordan@example.edu')}</w:ftr>`;
  await page.getByLabel('Upload resume file (PDF, DOCX, TXT, or Markdown)').setInputFiles({
    name: 'long.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from(await docxBytes(body, { 'word/footer1.xml': footer })),
  });

  const view = page.getByRole('region', { name: 'Machine view' });
  await expect(view).toBeVisible({ timeout: 30_000 });
  const line = view.locator('ol li').filter({ hasText: 'jordan@example.edu' });
  const list = view.locator('ol');
  const card = view.locator('[data-finding="contact-placement"]');
  // The columns at the top of the window, as a reader would have them.
  await list.evaluate((element) =>
    window.scrollTo({
      top: window.scrollY + element.getBoundingClientRect().top - 100,
      behavior: 'instant',
    })
  );
  expect(await list.evaluate((element) => element.scrollTop)).toBe(0);
  // The page settles a few pixels after that scroll; measure once it is at rest.
  const scrollY = () => page.evaluate(() => window.scrollY);
  await expect
    .poll(async () => {
      const before = await scrollY();
      await page.waitForTimeout(700);
      return (await scrollY()) - before;
    })
    .toBe(0);
  const pageAt = await scrollY();

  // Move the mouse itself: locator.hover() may scroll the page on its own.
  const box = await card.boundingBox();
  if (!box) throw new Error('The finding card has no box');
  await page.mouse.move(box.x + 20, box.y + 20);
  await expect(line).toHaveAttribute('data-active', '');
  await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(line).toBeInViewport();
  expect(await scrollY()).toBe(pageAt);
});
