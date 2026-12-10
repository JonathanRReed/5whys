import { expect, test } from '@playwright/test';
import { useStudentProfile, waitForHydration, watchConsoleErrors } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

test('the empty dashboard lists the plates, and storage words keep their column', async ({
  page,
}) => {
  const errors = watchConsoleErrors(page);
  await useStudentProfile(page);
  await page.goto('/dashboard/');
  await waitForHydration(page);

  const plates = page.getByTestId('plate-index').getByRole('listitem');
  await expect(plates).toHaveCount(6);
  await expect(plates.first()).toContainText('The Five Whys');
  await expect(plates.last()).toContainText('Nothing saved yet');

  // The words beside "Clear everything" are never squeezed to a word a line.
  const words = await page.getByText('On a shared or lab computer').boundingBox();
  expect(words?.width ?? 0).toBeGreaterThan(300);
  const measure = await page.getByRole('button', { name: 'Measure it' }).boundingBox();
  expect(measure?.height ?? 0).toBeGreaterThanOrEqual(44);

  expect(errors).toEqual([]);

  // A plate is one large target: pressing anywhere on it opens the tool.
  await plates.last().click();
  await expect(page).toHaveURL(/\/pay\/$/);
});
