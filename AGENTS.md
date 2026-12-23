# AGENTS.md — Guardrails & Verification

1. **Boundaries (Strict)**:
   - **SMT Ratio Prototype**: `smt-ratio-prototype.html`, `app/` (`app/data/`, `app/shared/`, `app/shell/`, `app/features/`, `app/styles/`), `assets/`.
   - **Lit Web Components & Tokens**: `tokens/`, `src/` (`src/styles/shell.css`, built to `dist/`). Keep `src/` 100% product-agnostic.

2. **Non-Negotiable Rules**:
   - **Read [`docs/DESIGN.md`](docs/DESIGN.md), [`docs/TASTE.md`](docs/TASTE.md), and [`docs/UI_CATALOG.md`](docs/UI_CATALOG.md)** before any UI, layout, visual review, copy, or interaction change; also read [`docs/COMPONENTS.md`](docs/COMPONENTS.md) when modifying shared components or tokens. Follow the Rule of 2 before introducing a new UI pattern or class.
   - **Reuse Before Creating**: Reuse existing approved patterns and shared helpers (e.g., `createConfirmDialogController()` in `app/shared/confirm-dialog.js`, `<ds-callout>`) before adding new ones. Never introduce new modes, parallel flows, or extra status labels without an explicit requirement.
   - **Subtract-First Feature Gate (Before Designing/Coding Any New Addition)**: Before implementing any new feature or UI addition, run a read-only critique with Codex CLI on `gpt-6.1-sol` at `max` effort (`codex exec -m gpt-6.1-sol -c model_reasoning_effort="max" --sandbox read-only -C "<repo>" ...`) to audit every proposed element with one question: **"What can be removed while keeping the feature complete?"** Cut unnecessary copy, badges, wrappers, or redundant UI elements; every element that remains must still be fully designed and polished per `docs/DESIGN.md` (never raw/wireframe). Present a concise summary (Keep vs. Cut) to the user and **wait for explicit user sign-off** before editing UI/code.
   - **Zero Literals & Inline Styles**: Zero `#hex` / `rgb(...)` / `oklch(...)` outside `tokens/tokens*.css`; zero `style="..."` in HTML or JS templates (use `element.style.setProperty` for dynamic CSS vars); use `var(--z-*)` for `z-index >= 20`.
   - **CSS & Lifecycle Hygiene**: Zero `!important` in `src/` (outside `[hidden]` & `prefers-reduced-motion`); zero uncleaned `document`/`window.addEventListener` or `ResizeObserver`/`MutationObserver`.
   - **Typography & Elevation**: `400` weight (`--font-weight-normal`) on body, labels, ratios, calendar headers/dates, table headers/cells, filter chips, menu items; `500` on primary buttons; `600` on designated headings only.
   - **95% Default-Size Consistency**: Default to `32px` buttons (`<ds-button>`), `22px` badges (`<ds-badge>`), and default `<ds-select>` / `<ds-segmented>` across ~95% of UI so screens stay cohesive. Reserve `size="sm"` / `size="xs"` strictly for dense micro-chrome (e.g., video transport bar, compact inline chat micro-actions) — never standard CTAs, modals, callouts, cards, or primary table actions.
   - **Copy Discipline**: Never use the word `Claim` anywhere in UI copy (use `Case` / `Accident case`). Keep labels concise (`1–3` words).
   - **Icons**: Material Symbols (`viewBox="0 -960 960 960"`, `fill="currentColor"`) via `app/data/icons.js`. Outline by default; filled for navigation items, media play controls, and Step 4 block headers. Zero Unicode icon placeholders.

3. **Scoped Verification**:
   - **Prototype-only (`smt-ratio-prototype.html`, `app/`)**: `find app -name '*.js' -exec node --check {} + && npm run ds:check`
   - **UI / layout / visual changes (Light + Dark)**: also run `npm run ds:audit`
   - **Tokens (`tokens/`)**: `npm run tokens:build && npm run tokens:check && npm run ds:check`
   - **Web Components (`src/`, `tests/`)**: `npm run ds:verify && node tests/wc.spec.mjs`

4. **Handoff**:
   - **One writer at a time** (Codex or Claude): run `git status` before editing. If there are uncommitted changes you did not make, stop and ask.
   - **Commit when a task is done**, only the files you changed. Never push unless asked.
   - **Missing icon**: never invent one; ask for the SVG.
   - **Report** what was not done or not verified, including checks that could not run.
