# AGENTS.md — Guardrails & Verification

1. **Boundaries (Strict)**:
   - **SMT Ratio Prototype**: `smt-ratio-prototype.html`, `smt-ratio-workflows.{css,js}`, `smt-ratio-analysing.{css,js}`, `assets/`.
   - **Lit Web Components & Tokens**: `tokens/`, `src/` (built to `dist/`), `vanilla/` (legacy static runtime). Keep `src/` and `vanilla/` 100% product-agnostic.

2. **Non-Negotiable Rules**:
   - **Read [`docs/DESIGN.md`](docs/DESIGN.md) & [`docs/COMPONENTS.md`](docs/COMPONENTS.md)** before modifying shared components or tokens.
   - **Zero Literals & Inline Styles**: Zero `#hex` / `rgb(...)` / `oklch(...)` outside `tokens/tokens*.css` and compiled `vanilla/design-system.css`; zero `style="..."` in templates; use `var(--z-*)` for `z-index >= 20`.
   - **CSS & Lifecycle Hygiene**: Zero `!important` in `src/` (outside `[hidden]` & `prefers-reduced-motion`); zero uncleaned `document`/`window.addEventListener` or `ResizeObserver`/`MutationObserver`.
   - **Typography & Elevation**: `400` weight (`--font-weight-normal`) on body, labels, calendar headers/dates, table headers/cells, filter chips, menu items; `500` on primary buttons; `600` on designated headings only.
   - **Icons**: Inline `<svg>` with `currentColor` (`Hugeicons Pro Sharp` for SMT Ratio icons, `fill="none"` on stroke icons inside `.ds-button`). Zero Unicode icon placeholders.

3. **Scoped Verification**:
   - **Prototype-only (`smt-ratio-*`)**: `node --check smt-ratio-workflows.js && npm run ds:check`
   - **Tokens (`tokens/`)**: `npm run tokens:build && npm run tokens:check && npm run ds:check`
   - **Web Components (`src/`, `tests/`)**: `npm run ds:verify && node tests/wc.spec.mjs`
