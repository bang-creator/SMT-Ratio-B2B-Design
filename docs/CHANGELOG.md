# Design System Changelog

## Unreleased — P0 Clean-up, Boundary Separation & Lit Prep (`refactor/wc-lit-p0`)

- **Rollback Checkpoint**: Tagged `checkpoint/pre-wc-refactor` (`backup/pre-wc-refactor`) before structural changes.
- **App / DS Separation**:
  - Extracted SMT Ratio Analysing CSS/JS out of core (`vanilla/base.css` & `vanilla/design-system.js` → `smt-ratio-analysing.css` & `smt-ratio-analysing.js`), plus removed unused chart runtime (`stacked-bar`, `area`, `donut`) and dead layout CSS.
  - Moved `vanilla/assets/SMT_Ratio.svg` → `assets/SMT_Ratio.svg` and `vanilla/stories/smt-ratio/` → `stories/smt-ratio/`.
- **Tokens & CSS Hygiene**:
  - Promoted `docs/design-system/tokens.json` → `tokens/tokens.json` and added `--z-*` z-index scale (`base`, `sticky`, `dropdown`, `tooltip`, `popover`, `toast`, `modal`, `command`).
  - Updated `scripts/build_tokens.mjs` to emit `@layer ds.tokens` with `:root, :host` selectors for Shadow DOM compatibility.
  - Moved `.ds-story*`, `.ds-tooltip-placements-grid`, `.ds-popover-placements-grid`, and `.ds-vanilla-demo` out of production CSS into `.storybook/preview.css`.
  - Replaced hardcoded overlay `z-index` integers in `vanilla/base.css` with `var(--z-*)`.
- **Docs, Context Hygiene & Guardrails**:
  - Consolidated `docs/design-system/` (14 files) into `docs/DESIGN.md`, `docs/COMPONENTS.md`, and `docs/CHANGELOG.md`; removed `13` redundant AI skills, `.codex-bridge/`, and runtime junk.
  - Installed `lit` + `@floating-ui/dom`; added `scripts/check-css-hygiene.mjs`, `scripts/check-lifecycle.mjs`, and `.github/workflows/ci.yml`.

## 2026-11-23 — Badge Palette & `cyan` Variant

- Updated non-feedback badge tokens (`default`, `green`, `red`, `blue`, `purple`, `yellow`, `orange`, `cyan`) with 10% alpha fills; decoupled feedback badges (`success`, `danger`, `warning`, `info`).

## 2026-11-17 — Filter Component, Action Button, Borderless Badges & Sidebar Fidelity

- Added `.ds-filter` / `.ds-filter-bar`, `.ds-button--action` (`idle -> pending -> success -> idle`), borderless `.ds-badge`, `400`-weight `.ds-table th`, and `platform.openai.com` sidebar typography/surface tokens (`--color-semantic-text-sidebar*`).
