import { expect, test } from '@playwright/test';
import { waitForHydration } from './helpers';

test('the dashboard turns saved work into next actions and links', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date().toISOString();
    window.localStorage.setItem(
      'career-why-history',
      JSON.stringify([
        {
          id: 'snap_1',
          timestamp: now,
          whyStatement:
            'You started with "biology". What it is really about: understanding as help.',
          rootReason: 'Understanding as a form of help.',
          nextStep: 'Find one person who turned biology into work and ask which part survived.',
          track: 'interest',
          topic: 'biology',
          responses: ['a', 'b', 'c', 'd', 'e'],
          updatedAt: now,
          version: 3,
        },
      ])
    );
    window.localStorage.setItem(
      'networking-practice-sessions',
      JSON.stringify([
        {
          id: 's1',
          versionId: 'v1',
          scenarioId: 'career-fair',
          scenarioTitle: 'Career Fair: Long Line Behind You',
          attempts: [{ id: 'a1', label: 'Rep', script: 'Hi', durationSeconds: 60, createdAt: now }],
          ratings: { confidence: 2, clarity: 4, rapport: 4, authenticity: 4 },
          reflection: { humanNote: '', nervesNote: '', nextFocus: '', wins: '' },
          createdAt: now,
        },
      ])
    );
  });

  await page.goto('/dashboard/');
  await waitForHydration(page);

  await expect(
    page.getByRole('heading', { name: 'What the tools told you to do next' })
  ).toBeVisible();
  await expect(page.getByText(/Find one person who turned biology into work/)).toBeVisible();
  // The lowest networking rating was confidence, so the next step is a concrete pause-and-compare exercise.
  await expect(
    page.getByText(/Try another rep with one change: pause before your opening line/)
  ).toBeVisible();
  await expect(page.getByText('Understanding as a form of help.')).toBeVisible();

  // Every recommendation is a link into a tool.
  const recommendation = page.getByRole('link', { name: /No resume scored yet/ });
  await expect(recommendation).toHaveAttribute('href', '/resume-game/');
});

test('the dashboard says so when the whole loop is closed', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date().toISOString();
    // Four days from today on the visitor's own calendar. The UTC date is
    // already tomorrow in the evening west of Greenwich, which read as five.
    const due = new Date();
    due.setDate(due.getDate() + 4);
    const deadline = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;
    window.localStorage.setItem(
      'career-why-history',
      JSON.stringify([
        {
          id: 'snap_1',
          timestamp: now,
          rootReason: 'Understanding as a form of help.',
          nextStep: 'Ask one person which part survived.',
          track: 'interest',
          topic: 'biology',
          responses: ['a', 'b', 'c', 'd', 'e'],
          updatedAt: now,
          version: 3,
        },
      ])
    );
    window.localStorage.setItem(
      'resume-game-session-v2',
      JSON.stringify({
        bullets: [
          {
            id: 'b1',
            original: 'Helped run a fundraiser',
            improved: 'Raised $400 for the club by booking two campus sponsors',
            baselineScore: 40,
            improvedScore: 72,
          },
        ],
        lastAnalyzedAt: now,
      })
    );
    window.localStorage.setItem(
      'networking-practice-sessions',
      JSON.stringify([
        {
          id: 's1',
          versionId: 'v1',
          scenarioId: 'career-fair',
          scenarioTitle: 'Career Fair: Long Line Behind You',
          attempts: [{ id: 'a1', label: 'Rep', script: 'Hi', durationSeconds: 60, createdAt: now }],
          ratings: { confidence: 4, clarity: 4, rapport: 4, authenticity: 4 },
          reflection: { humanNote: '', nervesNote: '', nextFocus: '', wins: '' },
          createdAt: now,
        },
      ])
    );
    window.localStorage.setItem(
      'interview-glow-up-data',
      JSON.stringify({
        version: 1,
        roles: [{ id: 'r1', jobTitle: 'STEP Intern', company: 'Google' }],
        stories: [{ id: 'st1', primarySkillId: 'problem-solving' }],
        packets: [{ id: 'p1', roleId: 'r1', mode: 'prep', topStoryIds: ['st1'] }],
        currentRoleId: 'r1',
        currentPacketId: 'p1',
      })
    );
    window.localStorage.setItem(
      'career-applications',
      JSON.stringify({
        version: 1,
        applications: [
          {
            id: 'app1',
            title: 'STEP Intern',
            company: 'Google',
            deadline,
            roleId: 'r1',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
        activeId: 'app1',
      })
    );
  });

  await page.goto('/dashboard/');
  await waitForHydration(page);

  await expect(
    page.getByText(/You have done the whole loop: reflection, resume, reps, and a packed packet/)
  ).toBeVisible();
  // The line names the in-focus deadline when there is one.
  await expect(page.getByText(/STEP Intern is due in 4 days/)).toBeVisible();
});

test('one button clears everything written on a shared computer', async ({ page }) => {
  await page.goto('/networking-practice/');
  await page.evaluate(() => {
    localStorage.setItem('networking-practice-draft', 'Hi, I am Maria. My number is 555-0187.');
    localStorage.setItem('career-why-history', JSON.stringify([{ topic: 'private' }]));
    localStorage.setItem('career-tools-theme', 'dawn');
  });
  await page.goto('/dashboard/');
  await expect(page.getByText('On a shared or lab computer')).toBeVisible();
  const clear = page.getByRole('button', { name: 'Clear everything on this device' });
  await clear.click();
  // It arms in place with a verb; what will be lost is written beside it.
  await expect(page.getByRole('button', { name: 'Delete everything now' })).toBeVisible();
  await expect(page.getByText(/Clearing deletes everything you wrote/)).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem('networking-practice-draft'))
  ).not.toBeNull();
  await page.getByRole('button', { name: 'Delete everything now' }).press('Enter');
  await page.waitForURL((url) => url.pathname === '/');
  const left = await page.evaluate(() => Object.keys(localStorage).sort());
  expect(left).toEqual(['career-tools-theme']);
});

test.describe('calendar days', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('work saved at 23:55 reads as yesterday ten minutes later', async ({ page }) => {
    // 23:55 on 1 November and 00:05 on 2 November, Los Angeles time (UTC-8 after the fall-back).
    await page.clock.install({ time: new Date('2026-11-02T08:05:00Z') });
    await page.addInitScript(() => {
      const saved = '2026-11-02T07:55:00.000Z';
      window.localStorage.setItem(
        'career-why-history',
        JSON.stringify([
          {
            id: 'late',
            timestamp: saved,
            whyStatement: 'Late reflection.',
            rootReason: 'Late reflection.',
            nextStep: 'Sleep on it.',
            track: 'interest',
            topic: 'biology',
            responses: ['a', 'b', 'c', 'd', 'e'],
            updatedAt: saved,
            version: 3,
          },
        ])
      );
    });
    await page.goto('/dashboard/');
    await waitForHydration(page);
    await expect(page.getByText('Yesterday', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Today', { exact: true })).toHaveCount(0);
  });
});

test('Storage shows completed measurements and retries an unavailable database', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(
    (theme) => {
      localStorage.setItem('career-tools-theme', theme);
      localStorage.setItem('career-tools-font', 'dyslexic');
      Object.defineProperty(navigator.storage, 'estimate', {
        value: () => new Promise(() => {}),
      });
      const db = '5whys-career-studio';
      Object.defineProperty(indexedDB, 'databases', { value: async () => [{ name: db }] });
      const open = indexedDB.open.bind(indexedDB);
      const setup = open(db, 1);
      setup.onupgradeneeded = () => {
        setup.result.createObjectStore('recordings', { keyPath: 'id' });
        setup.result.createObjectStore('recording-audio');
        setup.result.createObjectStore('resume-file');
        setup.result.createObjectStore('resume-document');
      };
      setup.onsuccess = () => setup.result.close();
      indexedDB.open = (...args: Parameters<IDBFactory['open']>) => {
        if (!sessionStorage.getItem('database-unblocked')) {
          throw new DOMException('Database blocked', 'SecurityError');
        }
        return open(...args);
      };
      const keys = CacheStorage.prototype.keys;
      CacheStorage.prototype.keys = async function () {
        if (!sessionStorage.getItem('cache-released')) {
          await new Promise<void>((resolve) =>
            window.addEventListener('release-cache', () => resolve(), { once: true })
          );
        }
        return keys.call(this);
      };
    },
    testInfo.project.name === 'mobile' ? 'dawn' : 'night'
  );
  await page.goto('/dashboard/');
  await waitForHydration(page);

  const storage = page.getByRole('region', { name: 'What is stored on this device' });
  await storage.getByRole('button', { name: 'Measure it' }).click();
  await expect(storage.getByText('Your writing and settings')).toBeVisible();
  await expect(
    storage.getByRole('listitem').filter({ hasText: 'Original resume file' })
  ).toContainText('Unavailable');
  await expect(storage.getByText('Measuring.')).toBeVisible();

  await page.evaluate(() => {
    sessionStorage.setItem('cache-released', '1');
    window.dispatchEvent(new Event('release-cache'));
  });
  await expect(
    storage.getByRole('listitem').filter({ hasText: 'Downloaded models' })
  ).toContainText('None downloaded');
  await expect(storage.getByRole('alert')).toHaveText('Could not measure all stored work.');
  await storage.screenshot({ path: testInfo.outputPath('storage-measurement.png') });

  await page.evaluate(() => sessionStorage.setItem('database-unblocked', '1'));
  await storage.getByRole('button', { name: 'Retry' }).click();
  await expect(
    storage.getByRole('listitem').filter({ hasText: 'Original resume file' })
  ).toContainText('None saved');
  await expect(storage.getByRole('alert')).toHaveCount(0);
  await expect(storage.getByTestId('storage-total')).toContainText('in all');
});
