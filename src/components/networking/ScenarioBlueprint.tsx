import { HELP_ROWS, HelpSection } from './HelpList';
import type { Scenario } from './useNetworkingPractice';

type Props = {
  currentScenario: Scenario | undefined;
  scenarioSteps: string[];
};

export default function ScenarioBlueprint({ currentScenario, scenarioSteps }: Props) {
  return (
    <HelpSection
      title="Scenario blueprint"
      intro="Stay anchored on the intent, environment, and sequence."
    >
      {currentScenario ? (
        <>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Focus</dt>
              <dd className="text-foreground">{currentScenario.focus}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Setting</dt>
              <dd className="text-foreground">
                {currentScenario.mode}. {currentScenario.where}
              </dd>
            </div>
          </dl>
          <div>
            <p className="eyebrow mb-2">Opening flow</p>
            <ol className={HELP_ROWS}>
              {scenarioSteps.map((step, index) => (
                <li key={`${currentScenario.id}-step-${index}`} className="flex gap-3 py-3 text-sm">
                  <span className="num-index shrink-0 text-iris">{index + 1}</span>
                  <span className="min-w-0 flex-1 wrap-anywhere text-foreground">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Select a scenario above to see the blueprint.
        </p>
      )}
    </HelpSection>
  );
}
