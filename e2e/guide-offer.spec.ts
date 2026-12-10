import { expect, type Page, test } from '@playwright/test';
import { readStorage, waitForHydration, watchConsoleErrors } from './helpers';

/**
 * The guide's offer sits in the plate header. Its room is decided before first
 * paint, so a slow script must not move the page when it arrives, and a press
 * made while waiting must still count.
 */

/** Hold every script module until released, as on a slow connection. */
async function holdScripts(page: Page, pattern = '**/_astro/*.js') {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(pattern, async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

const headerHeight = (page: Page) =>
  page.locator('[data-plate-header]').evaluate((node) => node.getBoundingClientRect().height);

const VISITS = [
  { who: 'a first visit', url: '/pay/', saved: null },
  { who: 'someone who said no', url: '/pay/', saved: { mode: 'free', finished: false } },
  { who: 'a finished guide', url: '/pay/', saved: { mode: 'free', finished: true } },
  { who: 'a first visit on a path', url: '/pay/?path=offer', saved: null },
  { who: 'a first visit', url: '/application/', saved: null },
] as const;

for (const visit of VISITS) {
  test(`the header keeps its size while the guide loads: ${visit.who} to ${visit.url}`, async ({
    page,
  }) => {
    const errors = watchConsoleErrors(page);
    if (visit.saved) {
      await page.addInitScript((saved) => {
        window.localStorage.setItem(
          'career-tools-guides',
          JSON.stringify({ pay: { done: [], ...saved } })
        );
      }, visit.saved);
    }
    const release = await holdScripts(page);
    // The page's own module script is held too, so DOMContentLoaded cannot
    // fire yet. Wait for the whole page to be parsed and styled instead.
    await page.goto(visit.url, { waitUntil: 'commit' });
    await page.waitForFunction(
      () =>
        document.querySelector('footer') !== null &&
        [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].every(
          (link) => link.sheet !== null
        )
    );
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    const before = await headerHeight(page);
    release();
    await waitForHydration(page);
    await expect(page.locator('[data-guide-early]')).toHaveCount(0);
    expect(await headerHeight(page)).toBeCloseTo(before, 0);
    expect(errors).toEqual([]);
  });
}

test('"Guide me" pressed before the guide has loaded still starts it', async ({ page }) => {
  const release = await holdScripts(page, '**/_astro/GuideCoach.*.js');
  await page.goto('/pay/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Guide me' }).click();
  expect(await readStorage(page, 'career-tools-guides')).toBeNull();
  release();
  await expect(page.getByRole('complementary', { name: 'Guide' })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Guide' })).toBeChecked();
});
