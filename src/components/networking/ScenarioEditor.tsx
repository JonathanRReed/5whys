import type { NetworkingPracticeVersion } from '../../utils/storage';
import { Textarea } from '../ui/textarea';

type Props = {
  currentVersion: NetworkingPracticeVersion | undefined;
  onFieldChange: (field: 'title' | 'who' | 'where' | 'what' | 'notes', value: string) => void;
};

const FIELDS = [
  {
    field: 'who' as const,
    title: 'Who',
    ariaLabel: 'Who you are speaking with',
    helpText:
      "Name or describe the person. Examples: 'Recruiter at the campus career fair', 'Alum on a panel', 'Professor after office hours'",
  },
  {
    field: 'where' as const,
    title: 'Where',
    ariaLabel: 'Where the networking conversation happens',
    helpText:
      "Describe the context. Examples: 'Career fair table with a line behind you', 'Coffee chat over Zoom', 'Club meeting after a guest talk'",
  },
  {
    field: 'what' as const,
    title: 'What',
    ariaLabel: 'What you want to ask or share',
    helpText:
      "Your specific goal. Examples: 'Ask what interns actually do day to day', 'Ask for one piece of advice on a first resume', 'Ask if they would be open to a 15-minute call'",
  },
];

export default function ScenarioEditor({ currentVersion, onFieldChange }: Props) {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {FIELDS.map(({ field, title, ariaLabel, helpText }) => (
        <div key={field} className="min-w-0 space-y-2">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <Textarea
            aria-label={ariaLabel}
            value={currentVersion?.[field] ?? ''}
            onChange={(event) => onFieldChange(field, event.target.value)}
            className="min-h-[140px] rounded-lg border-border/60 bg-card/40 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-foam"
          />
          <p className="text-xs leading-relaxed text-muted-foreground">{helpText}</p>
        </div>
      ))}
    </div>
  );
}
