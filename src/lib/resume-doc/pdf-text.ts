/**
 * Text as pdf.js reads it out of a PDF, put back the way it was written.
 *
 * A PDF stores glyphs, and some fonts name a glyph by a compatibility
 * character: 文 as the Kangxi radical ⽂, an Arabic letter as its joined
 * presentation form, "fi" as one ligature. Only characters from those blocks
 * are normalized; NFKC on the whole text would also change ½, ™, x² and
 * full-width punctuation the visitor wrote on purpose.
 *
 * Right-to-left text is drawn in visual order, so pdf.js hands it over last
 * letter first, one item at a time, marked `dir: 'rtl'`.
 */

const COMPATIBILITY = /[⺀-⻿⼀-⿟ﬀ-ﭏﭐ-﷿ﹰ-﻾]/g;

/** Kangxi and CJK radicals, alphabetic and Arabic presentation forms, back to their letters. */
export function pdfGlyphText(text: string): string {
  return text.replace(COMPATIBILITY, (character) => character.normalize('NFKC'));
}

export interface PdfSegment {
  text: string;
  /** pdf.js reported the item as right to left. */
  rtl: boolean;
}

/** A space, a number or punctuation: it goes with the run around it. */
const neutral = (segment: PdfSegment) => !segment.rtl && !/\p{L}/u.test(segment.text);

/**
 * One line's segments in reading order. Each run of right-to-left segments,
 * with the spaces and numbers between them, is reversed; everything else
 * stays where it is. Left-to-right items next to each other inside the run
 * move as one piece in their own order, so "12", ",", "000" stays "12,000".
 */
export function logicalText(segments: readonly PdfSegment[]): string {
  const out: string[] = [];
  let at = 0;
  while (at < segments.length) {
    if (!segments[at].rtl) {
      out.push(segments[at].text);
      at += 1;
      continue;
    }
    let end = at;
    for (let next = at; next < segments.length; next += 1) {
      if (segments[next].rtl) end = next;
      else if (!neutral(segments[next])) break;
    }
    const pieces: string[] = [];
    for (let index = at; index <= end; index += 1) {
      const joinsLast = index > at && !segments[index].rtl && !segments[index - 1].rtl;
      if (joinsLast) pieces[pieces.length - 1] += segments[index].text;
      else pieces.push(segments[index].text);
    }
    out.push(...pieces.reverse());
    at = end + 1;
  }
  return out.join('');
}
