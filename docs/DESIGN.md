# Design Contract — SMT Ratio B2B

Single source of truth for visual tokens: `tokens/tokens.json` -> compiled to
`tokens/tokens.css` and `tokens/tokens.dark.css`. Product rules below govern
`smt-ratio-prototype.html` and `app/`; keep `src/` 100% product-agnostic.

## 1. Design Philosophy & Visual Tone

- Minimal, calm, cool-neutral tonal hierarchy. Reserve semantic color strictly for meaning (status, advantage/disadvantage, destructive, active).
- Show, don't tell: communicate state through layout, color, motion, and affordance before adding explanatory copy.
- Every visible element must earn its place in the active workflow. Cut redundant provenance tags, decorative wrappers, and filler text.
- Concise 1–3 word labels. Never use the word `Claim` anywhere in UI copy (use `Case` / `Accident case`). Use `Insured` / `Counterparty` instead of `A` / `B` once party identity is known.

## 2. UX Decision Principles

- **Subtract before adding**: For every new feature or UI addition, run a read-only element-by-element critique with Codex CLI (`gpt-6.1-sol`, `model_reasoning_effort="max"`) asking *"what can be removed?"* rather than *"what can be added?"*. Strip unnecessary text and redundant chrome, keep only essential elements, polish every surviving element to full DS fidelity (never raw), and get user sign-off on a concise Keep/Cut brief before building.
- Extend the existing flow before inventing a new mode, tab, or screen. Only introduce a new mode when user goals, permissions, or data lifecycles genuinely diverge.
- Keep state count minimal:
  - **Auto mode** is an auto-selection path through the normal 4-step workflow (not a parallel UI flow); while running, the FAB shows a red `Stop` action, and returning to prior steps preserves normal UI.
  - **Case Versioning** has exactly 2 states (`Draft` blue, `Confirmed` green) with identical behavior across all `Confirmed` versions (`v1`, `v2`, ...). Keep the `Graph | List` switcher inside the Versions dock.
  - Branch a new `Draft` only when editing/re-analysing a `Confirmed` version or advancing a step after upstream edits when downstream data exists. If the next step is locked, re-analyse updates the current draft in place.
  - Only Step 4 `Confirm report` creates `vN`; `Export PDF` never creates a version.
- Confirm every destructive action before mutation via `createConfirmDialogController()` (`Cancel` secondary autofocus + `danger-solid` confirm). Never silently execute deletion when the dialog is missing. Never allow deleting the sole remaining version; re-link child drafts to the parent on delete.
- Preserve stable geometry: no layout jumps on expand, collapse, tab switch, drag, modal open, or dock toggle.

## 3. Visual Hierarchy, Surfaces, Type, Size & Icons

- **Surface pairings (Light & Dark)**:
  - Light: canvas -> secondary surface -> elevated card/dialog.
  - Dark: deep canvas -> sidebar/dock black panel -> raised tonal card (cards and buttons must stay clearly lifted, never sunken into the panel).
- **Zero-border tonal elevation** by default across cards, callouts, inputs, triggers, and dropzones.
  - Explicit border exceptions only: data table grid lines, keyboard `:focus-visible` rings, and active selection indicators.
- **Typography (`400` weight rule)**:
  - `400` (`--font-weight-normal`): body copy, labels, ratios, chips, badges, calendar headers/dates, table headers/cells, dropdown items.
  - `500` (`--font-weight-medium`): primary/accent buttons.
  - `600` (`--font-weight-semibold`): designated headings only.
- **95% Default-Size Consistency Rule**:
  - Use default `32px` buttons (`<ds-button>`), default `22px` badges (`<ds-badge>`), and default `<ds-select>` / `<ds-segmented>` across ~95% of product UI so controls feel unified, not fragmented.
  - Compact `size="sm"` / `size="xs"` is reserved strictly for dense micro-chrome (e.g., video transport controls, compact inline chat micro-actions). Never use compact sizing on standard CTAs, modals, callouts, cards, or primary table actions.
- **Icons**:
  - Material Symbols (`viewBox="0 -960 960 960"`, `fill="currentColor"`) via `app/data/icons.js`. Never invent SVG paths or use Unicode placeholders.
  - Outline style by default; filled style reserved for navigation items, media play controls, and Step 4 report block headers.
- **Motion & hygiene**:
  - Animate `transform` and `opacity` only (`150ms` micro, `200ms` panels/dialogs, `cubic-bezier(0.16, 1, 0.3, 1)`). Honor `prefers-reduced-motion`.
  - Zero `#hex` / `rgb()` / `oklch()` literals outside `tokens/`; zero inline `style="..."` attributes (use `element.style.setProperty`); `z-index >= 20` uses `--z-*` tokens or native top layer.

## 4. Canonical Pattern Recipes (Reuse Before Creating)

- **Destructive confirm modal**: `createConfirmDialogController()` (`app/shared/confirm-dialog.js`), `#modal-delete-version` (`smt-ratio-prototype.html`), `dialogs.deleteVersion` (`app/store.js`), `requestDeleteDraftNode()` (`app/features/workbench/case-versioning.js`).
- **Notifications / Callouts**: `<ds-callout>` (`src/components/callout/ds-callout.ts`) — borderless tonal fill, full-width multi-line body, stacked action buttons below copy (default `32px`).
- **Workbench header action bar**: right-aligned `[data-ux-version-chip]` -> Auto mode toggle -> `[data-action="detail-history"]` (secondary 32px icon-only) -> Ask AI (`smt-ratio-prototype.html`).
- **Floating overlay dock (Versions)**: `[data-ux-case-history-dock]` (`app/features/workbench/case-versioning.js`, `app/styles/case-versioning.css`) — fixed-height dark tonal dock, `Graph | List` switcher, single `.ux-ch-dock__body` scroll container, borderless tonal cards, smooth cubic Bézier `C` curves.
- **Case versioning transitions**: `forkBranchOnStepForward()`, `prepareBranchForReanalyse()`, `promoteActiveDraftToConfirmed()` (`app/features/workbench/case-versioning.js`).
- **Standard actions**: `<ds-button>` (`src/components/button/ds-button.ts`) at default `32px`.

## 5. Top Anti-Patterns

- Don't add explanatory helper paragraphs -> show state directly in UI affordances.
- Don't draw borders around every card/group -> separate with tonal elevation and spacing.
- Don't reach for `size="sm"` / `size="xs"` by habit -> default to `32px` buttons and `22px` badges (~95% of UI).
- Don't invent extra read-only/historical/parallel modes -> keep one unified interaction model.
- Don't leave sunken buttons or dark-on-dark cards -> verify Light + Dark tonal contrast.
- Don't draw stiff right-angle graph elbows or redundant origin nodes -> use smooth cubic Bézier curves and a single `Start` node.
- Don't place callout CTAs above body text or add noisy labels (`"Final"` next to ratios, `"Claim"` in copy).
- Don't animate layout dimensions (`width`/`height`/`top`/`left`) or nest competing scroll containers that clip content.

## 6. Pre-Flight Self-Check

- For any new feature/UI addition, did I run the subtract-first audit with Codex CLI (`gpt-6.1-sol`, `max`), cut every non-essential text/element, and get user sign-off on the concise brief before implementing?
- Did I reuse an existing flow/pattern/helper instead of inventing a new mode or component?
- Is copy concise (zero `"Claim"`, zero helper paragraphs, `Insured`/`Counterparty` over `A`/`B`)?
- Are ~95% of controls at default size (`32px` buttons, `22px` badges), with compact sizes only in dense micro-chrome?
- Are weights `400`/`500`/`600`, borders limited to tables/focus/selection, and icons Material Symbols (`currentColor`)?
- Do Light and Dark surfaces maintain clear tonal separation without sunken controls or clipping?
- Are destructive actions confirmed safely, listeners cleaned up, and `npm run ds:check` + `npm run ds:audit` green?
