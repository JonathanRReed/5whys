import * as React from 'react';
import { PLATES, type Plate, plateForPath } from '../lib/plates';
import { cn, scrollBehavior } from '../lib/utils';
import DisplayMenu from './DisplayMenu';

type NavigationProps = {
  currentPath?: string;
};

const mainLinks = [
  { href: '/', label: 'Home' },
  { href: '/start/', label: 'Start here' },
  { href: '/dashboard/', label: 'Dashboard' },
];

/** A plate's numeral in its own colour. Decoration: the link's name is the tool's. */
const Numeral = ({ plate }: { plate: Plate }) => (
  <span
    aria-hidden="true"
    className="plate-numeral w-7 shrink-0 text-base leading-none"
    style={{ color: `hsl(var(--${plate.accent}))` }}
  >
    {plate.numeral}
  </span>
);

const menuLink = (active: boolean) =>
  cn(
    'flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-medium transition-colors active:bg-overlay',
    active ? 'bg-overlay/60 text-foreground' : 'text-foreground/85 hover:bg-overlay/40'
  );

export default function Navigation({ currentPath = '/' }: NavigationProps) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [compactToolsOpen, setCompactToolsOpen] = React.useState(false);
  const [isScrolled, setIsScrolled] = React.useState(false);
  const [showScrollTop, setShowScrollTop] = React.useState(false);
  const compactToolsTrigger = React.useRef<HTMLButtonElement>(null);
  const compactToolsMenu = React.useRef<HTMLDivElement>(null);
  const mobileMenuTrigger = React.useRef<HTMLButtonElement>(null);
  const mobileMenu = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    const onScroll = () => {
      // The header is a little shorter once the page has scrolled, which moves
      // the page by a few pixels. With one threshold, a page resting right at
      // it flipped back and forth for ever, and nothing on it held still. It
      // now shrinks past 48px and only grows back near the very top.
      setIsScrolled((was) => (was ? window.scrollY > 8 : window.scrollY > 48));
      setShowScrollTop(window.scrollY > 400);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToTop = React.useCallback(() => {
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
    const mainContent = document.getElementById('main-content');
    if (mainContent) {
      if (!mainContent.hasAttribute('tabindex')) {
        mainContent.setAttribute('tabindex', '-1');
      }
      mainContent.focus({ preventScroll: true });
    }
  }, []);

  React.useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) setMenuOpen(false);
      if (window.innerWidth < 768 || window.innerWidth >= 1280) setCompactToolsOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (compactToolsOpen) {
          setCompactToolsOpen(false);
          compactToolsTrigger.current?.focus();
        }
        if (menuOpen) {
          setMenuOpen(false);
          mobileMenuTrigger.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [compactToolsOpen, menuOpen]);

  React.useEffect(() => {
    if (!compactToolsOpen) return;

    const dismissOutside = (event: PointerEvent | FocusEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !compactToolsTrigger.current?.contains(target) &&
        !compactToolsMenu.current?.contains(target)
      ) {
        setCompactToolsOpen(false);
      }
    };

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
    };
  }, [compactToolsOpen]);

  // The phone menu covers the page, so Tab must not walk into the page behind
  // it. When focus leaves the menu (and its toggle), the menu closes.
  React.useEffect(() => {
    if (!menuOpen) return undefined;
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !mobileMenu.current?.contains(target) &&
        !mobileMenuTrigger.current?.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, [menuOpen]);

  const isActive = React.useCallback(
    (href: string) => {
      if (href === '/') return currentPath === '/';
      return currentPath.startsWith(href);
    },
    [currentPath]
  );

  // The plate this page belongs to, so the bar can say where the visitor is.
  const current = plateForPath(currentPath);
  // The header's real height, for the page to scroll focused things clear of
  // it. At large text sizes it wraps to two rows; once it would take more than
  // a fifth of the screen it stops being sticky, so it cannot cover the work.
  const headerRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const header = headerRef.current;
    if (!header || typeof ResizeObserver === 'undefined') return undefined;
    const root = document.documentElement;
    const measure = () => {
      const height = header.getBoundingClientRect().height;
      const tall = height > window.innerHeight * 0.2;
      root.style.setProperty('--header-h', tall ? '0px' : `${Math.ceil(height)}px`);
      root.toggleAttribute('data-header-tall', tall);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    window.addEventListener('resize', measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const [toolsOpen, setToolsOpen] = React.useState(current !== null);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full border-b border-border bg-background transition-shadow duration-300',
        isScrolled && 'shadow-float'
      )}
      ref={headerRef}
      data-site-header
    >
      <nav
        aria-label="Primary"
        className={cn(
          // Wraps rather than pushing the Aa and menu buttons off screen at large text sizes.
          'shell flex flex-wrap items-center justify-between gap-y-2 transition-[padding] duration-300',
          isScrolled ? 'py-2.5' : 'py-3.5'
        )}
      >
        <a
          href="/"
          className="group flex shrink-0 items-center gap-3 text-foreground transition-opacity hover:opacity-90"
        >
          <span
            aria-hidden="true"
            className="nav-logo flex h-10 w-10 items-center justify-center border border-border bg-card"
          >
            <svg
              aria-hidden="true"
              className="h-6 w-6 text-foreground"
              viewBox="0 0 36 36"
              fill="none"
            >
              <rect
                x="6"
                y="5"
                width="24"
                height="2.8"
                rx="1.4"
                fill="currentColor"
                fillOpacity="0.85"
              />
              <rect
                x="8.5"
                y="11"
                width="19"
                height="2.8"
                rx="1.4"
                fill="currentColor"
                fillOpacity="0.68"
              />
              <rect
                x="11"
                y="17"
                width="14"
                height="2.8"
                rx="1.4"
                fill="currentColor"
                fillOpacity="0.5"
              />
              <rect
                x="13.5"
                y="23"
                width="9"
                height="2.8"
                rx="1.4"
                fill="currentColor"
                fillOpacity="0.34"
              />
              <rect
                x="15.5"
                y="29"
                width="5"
                height="2.8"
                rx="1.4"
                style={{ fill: 'hsl(var(--primary))' }}
              />
            </svg>
          </span>
          <span className="grid leading-none">
            <span className="font-display text-base font-semibold tracking-tight">5 Whys</span>
            <span className="eyebrow hidden sm:block">Career Studio</span>
          </span>
        </a>

        {/* Main links, with the six tools behind one menu so the bar stays
            the same width however many plates there are. */}
        <div className="relative hidden md:flex">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-card px-1">
            {mainLinks.map(({ href, label }) => {
              const active = isActive(href);
              return (
                <a
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors duration-200',
                    active ? 'text-foreground' : 'text-foreground/80 hover:bg-overlay/40'
                  )}
                >
                  {label}
                  {active && (
                    <span
                      className="absolute inset-x-3 bottom-1.5 h-0.5 rounded-full bg-foam"
                      aria-hidden="true"
                    />
                  )}
                </a>
              );
            })}
            <button
              type="button"
              ref={compactToolsTrigger}
              onClick={() => setCompactToolsOpen((open) => !open)}
              aria-expanded={compactToolsOpen}
              aria-controls={compactToolsOpen ? 'compact-tools-menu' : undefined}
              className={cn(
                'relative inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors duration-200',
                current || compactToolsOpen
                  ? 'text-foreground'
                  : 'text-foreground/80 hover:bg-overlay/40',
                compactToolsOpen && 'bg-overlay/60'
              )}
            >
              <span>
                Tools
                {current && (
                  <>
                    <span aria-hidden="true">
                      {' · '}
                      <span
                        className="plate-numeral text-[0.95rem]"
                        style={{ color: `hsl(var(--${current.accent}))` }}
                      >
                        {current.numeral}
                      </span>
                    </span>
                    <span className="sr-only">, on {current.name}</span>
                  </>
                )}
              </span>
              <svg
                className={cn(
                  'h-4 w-4 transition-transform duration-200',
                  compactToolsOpen ? 'rotate-180' : ''
                )}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.8}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 8.25l-7.5 7.5-7.5-7.5"
                />
              </svg>
              {current && (
                <span
                  className="absolute inset-x-3 bottom-1.5 h-0.5 rounded-full"
                  style={{ background: `hsl(var(--${current.accent}))` }}
                  aria-hidden="true"
                />
              )}
            </button>
          </div>

          {compactToolsOpen && (
            <div
              id="compact-tools-menu"
              ref={compactToolsMenu}
              className="absolute right-0 top-full z-50 mt-3 flex w-64 flex-col gap-1 rounded-xl bg-popover p-2 shadow-float"
            >
              {PLATES.map((plate) => (
                <a
                  key={plate.href}
                  href={plate.href}
                  onClick={() => setCompactToolsOpen(false)}
                  aria-current={isActive(plate.href) ? 'page' : undefined}
                  className={menuLink(isActive(plate.href))}
                >
                  <Numeral plate={plate} />
                  {plate.name}
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <DisplayMenu />

          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-overlay/35 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring md:hidden"
            ref={mobileMenuTrigger}
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
          >
            <span className="sr-only">Toggle navigation</span>
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
            >
              {menuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div
          className="fixed inset-0 z-40 bg-background/72 md:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <nav
        id="primary-navigation"
        ref={mobileMenu}
        aria-label="Menu"
        aria-hidden={!menuOpen}
        inert={!menuOpen ? true : undefined}
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-72 max-w-full flex-col gap-1 overflow-y-auto bg-background px-4 pb-4 pt-20 md:hidden transition-transform duration-300 ease-out',
          // Off screen it casts no shadow back onto the page.
          menuOpen ? 'translate-x-0 shadow-float' : 'translate-x-full pointer-events-none'
        )}
      >
        <button
          type="button"
          onClick={() => setMenuOpen(false)}
          className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-overlay/35 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Close navigation"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.8}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {mainLinks.map(({ href, label }) => (
          <a
            key={href}
            href={href}
            onClick={() => setMenuOpen(false)}
            aria-current={isActive(href) ? 'page' : undefined}
            className={cn(menuLink(isActive(href)), 'shrink-0')}
          >
            {label}
          </a>
        ))}

        <div className="my-2 h-px shrink-0 bg-border" />

        <button
          type="button"
          onClick={() => setToolsOpen((open) => !open)}
          aria-expanded={toolsOpen}
          className={cn(
            'flex min-h-11 w-full shrink-0 items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors',
            current ? 'text-foreground' : 'text-foreground/85 hover:bg-overlay/40'
          )}
        >
          <span>Tools</span>
          <svg
            aria-hidden="true"
            className={cn(
              'h-4 w-4 transition-transform duration-200',
              toolsOpen ? 'rotate-180' : ''
            )}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.8}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
          </svg>
        </button>

        {toolsOpen && (
          <div className="flex shrink-0 flex-col gap-1">
            {PLATES.map((plate) => (
              <a
                key={plate.href}
                href={plate.href}
                onClick={() => setMenuOpen(false)}
                aria-current={isActive(plate.href) ? 'page' : undefined}
                className={menuLink(isActive(plate.href))}
              >
                <Numeral plate={plate} />
                {plate.name}
              </a>
            ))}
          </div>
        )}
      </nav>
      {showScrollTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Scroll to top"
          title="Scroll to top"
          className="fixed bottom-6 right-6 z-50 inline-flex h-11 w-11 items-center justify-center rounded-full bg-overlay text-foreground shadow-float transition-colors focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
          </svg>
        </button>
      )}
    </header>
  );
}
