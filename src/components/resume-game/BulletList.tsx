import * as React from 'react';
import type { BulletRecord } from '../../lib/resume-game';
import { scoreLabel } from '../../lib/resume-game';
import { cn } from '../../lib/utils';

type Props = {
  bullets: BulletRecord[];
  selectedBulletId: string | null;
  onSelect: (id: string) => void;
};

type ItemProps = {
  bullet: BulletRecord;
  isSelected: boolean;
  onSelect: (id: string) => void;
};

const BulletItem = React.memo(function BulletItem({ bullet, isSelected, onSelect }: ItemProps) {
  const delta = bullet.improvedScore - bullet.baselineScore;
  const label = scoreLabel(bullet.improvedScore);
  return (
    <button
      type="button"
      className={cn(
        'w-full rounded-lg px-3 py-3 text-left transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foam',
        isSelected ? 'bg-gold/12' : 'hover:bg-overlay/40'
      )}
      onClick={() => onSelect(bullet.id)}
      aria-pressed={isSelected}
      data-guide-improved={bullet.edited && delta > 0 ? '' : undefined}
    >
      <p
        className="overflow-hidden font-display text-base leading-snug text-foreground"
        style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}
      >
        {/* The line as it reads now, so a rewritten card shows its new wording. */}
        {bullet.edited && bullet.improved ? bullet.improved : bullet.original}
      </p>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs tabular-nums text-muted-foreground">
        <span className={label.color}>{label.label}</span>
        {bullet.edited && delta !== 0 ? (
          <span>
            {bullet.improvedScore}/100, from {bullet.baselineScore}
          </span>
        ) : (
          <span>{bullet.improvedScore}/100</span>
        )}
      </div>
    </button>
  );
});

export default React.memo(function BulletList({ bullets, selectedBulletId, onSelect }: Props) {
  return (
    <section data-bullet-list className="min-w-0 space-y-3">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold">Your lines</h2>
        <p className="text-sm text-muted-foreground">Pick one to rewrite</p>
      </div>
      {bullets.length === 0 ? (
        <p className="border-y border-border/40 py-6 text-sm text-muted-foreground">
          Run the analysis to find and score your lines.
        </p>
      ) : (
        <ul className="divide-y divide-border/40 border-y border-border/40">
          {bullets.map((bullet) => (
            <li key={bullet.id} className="py-1">
              <BulletItem
                bullet={bullet}
                isSelected={bullet.id === selectedBulletId}
                onSelect={onSelect}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});
