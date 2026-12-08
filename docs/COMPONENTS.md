# Component Catalog & Lit Web Components Reference

## Boundary Architecture

- **Web Components Package (`src/`, `dist/`)**: `23` Lit Custom Elements (`<ds-*>`) built as tree-shakable per-component ESM chunks (`<= 2.7 KB` gzip each) plus a standalone browser bundle (`./wc/standalone`, ~`33 KB` gzip) and DTCG tokens (`./tokens.css`, `./tokens.dark.css` inside `@layer ds.tokens` for `:root, :host`).
- **Legacy Vanilla Layer (`vanilla/`)**: Retained for untouched prototype markup (`vanilla/base.css`, `vanilla/design-system.js`, `vanilla/stories/{shared,default}/`).
- **SMT Ratio Application (`smt-ratio-*`, `stories/smt-ratio/`, `assets/`)**: Product prototype consuming DS tokens and integrating Lit `<ds-toast-region>`.

## Complete Lit Custom Elements (`23` tags)

| Subpath | Tags | Key Capabilities |
| :--- | :--- | :--- |
| `./wc/core` | `DsElement`, `DsFormControl`, `attachFloating` | `AbortController` + `ResizeObserver` cleanup, `ElementInternals` base |
| `./wc/icon` | `<ds-icon>` | Stroke SVG icon (`currentColor`, `chevron-down`, `check`, `minus`, `close`, `search`) |
| `./wc/popover` | `<ds-popover>` | Native Popover API + `@floating-ui/dom` (`flip`, `shift`, `autoUpdate`) |
| `./wc/listbox` | `<ds-listbox>` | Searchable single/multi-select listbox with roving keyboard navigation |
| `./wc/button` | `<ds-button>` | 7 variants (`primary`..`ultra`), `sm`/`pill`/`loading`, `<form>` submit/reset |
| `./wc/input` | `<ds-input>` | `DsFormControl`, `clearable`, `sm`/`pill`, prefix/suffix slots |
| `./wc/textarea` | `<ds-textarea>` | `DsFormControl`, tonal surface, fixed/vertical resize |
| `./wc/checkbox` | `<ds-checkbox>` | `DsFormControl`, `checked`/`indeterminate`/`defaultChecked` reset |
| `./wc/radio` | `<ds-radio-group>`, `<ds-radio>` | `DsFormControl`, roving `tabindex` + Arrow navigation |
| `./wc/switch` | `<ds-switch>` | `DsFormControl`, `role="switch"`, transform thumb motion |
| `./wc/select` | `<ds-select>` | `DsFormControl`, Top-Layer `<ds-popover>` + `<ds-listbox>`, slotted `<option>` |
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
| `./wc/ai` | `<ds-ai-status>` | Consolidated `thinking` / `typing` / `generating` status + clean timer |

## Framework Integration

- **Plain HTML / Static Sites**: Load `tokens/tokens.css`, `tokens/tokens.dark.css`, and `<script type="module" src="./dist/wc-standalone.js"></script>`.
- **Vite / React 19 / Vue 3**: Import tokens once and import only needed tags (`import '@openai-platform-design-system/wc/button';`), listening to standard composed events (`ds-change`, `ds-select`, `ds-open`, `ds-close`, `ds-page-change`, `ds-error`).
