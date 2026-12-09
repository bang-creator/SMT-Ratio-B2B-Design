# Design System Changelog

## Unreleased — Dead Code Purge, `!important <= 5` & `playground.html` (`refactor/wc-lit-p2`)

- **Dead Code & `!important` Purge (`vanilla/`)**:
  - Trimmed `vanilla/base.css` (`3,415 -> 2,665` lines) and reduced `!important` declarations from `127` down to **`5`** (`[hidden]` + 2 reduced-motion blocks), locked by `MAX_LEGACY_IMPORTANT = 5` in `scripts/check-css-hygiene.mjs`.
  - Trimmed dead handlers from `vanilla/design-system.js` (`2,057 -> 1,599` lines).
- **Cohesive Lit Components**:
  - Enhanced `<ds-input>` (`type="search"`, `stepper` min/max/step) and `<ds-select>` (`variant="filter"`, `clearable`).
  - Added `<ds-stepper>` and `<ds-command-palette>` (`Cmd/Ctrl+K` with `AbortController`).
- **Lightweight `playground.html`**: Replaced `tests/wc-harness.html` with root [`playground.html`](../playground.html) (and published via `.github/workflows/deploy-pages.yml`).

## Unreleased — Storybook Removal & Complete Lit Catalog (`refactor/wc-lit-p2`)

- Removed `.storybook/`, `storybook-static/`, `vanilla/stories/`, `stories/`, and uninstalled Storybook packages (`-77` packages).
- Added 11 consolidated Tier 3 Lit components (`ds-tabs`, `ds-segmented`, `ds-badge`, `ds-callout`, `ds-toast-region`, `ds-progress`, `ds-pagination`, `ds-date-picker`, `ds-file-uploader`, `ds-list`, `ds-ai-status`), standalone bundle `dist/wc-standalone.js`, and wired `<ds-toast-region>` into `smt-ratio-prototype.html`.

## Unreleased — P0 & P1 Foundation

- Tagged `checkpoint/pre-wc-refactor`, separated `smt-ratio-analysing.{css,js}`, added `--z-*` & `@layer ds.tokens` (`:root, :host`), consolidated docs, and built Lit core + Form Internals + Top-Layer primitives.
