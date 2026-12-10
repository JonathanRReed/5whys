import * as React from 'react';
import { abortable } from '../lib/abortable';
import type { BrowserModelState } from '../lib/local-ai/types';
import {
  applyTheme,
  isTheme,
  readAppliedTheme,
  setTheme,
  THEME_STORAGE_KEY,
  type Theme,
} from '../lib/theme';
import {
  applyTypeface,
  isTypeface,
  readAppliedTypeface,
  setTypeface,
  TYPEFACE_OPTIONS,
  TYPEFACE_STORAGE_KEY,
  type Typeface,
} from '../lib/typeface';
import { cn } from '../lib/utils';

type ModelState = 'unknown' | BrowserModelState;

const MODEL_COPY: Record<ModelState, string> = {
  unknown: 'Checking this browser.',
  unsupported:
    'This browser has no built-in model. Every tool still works, and suggestions come from rules in the page.',
  downloadable:
    'Your browser has no model installed, so suggestions come from rules in the page. This site never downloads one.',
  downloading:
    'Your browser is downloading its own model. Suggestions come from rules in the page until it is ready.',
  available: "Your browser's model is installed. Suggestions are written on this device.",
};

const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'night', label: 'Night' },
  { value: 'dawn', label: 'Dawn' },
];

/**
 * The "Aa" button in the top bar: theme and typeface in one small panel.
 * Anchored to its button on wide screens and pinned under the header on
 * narrow ones. Closes on Escape, on an outside press, and when focus leaves.
 *
 * It renders from the defaults and picks up the applied values in an effect,
 * because the boot script has already set them on <html> before hydration.
 */
export default function DisplayMenu() {
  const [open, setOpen] = React.useState(false);
  const [theme, setThemeState] = React.useState<Theme>('night');
  const [typeface, setTypefaceState] = React.useState<Typeface>('default');
  const rootRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const panelId = React.useId();
  const titleId = React.useId();
  const themeName = React.useId();
  const typefaceName = React.useId();
  // Follow the boot script's choice, and changes made in other tabs.
  React.useEffect(() => {
    const applied = readAppliedTheme();
    if (applied) setThemeState(applied);
    setTypefaceState(readAppliedTypeface());

    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY && isTheme(event.newValue)) {
        applyTheme(event.newValue);
        setThemeState(event.newValue);
      }
      if (event.key === TYPEFACE_STORAGE_KEY) {
        const next = isTypeface(event.newValue) ? event.newValue : 'default';
        applyTypeface(next);
        setTypefaceState(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  React.useEffect(() => {
    if (!open) return undefined;

    const outside = (target: EventTarget | null) =>
      !(target instanceof Node && rootRef.current?.contains(target));
    const onPointerDown = (event: PointerEvent) => {
      if (outside(event.target)) setOpen(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      if (outside(event.target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKeyDown);
    panelRef.current?.querySelector<HTMLInputElement>('input:checked')?.focus();

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const chooseTheme = (next: Theme) => {
    setTheme(next);
    setThemeState(next);
  };
  const chooseTypeface = (next: Typeface) => {
    setTypeface(next);
    setTypefaceState(next);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label="Aa, display settings"
        title="Display settings"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'inline-flex h-11 w-11 items-center justify-center rounded-lg text-foreground/80 transition-colors hover:bg-overlay/40 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
          open && 'bg-overlay/60 text-foreground'
        )}
      >
        <span aria-hidden="true" className="font-display text-[1.05rem] leading-none font-medium">
          Aa
        </span>
      </button>

      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          className={cn(
            'z-50 rounded-xl bg-popover p-4 text-popover-foreground shadow-float animate-in fade-in-0 zoom-in-95 duration-150 motion-reduce:animate-none',
            // Scrolls inside itself when the window is short or the text is large.
            'max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain',
            // Narrow screens: pinned under the header, inside the gutters.
            'fixed inset-x-4 top-[4.5rem] origin-top',
            // Wider screens: anchored to the button.
            'sm:absolute sm:inset-x-auto sm:top-[calc(100%+0.5rem)] sm:right-0 sm:w-80 sm:origin-top-right'
          )}
        >
          <h2 id={titleId} className="text-base font-medium">
            Display
          </h2>

          <fieldset className="mt-3 min-w-0 border-0 p-0">
            <legend className="mb-2 text-sm text-muted-foreground">Theme</legend>
            <div className="grid grid-cols-2 gap-1.5">
              {THEME_OPTIONS.map((option) => (
                <Choice
                  key={option.value}
                  name={themeName}
                  value={option.value}
                  checked={theme === option.value}
                  onChange={() => chooseTheme(option.value)}
                >
                  <span className="text-sm">{option.label}</span>
                </Choice>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-4 min-w-0 border-0 border-t border-border p-0 pt-4">
            <legend className="float-left mb-2 w-full text-sm text-muted-foreground">
              Typeface
            </legend>
            {/* One row each: three columns could not hold the wider faces' names,
                and a list keeps its shape when the choice changes the font. */}
            <div className="clear-both grid gap-1.5">
              {TYPEFACE_OPTIONS.map((option) => (
                <Choice
                  key={option.value}
                  name={typefaceName}
                  value={option.value}
                  checked={typeface === option.value}
                  onChange={() => chooseTypeface(option.value)}
                  label={option.label}
                  row
                >
                  <span
                    aria-hidden="true"
                    className="w-9 shrink-0 text-[1.25rem] leading-none"
                    style={{ fontFamily: option.family }}
                  >
                    Aa
                  </span>
                  <span aria-hidden="true" className="min-w-0 text-sm leading-tight">
                    {option.label}
                  </span>
                </Choice>
              ))}
            </div>
          </fieldset>

          <p className="mt-3 text-[0.8125rem] text-muted-foreground">Saved on this device.</p>

          <OnDeviceAi />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Which suggestions this visitor gets, for the few who want to know. The browser
 * is asked only when this is opened, and only whether its own model is already
 * there. The site never starts that download.
 */
function OnDeviceAi() {
  const [open, setOpen] = React.useState(false);
  const [model, setModel] = React.useState<ModelState>('unknown');

  React.useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    void abortable(import('../lib/local-ai/browser-model'), signal)
      .then(({ getBrowserModelCapability }) => getBrowserModelCapability(signal))
      .then((capability) => {
        if (!controller.signal.aborted) setModel(capability.state);
      })
      .catch(() => {
        if (!controller.signal.aborted) setModel('unsupported');
      });
    return () => controller.abort();
  }, [open]);

  return (
    <details
      className="group mt-3 border-t border-border pt-1"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg text-sm text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        On-device AI
        <svg
          aria-hidden="true"
          className="h-4 w-4 transition-transform duration-200 group-open:rotate-180"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.8}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </summary>
      <p className="pb-1 text-sm leading-relaxed" aria-live="polite">
        {MODEL_COPY[model]}
      </p>
    </details>
  );
}

type ChoiceProps = {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  children: React.ReactNode;
  /** Accessible name when the visible content is a glyph sample and a caption. */
  label?: string;
  /** Sample and name side by side, reading from the left. */
  row?: boolean;
};

function Choice({ name, value, checked, onChange, children, label, row }: ChoiceProps) {
  return (
    <label className="relative">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        aria-label={label}
        className="peer absolute inset-0 m-0 cursor-pointer opacity-0"
      />
      <span
        className={cn(
          'flex min-h-11 items-center gap-2 rounded-lg border border-border py-2 text-muted-foreground transition-colors duration-150',
          row ? 'px-3 text-left' : 'justify-center px-2 text-center',
          'peer-active:bg-overlay',
          'peer-hover:bg-overlay/40 peer-hover:text-foreground',
          'peer-checked:border-foam peer-checked:bg-foam/12 peer-checked:text-foreground',
          'peer-focus-visible:ring-2 peer-focus-visible:ring-ring'
        )}
      >
        {children}
      </span>
    </label>
  );
}
