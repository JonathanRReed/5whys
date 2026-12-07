import { describe, expect, it } from 'vitest';
import { highlightResume } from '../src/lib/resume-game/highlight';
import {
  countPowerVerbs,
  decodeEntities,
  escapeHtml,
  escapeRegExp,
  normalizeLine,
} from '../src/lib/resume-game/text';

describe('escapeRegExp', () => {
  it('escapes special regex characters', () => {
    const specials = 'hello.world*+?^$' + '{}()|[]\\';
    expect(escapeRegExp(specials)).toBe('hello\\.world\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\');
  });
});

describe('decodeEntities', () => {
  it('decodes standard HTML entities', () => {
    expect(
      decodeEntities('Hello&nbsp;world&amp;test&lt;tag&gt;&quot;quote&quot;&#39;single&#39;')
    ).toBe('Hello world&test<tag>"quote"\'single\'');
  });
});

describe('escapeHtml', () => {
  it('escapes special HTML characters', () => {
    expect(escapeHtml('<div>"Hello" & \'World\'</div>')).toBe(
      '&lt;div&gt;&quot;Hello&quot; &amp; &#39;World&#39;&lt;/div&gt;'
    );
  });
});

describe('normalizeLine', () => {
  it('decodes entities and strips bullet prefixes', () => {
    expect(normalizeLine('• Developed software')).toBe('Developed software');
    expect(normalizeLine('- Led a team')).toBe('Led a team');
    expect(normalizeLine('* Managed project')).toBe('Managed project');
  });

  it('returns empty string for resume headings', () => {
    expect(normalizeLine('SUMMARY')).toBe('');
    expect(normalizeLine('Experience')).toBe('');
    expect(normalizeLine('  EDUCATION  ')).toBe('');
    expect(normalizeLine('SKILLS')).toBe('');
  });

  it('returns empty string for date ranges', () => {
    expect(normalizeLine('Jan 2020 - Dec 2022')).toBe('');
    expect(normalizeLine('2019 – Current')).toBe('');
    expect(normalizeLine('2021')).toBe('');
  });
});

describe('highlightResume', () => {
  it('highlights power verbs', () => {
    const text = 'Spearheaded project and launched product.';
    const highlighted = highlightResume(text);
    expect(highlighted).toContain(
      '<mark class="bg-love/30 text-foreground px-1 rounded">Spearheaded</mark>'
    );
    expect(highlighted).toContain(
      '<mark class="bg-love/30 text-foreground px-1 rounded">launched</mark>'
    );
  });

  it('decodes HTML entities and escapes HTML tags before highlighting', () => {
    const text = 'Led &lt;script&gt;alert(1)&lt;/script&gt; training for 100% of new hires';
    const highlighted = highlightResume(text);
    expect(highlighted).toContain('&lt;script&gt;');
    expect(highlighted).not.toContain('<script>');
  });
});

describe('countPowerVerbs', () => {
  it('counts power verbs accurately', () => {
    const text = 'Spearheaded and launched 3 major initiatives; orchestrated team workflows.';
    expect(countPowerVerbs(text)).toBe(3);
  });
});
