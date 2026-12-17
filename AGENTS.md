# AGENTS.md — Guardrails & Verification

1. **Boundaries (Strict)**:
   - **SMT Ratio Prototype**: `smt-ratio-prototype.html`, `app/` (`app/data/`, `app/shared/`, `app/shell/`, `app/features/`, `app/styles/`), `assets/`.
   - **Lit Web Components & Tokens**: `tokens/`, `src/` (`src/styles/shell.css`, built to `dist/`). Keep `src/` 100% product-agnostic.

2. **Non-Negotiable Rules**:
   - **Read [`docs/DESIGN.md`](docs/DESIGN.md) & [`docs/COMPONENTS.md`](docs/COMPONENTS.md)** before modifying shared components or tokens.
   - **Zero Literals & Inline Styles**: Zero `#hex` / `rgb(...)` / `oklch(...)` outside `tokens/tokens*.css`; zero `style="..."` in templates; use `var(--z-*)` for `z-index >= 20`.
   - **CSS & Lifecycle Hygiene**: Zero `!important` in `src/` (outside `[hidden]` & `prefers-reduced-motion`); zero uncleaned `document`/`window.addEventListener` or `ResizeObserver`/`MutationObserver`.
   - **Typography & Elevation**: `400` weight (`--font-weight-normal`) on body, labels, calendar headers/dates, table headers/cells, filter chips, menu items; `500` on primary buttons; `600` on designated headings only.
   - **Control & Badge Sizing (Strict)**: NEVER use small 28px buttons (`<ds-button size="sm">`) or small badges (`<ds-badge size="sm">`). Always use default 32px buttons (`<ds-button>` without `size="sm"`) and default 22px badges (`<ds-badge>` without `size="sm"`).
   - **Icons**: Inline `<svg>` with `currentColor` (`Hugeicons Pro Sharp` for SMT Ratio icons, `fill="none"` on stroke icons inside `.ds-button`). Zero Unicode icon placeholders.

3. **Scoped Verification**:
   - **Prototype-only (`smt-ratio-prototype.html`, `app/`)**: `find app -name '*.js' -exec node --check {} + && npm run ds:check`
   - **Tokens (`tokens/`)**: `npm run tokens:build && npm run tokens:check && npm run ds:check`
   - **Web Components (`src/`, `tests/`)**: `npm run ds:verify && node tests/wc.spec.mjs`

4. **Handoff**:
   - **One writer at a time** (Codex or Claude): run `git status` before editing. If there are uncommitted changes you did not make, stop and ask.
   - **Commit when a task is done**, only the files you changed. Never push unless asked.
   - **Missing icon**: never invent one; ask for the SVG.
   - **Report** what was not done or not verified, including checks that could not run.
