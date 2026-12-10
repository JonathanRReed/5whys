import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

it('keeps arbitrary HSL utilities out of components and pages', () => {
  const src = path.join(import.meta.dirname, '../src');
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((file) =>
    /\.(astro|tsx?)$/.test(file)
  );
  const offending = files.filter((file) =>
    /[\w-]+-\[[^\]\s]*hsl\(/.test(readFileSync(path.join(src, file), 'utf8'))
  );
  expect(offending).toEqual([]);
});
