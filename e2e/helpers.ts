import { expect, type Page } from '@playwright/test';

/** Seed the career profile before the page loads, the way /start saves it. */
export async function useStudentProfile(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'career-tools-profile',
      JSON.stringify({ stage: 'student', focus: 'direction', updatedAt: new Date().toISOString() })
    );
  });
}

/** The Desk leads with the posting; this opens the form for a job without one. */
export async function nameTheJob(page: Page) {
  await page.getByRole('button', { name: 'No posting yet? Name the job' }).click();
}

/** Collect console errors so a test can assert the page stayed clean. */
export function watchConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

export const readStorage = (page: Page, key: string) =>
  page.evaluate((k) => window.localStorage.getItem(k), key);

/**
 * Wait until every eagerly loaded React island on the page has hydrated. Astro drops the
 * `ssr` attribute from <astro-island> once the component is interactive;
 * typing into a controlled input before that point is silently discarded.
 */
export async function waitForHydration(page: Page) {
  await page.waitForFunction(() => {
    const islands = Array.from(document.querySelectorAll('astro-island:not([client=visible])'));
    return islands.length > 0 && islands.every((island) => !island.hasAttribute('ssr'));
  });
}

/**
 * Pick a value from a shadcn/Radix Select. It renders a button and a portalled
 * listbox, so `selectOption` (which needs a native <select>) does not apply.
 */
export async function chooseOption(page: Page, trigger: string, optionName: string | RegExp) {
  await page.locator(trigger).click();
  await page.getByRole('option', { name: optionName }).click();
  await page.waitForTimeout(150);
}

/** Pick a 1 to 5 rating in Networking Practice's "Rate this rep". */
export async function rate(page: Page, label: string, value: number) {
  const group = page.getByRole('radiogroup', { name: label });
  // The radio is visually hidden inside its numbered label; click the label,
  // as a visitor would, then confirm the radio took it.
  await group
    .locator('label')
    .filter({ hasText: new RegExp(`^${value}$`) })
    .click();
  await expect(group.getByRole('radio', { name: String(value), exact: true })).toBeChecked();
}

/** Fail only the write selected by the test, leaving the other stores usable. */
export async function injectWriteFailure(page: Page) {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === sessionStorage.getItem('blocked-write')) {
        throw new DOMException('Storage is full', 'QuotaExceededError');
      }
      write.call(this, key, value);
    };
  });
}

export async function blockWrite(page: Page, key: string | null) {
  await page.evaluate((blocked) => {
    if (blocked) sessionStorage.setItem('blocked-write', blocked);
    else sessionStorage.removeItem('blocked-write');
  }, key);
}
