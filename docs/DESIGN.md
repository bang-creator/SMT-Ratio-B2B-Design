# Design Contract & Foundations

Single source of truth for visual tokens: [`tokens/tokens.json`](../tokens/tokens.json) → compiled to [`tokens/tokens.css`](../tokens/tokens.css) (`:root, :host` inside `@layer ds.tokens`) and [`tokens/tokens.dark.css`](../tokens/tokens.dark.css).

## Core Visual Rules

- **Palette & Surfaces**: Neutral grayscale foundation (`#212121` dark canvas, `#131313` dark sidebar; `#ffffff` light canvas). Semantic accents carry status and primary action meaning. Never hardcode `#hex`, `rgb(...)`, or `oklch(...)` outside `tokens/`.
- **Typography (`400` Weight Rule)**: `OpenAI Sans` / system sans and `font-family-mono`. Body copy, secondary/tertiary labels, table headers/cells, calendar headers/dates, filter chips, and menu items MUST use `font-weight: 400` (`var(--font-weight-normal)`). Use `500` (`--font-weight-medium`) for primary buttons, and `600` (`--font-weight-semibold`) only on designated headings.
- **Zero-Border Tonal Elevation & Geometry**: 4px base grid; `32px` standard control height (`28px` small); `8px` (`--radius-md`) control radius; `12px–16px` (`--radius-xl` / `--radius-2xl`) cards/tables/dialogs; `--radius-full` for pills/badges. Keep inputs, triggers, and dropzones cleanly framed without noisy double borders.
- **Z-Index Scale**: Overlays (`>= 20`) MUST use semantic z-index tokens (`--z-base: 1`, `--z-sticky: 20`, `--z-dropdown: 50`, `--z-tooltip: 60`, `--z-popover: 80`, `--z-toast: 90`, `--z-modal: 100`, `--z-command: 120`) or Native Top Layer (`<dialog>`, Popover API).
- **Motion & Safety**: Micro-interactions `150ms` (`--motion-duration-basic`), panels/dialogs `200ms` (`--motion-duration-moderate`), easing `cubic-bezier(0.16, 1, 0.3, 1)` (`--motion-easing-enter`). Animate `transform` and `opacity` only; honor `prefers-reduced-motion: reduce` and `[data-reduced-motion="true"]`.
- **Icons**: Use canonical inline `<svg>` with `currentColor` (`Hugeicons Pro Sharp` for SMT Ratio product icons, `fill="none"` on stroke SVGs inside `.ds-button`). Zero fake Unicode glyph placeholders.
- **Copy Discipline**: Concise 1–3 word labels, zero instructional hints, zero redundant provenance/status tags when the control itself carries context.
