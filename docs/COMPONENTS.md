# Component Catalog & Lit Web Components Reference

## Boundary Architecture

- **Web Components Package (`src/`, `dist/`)**: `23` Lit component modules (28 tags) and `3` shared primitives (`<ds-icon>`, `<ds-popover>`, `<ds-listbox>`) define `31` registered `<ds-*>` tags. The package also exports CSS generated from DTCG tokens (`./tokens.css`, `./tokens.dark.css`) inside `@layer ds.tokens` for `:root, :host`.
- **Bundle limits**: [check-bundle-size.mjs](../scripts/check-bundle-size.mjs) enforces 6,144 bytes gzip per component chunk and 46,080 bytes gzip for the standalone build.
- **Playground**: [`playground.html`](../playground.html) — zero-bundler live review page for all `<ds-*>` components in Dark & Light mode.
- **SMT Ratio Prototype**: Product UI lives in `smt-ratio-prototype.html` and `app/`; `src/` must stay product-agnostic. [check-ui-catalog.mjs](../scripts/check-ui-catalog.mjs) rejects product-specific `ux-*` references throughout `src/`.

## CSS customization

Set these properties on the component host. The [app mappings](../app/styles/tokens-app.css#L696) resolve product variables at the host. Standalone components retain semantic defaults.

| Host | Public properties |
|---|---|
| `ds-input`, `ds-textarea`, `ds-select` trigger | `--ds-field-bg`, `--ds-field-hover-bg` |
| `ds-dialog` | `--ds-dialog-bg`, `--ds-dialog-shadow`, `--ds-dialog-backdrop-bg` |
| `ds-command-palette` | `--ds-command-palette-shadow`, `--ds-command-palette-key-bg`, `--ds-command-palette-key-hover-bg` |
| `ds-stepper` | `--ds-stepper-active-bg`, `--ds-stepper-active-ink`, `--ds-stepper-halo`, `--ds-stepper-idle-marker`, `--ds-stepper-line-bg` |

Input, textarea and select share the secondary text color for placeholders at full opacity. Check contrast against the rendered field background, including the invalid state (minimum 4.5:1). Fields keep their resting background while focused. Invalid takes precedence over active and hover. When changing the background inside a surface with an inherited hover color, set the hover property to `initial` to restore the local calculation. The select panel resets both properties. Keep a single visible focus indicator when a composer clips the control.

## Complete Lit Web Components (`23` component modules + `3` primitives)

| Subpath | Tags | Key Capabilities |
| :--- | :--- | :--- |
| `./wc/core` | `DsElement`, `DsFormControl`, `attachFloating` | `AbortController` + `ResizeObserver` cleanup, `ElementInternals` base |
| `./wc/icon` primitive | `<ds-icon>` | Stroke icon (`currentColor`); names are defined in `src/icons/ds-icon.ts` |
| `./wc/popover` primitive | `<ds-popover>` | Native Popover API + `@floating-ui/dom` (`flip`, `shift`, `autoUpdate`) |
| `./wc/listbox` primitive | `<ds-listbox>` | Searchable single/multi-select listbox with roving keyboard navigation |
| `./wc/button` | `<ds-button>` | 7 variants (`primary`..`ultra`), `sm`/`pill`/`loading`, `<form>` submit/reset |
| `./wc/input` | `<ds-input>` | `DsFormControl`, `type="search"` icon, `stepper` (`min`/`max`/`step`), `clearable` |
| `./wc/textarea` | `<ds-textarea>` | `DsFormControl`, tonal surface, fixed/vertical resize |
| `./wc/checkbox` | `<ds-checkbox>` | `DsFormControl`, `checked`/`indeterminate`/`defaultChecked` reset |
| `./wc/radio` | `<ds-radio-group>`, `<ds-radio>` | `DsFormControl`, roving `tabindex` + Arrow navigation |
| `./wc/switch` | `<ds-switch>` | `DsFormControl`, `role="switch"`, transform thumb motion |
| `./wc/select` | `<ds-select>` | `DsFormControl`, Top-Layer menu, `variant="filter"`, `clearable`, `searchable` |
| `./wc/dialog` | `<ds-dialog>` | Native `<dialog>.showModal()` + `::backdrop`, `modal`/`drawer`, focus return |
| `./wc/menu` | `<ds-menu>`, `<ds-menu-item>` | Top-Layer `<ds-popover>` menu + shortcuts + danger variant |
| `./wc/tooltip` | `<ds-tooltip>` | Top-Layer `popover="manual"` + Floating UI (`Escape` close) |
| `./wc/tabs` | `<ds-tabs>`, `<ds-tab>`, `<ds-tab-panel>` | Animated active indicator + `ResizeObserver` cleanup |
| `./wc/segmented` | `<ds-segmented>` | `DsFormControl`, sliding tonal thumb, `sm`/`pill`/`ghost` |
| `./wc/badge` | `<ds-badge>` | Borderless token palette (`12` semantic tones), `pill`/`sm`/`dot` |
| `./wc/callout` | `<ds-callout>` | Consolidated banner (Alert + Callout + State Banner), `dismissible` |
| `./wc/toast` | `<ds-toast-region>` | Top-Layer `popover="manual"` toast stack + timer cleanup |
| `./wc/progress` | `<ds-progress>` | GPU `scaleX()` progress bar + `spinner` variant |
| `./wc/pagination` | `<ds-pagination>` | Uses Top-Layer `<ds-select size="sm">` for rows-per-page |
| `./wc/date-picker` | `<ds-date-picker>` | `DsFormControl`, Top-Layer calendar, strict `400` font-weight cells |
| `./wc/file-uploader` | `<ds-file-uploader>` | `DsFormControl`, drag/drop + instant extension & size validation |
| `./wc/list` | `<ds-list>`, `<ds-list-item>` | Consolidated Contained + Structured list variants |
| `./wc/stepper` | `<ds-stepper>` | Horizontal/vertical workflow step progress indicator |
| `./wc/command-palette` | `<ds-command-palette>` | Native `<dialog>` + searchable `<ds-listbox>` + `Cmd/Ctrl+K` (`AbortController`) |
| `./wc/ai` | `<ds-ai-status>` | Consolidated `thinking` / `typing` / `generating` status + clean timer |
