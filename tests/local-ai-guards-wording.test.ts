import { describe, expect, it } from 'vitest';
import { findInventedClaims } from '../src/lib/local-ai/guards';

const claimed = (original: string, rewrite: string) =>
  findInventedClaims(original, rewrite).map((claim) => claim.text);

describe('a number keeps counting what it counted', () => {
  it('flags the same number put on a different thing', () => {
    expect(claimed('Reviewed 10 reports.', 'Reviewed 10 invoices.')).toEqual(['10']);
  });

  it('flags two percentages swapped between the things they measure', () => {
    const rewrite = 'Reduced delays by 20% and costs by 10%.';
    expect(claimed('Reduced delays by 10% and costs by 20%.', rewrite)).toEqual(['20%', '10%']);
    expect(
      claimed('Reduced delays by 10% and costs by 20%.', 'Reduced costs by 20% and delays by 10%.')
    ).toEqual([]);
  });

  it('reads a short unit as the same unit', () => {
    expect(claimed('Reduced wait by 10 min.', 'Reduced wait by 10 minutes.')).toEqual([]);
    expect(claimed('Tutored 3 hrs a week.', 'Tutored 3 hours a week.')).toEqual([]);
    expect(claimed('Volunteered for 2 yrs.', 'Volunteered for 2 years.')).toEqual([]);
    expect(claimed('Reduced wait by 10 min.', 'Reduced wait by 10 hours.')).toEqual(['10']);
  });

  it('checks only the number itself when the words around it are not in Latin script', () => {
    expect(claimed('راجعت 10 تقارير.', 'تمت مراجعة 10 من التقارير.')).toEqual([]);
    expect(claimed('راجعت 10 تقارير.', 'تمت مراجعة 12 من التقارير.')).toEqual(['12']);
  });

  it('accepts a reworded line that keeps the counted thing', () => {
    expect(claimed('Reviewed 10 reports.', 'Reviewed 10 monthly reports carefully.')).toEqual([]);
    expect(claimed('Reviewed 10 reports.', 'Reviewed 10 carefully.')).toEqual([]);
  });
});

describe('wording is not a name', () => {
  it('does not read a faithful rewording in a script without capitals as a name', () => {
    expect(claimed('整理了十份报告。', '完成了十份报告的整理。')).toEqual([]);
    expect(claimed('在大学图书馆为学生提供帮助。', '在校图书馆帮助学生。')).toEqual([]);
    expect(claimed('도서관에서 학생들을 도왔습니다.', '학생들을 도서관에서 지원했습니다.')).toEqual(
      []
    );
    expect(claimed('ساعدت الطلاب في المكتبة.', 'قدمت المساعدة للطلاب في المكتبة.')).toEqual([]);
  });

  it('does not read an ordinary opening word as a name', () => {
    expect(
      claimed('Answered questions from customers.', 'Customer questions were answered.')
    ).toEqual([]);
    expect(
      claimed('Reviewed grant forms accurately.', 'Accurate grant forms were reviewed.')
    ).toEqual([]);
  });

  it('still flags a new name that opens the sentence', () => {
    const ordinary = 'Reviewed 10 grant forms each week.';
    expect(claimed(ordinary, 'Acme grant forms were reviewed weekly.')).toContain('Acme');
    expect(
      claimed(
        'Prepared weekly customer reports.',
        'Acme hired me to prepare weekly customer reports.'
      )
    ).toContain('Acme');
  });
});
