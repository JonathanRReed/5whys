import { dismissFeatureFailure, useFeatureFailure } from '../lib/lazy-feature';

/** Says when a part of the studio could not load, and why. */
export default function FeatureFailureNotice() {
  const failure = useFeatureFailure();
  if (!failure) return null;

  return (
    <div
      role="alert"
      className="fixed inset-x-3 top-20 z-40 mx-auto max-w-xl space-y-2 rounded-xl bg-popover px-4 py-3 text-sm text-popover-foreground shadow-lg print:hidden"
    >
      <p>{failure}</p>
      <button
        type="button"
        onClick={dismissFeatureFailure}
        className="min-h-9 rounded-lg px-3 focus-visible:ring-2 focus-visible:ring-ring"
      >
        Dismiss
      </button>
    </div>
  );
}
