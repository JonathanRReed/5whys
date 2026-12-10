import { STATION_STRIP, STATION_TAB, STATIONS } from './stations';

const BAR = 'rounded-md bg-border/45';

/**
 * The open application, in outline, while the desk loads: the same blocks in
 * the same places, so nothing moves when it arrives. The role and company are
 * the visitor's, written into these spans by CSS from what the page read
 * before its first paint (see application.astro), so they show at once.
 */
export default function DeskPlaceholder() {
  return (
    <div className="desk-returning space-y-8" data-testid="desk-placeholder">
      <p className="sr-only" role="status">
        Opening your desk.
      </p>
      <div className="space-y-4 border-b border-border pb-5">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div className="min-w-0 space-y-1">
            <p className="text-sm text-muted-foreground">Working on</p>
            <p className="min-w-0 max-w-full font-display text-2xl font-semibold wrap-anywhere text-foreground sm:text-3xl">
              <span className="desk-name-title" />
              <span className="desk-name-company text-muted-foreground" />
            </p>
            <p className="desk-name-due flex h-5 items-center">
              <span className={`${BAR} h-3 w-24`} />
            </p>
          </div>
          <div className="desk-name-switch flex w-full flex-wrap items-center gap-2 text-sm text-muted-foreground sm:w-auto">
            <span>Switch</span>
            <span className="h-9 w-full rounded-lg border border-border max-sm:h-11 sm:w-72" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2" aria-hidden="true">
          {['desk-name-sent w-28', 'w-44', 'w-36'].map((size) => (
            <span key={size} className={`${size} h-10 rounded-lg border border-border`} />
          ))}
        </div>
      </div>

      <div>
        <ol className={STATION_STRIP} aria-hidden="true">
          {STATIONS.map((station, index) => (
            <li key={station.id} className={STATION_TAB}>
              <span className="num-index mr-1.5 text-xs">{index + 1}</span>
              {station.label}
            </li>
          ))}
        </ol>
        <div
          className="grid animate-pulse gap-x-10 gap-y-8 pt-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]"
          aria-hidden="true"
        >
          <div className="space-y-3">
            <span className={`${BAR} block h-8 w-40`} />
            <span className="block h-96 rounded-md border border-border bg-card" />
          </div>
          <div className="space-y-4">
            <span className={`${BAR} block h-6 w-44`} />
            {['w-full', 'w-11/12', 'w-4/5', 'w-11/12'].map((width, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a fixed set of placeholder lines
              <span key={index} className="block border-t border-border pt-4">
                <span className={`${BAR} ${width} block h-4`} />
                <span className={`${BAR} mt-3 block h-8 w-48`} />
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
