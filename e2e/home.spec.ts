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

test('the Home diagram fits its labels in OpenDyslexic on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('career-tools-font', 'dyslexic'));
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  const diagram = page.getByRole('img', { name: /a diagram of a career decision/i });
  expect(
    await diagram.evaluate((node) => {
      const svg = node as SVGSVGElement;
      return [...svg.querySelectorAll('text')].every((label) => {
        const { x, width } = label.getBBox();
        return (
          getComputedStyle(label).fontFamily.includes('OpenDyslexic') &&
          x + width <= svg.viewBox.baseVal.width
        );
      });
    })
  ).toBe(true);
});
