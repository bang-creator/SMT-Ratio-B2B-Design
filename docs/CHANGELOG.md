# Design System Changelog

## Unreleased — P2 Complete Lit Catalog, Standalone Bundle & SMT Ratio Integration (`refactor/wc-lit-p2`)

- **Consolidated Tier 3 Lit Components (`11` modules -> `23` total `<ds-*>`)**: Added `ds-tabs`, `ds-segmented`, `ds-badge`, `ds-callout`, `ds-toast-region`, `ds-progress`, `ds-pagination`, `ds-date-picker`, `ds-file-uploader`, `ds-list`, and `ds-ai-status`.
- **Standalone Bundle & Subpath Exports**: Added `vite.standalone.config.ts` (`dist/wc-standalone.js`, `~33 KB` gzip), full `./wc/*` subpath exports in `package.json`, and updated `scripts/check-bundle-size.mjs`.
- **Live SMT Ratio Integration (Zero Visual Drift)**: Wired `<ds-toast-region id="smt-toast-region">` into `smt-ratio-prototype.html` + `smt-ratio-workflows.js` (`showUxToast`/`hideUxToast`) and updated `.github/workflows/deploy-pages.yml` to build & ship `dist/wc-standalone.js`.

## Unreleased — P1 Lit Web Components Core, Top Layer & ElementInternals (`refactor/wc-lit-p1`)

- **Core & Primitives (`src/`)**: `DsElement` (`AbortController` + auto-disconnected `ResizeObserver`), `DsFormControl` (`ElementInternals` `FormData` + validation + reset), `attachFloating` (`@floating-ui/dom`), `<ds-icon>`, `<ds-popover>` (Native Popover API), `<ds-listbox>`.
- **Tier 1 & 2 Components**: `<ds-button>`, `<ds-input>`, `<ds-textarea>`, `<ds-checkbox>`, `<ds-radio-group>`/`<ds-radio>`, `<ds-switch>`, `<ds-select>`, `<ds-dialog>` (native `<dialog>.showModal()`), `<ds-menu>`/`<ds-menu-item>`, `<ds-tooltip>`.
- **Multi-Entry Vite Build**: Tree-shakable per-component chunks (`<= 2.7 KB` gzip each) + Playwright E2E suite (`tests/wc.spec.mjs`).

## Unreleased — P0 Clean-up, Boundary Separation & Lit Prep (`refactor/wc-lit-p0`)

- Tagged `checkpoint/pre-wc-refactor`, separated `smt-ratio-analysing.{css,js}` & `stories/smt-ratio/` out of `vanilla/`, moved `tokens.json` to `tokens/` with `--z-*` & `@layer ds.tokens`, consolidated docs (`7` markdown files total), installed `lit` + `@floating-ui/dom`, and added `check-css-hygiene.mjs`, `check-lifecycle.mjs`, and `.github/workflows/ci.yml`.
