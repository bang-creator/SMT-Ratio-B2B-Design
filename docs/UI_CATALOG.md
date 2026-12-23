# UI Catalog

Audit scope: `smt-ratio-prototype.html`, `app/features/**/*.js`, `app/shared/*.js`, `app/styles/*.css`, and `src/`. Evidence is from the current working tree on 2026-12-23. The `23` component modules define `28` tags listed below; `ds-icon`, `ds-popover`, and `ds-listbox` are the three shared primitives. Keep product-specific `ux-*` names in `app/`. [Catalog checks](../scripts/check-ui-catalog.mjs) require an exact match between audited `::part` selectors and the current app styles, and reject product dependencies in `src/`.

## Atoms

For input, textarea and select surfaces, set [field properties](COMPONENTS.md#css-customization) on the host. Keep `::part` for audited geometry, typography, static shadows and focus placement. The component owns the placeholder color and invalid background.

| Name | Tag / Selector / Helper | Used In | Standard & Notes |
|---|---|---|---|
| AI status | `<ds-ai-status>` | `src/components/ai/ds-ai-status.ts:154`; `app/features/workbench/step4-export.js:531` | Thinking/typing/generating status atom; semantic live status. |
| Badge | `<ds-badge>` | `src/components/badge/ds-badge.ts:162`; home, rules, quality, workbench | 22px default badge; semantic tone only. |
| Button | `<ds-button>` | `src/components/button/ds-button.ts:441`; all product surfaces | 32px default; 500 only for primary action; `sm` is micro-chrome only. |
| Callout | `<ds-callout>` | `src/components/callout/ds-callout.ts:261`; field report and status surfaces | Consolidated alert/callout/state banner; do not fork local banners. |
| Checkbox | `<ds-checkbox>` | `src/components/checkbox/ds-checkbox.ts:180`; rules and forms | Product-agnostic form atom; no raw native checkbox outside `src/`. |
| Command palette | `<ds-command-palette>` | `src/components/command-palette/ds-command-palette.ts:250`; `smt-ratio-prototype.html:171` | Native dialog + listbox search; one global instance. |
| Date picker | `<ds-date-picker>` | `src/components/date-picker/ds-date-picker.ts:797`; rule forms | Top-layer calendar; 400-weight date cells. |
| Dialog | `<ds-dialog>` | `src/components/dialog/ds-dialog.ts:328`; modals and drawers | One overlay geometry; prefer `createConfirmDialogController()` for destructive confirms. |
| File uploader | `<ds-file-uploader>` | `src/components/file-uploader/ds-file-uploader.ts:267`; create case and agent upload | Shared validation/drag-drop atom; product-specific dropzone copy belongs in pattern markup. |
| Input | `<ds-input>` | `src/components/input/ds-input.ts:483`; search and forms | 32px/default control; use `::part(control)` only through audited selectors. |
| List | `<ds-list>` | `src/components/list/ds-list.ts:122`; listbox-like surfaces | Contained/structured list primitive. |
| List item | `<ds-list-item>` | `src/components/list/ds-list.ts:121`; lists and menus | Child atom for `<ds-list>`. |
| Menu | `<ds-menu>` | `src/components/menu/ds-menu.ts:290`; shell menus | Top-layer menu; no hand-rolled menu clones. |
| Menu item | `<ds-menu-item>` | `src/components/menu/ds-menu.ts:289`; shell menus | Child atom; danger is semantic variant. |
| Pagination | `<ds-pagination>` | `src/components/pagination/ds-pagination.ts:250`; home, history, archived, rules, quality | Use shared render/bind helper; rows-per-page select is approved dense micro-chrome. |
| Progress | `<ds-progress>` | `src/components/progress/ds-progress.ts:142`; loading and analysis | GPU scaleX progress atom; do not duplicate progress bars for the same state. |
| Radio | `<ds-radio>` | `src/components/radio/ds-radio.ts:314`; forms | Product-agnostic radio atom. |
| Radio group | `<ds-radio-group>` | `src/components/radio/ds-radio.ts:315`; forms | Roving keyboard group; no native radio clones. |
| Segmented | `<ds-segmented>` | `src/components/segmented/ds-segmented.ts:318`; home, video, library, reanalyse | Default 32px; preserve Step 4 sequential pill tabs as a separate intent. |
| Select | `<ds-select>` | `src/components/select/ds-select.ts:415`; filters and forms | Default control; `variant="filter"` is the shared filter affordance. |
| Stepper | `<ds-stepper>` | `src/components/stepper/ds-stepper.ts:600`; workflow navigation | Workflow progress only; do not merge with tabs or segmented controls. |
| Switch | `<ds-switch>` | `src/components/switch/ds-switch.ts:164`; auto mode and settings | Native switch semantics; E08 auto-mode visual exception remains. |
| Tab | `<ds-tab>` | `src/components/tabs/ds-tabs.ts:303`; standard tab sets | Underline/tab intent only; not Step 4 sequential pills. |
| Tab panel | `<ds-tab-panel>` | `src/components/tabs/ds-tabs.ts:304`; standard tab sets | Panel child for `<ds-tabs>`. |
| Tabs | `<ds-tabs>` | `src/components/tabs/ds-tabs.ts:305`; Step 2/rule/standard tab sets | Standard tab container. In Step 2, `.ux-s2-tabs::part(panels)` sets only the shared workspace tab-to-content gap for both panels. |
| Textarea | `<ds-textarea>` | `src/components/textarea/ds-textarea.ts:188`; notes and forms | Shared field primitive; local `::part(control)` overrides need allowlist entry. |
| Toast region | `<ds-toast-region>` | `src/components/toast/ds-toast.ts:241`; global shell | One top-layer toast stack; timer cleanup is component-owned. |
| Tooltip | `<ds-tooltip>` | `src/components/tooltip/ds-tooltip.ts:170`; action and disabled affordances | Top-layer tooltip; use for disabled action explanation, not duplicate helper copy. |

## Patterns / Composites

| Name | Tag / Selector / Helper | Used In | Standard & Notes |
|---|---|---|---|
| Workspace table + filter + pagination | `.ds-filter-bar`, `.ds-workspace-table`, `createTablePagination()` | Home, History, Archived, Rules, Quality | Shared layout and paging behavior. Home uses static pagination markup. The other four views use `renderWorkspacePaginationHtml()` from `app/shared/table-pagination.js`. Each view owns its columns and filters. |
| Split-view drawer | `.ux-qual-drawer`, detail workspace pair | `app/features/rules/rule-management.js:922-944`; case detail `smt-ratio-prototype.html:487-631` | Shared split/drawer geometry; preserve primary/secondary roles and anchored resize. |
| Ratio split bar | `renderSplitBarHtml()`, `.ux-ratio-bar`, `.ux-split-bar__*` | `app/shared/formatters.js`; case queue, rules, global views, agent and workbench | Shared split-bar markup. Purple/Yellow represents raw catalog data; Blue/Gray represents mapped Insured/Counterparty values. |
| Upload dropzone + media card | `.ux-upload-zone`, `<ds-file-uploader>`, `.ux-video-slot` | create case and Step 1 media; `app/shared/formatters.js:36-47` | Consolidate shared shell and file metadata; preserve E02 transport and media-specific geometry. |
| Confirm/reason dialog | `createConfirmDialogController()`, `<ds-dialog>` | `app/shared/confirm-dialog.js:5-59`; create case `app/features/modals/create-case-modal.js:64`; versioning `app/features/workbench/case-versioning.js:72` | One destructive-confirm controller; Cancel secondary autofocus, danger-solid confirm, no silent delete. |
| Floating action bar | `.ux-float-bar`, `app/features/workbench/float-bar.js` | Step 1-4 workbench surfaces | One anchored FAB/action-bar pattern; swap actions in place, preserve geometry and Stop state. |
| Step 1 video facts | `renderStep1FactsHtml()`, `.ux-step1-fact` | `app/features/workbench/step1-facts.js` | Read-only observations share a callout and underline tabs with Matched accident cases. Reuse the Step 2 fact card, evidence tag and `renderFactConfidenceHtml()` from `app/shared/ui-patterns.js`. Only the time range seeks. Frame thumbnails open the lightbox in preview mode and preserve playback position. |
| Evidence/fact card | `.ux-fact-card`, `.ux-fact-option`, `.ux-mcard`, evidence renderers | `app/features/workbench/step2-editor.js`, `step2-evidence.js`, `step3-negotiate.js`, `step4-export.js:1133-1143` | Merge shared card anatomy only; preserve selectable evidence vs modifier semantics. |
| Status/meta chips | `<ds-badge>`, `.ux-ver-chip`, `.ux-ev-tag`, metadata rows | case versioning, evidence timeline, rules, quality | Prefer badge/chip primitives; quiet status uses neutral text + semantic dot. |
| Empty state | `.ux-empty-card`, `.ux-case-grid-empty`, no-video panel | `app/shared/field-report.js:155`; home `smt-ratio-prototype.html:430`; evidence/video surfaces | One empty-state anatomy with contextual copy; no duplicate wrapper or filler text. |
| Agent card | `renderAgentCardHtml()` and `.ux-agent-card` | `app/features/agent/agent-ui.js:259-314`; agent dock/stream | Shared card renderer; keep Apply state geometry and compact micro-actions. |
| Agent panel/composer | `.ds-agent-panel`, `.ds-agent-panel__composer` | `smt-ratio-prototype.html:638-693`; `app/features/agent/*` | One shell/composer pattern; do not create feature-local chat panel clones. |
| Case version dock | `.ux-ch-dock`, `renderCaseHistoryDock()` | `app/features/workbench/case-versioning.js:946-1000`; prototype `:631` | E01 exception: black dock, graph/list switcher, Draft/Confirmed states only. |
| Video timeline | `.ux-nle-*`, `renderGridTimelineView()` | `app/features/video-timeline/timeline-renderer.js:1`; controller and evidence timeline | E02 micro-chrome stays local; share timeline primitives, not generic table controls. |
| Lightbox | `frame-lightbox.js`, `.ux-lightbox-*`, E07 moments pills | `app/features/workbench/frame-lightbox.js`; `app/styles/lightbox.css` | Preserve E07 pill 28px and lightbox-specific geometry. |
| Report preview | `renderReportPaperHtml()`, `.ux-report-preview-*` | `app/features/workbench/step4-export.js:586,1786`; `app/styles/forms-slots.css:1242-1288` | E03 paper/PDF/phone visual language remains a template, not generic card. |
| Sidebar navigation | `.ds-sidebar`, `.ds-nav`, `.ds-nav__item` | `smt-ratio-prototype.html:13-106`; `app/styles/shell-sidebar.css` | One shell navigation; filled active icon treatment only. |
| Workspace header | `.ds-workspace-header`, `.ds-workspace-header__actions` | `smt-ratio-prototype.html:175-212`; global/rule views | Shared title/action geometry; no feature-local header wrappers. |
| Detail header | `.ds-detail-header`, `.ds-breadcrumb` | `smt-ratio-prototype.html:438-487`; case detail | Shared back/breadcrumb contract; preserve Case ID hierarchy. |
| Filter group | `.ds-filter-bar__group`, `.ds-filter-bar__actions` | `smt-ratio-prototype.html:187-212`; rules and quality views | One filter alignment pattern; reset action stays trailing. |
| Case grid card | `.ux-case-grid-card` | `app/features/cases/case-queue.js`; `app/features/global-views/views.js:373-384` | Reuse card anatomy for alternate table view; ratio bar remains semantic. |
| Suggested scenarios | `renderSuggestedScenariosHtml()`, `.ux-scenario-featured` | Step 1 and Step 4 KNIA | Shared top-right tab and outline. Both library modes use `renderLibCardHtml()` with the catalog ratio on the left. |
| Scenario item | `.ux-scenario-item` | `app/features/workbench/step1-scenarios.js`; `app/styles/workbench-step1.css` | Shared scenario selection row; do not duplicate selection state CSS. |
| Scenario simulation | `.ux-sim-*`, `scenario-sim.js` | `app/features/workbench/scenario-sim.js`; `app/styles/workbench-step1.css` | Intent-specific Step 1 simulation pattern; preserve gating. |
| Step workflow panel | `.ux-step-panel`, `.ux-stepper` | `app/features/workbench/stepper.js`; `app/styles/workbench-stepper.css` | Shared step surface; stepper is workflow navigation, not tabs. |
| Video canvas | `.ux-video-canvas`, `.ux-cam-tile` | `smt-ratio-prototype.html:501-586`; `app/features/video-timeline/*` | E02 media surface; preserve camera aspect ratio and hover affordances. |
| Camera strip | `.ux-cam-strip`, `.ux-cam-tile` | case detail shell and timeline controller | One camera selection pattern; no generic thumbnail grid clone. |
| Timeline stage | `.ux-nle-stage`, `.ux-nle-ruler`, `.ux-nle-lane-row` | `app/features/video-timeline/controller.js:181-199`; `timeline-renderer.js` | Synchronized timeline-first layout; media controls remain local. |
| Evidence timeline | `.ux-cue-track`, `.ux-ev-kf-*` | `app/features/workbench/evidence-timeline.js:214-221,420-440` | Evidence-linked timeline pattern; keep cue/keyframe semantics. |
| Evidence tag | `.ux-ev-tag`, `[data-ux-ev-tag-key]` | `app/features/workbench/evidence-timeline.js:58-94`; Step 2 views | Shared linked-evidence highlight state; do not turn into generic filter chip. |
| Chart card | `.ux-chart-card`, `.ux-chart-list` | `app/features/workbench/step1-scenarios.js`; rules and quality | Same chart surface, different data contracts; share shell only. |
| Ring meter | `.ux-ring-meter`, `.ux-ring-meter__arc` | `app/features/workbench/step1-scenarios.js`; `workbench-step1.css:42` | Confidence/score visualization; no progress-bar substitution. |
| Modifier picker | `.ux-mod-picker`, `.ux-mod-picker__opt` | `app/features/workbench/step3-negotiate.js`; `forms-slots.css:413-612` | One searchable modifier picker; preserve E09 category colors. |
| Negotiation board | `.ux-kb-column`, `.ux-mcard` | `app/features/workbench/step3-negotiate.js`; `workbench-step3.css` | Kanban-like factor surface; modifier semantics are not evidence semantics. |
| Reanalyse sheet | `.ux-reanalyse-sheet` | `app/features/workbench/step1-reanalyse.js`; `step2-editor.js:293-326` | Drawer/sheet extension of dialog geometry; Step 1 reuses sequential pill tabs for Clarify / Add context, toggleable single-choice button chips, inputs and the saved-context composer. Preserve Step 2 gating. |
| Rule table | `.ux-rule-table`, `.ux-rule-workspace` | `app/features/rules/rule-management.js:898-944` | Workspace table specialization; use shared filter/pagination shell. |
| Quality KPI | `.ux-qual-kpi`, `.ux-qual-table` | `app/features/rules/ai-quality.js`; `app/styles/ai-quality.css` | Governance-specific KPI/table; user sign-off before generic KPI merge. |
| Agent history | `.ux-agent-history-menu`, `.ux-agent-history-item` | `smt-ratio-prototype.html:667`; `app/features/agent/agent-stream.js:421-448` | One history menu pattern; keep chat scope labels contextual. |
| Reasoning stream | `.ux-reasoning-orb`, `.ux-reason-step__line` | `app/features/analysing/controller.js:144-319` | Sequential analysis layer; preserve stream/reason/complete motion. |
| Tool run block | `.ds-tool-run__*` | `app/features/agent/agent-ui.js:591-615`; `app/styles/agent-turns.css` | Agent-specific status block; do not generalize into callout. |
| Field report preview | `.ux-report-card`, `renderFieldReportPreviewHtml()` | `app/shared/field-report.js:127-160`; evidence and export | Shared report metadata/error anatomy; callout handles errors. |
| Party statement card | `.ux-stmt-card`, `renderPartyStatementReadonlyHtml()` | `app/shared/party-statements.js:138-170`; Step 2/4 | Shared readonly statement anatomy; preserve party identity labels. |
| Version card | `.ux-ver-chip`, draft tree renderers | `app/features/workbench/case-versioning.js:981-1000` | Draft/Confirmed only; graph/list switcher stays inside E01 dock. |
| Step 4 status panel | `.ux-s4-status-*` | `app/features/workbench/step4-export.js:2014-2027`; versioning | Report/export status semantics; not a generic status banner. |
| Notice tab body | `.ux-s4-notice-*` | `app/features/workbench/step4-export.js:2014-2140` | Step 4-specific content; preserve sequential pill intent. |
| Export action group | `.ux-s4-export-*` | `app/features/workbench/step4-export.js:1786-2540` | Export-only actions; `Confirm report` is the only version creation point. |
| Modal form field | `.ux-form`, `.ux-field`, `.ux-label` | `app/styles/forms-slots.css:2-43`; create/rule/modals | Shared form spacing/weight; use DS form atoms, no raw controls. |
| Dialog table body | `.ux-dialog .ds-table-wrap` | `app/styles/modals-tables.css:286-452` | Dialog table specialization; preserve one scroll body. |
| Disabled-action tooltip | `<ds-tooltip>` | `app/features/workbench/step4-export.js`; `workbench-step4.css:2015-2027` | Tooltip explains unavailable action; no duplicate helper copy. |
| Toast/status feedback | `<ds-toast-region>`, `data-toast` callers | shell and feature controllers | One global feedback channel; avoid local alert banners. |
| Shared empty state | `renderEmptyStateHtml()`; `.ds-platform-empty` anatomy | `app/shared/ui-patterns.js`; field report and no-video panels | Contextual title, body, and action are inputs; keep one empty-state shell. |
| Shared upload zone | `renderUploadZoneHtml()`; `.ux-upload-zone` | `app/shared/ui-patterns.js`; create-case video/report upload | One dropzone shell; caller owns validation, accepted-file copy, and drag/drop lifecycle. |
| Shared modifier card shell | `renderModifierCardHtml()`; `.ux-pattern-card-base` + `.ux-mcard` | `app/shared/ui-patterns.js`; Step 3 negotiation and Step 4 readonly factors | Shared anatomy only; evidence cards, modifier semantics, exclusion, notes, and Step 4 readonly state remain explicit variants. |

## Templates / Layouts

| Name | Tag / Selector / Helper | Used In | Standard & Notes |
|---|---|---|---|
| Home / case queue shell | `.ds-shell > .ds-sidebar + .ds-main`, `data-view="cases"` | `smt-ratio-prototype.html`; `app/features/cases/case-queue.js` | Three-column shell contract: navigation, workspace header/filters, table/grid. |
| Case detail / workbench shell | `data-view="case-detail"`, `.ds-detail-workspaces`, `.ux-primary-shell` | `smt-ratio-prototype.html`; `app/features/workbench/*` | Split video + primary workflow with anchored dock. Within `.ux-primary-shell`, use `--ux-step-item-gap` (12px) for related items, `--ux-step-panel-gap` (16px) after tabs and `--ux-step-group-gap` (32px) between groups. |
| Governance / global views shell | `data-view="history|archived|rule-management"` | `smt-ratio-prototype.html`; `app/features/global-views/views.js`, `app/features/rules/*` | Use the shared workspace layout and pager. Rules and Quality support a split drawer. |

## Uncategorized / One-offs

| Name | Tag / Selector / Helper | Used In | Standard & Notes |
|---|---|---|---|
| Step 4 report paper | `.ux-s4-report-*`, `renderReportPaperHtml()` | `app/features/workbench/step4-export.js:586-2140` | One-off template under E03; do not merge into generic card/dialog. |
| 3D camera gizmo | `.ux-3d-gizmo-*`, `init3dGizmo()` | `app/features/video-timeline/gizmo-3d.js:1-29` | One-off interaction; keep camera-specific geometry and keyboard behavior. |
| Sequential workflow pills | `.ux-s4-tabs` | `app/features/workbench/step4-export.js`; `app/styles/workbench-step4.css` | Shared by Step 4 and Step 1 Re-analyse; sequential navigation is a distinct intent. |
| PDF/phone preview | `.ux-pdf-*`, `.ux-phone-*` | `app/features/workbench/step4-export.js:1499-1519` | One-off preview templates; preserve E03 language and responsive behavior. |
| Rule quality drawer | `.ux-qual-drawer` | `app/features/rules/rule-management.js:944`; `app/features/rules/ai-quality.js` | Promote only if a second drawer with the same interaction contract appears. |
| Rule transition visualization | `.ux-rt-transition`, `.ux-rt-scope` | `app/styles/rule-management.css:984-1017` | Intent-specific explanation; do not generalize from one use. |
| NLE playhead / cue tracks | `.ux-nle-playhead-*`, `.ux-cue-track-*` | `app/features/video-timeline/*`, `app/features/workbench/evidence-timeline.js` | One-off media timeline family; E02 exception applies. |
| Rule / quality KPI blocks | `.ux-rule-kpi`, `.ux-qual-kpi` | `app/features/rules/*`, `app/styles/rule-management.css`, `ai-quality.css` | Similar surface, different governance intent; sign-off before merging. |
| Camera 3D controls | `.ux-3d-gizmo-*` | `app/features/video-timeline/gizmo-3d.js:1-29` | Keep camera manipulation local; no generic segmented replacement. |
| Field-report error state | `.ux-field-report-error` | `app/shared/field-report.js:149`; export/reasoning callers | Error copy and action are contextual; use `<ds-callout>` for the surface. |
| Case action tooltip | `.ux-case-action-tooltip` | `smt-ratio-prototype.html:249,274`; case queue actions | Reuse tooltip/button pairing; no title-only duplicate. |
| Library search chrome | `#ux-lib-search`, `.ux-lib-*` | `smt-ratio-prototype.html:906`; agent/library feature | Search input is shared; library result cards remain intent-specific. |
| Agent quick prompt | `.ux-agent-qpop-*` | `app/features/agent/agent-qpop.js`; `app/styles/agent-panel.css` | Compact chat micro-chrome; do not merge with workspace filter bar. |
| Agent thought block | `.ux-agent-thought-*` | `app/features/agent/agent-ui.js:569`; `agent-turns.css` | Streaming-specific; preserve motion and reduced-motion paths. |
| Video AI overlay | `.ux-ai-hud`, `.ux-video-ai-overlay` | `app/features/analysing/video-overlay.js`; `video-ai-overlay.css` | Media analysis layer; preserve video visibility and timing. |
| Analysis shader/orb | `.ux-ai-camera-preview`, `.ux-reasoning-orb` | `app/features/analysing/analysis-shaders.js`, `controller.js` | Analysis-only visual; not a generic loading spinner. |
| Case history edge | `.ux-ch-edge-*` | `app/features/workbench/case-versioning.js`; `case-versioning.css` | Version graph geometry; keep dock-specific. |
| Archived/history row | `.ux-case-history__*` | `app/features/global-views/views.js`; `modals-tables.css:452` | Reuse table row metadata; do not fork a second table template. |
| Reference statement list | `.ux-ref-*` | `app/features/workbench/step2-evidence.js`; `forms-slots.css` | Evidence reference intent; sign-off before collapsing into generic list. |
| Upload validation message | `.ux-upload-error`, `<ds-callout tone="danger">` | create-case and Step 1 media | One error treatment; preserve file-specific validation text. |
| Responsive workspace | `.ds-main`, `.ds-detail-workspaces`, shell responsive rules | `app/styles/shell-responsive.css` | Shared breakpoints; no feature-local viewport hacks without evidence. |
| Reduced-motion branch | `[data-reduced-motion="true"]`, `prefers-reduced-motion` | `app/styles/reduced-motion.css`, feature styles | Cross-cutting behavior; never delete while parent animation remains live. |
| Rule of 2 | Any one-off that appears a second time | Future Call B and later work | Promote to Pattern before copying; add shared renderer/helper + catalog row, then delete local duplicate. |
| Case ID label | `.ux-case-id`, detail metadata | `smt-ratio-prototype.html:442-487`; case queue | Keep Home Case ID at 12px; do not normalize to body text. |
| Breadcrumb | `.ds-breadcrumb`, `.ds-breadcrumb__link` | `smt-ratio-prototype.html:441-447` | One back-navigation pattern; no duplicate close/back affordance. |
| Sidebar account menu | `.ds-sidebar__account`, `<ds-menu>` | `smt-ratio-prototype.html:151-166` | Shell-only menu; reuse menu atom and account trigger semantics. |
| Theme menu | `data-ux-theme-menu`, `<ds-menu>` | `smt-ratio-prototype.html:107-136` | Shell-only theme selector; no parallel select implementation. |
| Language menu | `data-ds-language-menu`, `<ds-menu>` | `smt-ratio-prototype.html:140-147` | Shell-only locale menu; labels remain concise. |
| Reload action | `data-action="reload-cases"`, `<ds-button>` | `smt-ratio-prototype.html:178-181` | Header micro-action; do not create a second reload button style. |
| Filter reset | `[data-ds-filter-reset]` | `smt-ratio-prototype.html:197-200`; rules/quality filters | Shared trailing reset behavior; hidden when no filter is active. |
| Case grid empty | `.ux-case-grid-empty` | `smt-ratio-prototype.html:430`; `app/features/cases/case-queue.js` | Empty state variant of the workspace grid; no duplicated message wrapper. |
| Video view switch | `.ux-video-view-tabs`, `<ds-segmented>` | `smt-ratio-prototype.html:575-579` | Media-specific segmented control; preserve E02 micro-chrome. |
| Case view switch | `.ux-case-view-tabs`, `<ds-segmented>` | `smt-ratio-prototype.html:207-210` | Workspace view switch; default size and keyboard behavior are shared. |
| Field report context | `.ux-field-report-*` | `app/shared/field-report.js:108-160` | Shared context serialization and preview; no feature-local schema. |
| Party statement context | `.ux-stmt-*`, `party-statements.js` | `app/shared/party-statements.js:42-170` | Shared statement normalization and readonly rendering. |
