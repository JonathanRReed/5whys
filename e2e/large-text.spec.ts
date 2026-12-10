import { expect, test } from '@playwright/test';
import { waitForHydration } from './helpers';

/**
 * A visitor with low vision who doubles the text size on a phone, in the
 * OpenDyslexic typeface. Nothing may run past the right edge of the screen:
 * the page clips sideways overflow, so anything that does is simply gone.
 */
const ROUTES = [
  '/',
  '/start/',
  '/dashboard/',
  '/career/',
  '/resume-game/',
  '/networking-practice/',
  '/interview-glow-up/',
  '/interview-glow-up/workspace/',
  '/interview-glow-up/rehearse/',
  '/application/',
  '/pay/',
  '/about/',
  '/privacy/',
];

test.use({ viewport: { width: 390, height: 844 } });

/** Several tracked applications with long names, as a busy visitor would have. */
const APPLICATIONS = {
  version: 1,
  activeId: 'a',
  applications: [
    ['a', 'Summer Operations Intern', 'Cedar Valley Parks and Recreation'],
    ['b', 'Community Programs Assistant', 'Harbor Street Food Bank'],
    ['c', 'Camp Counselor', 'Lakeside YMCA'],
  ].map(([id, title, company]) => ({
    id,
    title,
    company,
    deadline: '2026-12-01',
    roleId: null,
    createdAt: 1,
    updatedAt: 1,
  })),
};

/** A profile and some saved work, so the profile line and activity rows are drawn. */
const WORK = {
  'career-tools-profile': {
    stage: 'student',
    focus: 'direction',
    updatedAt: '2026-10-01T00:00:00Z',
  },
  'resume-game-session-v2': {
    resumeText: 'Coordinated weekend volunteers',
    needsRescan: false,
    lastAnalyzedAt: '2026-10-01T00:00:00Z',
    bullets: [{ id: 'a', original: 'Coordinated weekend volunteers', improved: '' }],
  },
  'networking-practice-sessions': [
    { createdAt: '2026-10-02T00:00:00Z', scenarioTitle: 'Career fair introduction' },
  ],
  'career-application-desk': {
    version: 1,
    desks: {
      a: { offer: { basePay: 44000, basePayTo: 48000, payPeriod: 'year' } },
    },
  },
};

for (const route of [...ROUTES, '/application/?busy', '/dashboard/?busy']) {
  test(`${route} reflows at 200 percent text in OpenDyslexic`, async ({ page }) => {
    await page.addInitScript(
      ({ busy, applications, work }) => {
        localStorage.setItem('career-tools-font', 'dyslexic');
        if (!busy) return;
        localStorage.setItem('career-applications', JSON.stringify(applications));
        for (const [key, value] of Object.entries(work)) {
          localStorage.setItem(key, JSON.stringify(value));
        }
      },
      {
        busy: route.endsWith('?busy'),
        applications: APPLICATIONS,
        work: route.startsWith('/dashboard/') ? WORK : {},
      }
    );
    await page.goto(route);
    await waitForHydration(page);
    await page.addStyleTag({ content: 'html{font-size:200% !important}' });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const width = document.documentElement.clientWidth;
            const cut: string[] = [];
            for (const element of document.querySelectorAll('main *, header *')) {
              const box = element.getBoundingClientRect();
              if (box.width === 0 || box.height === 0) continue;
              const style = getComputedStyle(element);
              if (style.position === 'fixed' || style.visibility === 'hidden') continue;
              if (element.closest('.sr-only, [aria-hidden="true"]')) continue;
              if (box.right > width + 2 && box.left < width) {
                cut.push(
                  `${element.tagName.toLowerCase()}: ${(element.textContent ?? '').trim().slice(0, 40)}`
                );
              }
            }
            return cut.slice(0, 5);
          }),
        { timeout: 8000 }
      )
      .toEqual([]);
    // The header would cover a fifth of the screen at this size: it must not stay stuck to the top.
    const header = page.locator('[data-site-header]');
    await expect(header).toHaveCSS('position', 'static');
  });
}
