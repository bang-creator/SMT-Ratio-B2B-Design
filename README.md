# SMT Ratio (B2B) — Product Prototype & Lit Web Components

Token-backed **SMT Ratio (B2B)** prototype (`smt-ratio-prototype.html`) powered by `23` framework-agnostic **Lit Web Components** (`src/`, compiled to `dist/`) and trimmed static runtime (`vanilla/`).

## Quick Commands

```bash
npm install
npm run ds:verify        # Tokens, hygiene (<= 5 !important), lifecycle, types, WC builds & bundle budget
node tests/wc.spec.mjs   # Playwright E2E (playground.html + smt-ratio-prototype.html parity)
```

## Live Preview Pages

- `smt-ratio-prototype.html` — SMT Ratio B2B product prototype.
- [`playground.html`](playground.html) — Lightweight interactive showcase for all `<ds-*>` Web Components (Dark/Light, FormData, Top Layer, Command Palette).

## Structure

- `src/` — `23` Lit modules (`core/`, `primitives/`, `icons/`, `components/`) built to `dist/` (per-component ESM + `dist/wc-standalone.js`).
- `tokens/` — DTCG [`tokens/tokens.json`](tokens/tokens.json) compiled with `@layer ds.tokens`, `:root, :host`, and `--z-*`.
- `vanilla/` — Trimmed legacy CSS/JS runtime (`2,665`L CSS / `5` `!important`, `1,599`L JS).
- `tests/` — [`wc.spec.mjs`](tests/wc.spec.mjs) Playwright E2E test suite.
- `docs/` — [`DESIGN.md`](docs/DESIGN.md), [`COMPONENTS.md`](docs/COMPONENTS.md), [`CHANGELOG.md`](docs/CHANGELOG.md).
