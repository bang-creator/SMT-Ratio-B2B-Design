# OpenAI Platform Design System & SMT Ratio Prototype

Token-backed Design System (`tokens/`, `vanilla/`, transitioning to **Lit Web Components** in P1+) paired with the standalone SMT Ratio B2B product prototype (`smt-ratio-prototype.html`).

## Commands

```bash
npm install
npm run storybook        # Preview component catalog on http://127.0.0.1:6006
npm run tokens:build     # Compile tokens/tokens.json -> tokens/tokens{,.dark}.css
npm run build:vanilla    # Assemble vanilla/design-system.css
npm run ds:check         # Literals, CSS hygiene, lifecycle & UI contract checks
npm run ds:verify        # Full CI verification (tokens, ds:check, build, storybook)
```

## Structure

- `tokens/` — DTCG source [`tokens/tokens.json`](tokens/tokens.json) & compiled CSS (`@layer ds.tokens`, `:root, :host`, `--z-*` scale).
- `vanilla/` — Shared DS core (`base.css`, `design-system.js`, `stories/{shared,default}/`).
- `docs/` — [`DESIGN.md`](docs/DESIGN.md), [`COMPONENTS.md`](docs/COMPONENTS.md), [`CHANGELOG.md`](docs/CHANGELOG.md).
- `smt-ratio-*`, `stories/smt-ratio/`, `assets/` — SMT Ratio prototype application & product-specific modules.
