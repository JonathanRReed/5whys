import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const rules = readFileSync('public/_redirects', 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => line.split(/\s+/));

/** Where a path lands under the first matching rule, as Cloudflare reads the file. */
function follow(path: string): [string, string] | null {
  for (const [from, to, status] of rules) {
    const splat = from.endsWith('*');
    const prefix = splat ? from.slice(0, -1) : from;
    if (splat ? path.startsWith(prefix) : path === from) {
      return [to.replace(':splat', splat ? path.slice(prefix.length) : ''), status];
    }
  }
  return null;
}

it.each([
  ['/role-decoder', '/application/'],
  ['/role-decoder/', '/application/'],
  ['/role-decoder/anything', '/application/'],
  ['/blog', '/'],
  ['/blog/', '/'],
  ['/blog/first-post/', '/'],
  ['/5whys', '/'],
  ['/5whys/career/', '/career/'],
])('%s goes to %s', (path, target) => {
  expect(follow(path)).toEqual([target, '301']);
});

it('every rule has a source, a target and a status', () => {
  for (const rule of rules) expect(rule).toHaveLength(3);
});
