import { cn } from '../../lib/utils';
import QuickStartTiles from '../QuickStartTiles';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { LENSES, type Lens, lensConfig, normalizeTopic } from './shared';

type CareerHeaderProps = {
  showHeader: boolean;
  track: Lens;
  topic: string;
  onTrackChange: (track: Lens) => void;
  onTopicChange: (topic: string) => void;
  /** The placeholder in the visitor's register. Students by default. */
  topicPlaceholder?: string;
};

export default function CareerHeader({
  showHeader,
  track,
  topic,
  onTrackChange,
  onTopicChange,
  topicPlaceholder,
}: CareerHeaderProps) {
  const activeTrack = lensConfig(track);
  // Show what a sentence-shaped topic will be called in the prompts.
  const normalized = normalizeTopic(topic);
  const readsAs = normalized && normalized !== topic.trim() ? normalized : '';

  return (
    <>
      {showHeader && (
        <header className="space-y-4 text-center">
          <p className="eyebrow eyebrow-accent justify-self-center">The Five Whys</p>
          <h1 className="text-4xl font-semibold tracking-tight">Discover your why</h1>
          <p className="mx-auto max-w-2xl text-muted-foreground">
            Five questions, each one built from your previous answer. Choose a track, follow the
            chain from surface reason to root reason, and leave with a statement and a next step you
            can reuse across resume, interview, and networking prep.
          </p>
          <QuickStartTiles
            className="max-w-4xl"
            items={[
              {
                title: 'Pick your lens',
                body: 'Select "Career" when you have a target role to pressure-test, "Interest" when all you have is "I like biology," or start from something you did.',
              },
              {
                title: 'Answer in order',
                body: 'Each question is built from your last answer, so the next one opens once you have written a few words. A sentence is enough.',
              },
              {
                title: 'Save or export',
                body: 'Capture snapshots as you go, then export a JSON bundle with your full chain, root reason, and next step.',
              },
            ]}
          />
        </header>
      )}

      <div data-guide="why-track" className="space-y-4">
        <div className="space-y-3">
          <h2 id="why-start-title" className="text-lg font-semibold">
            Choose where to start
          </h2>
          <fieldset aria-labelledby="why-start-title" className="flex flex-wrap gap-2">
            {LENSES.map((key) => {
              const isActive = track === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onTrackChange(key)}
                  aria-pressed={isActive}
                  aria-describedby={isActive ? 'why-start-about' : undefined}
                  className={cn(
                    'min-h-10 rounded-lg border px-3.5 py-2 text-left text-sm transition-colors duration-150',
                    'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-ring',
                    isActive
                      ? 'border-foam bg-foam/12 font-medium text-foreground'
                      : 'border-border text-muted-foreground hover:bg-overlay/40 hover:text-foreground'
                  )}
                >
                  {lensConfig(key).label}
                </button>
              );
            })}
          </fieldset>
          <p id="why-start-about" className="text-sm text-muted-foreground">
            {activeTrack.description}
          </p>
        </div>
        <div>
          <Label htmlFor="career-topic" className="eyebrow text-[0.72rem] text-muted-foreground">
            {activeTrack.topicLabel}
          </Label>
          <Input
            id="career-topic"
            value={topic}
            onChange={(event) => onTopicChange(event.target.value)}
            placeholder={topicPlaceholder ?? activeTrack.topicPlaceholder}
            aria-describedby={readsAs ? 'career-topic-reads-as' : undefined}
            className="mt-1 h-12 rounded-none border-0 border-b border-border bg-transparent px-0 font-display text-xl text-foreground placeholder:font-sans placeholder:text-base placeholder:text-muted-foreground focus-visible:border-foam focus-visible:ring-0 sm:text-2xl md:text-2xl dark:bg-transparent"
          />
          {readsAs && (
            <p id="career-topic-reads-as" className="mt-2 text-xs text-muted-foreground">
              The prompts will call this <span className="text-foreground">{readsAs}</span>.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
