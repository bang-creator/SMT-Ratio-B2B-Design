# OpenAI Platform Design System & SMT Ratio Prototype

Framework-agnostic **Lit Web Components** Design System (`23` `<ds-*>` tags in `src/`, `tokens/`) paired with the SMT Ratio B2B product prototype (`smt-ratio-prototype.html`).

## Quick Start

```bash
npm install
npm run ds:verify        # Tokens, hygiene, lifecycle, contract, types, WC builds, bundle budget & Storybook
npm run storybook        # Preview Web Components + Vanilla catalog on http://127.0.0.1:6006
```

## Use Web Components in Any App

**Static HTML (zero bundler):**
```html
<html data-theme="dark">
<link rel="stylesheet" href="./tokens/tokens.css">
<link rel="stylesheet" href="./tokens/tokens.dark.css">
<script type="module" src="./dist/wc-standalone.js"></script>
<ds-button variant="primary">Save</ds-button>
```

**Tree-shakable Bundler / React 19 / Vue 3:**
```js
import './tokens/tokens.css';
import './tokens/tokens.dark.css';
import 'openai-platform-design-system/wc/button';
import 'openai-platform-design-system/wc/select';
```

## Structure

- `src/` — Lit Custom Elements (`core/`, `primitives/`, `icons/`, `components/`). Built to `dist/`.
- `tokens/` — DTCG [`tokens/tokens.json`](tokens/tokens.json) compiled with `@layer ds.tokens` & `:root, :host` + `--z-*`.
- `docs/` — [`DESIGN.md`](docs/DESIGN.md), [`COMPONENTS.md`](docs/COMPONENTS.md), [`CHANGELOG.md`](docs/CHANGELOG.md).
- `tests/` — [`wc-harness.html`](tests/wc-harness.html) + Playwright E2E gate [`wc.spec.mjs`](tests/wc.spec.mjs).
- `smt-ratio-*`, `assets/`, `vanilla/` — Live SMT Ratio prototype & legacy static styles.
