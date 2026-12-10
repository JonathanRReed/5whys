import { QUIET_DELETE } from '../../lib/quiet-delete';
import { cn } from '../../lib/utils';
import type { NetworkingPracticeVersion } from '../../utils/storage';
import ConfirmButton from '../shared/ConfirmButton';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Textarea } from '../ui/textarea';

type Props = {
  versions: NetworkingPracticeVersion[];
  currentVersionId: string;
  currentVersion: NetworkingPracticeVersion | undefined;
  onVersionSelect: (versionId: string) => void;
  onCreateNewVersion: () => void;
  onDeleteCurrentVersion: () => void;
  onFieldChange: (field: 'title' | 'who' | 'where' | 'what' | 'notes', value: string) => void;
};

/**
 * Saved intros (stored as "versions"): one per scenario by default, more when
 * the student wants to keep a second take. Lives inside the "customize"
 * disclosure so the practice box stays the first thing on the page.
 */
export default function SavedIntros({
  versions,
  currentVersionId,
  currentVersion,
  onVersionSelect,
  onCreateNewVersion,
  onDeleteCurrentVersion,
  onFieldChange,
}: Props) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="grid gap-2">
        <Label htmlFor="version" className="text-sm font-semibold text-foreground">
          Saved intros
        </Label>
        <Select value={currentVersionId} onValueChange={onVersionSelect}>
          <SelectTrigger
            id="version"
            className="min-h-11 w-full border-border bg-overlay/30 data-[size=default]:h-auto sm:min-h-9"
          >
            <SelectValue placeholder="Pick an intro" />
          </SelectTrigger>
          <SelectContent className="border border-border bg-popover">
            {versions.map((version) => (
              <SelectItem key={version.id} value={version.id}>
                {version.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onCreateNewVersion}
            className="min-h-11 border-border text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-9"
          >
            Start another intro
          </Button>
          {versions.length > 1 ? (
            <ConfirmButton
              tone="destructive"
              confirmLabel="Delete this intro?"
              onConfirm={onDeleteCurrentVersion}
              className={cn('min-h-11 sm:min-h-9', QUIET_DELETE)}
            >
              Delete this intro
            </ConfirmButton>
          ) : null}
        </div>
      </div>
      <div className="grid gap-3">
        <div className="grid gap-1">
          <Label htmlFor="version-title" className="text-sm font-semibold text-foreground">
            Name this intro
          </Label>
          <Input
            id="version-title"
            value={currentVersion?.title ?? ''}
            onChange={(event) => onFieldChange('title', event.target.value)}
            placeholder="e.g., Career fair, short version"
            className="min-h-11 border-border bg-overlay/30 font-display text-foreground sm:min-h-9"
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="version-notes" className="text-sm font-semibold text-foreground">
            Notes for this intro
          </Label>
          <Textarea
            id="version-notes"
            value={currentVersion?.notes ?? ''}
            onChange={(event) => onFieldChange('notes', event.target.value)}
            placeholder="What you want this version to do differently"
            className="h-20 border-border bg-overlay/30 font-display text-base text-foreground placeholder:font-sans placeholder:text-sm md:text-base"
          />
        </div>
      </div>
    </div>
  );
}
