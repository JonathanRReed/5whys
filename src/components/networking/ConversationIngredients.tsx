import { CopyRow, HELP_ROWS, HelpSection } from './HelpList';
import type { Scenario } from './useNetworkingPractice';

type Props = {
  currentScenario: (Scenario & { customized?: boolean; presetTitle?: string }) | undefined;
  onCopy: (value: string, key: string) => void;
  copiedKey: string | null;
  /** False when a saved profile says the visitor is past school. */
  studentLike?: boolean;
  /** A line naming the application in focus, in the visitor's own words. */
  applicationLine?: string | null;
};

export default function ConversationIngredients({
  currentScenario,
  onCopy,
  copiedKey,
  studentLike = true,
  applicationLine,
}: Props) {
  const ingredients = [
    ...(applicationLine
      ? [{ id: 'from-application', label: 'From your application', line: applicationLine }]
      : []),
    ...(currentScenario?.ingredients ?? []),
  ];

  return (
    <HelpSection
      title="Sample lines"
      intro="A fictional speaker runs this scenario. Steal the structure, not the sentences. Only say things that are true for you."
    >
      {!currentScenario ? (
        <p className="text-sm text-muted-foreground">
          Select a scenario above to see its sample lines.
        </p>
      ) : ingredients.length ? (
        <>
          {currentScenario.customized && currentScenario.presetTitle && (
            <p className="text-xs text-muted-foreground">
              Written for "{currentScenario.presetTitle}". Your who and your ask are in the opening
              flow and the questions.
            </p>
          )}
          <ul className={HELP_ROWS}>
            {ingredients.map((ingredient) => {
              const key = `ingredient-${ingredient.id}-${currentScenario.id}`;
              return (
                <CopyRow
                  key={ingredient.id}
                  label={ingredient.label}
                  line={ingredient.line}
                  name={`${ingredient.label} line`}
                  copied={copiedKey === key}
                  onCopy={() => onCopy(ingredient.line, key)}
                />
              );
            })}
          </ul>
          {studentLike && (
            <p className="text-xs text-muted-foreground">
              No achievements to cite? Look for the honest lines: preparation, curiosity, and
              specific interest in the other person's work all count as value.
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          This scenario has no sample lines yet. Draft your own below.
        </p>
      )}
    </HelpSection>
  );
}
