import type { BulletRecord } from '../../lib/resume-game';
import { STRONG_SCORE } from '../../lib/resume-game';
import { Button } from '../ui/button';

type Props = {
  bullets: BulletRecord[];
  onExportMarkdown: () => void;
  onExportDocx: () => void;
};

const buttonClass = 'h-auto min-h-11 w-full whitespace-normal py-2 sm:w-auto';

/**
 * Where the lines stand now, as a count, and the review download. The
 * download is a report about the resume; nothing here calls it a resume.
 */
export default function Scoreboard({ bullets, onExportMarkdown, onExportDocx }: Props) {
  const total = bullets.length;
  const strong = bullets.filter((bullet) => bullet.improvedScore >= STRONG_SCORE).length;

  return (
    <section className="space-y-3 border-t border-border pt-8">
      <h2 className="text-2xl font-semibold">Download this review</h2>
      <p className="text-sm tabular-nums text-foreground">
        {strong} of {total} {total === 1 ? 'line' : 'lines'}{' '}
        {total === 1 || strong === 1 ? 'is' : 'are'} strong now, {STRONG_SCORE} or more.
      </p>
      <p className="max-w-[68ch] text-sm text-muted-foreground">
        The file lists each line, its score and parts, and any rewrite you made. It is a review of
        your resume, not a resume: copy the lines you want into your own document.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" onClick={onExportDocx} className={buttonClass}>
          Download this review (Word)
        </Button>
        <Button type="button" variant="outline" onClick={onExportMarkdown} className={buttonClass}>
          Download this review (Markdown)
        </Button>
      </div>
    </section>
  );
}
