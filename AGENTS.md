# AGENTS.md — Guardrails & Verification

1. **Boundaries (Strict)**:
   - **DS Core**: `tokens/`, `vanilla/base.css`, `vanilla/design-system.js`, `vanilla/stories/`, `src/` (Lit Web Components in P1+). Must stay 100% framework/product-agnostic (zero `smt-ratio` / `analysing` / story CSS).
   - **SMT Ratio Prototype**: `smt-ratio-prototype.html`, `smt-ratio-workflows.{css,js}`, `smt-ratio-analysing.{css,js}`, `stories/smt-ratio/`, `assets/`.

2. **Non-Negotiable Rules**:
   - **Read [`docs/DESIGN.md`](docs/DESIGN.md) & [`docs/COMPONENTS.md`](docs/COMPONENTS.md)** before modifying shared DS components; follow `.agents/rules/openai-ui-audit.md` and `.agents/skills/openai-ui-audit/SKILL.md`.
   - **Zero Literals & Inline Styles**: Zero `#hex` / `rgb(...)` / `oklch(...)` outside `tokens/tokens*.css` and compiled `vanilla/design-system.css`; zero `style="..."` in HTML templates; use `var(--z-*)` for `z-index >= 20`.
   - **CSS & Lifecycle Hygiene**: Zero `!important` in `src/` (and never add new `!important` to `vanilla/`); zero uncleaned `document`/`window.addEventListener` or `ResizeObserver`/`MutationObserver`.
   - **Typography & Elevation**: `400` weight (`--font-weight-normal`) on body, labels, calendar headers/dates, table headers/cells, filter chips, menu items; `500` on primary buttons; `600` on designated headings only.
   - **Icons**: Inline `<svg>` with `currentColor` (`Hugeicons Pro Sharp` for SMT Ratio icons, `fill="none"` on stroke icons inside `.ds-button`). Zero Unicode icon placeholders.

3. **Scoped Verification**:
   - **Prototype-only (`smt-ratio-*`)**: `node --check smt-ratio-workflows.js && npm run ds:check`
   - **Tokens (`tokens/`)**: `npm run tokens:build && npm run tokens:check && npm run ds:check`
   - **Shared DS (`vanilla/`, `src/`, `.storybook/`)**: `npm run ds:verify`
