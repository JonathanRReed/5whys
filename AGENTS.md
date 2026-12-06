# AGENTS.md

## Values & Defaults

Career tools for students and early-career people. Every piece of user data lives on the visitor's device: nothing is sent to a server and the site sets no cookies. The homepage repeats that promise. Treat this file as strong defaults. If two instructions conflict, or a change would break one of the rules below, stop and ask for human sign-off before proceeding.

## Verification Loop

Bun is the only package manager (`bun install`). Run these after every meaningful change. Fix all errors before reporting back:

- Typecheck: `bun run typecheck`
- Lint: `bun run lint`
- Test: `bun run test`
- Build: `bun run build`
- E2E: `bun run test:e2e`

For anything visual, look at it in Night and Dawn and at a phone width. Fix Biome a11y findings, do not suppress them. Main deploys to Cloudflare after CI is green.

## Failure-Mode Ledger

### Data and privacy

- Do not add analytics, forms, cookies, or fetches that would make the on-device promise false.
- No third-party requests. Site code fetches only from its own origin. Models, fonts, and data are self-hosted, and nothing downloads a model without a button that states the size.
- Storage keys are contracts. If a tool renames or adds a key, update `src/lib/career-bridge.ts` (the only cross-tool reader) and `src/lib/studio-backup.ts` in the same commit.
- A tool island that only read storage must not write to it. Track whether the visitor actually changed something before persisting, because an unload flush of an untouched snapshot silently destroys newer work saved by another tab or an import.
- Read `localStorage` in an effect, never in a `useState` initializer, or React throws hydration error 418.

### Scoring and copy

- Scores must be earned. The Resume Game scores the line as written: no bonuses, no counting years or phone numbers. Interview stories have a three-state readiness, not a percentage. Do not reintroduce invented numbers.
- A model never scores. On-device AI writes suggestions, questions, and transcripts. Every number comes from a rule the visitor can inspect, there is no "ATS score" or pass rate anywhere, and every AI feature has a rule-based version that works with no model.
- AI must not invent. A generated rewrite that adds a number, name, or tool the visitor did not write is rejected or shown with the addition flagged (`src/lib/local-ai`).
- Copy is spare. No em dashes, no exclamation-mark enthusiasm, no invented stats ("2 min"). If a number appears in copy, the code must compute it.
- Student register first. Samples, placeholders, and examples default to the student profile (`src/lib/profile.ts`). Do not replace student variants with professional ones.

### Visual and UI

- The palette lives only in `src/styles/globals.css`. Use tokens like `bg-foam/15`, never arbitrary `hsl()` values. The boot script sets `data-theme` and `data-font` and carries no colors.
- `dark:` is wired to `[data-theme="night"]` by a custom variant in globals.css. The site never sets a `.dark` class.
- OpenDyslexic sets nearly twice as wide as Inter (`src/lib/typeface.ts`). Check anything a visitor sees in it at phone width.
- Every tool page opens with a `PlateHeader`. Its plate designation, numeral, and accent must match the `plates` array in `src/pages/index.astro`.
- No `confirm()`. Destructive actions use `shared/ConfirmButton`, which arms in place and names what will be lost. DESIGN.md bans reaching for a modal first.
- `src/components/ui/*` is shadcn source managed by the CLI. Never run `shadcn init`, it overwrites our tokens. Restyle in place with our tokens and keep structure and `data-slot` attributes so `add --diff` stays usable.
- Elevation is declared once. Inline surfaces get a hairline border. Floating surfaces (dialog and select content) get a shadow and no border.
- A component with no interactivity gets no client directive, so the page ships no JavaScript for it.

## Workflows (Load on Demand)

Do not guess multi-step procedures. Read the matching file before executing:

- Changing anything a user sees: `PRODUCT.md` and `DESIGN.md`
- Adding a feature: `docs/superpowers/specs/2026-11-12-relaunch-design.md`
- Adding a shadcn component: `.agents/skills/shadcn-component/SKILL.md`
