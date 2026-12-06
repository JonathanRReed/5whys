---
name: shadcn-component
description: Load before adding a component with the shadcn CLI or restyling files in src/components/ui.
---

# Adding a shadcn component

`src/components/ui/*` is real shadcn source, managed by the CLI:

```sh
bunx --bun shadcn@latest add <name>
```

Never run `shadcn init`: it would overwrite the Evergreen and Brass values for `--background`, `--primary`, `--border` and nine other tokens we already define. `components.json` is hand-written and points at the existing paths.

Restyle a component in place with our tokens; keep its structure and `data-slot` attributes so `add --diff` stays usable.
