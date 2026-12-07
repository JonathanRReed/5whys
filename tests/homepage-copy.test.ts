import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const homepage = readFileSync(resolve(process.cwd(), 'src/pages/index.astro'), 'utf8');

it('describes resume feedback without illustrative grades or invented outcomes', () => {
  expect(homepage).not.toMatch(/>32<|>88<|one bullet, rescored|lifting signups 12%/);
  expect(homepage).toContain('evidence you can support');
});
