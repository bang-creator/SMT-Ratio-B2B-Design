# Component Catalog & Web Components Contract

## Boundary Architecture

- **Design System Core** (`vanilla/base.css`, `vanilla/design-system.js`, `vanilla/stories/`, `tokens/`): `33` shared `.ds-*` components + `5` AI indicator patterns (`01`–`05`). Must contain zero product-specific logic, branding, or Storybook showcase CSS.
- **SMT Ratio Application** (`smt-ratio-prototype.html`, `smt-ratio-workflows.{css,js}`, `smt-ratio-analysing.{css,js}`, `stories/smt-ratio/`, `assets/`): Product UI and interactive AI workflows consuming DS core tokens and components.

## Shared Components (`33` Shared + `5` AI States)

- **Actions & Navigation**: `Button` (`.ds-button--{primary,secondary,outline,ghost,danger,danger-solid,danger-soft,ultra,action}`), `Link` (`.ds-link`), `Breadcrumb` (`.ds-breadcrumb`), `Sidebar` (`.ds-shell`, `.ds-sidebar`, `.ds-nav`), `Tabs` (`.ds-tabs`, `.ds-tabpanel`), `ContentSwitcher` (`.ds-segmented`), `Pagination` (`.ds-pagination`).
- **Forms & Selection**: `TextInput` / `Textarea` (`.ds-input`, `.ds-textarea`), `NumberInput` (`.ds-number-stepper`), `SearchInput` / `SearchTrigger`, `Checkbox` (`.ds-checkbox`), `RadioButton` (`.ds-radio`), `Toggle` (`.ds-switch`), `Slider` (`.ds-slider`), `Dropdown` (`.ds-dropdown` / `.ds-select`), `Filter` (`.ds-filter`, `.ds-filter-bar`), `DatePicker` (`.ds-date-picker`), `FileUploader` (`.ds-dropzone`), `Form` (`.ds-form-panel`, `.ds-form-section`, `.ds-form-row`).
- **Data & Layout**: `DataTable` (`.ds-table-wrap` > `.ds-table`), `ContainedList`, `StructuredList`, `CodeSnippet`, `ScrollBar` (`.ds-scroll-area`).
- **Overlays & Feedback**: `Modal` (`.ds-dialog`), `Menu` (`.ds-menu`), `Popover` (`.ds-popover`), `Tooltip` (`.ds-tooltip`), `Badge` (`.ds-badge`), `Notification` (`.ds-callout`, `.ds-toast`), `ProgressBar`, `ProgressIndicator`.
- **AI Status (`vanilla/stories/default/`)**: `LoadingState`, `ThinkingIndicator`, `StreamingText`, `TypingIndicator`, `ReasoningEffort`.

## Upcoming Lit Web Components Conventions (P1–P2)

- **Tags & Encapsulation**: `<ds-*>` Custom Elements backed by **Lit** + Shadow DOM + shared `adoptedStyleSheets` (`tokens.css` uses `@layer ds.tokens` + `:root, :host`).
- **Lifecycle**: Manage all DOM listeners and observers via `AbortController` (`connectedCallback` / `disconnectedCallback`); zero leaked `document`/`window` listeners.
- **Overlays**: Native `<dialog>.showModal()` for modals/drawers and Native Popover API (`popover="auto"`) + `@floating-ui/dom` (`flip`, `shift`, `autoUpdate`) for menus/selects/popovers/tooltips.
- **Forms & A11y**: `static formAssociated = true` with `ElementInternals` for form participation and validation; roving `tabindex` + `Escape`/`Tab` focus trapping; never call `.blur()` on pointer interactions.
- **Public API**: Attribute/property reflection, named `slot`s, `::part(...)` hooks, and `bubbles: true, composed: true` `CustomEvent`s (`ds-change`, `ds-open`, `ds-close`, `ds-select`).
