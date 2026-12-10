import { expect, test } from '@playwright/test';
import { waitForHydration } from './helpers';

/** What the shared shell promises on every page. */

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the home page holds still while OpenDyslexic arrives', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('career-tools-font', 'dyslexic');
      const shifts = window as unknown as { shift: number };
      shifts.shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[]) {
          if (!entry.hadRecentInput) shifts.shift += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    // A slow connection: the page paints in the stand-in face first.
    await page.route('**/*.woff2', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      await route.continue();
    });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(
      0.1
    );
  });

  test('the footer gives every link and action a finger-sized target', async ({ page }) => {
    await page.goto('/about/');
    const controls = page.getByRole('contentinfo').locator('a:visible, button:visible');
    // The brand link and the name in the credit line are text, not targets in a list.
    const heights = await controls.evaluateAll((nodes) =>
      nodes
        .filter((node) => !node.closest('p') && !node.querySelector('svg, img'))
        .map((node) => ({
          name: node.textContent?.trim(),
          height: Math.round(node.getBoundingClientRect().height),
        }))
    );
    expect(heights.length).toBeGreaterThan(10);
    expect(heights.filter((control) => control.height < 44)).toEqual([]);
  });

  test('word help sits inside its sentence', async ({ page }) => {
    await page.goto('/pay/');
    await waitForHydration(page);
    const help = page.locator('[data-word-help]').first();
    const sentence = help.locator('p').first();
    const term = help.getByRole('button').first();
    // One sentence in normal text flow, not a row of separate items.
    await expect(sentence).toHaveText('What these words mean: base pay, variable pay and overtime');
    await expect(sentence).toHaveCSS('display', 'block');
    await term.click();
    await expect(term).toHaveAttribute('aria-expanded', 'true');
  });
});

test('the header keeps its height when the page scrolls', async ({ page }) => {
  await page.goto('/about/');
  const header = page.getByRole('banner');
  const before = (await header.boundingBox())?.height;
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(page.getByRole('button', { name: /top/i })).toBeVisible();
  await page.waitForTimeout(400);
  expect((await header.boundingBox())?.height).toBe(before);
});

test('a path under way adds no second filled button to the home page', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('career-tools-path', JSON.stringify({ id: 'interview' }));
  });
  await page.goto('/');
  const card = page.getByTestId('path-card');
  await expect(card.getByRole('link', { name: 'Continue the path' })).toHaveAttribute(
    'data-variant',
    'outline'
  );
});
