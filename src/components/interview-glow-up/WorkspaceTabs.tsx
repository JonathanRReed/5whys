import type * as React from 'react';
import { cn } from '../../lib/utils';
import { TabsList, TabsTrigger } from '../ui/tabs';
import { ArchiveIcon, ClipboardIcon, PencilIcon, SearchIcon, TargetIcon } from './icons';

export type Tab = 'decode' | 'stories' | 'packet' | 'vault';

type Props = {
  showHUD: boolean;
  onLaunchHUD: () => void;
  counts: Record<Tab, number>;
};

// The three steps in the order a student does them, plus the library of every
// story ever written. The step count never lies: it is the number of things
// that exist at that stage.
const tabs: {
  id: Tab;
  label: string;
  step?: number;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'decode', label: 'Decode the job', step: 1, icon: SearchIcon },
  { id: 'stories', label: 'Build stories', step: 2, icon: PencilIcon },
  { id: 'packet', label: 'Pack the proof', step: 3, icon: ClipboardIcon },
  { id: 'vault', label: 'Library', icon: ArchiveIcon },
];

/**
 * Radix drives the tab semantics: roving tabindex, arrow-key navigation, and
 * the aria-controls wiring to each panel. The hand-rolled version claimed
 * role="tablist" while doing none of that, so arrow keys did nothing and every
 * tab sat in the tab order.
 */
export default function WorkspaceTabs({ showHUD, onLaunchHUD, counts }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border">
      <TabsList
        variant="line"
        // The list grows with its tabs: a fixed height let wrapped tabs spill
        // over the buttons below. A phone gets two even rows.
        className="grid h-auto w-full grid-cols-2 justify-start gap-1 bg-transparent p-0 sm:flex sm:w-auto sm:flex-wrap group-data-[orientation=horizontal]/tabs:h-auto"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const count = counts[tab.id];
          return (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              data-guide={`tab-${tab.id}`}
              className={cn(
                // May shrink and wrap its label, so at large text sizes it stays on screen.
                'group/step flex h-auto min-h-11 max-w-full flex-none items-center justify-start gap-2 whitespace-normal rounded-none border-0 border-b-2 border-transparent px-2 py-2.5 text-left text-sm font-semibold sm:px-3',
                'hover:text-foreground',
                // The plate colour marks where you are; filled stays for doing.
                'data-[state=active]:border-love data-[state=active]:bg-transparent data-[state=active]:text-foreground',
                'after:hidden'
              )}
            >
              {tab.step ? (
                <span
                  className="num-index text-xs group-data-[state=active]/step:text-love"
                  aria-hidden="true"
                >
                  {tab.step}
                </span>
              ) : (
                <Icon className="size-4" aria-hidden="true" />
              )}
              <span className="min-w-0">{tab.label}</span>
              {count > 0 && (
                <span className="tnum rounded-md bg-overlay/50 px-1.5 text-xs text-foreground">
                  {count}
                </span>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>
      {showHUD && (
        <button
          type="button"
          onClick={onLaunchHUD}
          className="mb-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-1 text-sm font-semibold text-foreground transition-colors hover:bg-overlay/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:mb-1 sm:ml-auto sm:min-h-9 sm:w-auto"
        >
          <TargetIcon className="size-4 text-love" />
          <span>Open the cheat sheet (HUD)</span>
        </button>
      )}
    </div>
  );
}
