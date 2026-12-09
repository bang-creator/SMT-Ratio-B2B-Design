# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Two things live here: a Lit Web Components design system (`<ds-*>`, an OpenAI Platform look) and the **SMT Ratio** B2B prototype built on it (insurance accident-fault ratio workflow). The prototype is plain HTML, CSS and ES modules with no framework, router or API client. Do not add one.

`AGENTS.md` holds the guardrails shared with Codex. Read it before editing. This file adds the architecture and commands.

## Commands

Node version is in `.nvmrc` (24). `dist/` is gitignored: build it once after `npm install` and after any change to `src/` or `tokens/`, or the pages load unstyled.

```bash
npm install
npm run build:wc && npm run build:shell
```

Preview. The pages use ES modules, so they need HTTP, not `file://`. There is no dev-server script; any static server from the repo root works:

```bash
python3 -m http.server 4173
```

Then open `/smt-ratio-prototype.html`, `/login.html` or `/playground.html` (all `<ds-*>` components, dark and light). `?theme=light|dark|system` overrides the theme.

There is no linter. Run only the checks that match what you changed:

| Changed | Run |
| --- | --- |
| `smt-ratio-prototype.html`, `app/` | `find app -name '*.js' -exec node --check {} + && npm run ds:check` |
| `tokens/` | `npm run tokens:build && npm run tokens:check && npm run ds:check` |
| `src/` | `npm run ds:verify`, then `node tests/wc.spec.mjs` |
| `login.*` | none apply (see below); check it in the browser in dark and light |

`tests/wc.spec.mjs` and `tests/visual-parity.mjs` (Playwright) expect a server on `http://127.0.0.1:4175/`, which you start yourself: `python3 -m http.server 4175`.

**What the guards cover.** `check-literals`, `check-ui-contract` and `check-lifecycle` scan `src/` only. `check-no-legacy-ds` scans `app/` and `src/styles/shell.css`. Nothing scans `login.html` or `login.css`, nor the inline markup of `smt-ratio-prototype.html`, so check color literals and inline `style` there yourself.

## Architecture

**Tokens and styles.** `tokens/tokens.json` compiles (`tokens:build`) to `tokens/tokens.css` and `tokens.dark.css`. `build:shell` concatenates those with `src/styles/shell.css` into `dist/ds-shell.css`. Edit `tokens.json` and `shell.css`, never the generated files.

**Components.** `src/` has `core/`, `primitives/`, `icons/` and `components/` (Lit, product-agnostic). `build:wc` produces per-component ESM chunks plus `dist/wc-standalone.js`, which pages load with a `<script type="module">`. Use `<ds-input>`, `<ds-button>`, `<ds-menu>`, `<ds-select>` and the rest instead of hand-built `.ds-*` markup. Their shadow DOM is styled from outside through `::part()` (for example `ds-button::part(base)`). `docs/COMPONENTS.md` lists the tags, properties and events; read it only to look up a component.

**Prototype.** `smt-ratio-prototype.html` is the static shell. It loads `dist/ds-shell.css`, `app/styles/index.css`, `dist/wc-standalone.js` and `app/main.js`.

- `app/main.js` wires the shell: theme and language, case filters, analysing controllers, video timeline, agent panel.
- `app/workflows.js` exports `initSmtWorkflows(bridge)`. It registers one module per feature from `app/features/` (`cases`, `workbench`, `agent`, `analysing`, `modals`, `video-timeline`, `global-views`) against a shared `ctx` from `app/store.js`.
- `app/data/` holds seed data and constants. `app/shared/` holds formatters and ratio math. `app/shell/` holds navigation and theme/language.
- `app/styles/` is split by area (`shell-*`, `workbench-*`, `agent-*`, and so on) and imported from `app/styles/index.css`.

`main.js` passes DOM nodes and player/agent functions into `initSmtWorkflows` and gets a controller back. A change that crosses that boundary must update both sides. For debugging, `window.SMT_STORE` and `window.SMT_WORKFLOW_CTRL` are exposed.

**Login.** `login.html` and `login.css` are a standalone page (Korean by default, switchable to English and Vietnamese). It loads `dist/ds-shell.css` and `dist/wc-standalone.js` and uses `<ds-input>`, `<ds-button>` and `<ds-menu>`. The prototype UI is in English.

**Deployment.** Pushing `main` publishes to GitHub Pages through a hand-written copy list in `.github/workflows/deploy-pages.yml`. It copies the prototype (as `index.html`), `playground.html`, `dist/`, `tokens/`, `app/` and `assets/`. A new runtime file must be added there; `login.*` is not in it. `vercel.json` rewrites `/` to the prototype.

## Working rules

- One writer at a time (Codex also works in this repo): run `git status` before editing. If there are uncommitted changes you did not make, stop and ask.
- Commit when a task is done, only the files you changed. Never push unless asked. `npm install` rewrites `package-lock.json`; do not commit that by accident.
- Make surgical diffs. No reformatting or cleanup of neighbouring code.
- Product feedback is applied in the prototype files (`app/`, `smt-ratio-prototype.html`). `src/` and `tokens/` stay product-agnostic and change only when the owner explicitly approves. Read `docs/DESIGN.md` and `docs/COMPONENTS.md` before touching them, and note the change in `docs/CHANGELOG.md`.
- Report what was not done or not verified.

## UI rules

- Ground patterns in https://platform.openai.com (Home / accident case table: `/settings/organization/projects`). Dark mode is primary; check light too.
- No hex/rgb/oklch literals outside `tokens/tokens*.css`, and no inline `style="..."`; use tokens. `z-index` of 20 or more uses `var(--z-*)`. In JS, write `#` before digits as `String.fromCharCode(35)`.
- No `!important` in `src/` (except `[hidden]` and `prefers-reduced-motion`). Every `document`/`window` listener and every `ResizeObserver`/`MutationObserver` must be cleaned up.
- Weight 400 by default, 500 for primary buttons, 600 only for page and modal titles.
- Controls 32px (small 28px), radius `--radius-md`; cards and tables `--radius-xl`.
- Motion: `cubic-bezier(0.16, 1, 0.3, 1)`, 150–200ms, `transform`/`opacity` only, honoring `prefers-reduced-motion` and `[data-reduced-motion="true"]`. Expanding content must not shift its top edge.
- Copy: 1–3 word labels, no instructional hints, no duplicated signals; secondary inputs behind disclosure.
- Icons come from Hugeicons Pro Sharp (fill), inlined with `currentColor`. Never invent SVG paths or use Unicode glyphs. If the icon is not already in the repo, ask for the SVG.
