import * as React from 'react';
import { Label } from '../ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import type { Scenario } from './useNetworkingPractice';

type Props = {
  scenarios: Scenario[];
  currentScenario: Scenario | undefined;
  onScenarioChange: (scenarioId: string) => void;
  /** False when a saved profile says the visitor is past school. */
  studentFirst?: boolean;
};

const GROUPS = [
  { audience: 'student', label: 'Student situations' },
  { audience: 'transition', label: 'Career changers and professionals' },
] as const;

/**
 * One select for the scenarios, grouped by audience, plus a short summary of
 * the chosen one. On a phone this replaces a wall of buttons that used to sit
 * above the practice box.
 */
export default function ScenarioPicker({
  scenarios,
  currentScenario,
  onScenarioChange,
  studentFirst = true,
}: Props) {
  // For the guide: true once the visitor has used the picker.
  const [picked, setPicked] = React.useState(false);
  const ordered = studentFirst ? GROUPS : [...GROUPS].reverse();
  const studentCount = scenarios.filter((scenario) => scenario.audience === 'student').length;
  const groups = ordered
    .map((group) => ({
      ...group,
      scenarios: scenarios.filter((scenario) => scenario.audience === group.audience),
    }))
    .filter((group) => group.scenarios.length > 0);
  const ungrouped = scenarios.filter(
    (scenario) => !GROUPS.some((group) => group.audience === scenario.audience)
  );

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,320px)_1fr] md:items-start">
      <div className="grid min-w-0 gap-2">
        <Label htmlFor="scenario" className="eyebrow">
          Scenario
        </Label>
        <Select
          value={currentScenario?.id ?? ''}
          onValueChange={(value) => {
            setPicked(true);
            onScenarioChange(value);
          }}
          onOpenChange={(open) => {
            // Opening the list and keeping the same situation is a choice too.
            if (!open) setPicked(true);
          }}
        >
          <SelectTrigger
            id="scenario"
            data-guide-scenario={picked ? 'picked' : undefined}
            className="h-auto min-h-12 data-[size=default]:h-auto w-full min-w-0 max-w-full rounded-lg border-border bg-card/40 py-3 text-left text-base whitespace-normal [&>span]:line-clamp-none [&>span]:whitespace-normal"
          >
            <SelectValue placeholder="Pick a scenario" />
          </SelectTrigger>
          <SelectContent className="border border-border bg-popover">
            {groups.map((group) => (
              <SelectGroup key={group.audience}>
                <SelectLabel>{group.label}</SelectLabel>
                {group.scenarios.map((scenario) => (
                  <SelectItem key={scenario.id} value={scenario.id}>
                    {scenario.title}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
            {ungrouped.length > 0 && (
              <SelectGroup>
                {ungrouped.map((scenario) => (
                  <SelectItem key={scenario.id} value={scenario.id}>
                    {scenario.title}
                  </SelectItem>
                ))}
              </SelectGroup>
            )}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {scenarios.length} situations, {studentCount} of them for students. Pick the one closest
          to your next conversation.
        </p>
      </div>

      {currentScenario && (
        <dl className="grid min-w-0 gap-x-4 text-sm md:pt-6">
          {(
            [
              ['Focus', currentScenario.focus],
              ['Who', currentScenario.who],
              ['Where', currentScenario.where],
            ] as const
          ).map(([term, value]) => (
            <div key={term} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-3 py-1">
              <dt className="text-muted-foreground">{term}</dt>
              <dd className="wrap-anywhere text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
