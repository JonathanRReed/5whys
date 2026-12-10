import * as React from 'react';
import { hasWages } from '../../config/pay';
import {
  APPLICATION_DESK_KEY,
  type ApplicationDeskData,
  applyOfferChanges,
  createDefaultDeskData,
  createEmptyDesk,
  extrasPhrase,
  type FigureWorking,
  loadApplicationDesks,
  type OfferChanges,
  type OfferWorksheet,
  offerEquivalents,
  offerRange,
  offerRangeWorkings,
  PAY_PERIODS,
  type PayInput,
  type PayPeriod,
  type PercentField,
  periodPhrase,
  saveApplicationDesks,
  updateOfferWorksheet,
} from '../../lib/application-desk';
import {
  APPLICATIONS_KEY,
  activeApplicationId,
  addApplication,
  daysUntilDeadline,
  loadApplications,
  saveApplications,
  shortDate,
  type TrackedApplication,
} from '../../lib/applications';
import { readPostingFor, readReflectionReason } from '../../lib/career-bridge';
import { onDeviceCleared } from '../../lib/device-events';
import {
  createPayLoaders,
  createTitleSearch,
  formatPayValue,
  type Geography,
  lookupPay,
  type NationalDataset,
  type PayLookup,
  payAttributions,
  type TitleCandidate,
  type WageDataset,
} from '../../lib/pay';
import { type PostingPay, readPostingPay } from '../../lib/pay/posting-pay';
import { type ParsedRate, parseAmount, parsePayRate } from '../../lib/pay-input';
import { AS_WRITTEN, rangeWorkingText, roundedDigits } from '../../lib/pay-working';
import { cn, focusWhenReady } from '../../lib/utils';
import Announcer, { useSettledAnnouncement } from '../shared/Announcer';
import WordHelp from '../shared/WordHelp';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';

const PERIOD_LABEL: Record<PayPeriod, string> = {
  hour: 'per hour',
  week: 'per week',
  month: 'per month',
  year: 'per year',
};

const NEEDS_MORE = 'Needs more detail';

/**
 * An amount in the currency typed with the base pay, followed by what it is
 * for: "an hour", "a week", "a year", or "over 10 weeks".
 */
export const money = (value: number | null, per: string, symbol = '$', cents = false) =>
  value === null ? NEEDS_MORE : `${symbol}${amountText(value, cents)} ${per}`;

/**
 * An amount rounded once, half up, from its exact value: $15.045 is $15.05.
 * Intl reads the rounded digits as a decimal string, so it rounds nothing.
 */
const amountText = (value: number, cents = false) => {
  const places = cents ? 2 : 0;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  }).format(roundedDigits(value, places) as `${number}`);
};

/**
 * True when an amount, rounded to the cent, is not a whole number of
 * dollars. Base pay and overtime are then printed to the cent, because the
 * lines below are worked from them.
 */
const hasCents = (...values: Array<number | null | undefined>) =>
  values.some((value) => typeof value === 'number' && !roundedDigits(value, 2).endsWith('.00'));

/**
 * An amount, or both ends of a range when the posting gave one: "$21.15 to
 * $23.08 an hour". The top is shown only when it is known and higher.
 */
export const moneyRange = (
  low: number | null,
  high: number | null | undefined,
  per: string,
  symbol = '$',
  cents = false
) =>
  low === null
    ? NEEDS_MORE
    : typeof high === 'number' && high > low
      ? `${symbol}${amountText(low, cents)} to ${symbol}${amountText(high, cents)} ${per}`
      : money(low, per, symbol, cents);

/** Hours a week past which hourly work is usually paid as overtime in the United States. */
const OVERTIME_AFTER_HOURS = 40;

type Search = (query: string, limit?: number) => TitleCandidate[];

const MISSING_LABEL = {
  basePay: 'base pay',
  payPeriod: 'how often it is paid',
  hoursPerWeek: 'hours a week',
  weeksPerYear: 'weeks a year',
} as const;

/** Names only the fields that are still blank, so nobody is sent back to one they filled. */
function missingHint(missing: ReadonlyArray<keyof typeof MISSING_LABEL>): string {
  if (missing.length === 1 && missing[0] === 'payPeriod') {
    return 'Choose how often this is paid under "Paid" to see the figures.';
  }
  const names = missing.map((key) => MISSING_LABEL[key]);
  const list =
    names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `Fill in ${list} to complete the blank figures.`;
}

/** "hours a week and weeks a year": the blank fields a figure is waiting on. */
const listInputs = (inputs: readonly PayInput[]) => {
  const names = inputs.map((key) => MISSING_LABEL[key]);
  return names.length > 1
    ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
    : (names[0] ?? '');
};

/** One line of the worked-out figures: its name, the figure, and how it was reached. */
export interface FigureRow {
  term: string;
  value: string;
  /**
   * The arithmetic with the visitor's own numbers ("$800 × 52 ÷ 12"), "as
   * written" for a figure that is the number typed, or the inputs a blank
   * figure is waiting on ("needs weeks a year"). Empty when there is nothing
   * to say, such as before any pay is typed.
   */
  working: string;
  /** True when `working` is arithmetic, so a screen reader hears "worked out as" first. */
  arithmetic: boolean;
}

/**
 * The figures the worksheet shows, in order, with the working under each.
 * The working is generated from the same calculation that produced the
 * figure (`offerWorkings`), and a range shows its steps once for both ends.
 */
export function offerFigureRows(offer: OfferWorksheet): FigureRow[] {
  const { low, high: top } = offerRange(offer);
  const workings = offerRangeWorkings(offer);
  const symbol = offer.currency ?? '$';
  const period = periodPhrase(offer);
  const fullYear = period === 'a year';
  const hasBonus =
    (offer.guaranteedBonus ?? 0) > 0 || (offer.percentOfBase?.guaranteedBonus ?? 0) > 0;
  const hasVariable = (offer.variablePay ?? 0) > 0 || (offer.percentOfBase?.variablePay ?? 0) > 0;
  const hasOvertime = low.overtimeAnnual > 0;
  const notPromised =
    hasOvertime && hasVariable
      ? 'If the overtime and variable pay come through'
      : hasOvertime
        ? 'With the overtime'
        : 'If the variable pay comes through';
  const row = (
    term: string,
    key: keyof typeof workings.low,
    per: string,
    cents = false
  ): FigureRow => {
    const lowWorking: FigureWorking = workings.low[key];
    const highWorking = workings.high?.[key].working ?? null;
    const working = lowWorking.working
      ? rangeWorkingText(lowWorking.working, highWorking, symbol)
      : null;
    const lowValue = key === 'overtimeAnnual' ? low.overtimeAnnual : low[key];
    // A figure "as written" shows the amount as it was typed: $601.80 a
    // week, not $602.
    const asWritten = working === AS_WRITTEN;
    const value = moneyRange(
      lowValue,
      top?.[key],
      per,
      symbol,
      cents || (asWritten && hasCents(lowValue, top?.[key]))
    );
    if (working !== null) return { term, value, working, arithmetic: !asWritten };
    // Before any pay is typed every figure is blank, and the hint below the
    // list says what to fill in; after that, a blank figure names its inputs.
    const waiting =
      offer.basePay !== null && lowWorking.needs.length > 0
        ? `needs ${listInputs(lowWorking.needs)}`
        : '';
    return { term, value, working: waiting, arithmetic: false };
  };
  return [
    row('An hour', 'hourly', 'an hour', true),
    row('A week', 'weekly', 'a week'),
    // On a job shorter than a year, a month's pay is what a working month
    // pays, not what arrives every month of the year.
    row(fullYear ? 'A month' : 'A month of work', 'monthly', 'a month'),
    row('Total base pay', 'annualBase', period, hasCents(low.annualBase, top?.annualBase)),
    ...(hasOvertime
      ? [
          row(
            'Overtime, if you work it',
            'overtimeAnnual',
            period,
            hasCents(low.overtimeAnnual, top?.overtimeAnnual)
          ),
        ]
      : []),
    ...(hasBonus ? [row('With the guaranteed bonus', 'annualGuaranteed', period)] : []),
    ...(low.oneTime > 0
      ? [
          row(
            fullYear ? 'First year, with the one-time bonus' : 'With the one-time bonus',
            'firstYear',
            period
          ),
        ]
      : []),
    ...(low.oneTime > 0 && fullYear ? [row('Each year after', 'annualGuaranteed', period)] : []),
    ...(hasOvertime || hasVariable ? [row(notPromised, 'annualWithVariable', period)] : []),
  ];
}

export default function PayTool() {
  const [query, setQuery] = React.useState('');
  const [search, setSearch] = React.useState<Search | null>(null);
  const [national, setNational] = React.useState<NationalDataset | null>(null);
  const [geographies, setGeographies] = React.useState<Geography[]>([]);
  const [dataState, setDataState] = React.useState<'idle' | 'loading' | 'ready' | 'titles-only'>(
    'idle'
  );
  const [picked, setPicked] = React.useState<TitleCandidate | null>(null);
  const [placeId, setPlaceId] = React.useState('');
  const [place, setPlace] = React.useState<WageDataset | null>(null);
  const loaders = React.useMemo(
    () => createPayLoaders((url) => fetch(url, { credentials: 'omit' })),
    []
  );

  // Data loads the first time the visitor types, never on page load, and the
  // typed title is only ever searched in memory. Without wage figures built
  // in, the lookup is not shown and nothing is requested.
  const ensureData = React.useCallback(async () => {
    if (!hasWages || dataState !== 'idle') return;
    setDataState('loading');
    const [wages, places] = await Promise.all([
      loaders.loadNational().catch(() => null),
      loaders.loadGeographies().catch(() => [] as Geography[]),
    ]);
    try {
      const titles = await loaders.loadTitles();
      setSearch(() => createTitleSearch(titles, wages?.crosswalk ?? {}));
      setNational(wages);
      setGeographies(places);
      setDataState(wages ? 'ready' : 'titles-only');
    } catch {
      setDataState('titles-only');
    }
  }, [dataState, loaders]);

  React.useEffect(() => {
    if (!hasWages || !placeId) {
      setPlace(null);
      return undefined;
    }
    let cancelled = false;
    loaders
      .loadGeography(placeId)
      .then((dataset) => !cancelled && setPlace(dataset))
      .catch(() => !cancelled && setPlace(null));
    return () => {
      cancelled = true;
    };
  }, [placeId, loaders]);

  // "Marketing intern, summer 2027" is not an occupation. Search on the work
  // itself, and say that intern pay is not measured separately.
  const occupationQuery = React.useMemo(
    () =>
      query
        .replace(
          /\b(intern(ship)?|co-?op|trainee|summer|fall|autumn|winter|spring|part[- ]time|full[- ]time|(19|20)\d{2})\b/gi,
          ' '
        )
        .replace(/[,()|-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    [query]
  );
  const isInternSearch = /\b(intern(ship)?|co-?op|trainee)\b/i.test(query);
  // A title carried over from an application loads the list without a tap.
  React.useEffect(() => {
    if (query && dataState === 'idle') void ensureData();
  }, [query, dataState, ensureData]);

  const candidates = React.useMemo(
    () => (search && occupationQuery.length >= 2 ? search(occupationQuery, 8) : []),
    [search, occupationQuery]
  );
  // Read the count of matches once the visitor stops typing, not per keystroke.
  const [typed, setTyped] = React.useState(false);
  const searchMessage = useSettledAnnouncement(
    picked || !search || occupationQuery.length < 2
      ? ''
      : candidates.length === 0
        ? 'No occupation matches that title.'
        : `${candidates.length} ${candidates.length === 1 ? 'occupation matches' : 'occupations match'}. Pick the occupation that fits.`,
    typed
  );

  const lookup: PayLookup | null = React.useMemo(() => {
    if (!picked?.occupationCode || !national) return null;
    try {
      return lookupPay({
        occupationCode: picked.occupationCode,
        national,
        geography: place ?? undefined,
      });
    } catch {
      return null;
    }
  }, [picked, national, place]);

  const [applications, setApplications] = React.useState<TrackedApplication[]>([]);
  const [appId, setAppId] = React.useState('');
  const [desks, setDesks] = React.useState<ApplicationDeskData>(createDefaultDeskData);
  const [scratch, setScratch] = React.useState<OfferWorksheet>(() => createEmptyDesk().offer);

  React.useEffect(() => {
    const apps = loadApplications();
    const saved = loadApplicationDesks();
    setApplications(apps.applications);
    setDesks(saved);
    const wanted = new URLSearchParams(window.location.search).get('id');
    const known = apps.applications.some((a) => a.id === wanted);
    setAppId(
      known && wanted
        ? wanted
        : openingApplication(apps.applications, saved, activeApplicationId(apps))
    );
    // Arriving from an application's desk: start from that role's title. The
    // title is read from this device's storage, never from the address.
    const from = apps.applications.find((a) => a.id === wanted);
    if (hasWages && from?.title) setQuery(from.title);
  }, []);

  // The pay and hours the chosen application's posting states, read by rule.
  const [posting, setPosting] = React.useState<{ title: string; pay: PostingPay } | null>(null);
  React.useEffect(() => {
    if (!appId) {
      setPosting(null);
      return;
    }
    const found = readPostingFor(appId);
    const pay = found ? readPostingPay(found.text) : null;
    setPosting(found && pay ? { title: found.title, pay } : null);
  }, [appId]);

  // The reason the visitor reached in the Five Whys, to weigh offers against.
  const [reason, setReason] = React.useState<{ reason: string; topic: string } | null>(null);
  React.useEffect(() => {
    setReason(readReflectionReason());
  }, []);

  /**
   * Show one application's worksheet. The address names it too, so a reload
   * or another tab opens on the same offer, as the desk does.
   */
  const showApp = (id: string) => {
    setAppId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('id', id);
    else url.searchParams.delete('id');
    window.history.replaceState(window.history.state, '', url);
  };

  // Whether the visitor has changed the worksheet on this visit, so a saved
  // offer loading is not read out.
  const [offerEdited, setOfferEdited] = React.useState(false);
  const heldDesks = React.useRef<ReturnType<typeof loadApplicationDesks> | null>(null);
  const [unsaved, setUnsaved] = React.useState(false);
  // Set when the application this worksheet was saved with went away in
  // another tab (removed, or the device cleared).
  const [gone, setGone] = React.useState(false);

  /**
   * Read applications and worksheets again. If the chosen application no
   * longer exists, the worksheet stops saving under it and empties, so an
   * open page cannot bring removed or cleared work back.
   */
  const shownAppId = React.useRef(appId);
  shownAppId.current = appId;
  const reread = React.useCallback(() => {
    const apps = loadApplications();
    setApplications(apps.applications);
    if (!heldDesks.current) setDesks(loadApplicationDesks());
    const current = shownAppId.current;
    if (!current || apps.applications.some((a) => a.id === current)) return;
    heldDesks.current = null;
    setUnsaved(false);
    setScratch(createEmptyDesk().offer);
    setGone(true);
    setAppId('');
  }, []);

  React.useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === APPLICATIONS_KEY ||
        event.key === APPLICATION_DESK_KEY
      )
        reread();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') reread();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', reread);
    document.addEventListener('visibilitychange', onVisible);
    const stop = onDeviceCleared(() => {
      // An unsaved worksheet is only on this screen: a clear empties that too.
      heldDesks.current = null;
      setScratch(createEmptyDesk().offer);
      reread();
    });
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', reread);
      document.removeEventListener('visibilitychange', onVisible);
      stop();
    };
  }, [reread]);

  const offer = appId ? (desks.desks[appId]?.offer ?? createEmptyDesk().offer) : scratch;
  const changeOffer = (changes: OfferChanges) => {
    setOfferEdited(true);
    if (!appId) {
      setScratch((current) => applyOfferChanges(current, changes));
      return;
    }
    if (!loadApplications().applications.some((a) => a.id === appId)) {
      reread();
      return;
    }
    // Build on the store as it is now, so work saved in another tab is kept.
    // If the browser will not save, build on what this page holds instead, so
    // the next field does not undo the last one.
    const next = updateOfferWorksheet(heldDesks.current ?? loadApplicationDesks(), appId, changes);
    const saved = saveApplicationDesks(next);
    heldDesks.current = saved ? null : next;
    setUnsaved(!saved);
    setDesks(next);
  };
  const { low: equivalents, high: top } = offerRange(offer);
  const symbol = offer.currency ?? '$';
  const period = periodPhrase(offer);
  const extras = extrasPhrase(offer);
  const fullYear = period === 'a year';
  const shown = {
    hourly: moneyRange(equivalents.hourly, top?.hourly, 'an hour', symbol, true),
    weekly: moneyRange(equivalents.weekly, top?.weekly, 'a week', symbol),
    monthly: moneyRange(equivalents.monthly, top?.monthly, 'a month', symbol),
    base: moneyRange(
      equivalents.annualBase,
      top?.annualBase,
      period,
      symbol,
      hasCents(equivalents.annualBase, top?.annualBase)
    ),
  };
  const offerMessage = useSettledAnnouncement(
    shown.hourly === NEEDS_MORE && shown.base === NEEDS_MORE
      ? ''
      : `Works out to ${[shown.hourly, shown.weekly, shown.monthly, shown.base]
          .filter((text) => text !== NEEDS_MORE)
          .join(', ')}, before taxes.${
          equivalents.annualGuaranteed !== null &&
          equivalents.annualGuaranteed !== equivalents.annualBase
            ? ` With the guaranteed bonus, ${moneyRange(equivalents.annualGuaranteed, top?.annualGuaranteed, period, symbol)}.`
            : ''
        }${
          equivalents.oneTime > 0
            ? ` ${fullYear ? 'The first year, with the one-time bonus' : 'With the one-time bonus'}, ${moneyRange(equivalents.firstYear, top?.firstYear, period, symbol)}.`
            : ''
        }${
          equivalents.annualWithVariable !== null &&
          equivalents.annualWithVariable !== equivalents.annualGuaranteed
            ? ` If the pay that is not promised comes through, ${moneyRange(equivalents.annualWithVariable, top?.annualWithVariable, period, symbol)}.`
            : ''
        }`,
    offerEdited
  );
  const hasOvertime = equivalents.overtimeAnnual > 0;
  const longHours =
    offer.payPeriod === 'hour' &&
    (offer.hoursPerWeek ?? 0) > OVERTIME_AFTER_HOURS &&
    offer.overtimeHoursPerWeek === null;

  const [adding, setAdding] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState('');
  const [newCompany, setNewCompany] = React.useState('');
  const [addFailed, setAddFailed] = React.useState<string | null>(null);
  const [pendingOfferId, setPendingOfferId] = React.useState<string | null>(null);
  const addOffer = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newTitle.trim()) return;
    const stored = loadApplications();
    let id = pendingOfferId;
    if (id && !stored.applications.some((application) => application.id === id)) {
      setPendingOfferId(null);
      setApplications(stored.applications);
      setAddFailed(
        'The named offer was removed. Your worksheet is still here. Save it as a new offer.'
      );
      return;
    }
    if (!id) {
      const { data, application } = addApplication(stored, {
        title: newTitle,
        company: newCompany,
      });
      if (!saveApplications(data)) {
        setAddFailed('Could not save the offer name. Check your browser storage and try again.');
        return;
      }
      id = application.id;
      setApplications(data.applications);
    }
    const kept = !appId && JSON.stringify(scratch) !== JSON.stringify(createEmptyDesk().offer);
    if (kept) {
      const latest = loadApplicationDesks();
      const persisted = latest.desks[id]?.offer;
      if (
        pendingOfferId &&
        persisted &&
        JSON.stringify(persisted) !== JSON.stringify(createEmptyDesk().offer)
      ) {
        setPendingOfferId(null);
        setAddFailed(
          'This offer has a worksheet saved in another tab. Your worksheet is still here. Save it as a new offer.'
        );
        return;
      }
      const next = updateOfferWorksheet(latest, id, {
        ...scratch,
        percentOfBase: scratch.percentOfBase ?? {},
      });
      if (!saveApplicationDesks(next)) {
        setPendingOfferId(id);
        setAddFailed(
          'The offer name was saved. Your worksheet is still on this page. Check your browser storage and retry before closing it.'
        );
        return;
      }
      setDesks(next);
      setScratch(createEmptyDesk().offer);
    }
    setPendingOfferId(null);
    setAddFailed(null);
    setGone(false);
    showApp(id);
    setNewTitle('');
    setNewCompany('');
    setAdding(false);
    focusWhenReady('offer-title');
  };
  const credits = payAttributions();

  // Yearly base pay, when it can be worked out, is what a percentage refers to.
  const yearlyBase = offerEquivalents({ ...offer, overtimeHoursPerWeek: null }).annualBase;

  const field = (
    label: string,
    key: NumberKey,
    options: {
      hint?: string;
      min?: number;
      max?: number;
      percent?: boolean;
      unit?: 'hours' | 'weeks';
      example?: string;
      sum?: boolean;
      range?: boolean;
    } = {}
  ) => (
    <AmountField
      key={`${appId}-${key}`}
      label={label}
      hint={options.hint}
      guide={`offer-${key}`}
      value={offer[key] ?? null}
      to={key === 'basePay' ? (offer.basePayTo ?? null) : null}
      percent={isPercentField(key) ? (offer.percentOfBase?.[key] ?? null) : null}
      symbol={key === 'basePay' ? (offer.currency ?? null) : null}
      parse={(text) => {
        const readAmount = key === 'basePay' ? parsePayRate : parseAmount;
        const parsed = readAmount(text, {
          label,
          min: options.min,
          max: options.max,
          money: isMoneyField(key),
          unit: options.unit,
          example: options.example,
          sum: options.sum,
          range: options.range,
          ...(options.percent ? { percentOf: yearlyBase } : {}),
        });
        // One offer, one currency: the one typed with the base pay.
        const typed = parsed.ok ? (parsed.currency ?? (text.includes('$') ? '$' : null)) : null;
        if (key !== 'basePay' && typed && typed !== symbol) {
          return {
            ok: false,
            value: null,
            error: `${label} is in ${typed}, but the base pay is in ${symbol}. Use one currency for the offer.`,
          };
        }
        return parsed;
      }}
      percentOf={options.percent ? yearlyBase : undefined}
      onCommit={(value, percent, currency, to, payPeriod) =>
        changeOffer(
          isPercentField(key)
            ? { [key]: value, percentOfBase: { [key]: percent ?? null } }
            : key === 'basePay'
              ? {
                  basePay: value,
                  basePayTo: to ?? null,
                  ...(currency !== undefined ? { currency } : {}),
                  ...(payPeriod ? { payPeriod } : {}),
                }
              : { [key]: value }
        )
      }
    />
  );

  // Every application with an offer started, for the side-by-side table.
  const compared = applications
    .map((application) => ({ application, offer: desks.desks[application.id]?.offer }))
    .filter(
      (entry): entry is { application: TrackedApplication; offer: OfferWorksheet } =>
        entry.offer !== undefined && entry.offer.basePay !== null
    )
    .map((entry) => {
      const { low, high } = offerRange(entry.offer);
      return { ...entry, figures: low, high };
    });
  const anyOneTime = compared.some(({ figures }) => figures.oneTime > 0);
  // Offers the visitor has in hand, whatever their pay, for the "Deciding" block.
  const offersInHand = applications
    .map((application) => ({ application, offer: desks.desks[application.id]?.offer }))
    .filter(
      (entry): entry is { application: TrackedApplication; offer: OfferWorksheet } =>
        entry.offer?.received === true
    );
  const chosen = applications.find((application) => application.id === appId) ?? null;

  // The posting's figures are offered while the worksheet does not already hold them.
  const fromPosting = posting?.pay;
  const postingDiffers =
    !!fromPosting &&
    ((fromPosting.basePay !== null &&
      (offer.basePay !== fromPosting.basePay ||
        (offer.basePayTo ?? null) !== fromPosting.basePayTo ||
        offer.payPeriod !== fromPosting.payPeriod)) ||
      (fromPosting.hoursPerWeek !== null && offer.hoursPerWeek !== fromPosting.hoursPerWeek) ||
      (fromPosting.basePay !== null && !!offer.currency));
  const applyPostingPay = () => {
    if (!fromPosting) return;
    changeOffer({
      ...(fromPosting.basePay !== null
        ? {
            basePay: fromPosting.basePay,
            basePayTo: fromPosting.basePayTo,
            payPeriod: fromPosting.payPeriod,
            // A posting's figures are read in dollars: the worksheet follows,
            // so a dollar amount is never relabelled in another currency.
            currency: '$',
          }
        : {}),
      ...(fromPosting.hoursPerWeek !== null ? { hoursPerWeek: fromPosting.hoursPerWeek } : {}),
    });
  };

  return (
    <div className="space-y-14">
      <section aria-labelledby="offer-title" className="space-y-5">
        <div className="space-y-2">
          <h2
            id="offer-title"
            tabIndex={-1}
            className="text-2xl font-semibold focus:outline-hidden"
          >
            Offer worksheet
          </h2>
          <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
            Put an offer or a posted rate into one set of terms. Nothing is assumed: if hours or
            weeks are blank, the figure that needs them stays blank.
          </p>
          <WordHelp words={['basePay', 'variablePay', 'overtime']} />
          {gone && (
            <p role="alert" className="rounded-lg bg-gold/12 px-3 py-2 text-sm text-foreground">
              The application this worksheet was saved with was removed in another tab, so the
              worksheet was emptied and is no longer saved.
            </p>
          )}
          {unsaved && (
            <p role="alert" className="rounded-lg bg-gold/12 px-3 py-2 text-sm text-foreground">
              This browser would not save your last change. It is still on this page, but it will be
              gone when the page closes.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {applications.length > 0 ? (
              <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>Save with</span>
                <select
                  value={appId}
                  disabled={pendingOfferId !== null}
                  onChange={(event) => {
                    setGone(false);
                    showApp(event.target.value);
                  }}
                  className="h-10 w-full min-w-0 max-w-[18rem] rounded-md border border-border/50 bg-transparent px-2 text-sm text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">No application (not saved)</option>
                  {applications.map((application) => (
                    <option key={application.id} value={application.id}>
                      {application.title}
                      {application.company ? `, ${application.company}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-sm text-muted-foreground">
                This worksheet is not saved until it belongs to an offer.
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={adding}
              disabled={pendingOfferId !== null}
              onClick={() => setAdding((open) => !open)}
            >
              {adding ? 'Cancel' : appId ? 'Add another offer' : 'Name and save this offer'}
            </Button>
          </div>
          {adding && (
            <form
              onSubmit={addOffer}
              aria-label="Another offer to compare"
              className="grid max-w-2xl gap-3 sm:grid-cols-[2fr_2fr_auto] sm:items-end"
            >
              <label className="space-y-1">
                <span className="block text-sm text-muted-foreground">Role</span>
                <Input
                  value={newTitle}
                  readOnly={pendingOfferId !== null}
                  onChange={(event) => setNewTitle(event.target.value)}
                  placeholder="Summer camp counselor"
                  className="text-base"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="block text-sm text-muted-foreground">
                  Company or organization (optional)
                </span>
                <Input
                  value={newCompany}
                  readOnly={pendingOfferId !== null}
                  onChange={(event) => setNewCompany(event.target.value)}
                  placeholder="Lakeside YMCA"
                  className="text-base"
                />
              </label>
              <Button type="submit" disabled={!newTitle.trim()}>
                {pendingOfferId ? 'Retry saving worksheet' : 'Save offer'}
              </Button>
              <p className="text-xs text-muted-foreground sm:col-span-3">
                It is tracked like any application, so it also shows on the dashboard and the
                Application Desk.
                {!appId && scratch.basePay !== null ? ' What you typed below goes with it.' : ''}
              </p>
              {addFailed && (
                <p
                  role="alert"
                  className="rounded-lg bg-gold/12 px-3 py-2 text-sm text-foreground sm:col-span-3"
                >
                  {addFailed}
                </p>
              )}
            </form>
          )}
        </div>

        {posting && postingDiffers && (
          <div
            className="max-w-3xl space-y-2 rounded-xl border border-foam/35 bg-foam/8 p-4 text-sm"
            data-testid="posting-pay"
          >
            <p className="text-foreground">
              The posting you decoded{posting.title ? ` for ${posting.title}` : ''} says:
            </p>
            <ul className="space-y-1">
              {posting.pay.quotes.map((line) => (
                <li key={line} className="font-mono text-xs text-muted-foreground wrap-anywhere">
                  {line}
                </li>
              ))}
            </ul>
            {posting.pay.hoursPerWeekTo !== null && posting.pay.hoursPerWeek !== null && (
              <p className="text-xs text-muted-foreground">
                Hours a week will take the low end, {posting.pay.hoursPerWeek}. Change it if you
                expect more.
              </p>
            )}
            {offer.currency && fromPosting?.basePay !== null && (
              <p className="text-xs text-foreground" data-testid="posting-pay-currency">
                This worksheet is in {offer.currency}. The posting's figures are read in dollars, so
                using them switches the worksheet to dollars. Check the other amounts after.
              </p>
            )}
            <Button type="button" size="sm" onClick={applyPostingPay}>
              Use the figures from the posting
            </Button>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-2">
          <div className="grid content-start gap-4 sm:grid-cols-2">
            {field('Base pay', 'basePay', {
              range: true,
              hint: 'Enter a number, a rate like $20/hour, or a range like 44k to 48k.',
            })}
            <label className="space-y-1">
              <span className="block text-sm text-muted-foreground">Paid</span>
              <select
                value={offer.payPeriod ?? ''}
                data-guide="offer-period"
                onChange={(event) =>
                  changeOffer({ payPeriod: (event.target.value || null) as PayPeriod | null })
                }
                className="h-9 w-full rounded-md border border-border/50 bg-transparent px-2 text-base text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Choose</option>
                {PAY_PERIODS.map((period) => (
                  <option key={period} value={period}>
                    {PERIOD_LABEL[period]}
                  </option>
                ))}
              </select>
            </label>
            {field('Hours a week', 'hoursPerWeek', {
              min: 1,
              max: 100,
              unit: 'hours',
              example: '20',
              hint: 'The hours you expect to work, even on a salary.',
            })}
            {field('Weeks a year', 'weeksPerYear', {
              min: 1,
              max: 52,
              unit: 'weeks',
              example: '10 or 52',
              hint: 'A full year is 52. A summer role might be 10 or 12. During the school year, count the weeks you expect to work.',
            })}
            {offer.payPeriod === 'hour' &&
              field('Overtime each week, in hours', 'overtimeHoursPerWeek', {
                min: 0,
                max: 60,
                unit: 'hours',
                example: '5',
                hint: 'Counted at time and a half. Leave blank if there is none.',
              })}
            {field(`Guaranteed bonus, ${extras}`, 'guaranteedBonus', {
              percent: true,
              sum: true,
              hint: fullYear
                ? 'An amount, or a percentage of base pay such as 5%.'
                : `The amount promised ${extras}, not a yearly rate. Or a percentage of base pay such as 5%.`,
            })}
            {field(`Variable pay, ${extras}`, 'variablePay', {
              percent: true,
              sum: true,
              hint: 'Commission, tips, equity or a bonus "up to" an amount: not promised. Add parts with +, such as 35000 + 40000.',
            })}
            {field('One-time bonus', 'oneTimeBonus', {
              sum: true,
              hint: 'A signing or relocation bonus, paid once. It counts in the first year only.',
            })}
            <label className="space-y-1 sm:col-span-2">
              <span className="block text-sm text-muted-foreground">Notes</span>
              <Textarea
                rows={3}
                value={offer.notes}
                onChange={(event) => changeOffer({ notes: event.target.value })}
                placeholder="Benefits, schedule, start date, anything else that matters to you."
                className="text-base"
              />
            </label>
            {appId && (
              <div className="space-y-3 sm:col-span-2">
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={offer.received === true}
                    onChange={(event) => changeOffer({ received: event.target.checked })}
                    className="h-4 w-4 accent-foam"
                  />
                  I have this offer and need to answer it
                </label>
                {offer.received && (
                  <label className="block max-w-xs space-y-1">
                    <span className="block text-sm text-muted-foreground">Answer by</span>
                    <Input
                      type="date"
                      value={offer.answerBy ?? ''}
                      onChange={(event) => changeOffer({ answerBy: event.target.value || null })}
                      className="text-base"
                    />
                  </label>
                )}
              </div>
            )}
          </div>

          <Announcer message={offerMessage} />
          <div className="content-start space-y-3">
            <div
              className="space-y-3 rounded-xl border border-border/40 p-5"
              data-guide="offer-results"
            >
              {/* The figures are the list; the notes about them follow it. */}
              <dl className="space-y-3">
                {offerFigureRows(offer).map(({ term, value, working, arithmetic }) => (
                  <div key={term} className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <dt className="text-sm text-muted-foreground">{term}</dt>
                    <dd
                      className={cn(
                        // A long figure wraps inside the panel instead of widening the page,
                        // between words where it can ("a month", not "a m onth").
                        'ml-auto min-w-0 max-w-full text-right font-mono text-base tabular-nums wrap-anywhere',
                        value === NEEDS_MORE ? 'text-muted-foreground' : 'text-foreground'
                      )}
                    >
                      {value}
                    </dd>
                    {working && (
                      // The working belongs to the same term: a screen reader hears it
                      // after the figure, as part of what the figure is.
                      <dd
                        className="basis-full text-right font-mono text-xs leading-relaxed tabular-nums text-muted-foreground wrap-anywhere"
                        data-testid="pay-working"
                      >
                        {arithmetic && <span className="sr-only">Worked out as </span>}
                        {/* An operator stays with the number after it when the line wraps. */}
                        {working.replace(/ ([×÷+]) /g, ' $1\u00a0')}
                      </dd>
                    )}
                  </div>
                ))}
              </dl>
              <p className="pt-1 text-xs text-muted-foreground">
                All figures are before taxes and deductions. A month counts 52 weeks over 12 months.
              </p>
              {offer.basePayTo !== undefined && (
                <p className="text-xs text-muted-foreground">
                  The pay was given as a range, so each figure shows both ends. An offer names one
                  figure: ask which end, and why.
                </p>
              )}
              {equivalents.oneTime > 0 && (
                <p className="text-xs text-muted-foreground">
                  The one-time bonus is paid once, so it is kept out of every yearly figure but the
                  first.
                </p>
              )}
              {hasOvertime && (
                <p className="text-xs text-muted-foreground">
                  Overtime depends on the hours you are given, so it is expected, not promised. It
                  is kept out of the base and counted only in the last line.
                </p>
              )}
              {longHours && (
                <p className="text-xs text-foreground" data-testid="overtime-hint">
                  In the United States, hours over {OVERTIME_AFTER_HOURS} a week are usually paid at
                  time and a half for hourly workers. If some of these hours are overtime, put{' '}
                  {OVERTIME_AFTER_HOURS} in "Hours a week" and the rest in "Overtime each week, in
                  hours".
                </p>
              )}
              {offer.payPeriod !== null && offer.payPeriod !== 'hour' && offer.basePay !== null && (
                <p className="text-xs text-muted-foreground">
                  A salary usually pays the same however many hours you work, so more hours a week
                  means less an hour.
                </p>
              )}
              {equivalents.missing.length > 0 && offer.basePay !== null && (
                <p className="text-xs text-foreground" data-testid="pay-missing-hint">
                  {missingHint(equivalents.missing)}
                </p>
              )}
            </div>
            {chosen && (
              <p className="text-sm text-muted-foreground">
                Next:{' '}
                <a
                  className="text-foreground underline underline-offset-4 hover:text-foam"
                  href={`/application/?id=${encodeURIComponent(chosen.id)}`}
                >
                  back to {chosen.title}
                  {chosen.company ? ` at ${chosen.company}` : ''}
                </a>
                {compared.length < 2 ? ', or add another offer above to compare them.' : '.'}
              </p>
            )}
          </div>
        </div>

        {compared.length > 1 && (
          <div className="space-y-3">
            <h3 className="text-lg font-semibold">Side by side</h3>
            {/* A phone gets one card per offer; the table needs room for its columns. */}
            <ul className="space-y-3 sm:hidden" data-testid="offer-compare-cards">
              {compared.map(({ application, offer: row, figures, high }) => {
                const sign = row.currency ?? '$';
                const per = periodPhrase(row);
                const lines: Array<[string, string, boolean]> = [
                  [
                    'Hours a week',
                    row.hoursPerWeek === null
                      ? 'Not given'
                      : `${row.hoursPerWeek}${row.overtimeHoursPerWeek ? ` + ${row.overtimeHoursPerWeek} overtime` : ''}`,
                    true,
                  ],
                  [
                    'An hour',
                    moneyRange(figures.hourly, high?.hourly, 'an hour', sign, true),
                    true,
                  ],
                  ['Base', moneyRange(figures.annualBase, high?.annualBase, per, sign), true],
                  [
                    'With guaranteed bonus',
                    moneyRange(figures.annualGuaranteed, high?.annualGuaranteed, per, sign),
                    (row.guaranteedBonus ?? 0) > 0 || (row.percentOfBase?.guaranteedBonus ?? 0) > 0,
                  ],
                  ['One-time', money(figures.oneTime, 'once', sign), figures.oneTime > 0],
                  [
                    'If overtime and variable pay come through',
                    moneyRange(figures.annualWithVariable, high?.annualWithVariable, per, sign),
                    figures.annualWithVariable !== figures.annualGuaranteed,
                  ],
                ];
                return (
                  <li key={application.id} className="rounded-xl border border-border/40 p-4">
                    <p className="font-medium text-foreground wrap-anywhere">
                      {application.title}
                      {application.company && (
                        <span className="block text-xs font-normal text-muted-foreground">
                          {application.company}
                        </span>
                      )}
                    </p>
                    <dl className="mt-2 space-y-1.5 text-sm">
                      {lines
                        .filter(([, , show]) => show)
                        .map(([term, value]) => (
                          <div key={term} className="flex flex-wrap justify-between gap-x-3">
                            <dt className="text-muted-foreground">{term}</dt>
                            <dd className="min-w-0 font-mono tabular-nums break-all text-foreground">
                              {value}
                            </dd>
                          </div>
                        ))}
                    </dl>
                  </li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[32rem] text-sm" data-testid="offer-compare">
                <thead>
                  <tr className="border-b border-border/40 text-left text-muted-foreground">
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Offer
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Hours a week
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      An hour
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Base, over the period
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      With guaranteed bonus
                    </th>
                    {anyOneTime && (
                      <th scope="col" className="py-2 pr-4 font-medium">
                        One-time
                      </th>
                    )}
                    <th scope="col" className="py-2 font-medium">
                      If overtime and variable pay come through
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {compared.map(({ application, offer: row, figures, high }) => {
                    const sign = row.currency ?? '$';
                    const per = periodPhrase(row);
                    return (
                      <tr key={application.id} className="border-b border-border/25 align-top">
                        <th scope="row" className="py-2 pr-4 text-left font-normal text-foreground">
                          {application.title}
                          {application.company && (
                            <span className="block text-xs text-muted-foreground">
                              {application.company}
                            </span>
                          )}
                        </th>
                        <td className="py-2 pr-4 font-mono tabular-nums">
                          {row.hoursPerWeek ?? 'Not given'}
                          {row.overtimeHoursPerWeek ? (
                            <span className="block text-xs text-muted-foreground">
                              +{row.overtimeHoursPerWeek} overtime
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2 pr-4 font-mono tabular-nums">
                          {moneyRange(figures.hourly, high?.hourly, 'an hour', sign, true)}
                        </td>
                        <td className="py-2 pr-4 font-mono tabular-nums">
                          {moneyRange(figures.annualBase, high?.annualBase, per, sign)}
                        </td>
                        <td className="py-2 pr-4 font-mono tabular-nums">
                          {moneyRange(figures.annualGuaranteed, high?.annualGuaranteed, per, sign)}
                        </td>
                        {anyOneTime && (
                          <td className="py-2 pr-4 font-mono tabular-nums">
                            {figures.oneTime > 0 ? money(figures.oneTime, 'once', sign) : 'None'}
                          </td>
                        )}
                        <td className="py-2 font-mono tabular-nums">
                          {moneyRange(
                            figures.annualWithVariable,
                            high?.annualWithVariable,
                            per,
                            sign
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              The hourly figure divides pay by the hours you entered, so a salary with long weeks
              shows what an hour of it is really worth. Overtime is never counted in the base, and a
              one-time bonus is never counted in a yearly figure. Every figure is before taxes.
            </p>
          </div>
        )}

        {offersInHand.length > 0 && (
          <section
            aria-labelledby="deciding-title"
            className="max-w-3xl space-y-3 rounded-xl border border-border/40 p-5"
            data-testid="offer-deciding"
          >
            <h3 id="deciding-title" className="text-lg font-semibold">
              Deciding
            </h3>
            <ul className="space-y-1 text-sm">
              {offersInHand.map(({ application, offer: row }) => {
                const days = daysUntilDeadline(row.answerBy ?? null);
                return (
                  <li key={application.id} className="text-foreground">
                    {application.title}
                    {application.company ? ` at ${application.company}` : ''}:{' '}
                    <span className="text-muted-foreground">
                      {row.answerBy
                        ? `answer by ${shortDate(row.answerBy)}${days === null || days < 0 ? '' : days === 0 ? ', today' : days === 1 ? ', tomorrow' : `, in ${days} days`}.`
                        : 'no answer-by date yet. Ask for one if you were not given it.'}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="text-sm text-muted-foreground">
              If you need more time, ask before that date. You could write:
            </p>
            <blockquote className="rounded-lg bg-overlay/30 px-4 py-3 text-sm text-foreground">
              Thank you for the offer. I am finishing another interview this week. Could I give you
              my answer by [the day you need]?
            </blockquote>
            {reason ? (
              <p className="text-sm text-muted-foreground">
                Your reason, in your words:{' '}
                <span className="italic text-foreground">{reason.reason}</span>. Which of these
                gives you that?{' '}
                <a
                  className="text-foreground underline underline-offset-4 hover:text-foam"
                  href="/career/"
                >
                  Look at it again
                </a>
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Pay is one part of it. The{' '}
                <a
                  className="text-foreground underline underline-offset-4 hover:text-foam"
                  href="/career/"
                >
                  Five Whys
                </a>{' '}
                helps you name what matters most to you, so you can ask which offer gives you that.
              </p>
            )}
          </section>
        )}
      </section>

      {/* Only with wage figures built in: a title search that ends without
          pay would promise what the page cannot give. */}
      {hasWages && (
        <section
          aria-labelledby="wages-title"
          className="space-y-5 border-t border-border/40 pt-10"
        >
          <div className="space-y-2">
            <h2 id="wages-title" className="text-2xl font-semibold">
              What the job tends to pay
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              Type a job title. The search runs on this device against a public list of job titles;
              what you type is not sent anywhere.
            </p>
          </div>
          <label className="block max-w-xl space-y-1">
            <span className="block text-sm text-muted-foreground">Job title</span>
            <Input
              value={query}
              onFocus={() => void ensureData()}
              data-guide="pay-title"
              onChange={(event) => {
                setQuery(event.target.value);
                setTyped(true);
                setPicked(null);
                void ensureData();
              }}
              placeholder="Marketing assistant"
              className="text-base"
            />
          </label>

          {dataState === 'loading' && (
            <p className="text-sm text-muted-foreground">Loading the title list.</p>
          )}

          <Announcer message={searchMessage} />
          {candidates.length > 0 && !picked && (
            <div className="max-w-xl space-y-2">
              <p className="text-sm text-muted-foreground">
                Titles mean different things at different employers. Pick the occupation that fits.
                {isInternSearch &&
                  ' Intern pay is not measured separately: these are figures for the occupation as a whole, and interns usually earn less.'}
              </p>
              <ul
                className="divide-y divide-border/30 rounded-xl border border-border/40"
                data-guide="pay-candidates"
              >
                {candidates.map((candidate) => (
                  <li key={`${candidate.onetCode}-${candidate.matchedTitle}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setPicked(candidate);
                        // The list goes away; the occupation that replaced it takes focus.
                        focusWhenReady('pay-occupation');
                      }}
                      className="flex w-full flex-col items-start gap-0.5 px-4 py-2.5 text-left text-sm transition-colors hover:bg-overlay/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="text-foreground">{candidate.title}</span>
                      {/* The title is already the first line: read it once. */}
                      <span className="text-xs text-muted-foreground">
                        <span aria-hidden="true">{candidate.title} </span>({candidate.onetCode})
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {search && occupationQuery.length >= 2 && candidates.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No occupation matches that title. Try a plainer version of it.
            </p>
          )}

          {picked && (
            <div className="space-y-4">
              <h3
                id="pay-occupation"
                tabIndex={-1}
                className="font-display text-xl font-semibold focus-visible:outline-hidden"
                data-testid="pay-occupation"
              >
                {picked.title}
              </h3>
              {dataState === 'titles-only' || !national ? (
                <p className="max-w-[68ch] rounded-lg bg-gold/12 px-3 py-2 text-sm">
                  Wage figures are not included in this copy of the site yet, so there are no
                  numbers to show for this occupation. The worksheet below still works.
                </p>
              ) : !lookup ? (
                <p className="max-w-[68ch] text-sm text-muted-foreground">
                  The wage survey does not publish figures for this exact occupation.
                </p>
              ) : (
                <>
                  {geographies.length > 0 && (
                    <label className="flex max-w-xl flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      <span>Place</span>
                      <select
                        value={placeId}
                        onChange={(event) => setPlaceId(event.target.value)}
                        className="h-9 min-w-0 flex-1 rounded-md border border-border/50 bg-transparent px-2 text-sm text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="">United States</option>
                        {geographies.map((geography) => (
                          <option key={geography.id} value={geography.id}>
                            {geography.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="overflow-x-auto">
                    <table className="w-full max-w-2xl text-sm">
                      <caption className="pb-2 text-left text-xs text-muted-foreground">
                        {lookup.occupationTitle}, {lookup.figures[0]?.place.name}.{' '}
                        {lookup.figures[0]?.referencePeriod}.
                      </caption>
                      <thead>
                        <tr className="border-b border-border/40 text-left text-muted-foreground">
                          <th scope="col" className="py-2 pr-4 font-medium">
                            Where in the range
                          </th>
                          <th scope="col" className="py-2 pr-4 font-medium">
                            A year
                          </th>
                          <th scope="col" className="py-2 font-medium">
                            An hour
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {[10, 25, 50, 75, 90].map((percentile) => {
                          const annual = lookup.figures.find(
                            (f) => f.percentile === percentile && f.unit === 'annual'
                          );
                          const hourly = lookup.figures.find(
                            (f) => f.percentile === percentile && f.unit === 'hourly'
                          );
                          const any = annual ?? hourly;
                          if (!any) return null;
                          return (
                            <tr key={percentile} className="border-b border-border/25 align-top">
                              <th scope="row" className="py-2 pr-4 text-left font-normal">
                                <span className="text-foreground">{any.label}</span>
                                <span className="block text-xs text-muted-foreground">
                                  {any.explanation}
                                </span>
                              </th>
                              <td className="py-2 pr-4 font-mono tabular-nums">
                                {annual ? formatPayValue(annual.value, 'annual') : 'Not published'}
                              </td>
                              <td className="py-2 font-mono tabular-nums">
                                {hourly ? formatPayValue(hourly.value, 'hourly') : 'Not published'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="max-w-[68ch] text-xs leading-relaxed text-muted-foreground">
                    These are percentiles across everyone in the occupation, at every level of
                    experience. The survey does not measure starting pay, so a lower percentile is
                    not an entry-level salary.
                  </p>
                </>
              )}
            </div>
          )}

          <details className="max-w-[68ch] text-xs text-muted-foreground">
            <summary className="cursor-pointer">Where this data comes from</summary>
            <p className="mt-2 leading-relaxed">{credits.bls}</p>
            <p className="mt-2 leading-relaxed">{credits.onet}</p>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {credits.links.map((link) => (
                <li key={link.href}>
                  <a className="underline underline-offset-2" href={link.href} rel="noreferrer">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </div>
  );
}

/**
 * Which application the worksheet opens on when the address names none: the
 * one in focus when it has an offer filled in; otherwise the offer worked on
 * last, so a return visit shows the figures typed before; otherwise the one in
 * focus.
 */
export function openingApplication(
  applications: TrackedApplication[],
  desks: ApplicationDeskData,
  activeId: string | null
): string {
  const offerOf = (id: string) => desks.desks[id]?.offer;
  if (activeId && offerOf(activeId)?.basePay != null) return activeId;
  const latest = applications
    .filter((application) => offerOf(application.id)?.basePay != null)
    .sort(
      (a, b) =>
        (offerOf(b.id)?.editedAt ?? desks.desks[b.id]?.updatedAt ?? 0) -
        (offerOf(a.id)?.editedAt ?? desks.desks[a.id]?.updatedAt ?? 0)
    )[0];
  return latest?.id ?? activeId ?? '';
}

const isPercentField = (key: NumberKey): key is PercentField =>
  key === 'guaranteedBonus' || key === 'variablePay';

/** Hours and weeks are counts, not money: a currency symbol there is refused. */
const isMoneyField = (key: NumberKey) =>
  key === 'basePay' || key === 'guaranteedBonus' || key === 'variablePay' || key === 'oneTimeBonus';

type NumberKey =
  | 'basePay'
  | 'guaranteedBonus'
  | 'variablePay'
  | 'oneTimeBonus'
  | 'hoursPerWeek'
  | 'weeksPerYear'
  | 'overtimeHoursPerWeek';

type AmountFieldProps = {
  label: string;
  hint?: string;
  guide: string;
  value: number | null;
  /** The top of a range typed in this field, when one was. */
  to?: number | null;
  /** The percentage this amount was typed as, when it was: 5 for "5%". */
  percent?: number | null;
  parse: (text: string) => ParsedRate;
  /** What a typed percentage is a share of. When it changes, a percentage is worked out again. */
  percentOf?: number | null;
  /** The currency symbol a stored amount was typed with, other than dollars. */
  symbol?: string | null;
  /** `currency` is the symbol typed, or undefined when none was. `to` is the top of a range. */
  onCommit: (
    value: number | null,
    percent: number | null,
    currency?: string,
    to?: number | null,
    period?: PayPeriod
  ) => void;
};

/** What the field shows for a stored amount: the percentage it was typed as, or the number. */
const shownText = (
  value: number | null,
  percent: number | null | undefined,
  symbol?: string | null,
  to?: number | null
) => {
  if (typeof percent === 'number') return `${percent}%`;
  if (value === null) return '';
  const sign = symbol && symbol !== '$' ? symbol : '';
  return typeof to === 'number' && to > value
    ? `${sign}${value} to ${sign}${to}`
    : `${sign}${value}`;
};

/**
 * A pay field that keeps what was typed. "62k" and "5%" are understood and
 * shown as understood; anything else is refused with a reason, never guessed.
 */
function AmountField({
  label,
  hint,
  guide,
  value,
  to,
  percent,
  parse,
  percentOf,
  symbol,
  onCommit,
}: AmountFieldProps) {
  const [text, setText] = React.useState(shownText(value, percent, symbol, to));
  const [error, setError] = React.useState<string | null>(null);
  const errorMessage = useSettledAnnouncement(error ?? '', true, 500);
  const lastCommitted = React.useRef(value);
  const lastTop = React.useRef(to ?? null);
  const noteId = React.useId();

  // Follow changes that came from elsewhere (another application, a reload,
  // the posting's figures).
  // biome-ignore lint/correctness/useExhaustiveDependencies: the percentage is read with the value it belongs to
  React.useEffect(() => {
    if (value === lastCommitted.current && (to ?? null) === lastTop.current) return;
    lastCommitted.current = value;
    lastTop.current = to ?? null;
    setText(shownText(value, percent, symbol, to));
    setError(null);
  }, [value, to]);

  const change = (next: string) => {
    const parsed = parse(next);
    setText(parsed.rate?.amount ?? next);
    setError(parsed.ok ? null : parsed.error);
    lastCommitted.current = parsed.value;
    lastTop.current = parsed.ok ? (parsed.to ?? null) : null;
    onCommit(
      parsed.value,
      parsed.ok ? (parsed.percent ?? null) : null,
      // A dollar sign typed again returns the offer to dollars.
      parsed.ok ? (parsed.currency ?? (next.includes('$') ? '$' : undefined)) : undefined,
      parsed.ok ? (parsed.to ?? null) : null,
      parsed.rate?.period
    );
  };

  // "5%" of the base pay is a different amount once the base pay is corrected.
  const seenBase = React.useRef(percentOf);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs only when the base changes; the field's text and parser are read as they are then
  React.useEffect(() => {
    if (seenBase.current === percentOf) return;
    seenBase.current = percentOf;
    if (text.includes('%')) change(text);
  }, [percentOf]);

  const understood =
    !error &&
    value !== null &&
    text.trim() !== '' &&
    shownText(value, null, symbol, to) !== text.trim() &&
    String(value) !== text.trim();
  const plain = (n: number) =>
    new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n);
  const note =
    error ??
    (understood
      ? `Read as ${plain(value ?? 0)}${typeof to === 'number' && value !== null && to > value ? ` to ${plain(to)}` : ''}.`
      : hint);

  return (
    <div className="space-y-1">
      <label className="block space-y-1">
        <span className="block text-sm text-muted-foreground">{label}</span>
        <Input
          inputMode="decimal"
          data-guide={guide}
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          onChange={(event) => change(event.target.value)}
          className="text-base"
        />
      </label>
      <Announcer message={errorMessage} />
      {note && (
        <p
          id={noteId}
          className={cn('text-xs break-words', error ? 'text-love' : 'text-muted-foreground')}
        >
          {note}
        </p>
      )}
    </div>
  );
}
