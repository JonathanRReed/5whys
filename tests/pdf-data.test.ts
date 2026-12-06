// @vitest-environment node
import { expect, it } from 'vitest';
import { createPdfDataFactory } from '../src/lib/resume-game/pdf-data';

it('records missing resource errors per import instead of allowing unnoticed partial text', async () => {
  const first = createPdfDataFactory();
  const second = createPdfDataFactory();
  await expect(
    new first.PdfDataFactory().fetch({ kind: 'cMapUrl', filename: '../../private' })
  ).rejects.toThrow('unavailable');
  expect(first.getAssetError()).toBeInstanceOf(Error);
  expect(second.getAssetError()).toBeNull();
});
