import { CopyRow, HELP_ROWS, HelpSection } from './HelpList';

type QuestionTemplate = {
  id: string;
  label: string;
  prompt: string;
};

type Props = {
  questionTemplates: QuestionTemplate[];
  scenarioId: string | undefined;
  onCopy: (value: string, key: string) => void;
  copiedKey: string | null;
};

export default function QuestionPrompts({
  questionTemplates,
  scenarioId,
  onCopy,
  copiedKey,
}: Props) {
  return (
    <HelpSection title="Question prompts" intro="End every rep with a thoughtful ask.">
      {!scenarioId ? (
        <p className="text-sm text-muted-foreground">
          Select a scenario above to generate question prompts.
        </p>
      ) : (
        <>
          {questionTemplates.length ? (
            <ul className={HELP_ROWS}>
              {questionTemplates.map((template) => {
                const key = `question-${template.id}-${scenarioId}`;
                return (
                  <CopyRow
                    key={template.id}
                    label={template.label}
                    line={template.prompt}
                    name={`${template.label} question prompt`}
                    copied={copiedKey === key}
                    onCopy={() => onCopy(template.prompt, key)}
                  />
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Document your go-to questions.</p>
          )}
          {questionTemplates.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Your custom audience and goal appear in the practice guidance. Preset examples remain
              fictional; adapt them to what is true for you.
            </p>
          )}
        </>
      )}
    </HelpSection>
  );
}
