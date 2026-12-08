# SMT Ratio (B2B) — Product Prototype & Lit Web Components

Token-backed **SMT Ratio (B2B)** prototype (`smt-ratio-prototype.html`) powered by `23` framework-agnostic **Lit Web Components** (`src/`, compiled to `dist/`) and lightweight static runtime (`vanilla/`).

## Commands

```bash
npm install
npm run ds:verify        # Tokens, hygiene, lifecycle, contract, types, WC builds & bundle budget
node tests/wc.spec.mjs   # Playwright E2E (FormData, Top Layer overlays, Dialog, SMT Ratio parity)
```

## Structure

- `smt-ratio-prototype.html`, `smt-ratio-workflows.{css,js}`, `smt-ratio-analysing.{css,js}`, `assets/` — SMT Ratio application.
- `src/` — `23` Lit Custom Elements (`core/`, `primitives/`, `icons/`, `components/`) built to `dist/` (per-component ESM + `dist/wc-standalone.js`).
- `tokens/` — DTCG [`tokens/tokens.json`](tokens/tokens.json) compiled with `@layer ds.tokens` & `:root, :host` + `--z-*`.
- `vanilla/` — Legacy static CSS/JS runtime used by `smt-ratio-prototype.html`.
- `tests/` — [`wc-harness.html`](tests/wc-harness.html) + [`wc.spec.mjs`](tests/wc.spec.mjs).
- `docs/` — [`DESIGN.md`](docs/DESIGN.md), [`COMPONENTS.md`](docs/COMPONENTS.md), [`CHANGELOG.md`](docs/CHANGELOG.md).
