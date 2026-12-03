/**
 * Text for a Word file's XML. XML 1.0 cannot hold C0 controls other than tab,
 * line feed and carriage return, U+FFFE, U+FFFF, or half of a surrogate pair,
 * and one of them makes Word refuse the whole file. Both .docx writers use
 * this one filter before escaping.
 */

/** The `Char` production of XML 1.0. */
const isXmlChar = (code: number) =>
  code === 0x9 ||
  code === 0xa ||
  code === 0xd ||
  (code >= 0x20 && code <= 0xd7ff) ||
  (code >= 0xe000 && code <= 0xfffd) ||
  (code >= 0x10000 && code <= 0x10ffff);

/** A vertical tab or form feed is how pasted text often carries a line break. */
export const SOFT_BREAK = /[\v\f]/;

/** Remove characters XML 1.0 cannot hold, or put `replacement` in their place. */
export function xmlSafe(text: string, replacement = ''): string {
  let safe = '';
  // By code point, so a lone half of a surrogate pair is seen on its own.
  for (const character of text) {
    safe += isXmlChar(character.codePointAt(0) ?? 0) ? character : replacement;
  }
  return safe;
}

/** Safe and escaped for an element's text. */
export function escapeXmlText(text: string, replacement = ''): string {
  return xmlSafe(text, replacement)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
