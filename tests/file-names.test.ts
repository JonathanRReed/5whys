import { expect, it } from 'vitest';
import { letterFileName } from '../src/components/application-desk/LetterPreview';
import { slugFileName } from '../src/lib/file-slug';

it('keeps letters from any script and drops only accents on Latin letters', () => {
  expect(letterFileName('Data Intern', 'Zoë')).toBe('letter-data-intern-zoe.docx');
  expect(letterFileName('Nguyễn Café', '')).toBe('letter-nguyen-cafe.docx');
  expect(letterFileName('مساعد إداري', '')).toBe('letter-مساعد-إداري.docx');
  expect(letterFileName('数据实习生', '北京')).toBe('letter-数据实习生-北京.docx');
  expect(letterFileName('인턴', '서울')).toBe('letter-인턴-서울.docx');
  expect(letterFileName('<script>', '!!')).toBe('letter-script.docx');
  expect(letterFileName('', '')).toBe('letter-application.docx');
});

it('caps a long name at 60 characters before the extension', () => {
  const name = slugFileName(
    'letter',
    "Data Intern Zoë O'Brien-Nguyễn Larkspur Script Window Coastline Supply Company Holdings",
    'application'
  );
  expect([...name].length).toBeLessThanOrEqual(60);
  expect(name).toMatch(/^letter-data-intern-zoe-o-brien-nguyen-larkspur/);
  expect(name).not.toMatch(/-$/);
});
