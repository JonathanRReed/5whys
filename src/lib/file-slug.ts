/** Longest file name before the extension. */
const MAX_NAME = 60;

/**
 * A download name from words a visitor typed: "letter-data-intern-zoe".
 * Letters and numbers from any script are kept, so a role written in Arabic
 * or Chinese still names the file. Accents come off Latin letters only
 * (Zoë becomes zoe); in other scripts a mark can be part of the letter.
 */
export function slugFileName(prefix: string, text: string, fallback: string): string {
  const slug = text
    .normalize('NFKD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  const name = `${prefix}-${slug || fallback}`;
  return [...name].slice(0, MAX_NAME).join('').replace(/-+$/, '');
}
