import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const page = (name: string) => readFileSync(resolve(process.cwd(), 'src/pages', name), 'utf8');

describe('the 404 page', () => {
  const notFound = page('404.astro');
  const tools = notFound.slice(notFound.indexOf('The tools</h2>'));

  it('centers the wrapped rows of tool links under the heading', () => {
    expect(tools.match(/<div class="([^"]*)"/)?.[1].split(' ')).toContain('justify-center');
  });

  it('names The Resume Game as the footer does', () => {
    expect(tools).toMatch(/>The Resume Game<\/a/);
    expect(page('../layouts/Base.astro')).toContain("'The Resume Game'");
  });
});

describe('the privacy page', () => {
  it('dates the promises changed today', () => {
    expect(page('privacy.astro')).toContain("const LAST_CHANGED = '2 December 2026';");
  });
});
