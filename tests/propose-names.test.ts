import { describe, expect, it } from 'vitest';
import { proposeNames } from '../src/lib/application-desk';
import { SAMPLE_POSTING } from '../src/lib/posting';

describe('the names the Desk proposes from a pasted posting', () => {
  it('copies the role and employer from the posting’s own lines', () => {
    expect(proposeNames(SAMPLE_POSTING)).toEqual({
      title: 'Community Programs Intern (Summer)',
      company: 'Harbor Street Food Bank',
    });
    expect(
      proposeNames('Job title: Library Aide\nEmployer: Eastside Branch\n\nShelve books.')
    ).toEqual({ title: 'Library Aide', company: 'Eastside Branch' });
    expect(proposeNames('Barista at Corner Cup\n\nMake drinks.')).toEqual({
      title: 'Barista',
      company: 'Corner Cup',
    });
  });

  it('leaves a field empty rather than putting a city, a schedule or a heading in it', () => {
    expect(proposeNames('Camp Counselor\nSeattle | Full time\n').company).toBe('');
    expect(proposeNames('Camp Counselor\nRemote\n').company).toBe('');
    expect(proposeNames('About us\nWe are a growing team that helps people.\n')).toEqual({
      title: '',
      company: '',
    });
    expect(
      proposeNames('We are looking for a motivated person who enjoys helping people every day.\n')
    ).toEqual({ title: '', company: '' });
  });
});
