import { CopyRow, HELP_ROWS, HelpSection } from './HelpList';

type Props = {
  rapportSamples: string[];
  scenarioId: string | undefined;
  onCopy: (value: string, key: string) => void;
  copiedKey: string | null;
  /** A plain hint about the person the visitor named. Not a line to copy. */
  prepNote?: string | null;
};

export default function RapportWarmups({
  rapportSamples,
  scenarioId,
  onCopy,
  copiedKey,
  prepNote,
}: Props) {
  return (
    <HelpSection title="Rapport warm-ups" intro="Steal a line or tweak it for your voice.">
      {!scenarioId ? (
        <p className="text-sm text-muted-foreground">
          Select a scenario above to generate rapport warm-ups.
        </p>
      ) : (
        <>
          {prepNote && <p className="text-sm text-foreground">{prepNote}</p>}
          {rapportSamples.length ? (
            <ul className={HELP_ROWS}>
              {rapportSamples.map((sample, index) => {
                const key = `rapport-${scenarioId}-${index}`;
                return (
                  <CopyRow
                    key={key}
                    line={sample}
                    name={`warm-up line ${index + 1}`}
                    copied={copiedKey === key}
                    onCopy={() => onCopy(sample, key)}
                  />
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Drop your favorite opener ideas here.</p>
          )}
          {rapportSamples.length > 0 && (
            <p className="text-xs text-muted-foreground">
              These lines are for the situation you picked, spoken by a fictional person. Adapt them
              to what is true for you.
            </p>
          )}
        </>
      )}
    </HelpSection>
  );
}
