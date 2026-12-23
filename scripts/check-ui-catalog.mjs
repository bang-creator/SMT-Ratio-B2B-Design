import fs from 'node:fs';
import path from 'node:path';

const errors = [];
const rootFiles = [
  'smt-ratio-prototype.html',
  ...walkFiles('app', /\.js$/),
  ...walkFiles('app', /\.css$/),
  ...walkFiles('src', /\.css$/),
];

function walkFiles(dir, filter) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { recursive: true })
    .map((entry) => path.join(dir, entry))
    .filter((file) => fs.statSync(file).isFile() && filter.test(file));
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function lineAt(source, index) {
  return source.slice(0, index).split('\n').length;
}

function normalizeSelector(selector) {
  return selector.replace(/\/\*[\s\S]*?\*\//g, ' ').trim().replace(/\s+/g, ' ');
}

function splitSelectors(selector) {
  const parts = [];
  let current = '';
  let depth = 0;
  for (const char of selector) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function selectorEntries(file, source) {
  const entries = [];
  for (const match of source.matchAll(/([^{}]+)\{/g)) {
    const selector = normalizeSelector(match[1]);
    if (!selector.includes('::part(')) continue;
    for (const part of splitSelectors(selector)) {
      if (part.includes('::part(')) entries.push({ file, line: lineAt(source, match.index), selector: part });
    }
  }
  return entries;
}

const partAllowlist = new Set([
  "#modal-add-modifier::part(body)",
  "#modal-add-modifier::part(dialog)",
  "#modal-applied-rules::part(dialog)",
  "#modal-case-history::part(dialog)",
  "#modal-create-case ds-date-picker.ux-datetime-picker::part(trigger)",
  "#modal-create-case ds-date-picker.ux-datetime-picker::part(trigger):hover:not(:disabled)",
  "#modal-create-case ds-date-picker.ux-datetime-picker[open]::part(trigger)",
  "#modal-create-case::part(body)",
  "#modal-create-case::part(dialog)",
  "#modal-export-confirm.ux-dialog--notice-confirm::part(dialog)",
  "#modal-export-confirm.ux-dialog--report-confirm::part(body)",
  "#modal-export-confirm.ux-dialog--report-confirm::part(dialog)",
  "#modal-export-confirm.ux-dialog--report-confirm::part(footer)",
  "#modal-export-confirm.ux-dialog--report-confirm::part(header)",
  "#modal-export-confirm.ux-dialog--report-confirm::part(surface)",
  "#modal-export-confirm::part(dialog)",
  "#modal-export-edit::part(dialog)",
  "#modal-frame-lightbox ds-button::part(base):active",
  "#modal-frame-lightbox::part(body)",
  "#modal-frame-lightbox::part(dialog)",
  "#modal-knia-library::part(body)",
  "#modal-knia-library::part(dialog)",
  "#modal-knia-library::part(header)",
  "#modal-manage-videos::part(dialog)",
  "#modal-manage-videos::part(surface)",
  "#modal-pdf-preview.ux-dialog--pdf-viewer::part(body)",
  "#modal-pdf-preview.ux-dialog--pdf-viewer::part(dialog)",
  "#modal-pdf-preview.ux-dialog--pdf-viewer::part(footer)",
  "#modal-pdf-preview.ux-dialog--pdf-viewer::part(header)",
  "#modal-pdf-preview.ux-dialog--pdf-viewer::part(surface)",
  "#modal-pdf-preview.ux-dialog--refs::part(dialog)",
  "#modal-pdf-preview.ux-dialog--scenario::part(dialog)",
  "#modal-pdf-preview::part(dialog)",
  "#modal-quality-review-reason::part(dialog)",
  "#modal-rule-toggle::part(dialog)",
  "#ux-export-edit-textarea::part(control)",
  ".ds-filter-bar :is(ds-input::part(control), ds-select::part(trigger))",
  ".ux-agent-card ds-input.ux-agent-card__ratio-input::part(input)",
  ".ux-agent-card ds-input:not([size=\"sm\"])::part(control)",
  ".ux-agent-card ds-input:not([size=\"sm\"])::part(control):focus-within",
  ".ux-agent-card ds-input:not([size=\"sm\"])::part(control):hover",
  ".ux-agent-card ds-select:not([size=\"sm\"])::part(trigger)",
  ".ux-agent-card ds-select:not([size=\"sm\"])::part(trigger):focus-visible",
  ".ux-agent-card ds-select:not([size=\"sm\"])::part(trigger):hover",
  ".ux-agent-card ds-textarea::part(control)",
  ".ux-agent-card ds-textarea::part(control):focus",
  ".ux-agent-card ds-textarea::part(control):hover",
  ".ux-agent-qpop__opt--multi ds-checkbox::part(base)",
  ".ux-agent-qpop__opt--multi ds-checkbox::part(control)",
  ".ux-case-grid-card__action::part(base)",
  ".ux-case-grid-card__action:hover:not(:disabled)::part(base)",
  ".ux-case-scenario-title-tooltip::part(trigger)",
  ".ux-ch-card ds-button[variant=\"secondary\"]::part(base)",
  ".ux-ch-card ds-button[variant=\"secondary\"]:not([disabled]):hover::part(base)",
  ".ux-ev-moment-chip ds-button.ux-ev-moment-chip__del::part(base)",
  ".ux-ev-moment-chip ds-button.ux-ev-moment-chip__del:hover::part(base)",
  ".ux-ev-moment-chip ds-button.ux-ev-moment-chip__pick::part(base)",
  ".ux-ev-moment-chip ds-button.ux-ev-moment-chip__pick:hover::part(base)",
  ".ux-fact-override-box ds-textarea::part(control)",
  ".ux-field ds-input[stepper]::part(control)",
  ".ux-field ds-input[stepper]::part(input)",
  ".ux-float-bar[data-phase=\"working\"] .ux-float-bar__cta::part(base)",
  ".ux-float-bar[data-phase=\"working\"] .ux-float-bar__cta:has(.ux-float-bar__cta-icon--lead[data-has-content=\"true\"])::part(base)",
  ".ux-float-bar__cta::part(base)",
  ".ux-float-bar__cta:has(.ux-float-bar__cta-icon--lead[data-has-content=\"true\"])::part(base)",
  ".ux-float-bar__cta:has(.ux-float-bar__cta-icon--trail[data-has-content=\"true\"])::part(base)",
  ".ux-float-bar__danger::part(base)",
  ".ux-lb-stage__nav::part(base)",
  ".ux-lb-stage__nav:hover::part(base)",
  ".ux-mcard ds-textarea.ux-mcard__note-input::part(control)",
  ".ux-pdfv__tool::part(base)",
  ".ux-pdfv__tool:hover::part(base)",
  ".ux-primary-shell:has(#ux-step-panel-4:not([hidden])) ds-stepper::part(label)",
  ".ux-reanalyse-sheet ds-button.ux-ev-moment-add::part(base)",
  ".ux-reanalyse-sheet ds-button[data-ux-reanalyse-add]::part(base)",
  ".ux-reanalyse-sheet ds-input.ux-ev-sheet-title::part(control)",
  ".ux-reanalyse-sheet ds-textarea.ux-reanalyse-input::part(control)",
  ".ux-reanalyse-sheet ds-textarea.ux-reanalyse-input::part(control):focus",
  ".ux-reanalyse-sheet ds-textarea.ux-reanalyse-input::part(control):hover",
  ".ux-recovery-card ds-input::part(control)",
  ".ux-rule-case-link::part(base)",
  ".ux-rule-detail ds-button.ux-heading-block__replay::part(base)",
  ".ux-rule-error-callout::part(base)",
  ".ux-rule-tabs::part(indicator)",
  ".ux-rule-tabs::part(tablist)",
  ".ux-s4-ai-status ds-ai-status::part(base)",
  ".ux-s4-card ds-button[variant=\"secondary\"]::part(base)",
  ".ux-s4-card ds-button[variant=\"secondary\"]:not([disabled]):not([data-disabled]):hover::part(base)",
  ".ux-s4-link-revoke::part(base)",
  ".ux-s4-status-actions ds-tooltip::part(trigger)",
  ".ux-scenario-row__radio::part(base)",
  ".ux-stepper ds-stepper::part(label)",
  ":is(#modal-create-case, #modal-manage-videos) ds-button[variant=\"secondary\"]::part(base)",
  ":is(#modal-create-case, #modal-manage-videos) ds-button[variant=\"secondary\"]:not([disabled]):not([data-disabled]):hover::part(base)",
  ":is(#modal-create-case, #modal-manage-videos)::part(dialog)",
  ":is(.ux-rule-detail, .ux-qual-drawer) :is(ds-input, ds-textarea)::part(control)",
  ":is(.ux-rule-detail, .ux-qual-drawer) :is(ds-input, ds-textarea):not([disabled]):not([readonly])::part(control):hover",
  ":is(.ux-rule-detail, .ux-qual-drawer) ds-button[variant=\"ghost\"]:not([disabled]):not([data-disabled]):hover::part(base)",
  ":is(.ux-rule-detail, .ux-qual-drawer) ds-button[variant=\"secondary\"]::part(base)",
  ":is(.ux-rule-detail, .ux-qual-drawer) ds-button[variant=\"secondary\"]:not([disabled]):not([data-disabled]):hover::part(base)",
  ":is(.ux-rule-detail, .ux-qual-drawer) ds-select::part(trigger)",
  ":is(.ux-rule-detail, .ux-qual-drawer) ds-select:not([disabled])::part(trigger):hover",
  ":root:not([data-theme=\"light\"]) .ux-agent-card ds-input:not([size=\"sm\"])::part(control)",
  ":root:not([data-theme=\"light\"]) .ux-agent-card ds-input:not([size=\"sm\"])::part(control):focus-within",
  ":root:not([data-theme=\"light\"]) .ux-agent-card ds-input:not([size=\"sm\"])::part(control):hover",
  ":root:not([data-theme=\"light\"]) .ux-agent-card ds-select:not([size=\"sm\"])::part(trigger)",
  ":root:not([data-theme=\"light\"]) .ux-agent-card ds-select:not([size=\"sm\"])::part(trigger):focus-visible",
  ":root:not([data-theme=\"light\"]) .ux-agent-card ds-select:not([size=\"sm\"])::part(trigger):hover",
  ":root:not([data-theme=\"light\"]) .ux-agent-card ds-textarea::part(control)",
  ":root:not([data-theme=\"light\"]) .ux-agent-card ds-textarea::part(control):focus",
  ":root:not([data-theme=\"light\"]) .ux-agent-card ds-textarea::part(control):hover",
  ":root:not([data-theme=\"light\"]) ds-button.ux-agent-jump-bottom::part(base)",
  ":root[data-theme=\"dark\"] .ux-agent-card ds-input:not([size=\"sm\"])::part(control)",
  ":root[data-theme=\"dark\"] .ux-agent-card ds-input:not([size=\"sm\"])::part(control):focus-within",
  ":root[data-theme=\"dark\"] .ux-agent-card ds-input:not([size=\"sm\"])::part(control):hover",
  ":root[data-theme=\"dark\"] .ux-agent-card ds-select:not([size=\"sm\"])::part(trigger)",
  ":root[data-theme=\"dark\"] .ux-agent-card ds-select:not([size=\"sm\"])::part(trigger):focus-visible",
  ":root[data-theme=\"dark\"] .ux-agent-card ds-select:not([size=\"sm\"])::part(trigger):hover",
  ":root[data-theme=\"dark\"] .ux-agent-card ds-textarea::part(control)",
  ":root[data-theme=\"dark\"] .ux-agent-card ds-textarea::part(control):focus",
  ":root[data-theme=\"dark\"] .ux-agent-card ds-textarea::part(control):hover",
  ":root[data-theme=\"dark\"] ds-button.ux-agent-jump-bottom::part(base)",
  "[data-reduced-motion=\"true\"] ds-dialog.ux-dialog::part(dialog)",
  "ds-button.ds-agent-panel__icon-btn::part(base)",
  "ds-button.ds-agent-panel__icon-btn:not([disabled]):active::part(base)",
  "ds-button.ds-agent-panel__icon-btn:not([disabled]):hover::part(base)",
  "ds-button.ux-agent-action-btn::part(base)",
  "ds-button.ux-agent-action-btn:focus-visible::part(base)",
  "ds-button.ux-agent-action-btn:not([disabled]):active::part(base)",
  "ds-button.ux-agent-action-btn:not([disabled]):hover::part(base)",
  "ds-button.ux-agent-action-btn[aria-pressed=\"true\"]::part(base)",
  "ds-button.ux-agent-action-btn[data-copied=\"true\"]::part(base)",
  "ds-button.ux-agent-clip-item__del::part(base)",
  "ds-button.ux-agent-clip-item__del:not([disabled]):hover::part(base)",
  "ds-button.ux-agent-context-bar__dismiss::part(base)",
  "ds-button.ux-agent-context-bar__dismiss:focus-visible::part(base)",
  "ds-button.ux-agent-context-bar__dismiss:not([disabled]):hover::part(base)",
  "ds-button.ux-agent-jump-bottom::part(base)",
  "ds-button.ux-agent-jump-bottom:focus-visible::part(base)",
  "ds-button.ux-agent-jump-bottom:not([disabled]):hover::part(base)",
  "ds-button.ux-agent-qpop__hbtn::part(base)",
  "ds-button.ux-agent-qpop__hbtn:focus-visible::part(base)",
  "ds-button.ux-agent-qpop__hbtn:not([disabled]):hover::part(base)",
  "ds-button.ux-ev-item__edit-btn::part(base)",
  "ds-button.ux-ev-item__edit-btn:hover:not([disabled])::part(base)",
  "ds-button.ux-heading-block__replay::part(base)",
  "ds-button.ux-heading-block__replay:active::part(base)",
  "ds-button.ux-heading-block__replay:hover::part(base)",
  "ds-dialog.ux-dialog :is(.ux-video-slot, .ux-stmt-card) :is(ds-input, ds-textarea)::part(control)",
  "ds-dialog.ux-dialog :is(.ux-video-slot, .ux-stmt-card) :is(ds-input, ds-textarea):focus-within::part(control)",
  "ds-dialog.ux-dialog :is(.ux-video-slot, .ux-stmt-card) :is(ds-input, ds-textarea):not([disabled]):not([readonly])::part(control):hover",
  "ds-dialog.ux-dialog :is(.ux-video-slot, .ux-stmt-card) ds-select::part(trigger)",
  "ds-dialog.ux-dialog :is(.ux-video-slot, .ux-stmt-card) ds-select:focus-within::part(trigger)",
  "ds-dialog.ux-dialog :is(.ux-video-slot, .ux-stmt-card) ds-select:not([disabled])::part(trigger):hover",
  "ds-dialog.ux-dialog :is(ds-input, ds-textarea)::part(control)",
  "ds-dialog.ux-dialog :is(ds-input, ds-textarea):not([disabled]):not([readonly])::part(control):hover",
  "ds-dialog.ux-dialog ds-button.ux-cc-summary-done::part(base)",
  "ds-dialog.ux-dialog ds-button.ux-cc-summary-done:not([disabled]):not([data-disabled]):hover::part(base)",
  "ds-dialog.ux-dialog ds-button.ux-cc-summary-done[aria-pressed=\"true\"]::part(base)",
  "ds-dialog.ux-dialog ds-button[variant=\"secondary\"]::part(base)",
  "ds-dialog.ux-dialog ds-button[variant=\"secondary\"]:not([disabled]):not([data-disabled]):hover::part(base)",
  "ds-dialog.ux-dialog ds-select::part(trigger)",
  "ds-dialog.ux-dialog ds-select:not([disabled])::part(trigger):hover",
  "ds-dialog.ux-dialog ds-textarea.ux-cc-summary-textarea::part(control)",
  "ds-dialog.ux-dialog.ux-dialog--compact::part(body)",
  "ds-dialog.ux-dialog::part(dialog)",
  "ds-dialog.ux-dialog::part(surface)",
  "ds-dialog.ux-dialog:not(#modal-create-case):not(#modal-frame-lightbox)::part(body)",
  "ds-dialog.ux-dialog[size=\"lg\"]::part(dialog)",
  "ds-dialog.ux-dialog[size=\"md\"]::part(dialog)",
  "ds-dialog.ux-dialog[size=\"sm\"]::part(dialog)",
  "ds-input.ux-agent-qpop__input::part(control)",
  "ds-input.ux-agent-qpop__input::part(input)",
  "ds-input.ux-agent-qpop__input::part(input)::placeholder",
  "ds-input.ux-agent-qpop__input:focus-within::part(control)",
  "ds-input.ux-agent-qpop__input:hover::part(control)",
  "ds-menu:is([data-ux-theme-menu], [data-ds-language-menu], [data-ux-account-menu])::part(menu)",
  "ds-tabs.ux-s4-tabs ds-tab[slot=\"tab\"]::part(button)",
  "ds-tabs.ux-s4-tabs ds-tab[slot=\"tab\"]:not([active]):not([disabled]):hover::part(button)",
  "ds-tabs.ux-s4-tabs ds-tab[slot=\"tab\"][active]::part(button)",
  "ds-tabs.ux-s4-tabs ds-tab[slot=\"tab\"][disabled]::part(button)",
  "ds-tabs.ux-s4-tabs::part(indicator)",
  "ds-tabs.ux-s4-tabs::part(panels)",
  "ds-tabs.ux-s4-tabs::part(tablist)",
  "ds-textarea.ux-agent-edit-box__input::part(control)",
  "ds-textarea.ux-agent-edit-box__input::part(control):focus",
  "ds-textarea.ux-agent-edit-box__input::part(control):hover"
]);
for (const file of rootFiles.filter((name) => name.startsWith('app/styles/') || name.endsWith('.html'))) {
  const source = read(file);
  for (const entry of selectorEntries(file, source)) {
    if (!partAllowlist.has(entry.selector)) {
      errors.push(`${entry.file}:${entry.line}: undocumented ::part override "${entry.selector}" (add an audited selector to scripts/ui-catalog-part-allowlist.json and docs/UI_CATALOG.md)`);
    }
  }
}

// Every Lit custom element must have exactly one row in the Atoms table.
const definedTags = new Map();
for (const file of walkFiles('src/components', /\.ts$/)) {
  const source = read(file);
  for (const match of source.matchAll(/defineElement\(\s*['"](ds-[a-z0-9-]+)['"]/g)) {
    const location = `${file}:${lineAt(source, match.index)}`;
    if (definedTags.has(match[1])) errors.push(`${location}: ${match[1]} is defined more than once (first at ${definedTags.get(match[1])})`);
    else definedTags.set(match[1], location);
  }
}
const catalog = read('docs/UI_CATALOG.md');
const atoms = catalog.split('## Patterns / Composites')[0];
const catalogTags = new Map();
for (const line of atoms.split('\n')) {
  if (!line.startsWith('|') || line.startsWith('|---')) continue;
  const columns = line.split('|');
  const tagColumn = columns[2] || '';
  for (const match of tagColumn.matchAll(/<(ds-[a-z0-9-]+)>/g)) {
    const tag = match[1];
    catalogTags.set(tag, (catalogTags.get(tag) || 0) + 1);
  }
}
for (const [tag, location] of definedTags) {
  if (!catalogTags.has(tag)) errors.push(`${location}: ${tag} is missing from docs/UI_CATALOG.md Atoms`);
}
for (const [tag, count] of catalogTags) {
  if (!definedTags.has(tag)) errors.push(`docs/UI_CATALOG.md: ${tag} is not defined in src/components/`);
  if (count > 1) errors.push(`docs/UI_CATALOG.md: ${tag} appears ${count} times in Atoms; keep one canonical row`);
}

const productMarkup = ['smt-ratio-prototype.html', ...walkFiles('app', /\.js$/)];
for (const file of productMarkup) {
  const source = read(file);
  for (const match of source.matchAll(/<input\b[^>]*\btype\s*=\s*['"](checkbox|radio)['"]/gi)) {
    errors.push(`${file}:${lineAt(source, match.index)}: raw native checkbox/radio; use the shared ds form atom`);
  }
}

const auditedButtonClasses = new Set([
  'ds-agent-panel__attach', 'ds-agent-panel__send', 'ds-agent-panel__suggestion', 'ds-nav__item',
  'ds-search-trigger', 'ds-sidebar__account', 'ds-sidebar__brand', 'ds-sidebar__collapse', 'ds-sidebar__search',
  'ux-agent-card__head', 'ux-agent-card__head--toggle', 'ux-agent-clip-item__del', 'ux-agent-history-item',
  'ux-agent-history-more', 'ux-agent-qpop__capture-btn', 'ux-agent-qpop__opt', 'ux-agent-thought__trigger',
  'ux-agent-tool__pill', 'ux-as-cond-hl', 'ux-auto-toggle', 'ux-chart-card', 'ux-cue-track',
  'ux-detail-case-edit-btn', 'ux-ev-kf-stack', 'ux-ev-tag', 'ux-fact-card__chevron-btn', 'ux-lb-cam-card',
  'ux-lb-grid-cell', 'ux-lb-moment-tab', 'ux-mod-cat-btn', 'ux-mod-picker__opt', 'ux-mod-picker__opt--custom',
  'ux-mod-picker__trigger', 'ux-nle-ctx-pin', 'ux-nle-ctx-span', 'ux-nle-impact-node', 'ux-nle-lane-row',
  'ux-num', 'ux-pdfv__thumb', 'ux-qual-kpi', 'ux-qual-kpi-pill', 'ux-ref-card__basis-toggle',
  'ux-s4-ratio-preset', 'ux-upload-zone', 'ux-ver-chip',
]);

function inTagContext(source, index, tagName) {
  const open = source.lastIndexOf(`<${tagName}`, index);
  const close = source.lastIndexOf(`</${tagName}>`, index);
  return open > close;
}

for (const file of productMarkup) {
  const source = read(file);
  for (const match of source.matchAll(/<button\b([^>]*)>/gi)) {
    const attrs = match[1];
    const classValue = attrs.match(/\bclass\s*=\s*['"]([^'"]*)['"]/i)?.[1] || '';
    const classes = classValue.split(/\s+/).filter(Boolean);
    const explicitContext = /\bslot\s*=|\btype\s*=\s*['"]submit['"]|\bdata-icon\s*=/.test(attrs)
      || (/\bvalue\s*=/.test(attrs) && inTagContext(source, match.index, 'ds-segmented'));
    const knownClass = classes.length > 0 && classes.every((name) => auditedButtonClasses.has(name));
    const sharedHelper = file === 'app/shared/ui-patterns.js';
    if (!explicitContext && !knownClass && !sharedHelper) {
      errors.push(`${file}:${lineAt(source, match.index)}: hand-rolled product button; use <ds-button> or add an explicit audited shell/micro-chrome allowlist entry`);
    }
  }
  for (const match of source.matchAll(/\b(?:role\s*=\s*['"]dialog['"]|<dialog\b)/gi)) {
    const context = source.slice(Math.max(0, match.index - 180), match.index + 180);
    if (!/ux-reanalyse-sheet|ds-agent-panel/.test(context)) {
      errors.push(`${file}:${lineAt(source, match.index)}: hand-rolled modal/dialog; use <ds-dialog>`);
    }
  }
  for (const match of source.matchAll(/<[^>]*\brole\s*=\s*['"](tablist|tab)['"]/gi)) {
    const context = source.slice(Math.max(0, match.index - 180), match.index + 180);
    if (!/ux-lb-moments-rail|ux-lb-moment-tab/.test(context)) {
      errors.push(`${file}:${lineAt(source, match.index)}: hand-rolled segmented/tab clone; use the approved tab or segmented primitive`);
    }
  }
}

// Orphan tokens are ratcheted against the checked-in baseline. Existing exceptions remain documented.
const orphanBaseline = new Set([
  "ux-page-container"
]);
const productSources = productMarkup.concat(walkFiles('app', /\.css$/));
const sourceText = productSources.map(read);
const cssSources = productSources.filter((file) => file.startsWith('app/styles/')).map(read);
const cssTokens = new Set();
for (const css of cssSources) for (const match of css.matchAll(/\.(ux-[a-z0-9_-]+)/gi)) cssTokens.add(match[1]);
for (const token of cssTokens) {
  const tokenRe = new RegExp(`\\b${token}\\b`, 'g');
  const total = sourceText.reduce((sum, text) => sum + (text.match(tokenRe) || []).length, 0);
  const inCss = cssSources.reduce((sum, text) => sum + (text.match(tokenRe) || []).length, 0);
  if (total <= inCss && !orphanBaseline.has(token)) {
    errors.push(`app/styles: newly introduced orphan CSS token .${token} has no HTML/JS reference`);
  }
}

if (errors.length) {
  console.error(`ui-catalog:failed (${errors.length})`);
  for (const error of errors) console.error(` - ${error}`);
  process.exitCode = 1;
} else {
  console.log(`ui-catalog:ok (custom-elements: ${definedTags.size}, part-allowlist: ${partAllowlist.size}, orphan-baseline: ${orphanBaseline.size})`);
}

