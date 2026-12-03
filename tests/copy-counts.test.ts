import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ALL_SCENARIOS } from '../src/components/networking/practice-model';

const read = (path: string) => readFileSync(path, 'utf8');

it('the networking copy counts the scenarios the chooser offers', () => {
  expect(new Set(ALL_SCENARIOS.map((s) => s.id)).size).toBe(ALL_SCENARIOS.length);
  const page = read('src/pages/networking-practice.astro');
  const header = read('src/components/networking/NetworkingHeader.tsx');
  for (const source of [page, header]) {
    expect(source).not.toMatch(/\b(twelve|12) (scenarios|situations)/i);
  }
  expect(
    page.match(/\$\{scenarioCount\} (real networking )?scenarios|\{scenarioCount\} scenarios/g)
  ).toHaveLength(4);
  expect(read('README.md')).toContain(`Choose from ${ALL_SCENARIOS.length} scenarios`);
});

it('spells practice one way in visible copy', () => {
  expect(read('src/components/networking/RepRecorder.tsx')).not.toMatch(/'[^']*\bpractise\b/);
});
