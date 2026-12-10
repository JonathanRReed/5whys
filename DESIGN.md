# 5 Whys Career Studio — Design System

## Theme

Dual-theme: **Night** (default) and **Dawn** (light)

Physical scene: A person sitting at a desk in a quiet room, reviewing career materials on a laptop. The ambient light is low. The interface should feel like a calm, focused workspace — not a dashboard, not a nightclub.

## Color Strategy

Palette: **Evergreen & Brass**. A deep pine green carries primary actions and
the brand; warm brass is the secondary accent. Neutrals are tinted warm and
green, never blue. Tool accents fan out across green, brass, terracotta, and a
muted plum so the four tools stay distinguishable without a rainbow.

The source of truth is `src/styles/globals.css`, and only there. The Night
values sit on `:root`, the Dawn values on `:root[data-theme="dawn"]`, and an
inline `@theme` block registers each one as a named Tailwind color, so
utilities read `bg-foam/15` or `border-border/40`. Never write an arbitrary
`hsl(var(--x))` class. The boot script in `src/scripts/theme-init.js` only sets
`data-theme`; it carries no colors.

### Night (Default)

- **Background**: 150 9% 7% — warm green-charcoal, not pure black
- **Foreground**: 75 11% 91% — warm ivory, not pure white
- **Primary (foam)**: 150 44% 42% — evergreen
- **Accent / Gold**: 40 54% 56% — warm brass
- **Love**: 14 56% 57% — terracotta
- **Iris**: 286 24% 65% — muted plum
- **Lichen**: 76 36% 58% — yellow-green, Plate V
- **Madder**: 346 40% 68% — dyed red, Plate VI
- **Muted-foreground**: 100 8% 72% — readable secondary text
- **Border**: 150 7% 22% — subtle separation

### Dawn (Light)

- **Background**: 48 30% 95% — warm ivory paper
- **Foreground**: 150 14% 15% — deep warm ink
- **Primary (foam)**: 150 50% 26% — deep pine
- **Accent / Gold**: 36 64% 36% / 36 66% 38% — bronze
- **Love**: 14 56% 41% — deep terracotta
- **Iris**: 286 30% 42% — deep plum
- **Lichen**: 76 56% 25% — deep olive
- **Madder**: 346 46% 38% — deep madder
- **Border**: 48 18% 72% — a hairline that still shows on paper in daylight

### Rules

- Never use #000 or #fff
- No blue. Tint neutrals warm, toward the green/earth family
- Reduce chroma as lightness approaches 0 or 100
- Elevation comes from hairline borders, not heavy shadows
- Draw borders at full `border-border`. A faded hairline disappears in Dawn.

## Typography

Self-hosted via `@fontsource-variable/*` (no CDN, on-brand for privacy-first).

- **Display (headings)**: Fraunces Variable. A warm editorial serif, the voice of
  the field guide. Optical sizing on (`font-optical-sizing: auto`), gentle tracking
  (`-0.01em`). Applied to all headings globally. Use the `.display-italic` utility
  (Fraunces italic with opsz/SOFT/WONK axes) to emphasize one word in a heading.
- **Body / UI**: Inter Variable
- **Mono (labels, indices, data)**: JetBrains Mono Variable
- **Visitor typefaces**: the Aa menu swaps all three roles for Nebula Sans
  (readability) or OpenDyslexic. Both are self-hosted in `public/fonts`. Layouts
  must hold in OpenDyslexic, which is far wider than Inter. Its headings use a
  smaller cut of the same face, it never sets italic, and every self-hosted face
  has a stand-in sized to match so text does not move when the font arrives.
- **Scale**: confident jumps for display; tight ratio for body
- **Body line length**: max ~70ch
- **Hierarchy**: typeface + scale + weight, not color
- **Labels/eyebrows**: the `.eyebrow` utility — mono, uppercase,
  tracking-[0.24em], 0.72rem. Use `.num-index` for the 01–05 numbering motif.
- **Tool headings, three sizes**: the plate title 36/40 at every width (on a
  phone it is measured in ems, so long names break the same way in any font), a
  station 24, a group 18. An explainer under a tool uses 24, so it never
  outranks the work. Anything that explains a result is at least 13px.

## Radii

| What | Radius | Class |
| --- | --- | --- |
| Specimens (a posting, a resume, paper) | 6px | `rounded-md` |
| Controls (buttons, inputs, selects) | 8px | `rounded-lg` |
| Surfaces (cards, dialogs, menus) | 12px | `rounded-xl` |

Paper has tight corners. `rounded-2xl` and `rounded-3xl` resolve to 12px; do
not write them in new code.

## Components

Interactive primitives come from shadcn (Radix underneath) and live in
`src/components/ui`. They are restyled to the tokens below rather than kept at
their defaults; see AGENTS.md for the rules that keep CLI updates usable.
Elevation is declared once per surface: a hairline border on inline surfaces,
a shadow (`shadow-float`) on floating ones. A border means an object you could
pick up; everything else is separated by rules and space.

### Cards

- Border: 1px `border-border`
- Background: `bg-card`
- Border-radius: `rounded-xl` (12px)
- No heavy shadows
- No nested cards

### Buttons

- Primary: `bg-primary`, `rounded-lg`. One shape for every button, and one filled button per screen.
- Ghost: transparent, `hover:bg-overlay/40`
- Outline: full `border-border`, subtle hover
- Floating helpers (the guide coach) and passing cards (the guided path) have no
  filled button. The filled one belongs to the work on the page.
- Under a finger every control is at least 44px, from `pointer-coarse:` on the
  primitive or the link.

### Inputs

- Border: `border-input`
- Focus: `ring-ring`
- Font-size: 16px minimum (prevent zoom on mobile)

### The specimen

The signature pattern of the relaunch. A posting or a resume is shown the way a
field guide shows a leaf: the thing itself, with labels attached to its parts.

- The source text is always visible, unaltered, beside what was read from it.
- Every finding or requirement points at the exact line or sentence it came
  from: a `<mark>` in the posting, a numbered bar on the resume page.
- One color per category, shared by the specimen and its list, with a key.
- Findings say what was seen and where. They never give a score.
- Hovering or focusing an item highlights its place in the specimen.

Used in the Application Desk (`PostingStation`) and the Resume Game
(`MachineView`). Spend the boldness there and keep everything around it quiet.

## Layout

- One measure: the `shell` utility (72rem, 1rem gutters) wraps the header,
  every page and the footer, so their left edges are the same line.
- A quiet button or link after other content pulls back by its own padding, so
  its words line up with the column edge when it wraps.
- The header keeps one height. Scrolling only adds its shadow.
- Section padding: generous vertical spacing (space-y-10, py-16)
- No arbitrary container centers that create visual drift

## Page furniture

- **Plates**: numeral, name, colour, address and station list live in
  `src/lib/plates.ts`. Pages read them from there.
- **Plate header** (`PlateHeader`): every tool page opens with it. The guide's
  offer sits beside it as a margin note under a brass rule, then becomes a
  small "Guide: on/off" switch beside the designation. Its room is decided
  before first paint, so nothing moves when it loads.
- **Margin column** (`NotebookMargin` with `plate-spread`): on large screens,
  the page is bound like a field notebook, with the numeral, name and stations
  in a left margin. Opt in per page; wide tools stay full width. No coloured
  tab or stripe on the page edge.
- **Paper and lamp**: working pages have a faint paper grain in Dawn and one
  soft warm pool of light in Night. Reading pages keep the blueprint grid.
  Neither moves.

## Motion

- Transition duration: 150–300ms
- Easing: ease-out with exponential curves
- No layout property animations (no width/height/top/left)
- Respect prefers-reduced-motion
- A press scales a button to 0.97, from one rule in `globals.css`. Large
  surfaces and links deepen their fill instead (`data-press="off"`). Hover
  lifts only where a pointer can hover (`hover-lift`).
- Motion conveys state or answers an action: hover feedback, focus rings,
  loading, and a change the visitor just caused (a posting lifting into
  requirement tags, a row filling, a rewrite replacing a line). Nothing moves
  on its own except one orchestrated moment on the homepage.
- Prefer CSS and the View Transitions API, with plain rendering as the
  fallback. No client router.

## Absolute Bans

- Side-stripe borders (colored left/right borders on cards)
- Gradient text (background-clip: text)
- Glassmorphism as default
- Hero-metric template (big number + small label)
- Identical card grids without variation
- Modal as first thought
- Em dashes in copy
