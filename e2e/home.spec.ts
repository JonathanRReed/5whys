import { expect, test } from '@playwright/test';
import { blockWrite, injectWriteFailure } from './helpers';

test('the homepage decodes a sample posting on the device with one press', async ({ page }) => {
  let releaseIsland!: () => void;
  const islandHeld = new Promise<void>((resolve) => {
    releaseIsland = resolve;
  });
  await page.route('**/_astro/HomeSpecimen.*.js', async (route) => {
    await islandHeld;
    await route.continue();
  });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const specimen = page.getByTestId('home-specimen');
    await expect(specimen.locator('mark')).toHaveCount(0);
    expect(requests.some((url) => url.includes('/HomeSpecimen.'))).toBe(false);

    const decode = page.getByRole('button', { name: 'Decode this posting' });
    await decode.click({ timeout: 4000 });
    await expect(specimen.locator('mark')).toHaveCount(0);
  } finally {
    releaseIsland();
  }
  const specimen = page.getByTestId('home-specimen');
  await expect(specimen.locator('mark').first()).toBeVisible();
  // It also names what the posting leaves unsaid, with a question to ask.
  await expect(page.getByTestId('home-asks').getByRole('listitem')).not.toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Do this with a real posting' })).toHaveAttribute(
    'href',
    '/application/'
  );
  await page.getByRole('button', { name: 'Put it back' }).click();
  await expect(specimen.locator('mark')).toHaveCount(0);
  const origin = new URL(page.url()).origin;
  expect(requests.every((url) => new URL(url).origin === origin)).toBe(true);
});

test('a visitor picks their situation and lands in the tool with the guide on', async ({
  page,
}) => {
  await page.goto('/');
  const way = page.getByRole('region', { name: /What brought you here/ });
  await expect(way.getByRole('listitem')).toHaveCount(7);
  await way.getByRole('link', { name: /I found a job I want to apply for/ }).click();
  await expect(page).toHaveURL(/\/application\/\?guide=1&path=applying$/);
  await expect(page.getByRole('complementary', { name: 'Guide' })).toBeVisible();
});

test('a posting pasted into the demo is sorted and carried to the desk', async ({ page }) => {
  await page.goto('/');
  const posting =
    'Front Desk Assistant\n\nRequirements\n• Experience answering phones and greeting visitors\n• Comfortable with spreadsheets\n\nNice to have\n• Spanish language skills';
  await page.getByTestId('home-specimen').scrollIntoViewIfNeeded();
  await expect(async () => {
    if ((await page.getByTestId('home-own-posting').count()) === 0) {
      await page.getByRole('button', { name: 'Try your own posting' }).click({ timeout: 1000 });
    }
    await expect(page.getByTestId('home-own-posting')).toBeVisible({ timeout: 2000 });
  }).toPass();
  await page.getByTestId('home-own-posting').fill(posting);
  await page.getByRole('button', { name: 'Decode this posting' }).click();
  await expect(page.getByTestId('home-specimen').locator('mark')).toHaveCount(3);
  await page.getByRole('link', { name: 'Take this posting to the desk' }).click();
  await expect(page).toHaveURL(/\/application\/$/);
  await page.getByLabel(/^Role/).fill('Front Desk Assistant');
  await page.getByRole('button', { name: 'Start this application' }).click();
  // The posting arrives decoded, so the new application opens on its requirements.
  await expect(page.getByTestId('posting-specimen')).toContainText(
    'Experience answering phones and greeting visitors'
  );
  // Used once: it does not follow the visitor to the next application.
  expect(await page.evaluate(() => sessionStorage.getItem('desk-posting-handoff'))).toBeNull();
});

test('the sample posting box can be scrolled from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const specimen = page.getByTestId('home-specimen');
  await specimen.focus();
  await expect(specimen).toBeFocused();
  const top = await specimen.evaluate((el) => el.scrollTop);
  await page.keyboard.press('PageDown');
  await expect.poll(() => specimen.evaluate((el) => el.scrollTop)).toBeGreaterThan(top);
});

test('a clipped paste is visible and a failed handoff keeps the posting on Home', async ({
  page,
}) => {
  await injectWriteFailure(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => sessionStorage.setItem('copied-posting', text) },
    });
  });
  await page.goto('/');
  await page.getByTestId('home-specimen').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Try your own posting' }).click();
  const own = page.getByTestId('home-own-posting');
  const posting = 'Library Assistant\n\nRequirements\n• Organize books\n';
  const kept = posting + 'word '.repeat(4000).slice(0, 20_000 - posting.length);
  await own.evaluate((field, text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    field.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
    );
  }, `${kept}CLIPPED-SENTINEL`);
  await expect(own).toHaveValue(kept);
  await expect(
    page.getByRole('status').filter({ hasText: '20,000 character limit' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Decode this posting' }).click();
  await blockWrite(page, 'desk-posting-handoff');
  await page.getByRole('link', { name: 'Take this posting to the desk' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('alert')).toContainText('Could not take your posting to the Desk');
  await expect(page.getByRole('link', { name: 'Open the Desk', exact: true })).toHaveAttribute(
    'href',
    '/application/'
  );
  await expect(page.getByTestId('home-specimen')).toContainText('Library Assistant');
  await page.getByRole('button', { name: 'Copy posting' }).click();
  expect(await page.evaluate(() => sessionStorage.getItem('copied-posting'))).toBe(kept);
});

test('Home text and links are readable before the client modules arrive', async ({ page }) => {
  await page.route('**/_astro/*.js', (route) => route.abort());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const content = [
    page.getByRole('heading', { level: 1 }),
    page.getByRole('link', { name: 'Find where to start' }),
    page.getByRole('link', { name: 'See the six tools' }),
    page.getByRole('heading', { name: /six tools, one place/i }),
  ];
  for (const part of content) {
    await expect(part).toBeVisible();
    expect(
      await part.evaluate((element) => {
        for (let node: Element | null = element; node; node = node.parentElement) {
          if (getComputedStyle(node).opacity !== '1') return false;
        }
        return true;
      })
    ).toBe(true);
  }
});

test('the student example fits a phone and works by keyboard without JavaScript', async ({
  browser,
}) => {
  const page = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 360, height: 800 },
  });
  try {
    await page.goto('/');
    await page.evaluate(() => {
      document.documentElement.dataset.font = 'dyslexic';
    });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('img', { name: /a diagram of a career decision/i })).toBeVisible();
    const lesson = page.getByRole('group', { name: /use this experience/ });
    await lesson.getByRole('radio', { name: 'Direction' }).focus();
    for (const [name, href] of [
      ['Explore an experience', '/career/?start=experience&guide=1&path=direction'],
      ['Build my first resume', '/resume-game/?start=blank&guide=1&path=starting'],
      ['Prepare my own story', '/interview-glow-up/workspace/?tab=stories&new=1'],
    ]) {
      await expect(lesson.getByRole('link')).toHaveAccessibleName(name);
      await expect(lesson.getByRole('link')).toHaveAttribute('href', href);
      expect(await lesson.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.keyboard.press('ArrowRight');
    }
  } finally {
    await page.close();
  }
});

test('the example opens an experience for a new visitor and respects a saved topic', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Explore an experience' }).click();
  await expect(page.getByLabel('The experience', { exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Name an experience' })).toHaveCount(1);
  const key = 'career-why-session-v2';
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBeNull();
  const saved = JSON.stringify({ track: 'career', topic: 'Teaching' });
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [key, saved]);
  await page.reload();
  await expect(page.getByLabel('Target role / path')).toHaveValue('Teaching');
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(saved);
});

test('a student can write an interview story without a posting', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Interview', { exact: true }).click();
  await page.getByRole('link', { name: 'Prepare my own story' }).click();
  await expect(page.locator('#story-play')).toBeVisible();
});

test('posting counts take keyboard focus to the matching source line', async ({ page }) => {
  await page.goto('/');
  const demo = page.getByRole('region', { name: 'Try it' });
  await demo.getByRole('button', { name: 'Decode this posting' }).click();
  for (const label of ['Preferred', 'Required', 'What you would do']) {
    const jump = demo.getByRole('button', { name: new RegExp(label) });
    const matches = demo.locator('mark').filter({ hasText: new RegExp(`^${label}:`) });
    await expect(jump).toBeEnabled();
    await expect(jump).toContainText(String(await matches.count()));
    await jump.press('Enter');
    await expect(matches.first()).toBeFocused();
    await expect(matches.first()).toBeInViewport();
  }
});
