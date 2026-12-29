import { mountThresholds } from './confidence-thresholds.js';
import { KNIA_ADJUSTMENTS, KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import { ICON_ALERT_CIRCLE, ICON_ARROW_RIGHT, ICON_CHEVRON_DOWN_SM, ICON_CLOSE_SM, ICON_INFO_CIRCLE } from '../../data/icons.js';
import {
  RULE_STATUS_OPTIONS,
  RULE_TYPE_META,
} from '../../data/seed-rules.js';
import {
  ASK_AI_BUTTON_HTML,
  animatePushDrawer,
  clampRatioUnit,
  esc,
  isReducedMotionPreferred,
  nowStamp,
  renderBaseRatioCellHtml,
  renderCaseScenarioCellHtml,
  renderDeltaBarSvg,
  renderScenarioSplitHtml,
} from '../../shared/formatters.js';
import { mountAdjustmentTypes, renderApplicabilityCriteriaHtml } from '../../shared/ui-patterns.js';
import {
  createTablePagination,
  renderWorkspacePaginationHtml,
} from '../../shared/table-pagination.js';
import { createConfirmDialogController } from '../../shared/confirm-dialog.js';
import { getModifierCategoryMeta, renderModifierBadgesHtml } from '../../data/modifier-catalog.js';

const RELOAD_ICON_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M15.9686 1.25098L16.6528 3.9152C16.7487 4.28871 16.6213 4.6841 16.3254 4.93135C16.0294 5.1786 15.6177 5.23366 15.2672 5.07284C14.2759 4.61801 13.1696 4.36336 12 4.36336C7.70743 4.36336 4.25 7.79455 4.25 11.9997C4.25 13.4732 4.67255 14.847 5.40528 16.0131L3.71183 17.0772C2.7854 15.6028 2.25 13.8619 2.25 11.9997C2.25 6.66542 6.62759 2.36336 12 2.36336C12.7758 2.36336 13.5313 2.4531 14.256 2.62284L14.0314 1.74846L15.9686 1.25098ZM19.75 11.9997C19.75 10.5263 19.3275 9.15243 18.5947 7.9863L20.2882 6.92223C21.2146 8.39664 21.75 10.1376 21.75 11.9997C21.75 17.334 17.3724 21.6361 12 21.6361C11.2242 21.6361 10.4687 21.5463 9.74402 21.3766L9.96857 22.251L8.03143 22.7485L7.34722 20.0842C7.2513 19.7107 7.37869 19.3153 7.67463 19.0681C7.97057 18.8208 8.38231 18.7658 8.73281 18.9266C9.72411 19.3814 10.8304 19.6361 12 19.6361C16.2926 19.6361 19.75 16.2049 19.75 11.9997Z" fill="currentColor"/></svg>';

const REPLAY_SIM_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

const formatScenarioScope = (val) => {
  const raw = String(val || '');
  if (!raw) return '';
  if (/^KNIA-\d+$/i.test(raw.trim())) return scenarioLabel(raw.trim());
  return raw.replace(/\bKNIA-(\d+)/g, 'Scenario $1');
};

const formatRuleSubject = (rule) => {
  if (rule?.type !== 'chart_selection') return 'adjustment';
  const label = scenarioLabel(rule.details?.chartCode || rule.chartCodes?.[0]);
  return `accident scenario ${label.replace(/^Scenario\s+/i, '')}`;
};

const formatRuleFooterAction = (rule, action) => (
  rule?.type === 'chart_selection' ? `${action} scenario` : `${action} adjustment`
);

const RULE_MODULE_TABS = [
  ['chart_selection', 'Accident scenarios'],
  ['adjustment', 'Adjustments'],
  ['thresholds', 'Confidence thresholds'],
];

const ADJUSTMENT_TYPE_OPTIONS = [
  ['all', 'All types'],
  ['substantial', 'Substantial'],
  ['severe', 'Severe'],
  ['other', 'Other'],
];

const GROUP_FILTER_INDEPENDENT = 'independent';

const getAdjustmentType = (rule) => {
  const category = rule?.adjustmentType || rule?.details?.category || 'other';
  return ['substantial', 'severe'].includes(category) ? category : 'other';
};

const renderAdjustmentTypeBadgeHtml = (rule) => renderModifierBadgesHtml({ category: getAdjustmentType(rule) });

const getAdjustmentPercent = (rule) => Math.abs(Number(
  rule?.signedPct ?? rule?.details?.signedPct ?? rule?.details?.deltaPct,
) || 0);

export function registerRuleManagement(ctx) {
  const {
    bridge,
    closeDialogSmooth,
    dialogs,
    getCase,
    getRelatedCasePreview,
    logActivity,
    openDialogSmooth,
    showUxToast,
    store,
  } = ctx;

  // Keep fixed reference records out of the editable company rules and groups.
  store.kniaAdjustments = KNIA_ADJUSTMENTS.map(rule => ({ ...rule, enabled: true }));
  let adjustmentSource = 'internal';
  let searchQ = '';
  let typeFilter = 'all';
  let groupFilter = 'all';
  let statusFilter = 'all';
  let reloadTimer = 0;
  let loadStateTimer = 0;
  const detailAnimState = { token: 0, panelAnim: null };
  let pausedRuleId = null;
  let pendingToggleRuleId = null;
  let isSavingToggle = false;
  let modalWired = false;
  let actionConfirmWired = false;
  let groupsDialogWired = false;
  let pendingAction = null;
  let groupDraft = null;
  let editorState = { open: false, ruleId: null };
  let renderRuleRowsFn = () => {};

  const rulePager = createTablePagination({
    defaultPageSize: 10,
    onChange: () => renderRuleRowsFn(),
  });

  const hasActiveFilters = () => Boolean(
    searchQ
    || typeFilter !== 'all'
    || groupFilter !== 'all'
    || statusFilter !== 'all',
  );

  const canEditThresholds = () => ['admin', 'manager'].includes(store.demoRole);
  const getActiveRuleTab = () => {
    if (store.ruleModuleTab === 'thresholds' && canEditThresholds()) return 'thresholds';
    return store.ruleModuleTab === 'adjustment' ? 'adjustment' : 'chart_selection';
  };
  let thresholds;

  const rulesForScope = () => (Array.isArray(store.rules) ? store.rules : []);

  const showingKnia = () => getActiveRuleTab() === 'adjustment' && adjustmentSource === 'knia';
  const displayedRules = () => showingKnia() ? store.kniaAdjustments : rulesForScope();

  const getAdjustments = (rules = rulesForScope()) => rules.filter((rule) => rule.type === 'adjustment');

  const getRuleGroups = () => {
    if (!Array.isArray(store.ruleModifierGroups)) store.ruleModifierGroups = [];
    return store.ruleModifierGroups;
  };

  const getGroupById = (groupId) => getRuleGroups().find((group) => group.id === groupId) || null;

  const getGroupForRuleId = (ruleId) => getRuleGroups().find((group) => (
    Array.isArray(group.memberIds) && group.memberIds.includes(ruleId)
  )) || null;

  const getGroupLabel = (rule) => getGroupForRuleId(rule.id)?.name || 'Independent';

  const seedRuleGroups = () => {
    const grouped = new Map();
    getAdjustments().forEach((rule) => {
      const groupId = rule.groupId || rule.exclusionGroupId;
      if (!groupId) return;
      if (!grouped.has(groupId)) grouped.set(groupId, []);
      grouped.get(groupId).push(rule.id);
    });
    return [...grouped].map(([id, memberIds]) => {
      const key = id.replace(/^group-/, '').replace(/-/g, ' ');
      const name = key.charAt(0).toUpperCase() + key.slice(1);
      return {
        id,
        name,
        description: `One adjustment from the ${key} group can apply.`,
        memberIds,
        createdAt: '12/12 · 10:30',
        updatedAt: '12/12 · 10:30',
        history: [{ time: '12/12 · 10:30', actor: 'System', action: 'Created' }],
      };
    });
  };

  const syncRuleGroupLinks = () => {
    const groups = getRuleGroups();
    const adjustmentRules = getAdjustments();
    const byLegacyId = new Map(adjustmentRules.flatMap((rule) => [
      [rule.id, rule.id],
      ...(rule.modifierId ? [[rule.modifierId, rule.id]] : []),
      ...(rule.details?.modifierId ? [[rule.details.modifierId, rule.id]] : []),
    ]));
    const seen = new Set();
    groups.forEach((group) => {
      group.memberIds = [...new Set((group.memberIds || []).map((id) => byLegacyId.get(id)).filter(Boolean))]
        .filter((id) => !seen.has(id) && seen.add(id));
    });
    adjustmentRules.forEach((rule) => {
      const group = groups.find((item) => item.memberIds?.includes(rule.id));
      rule.exclusionGroupId = group?.id || null;
      rule.groupId = group?.id || null;
    });
  };

  if (!Array.isArray(store.ruleModifierGroups)) store.ruleModifierGroups = seedRuleGroups();
  syncRuleGroupLinks();

  const isLastEnabledScenario = (rule) => rule?.type === 'chart_selection'
    && rule.enabled
    && rulesForScope().filter((item) => item.type === 'chart_selection' && item.enabled).length <= 1;

  const renderStatusHtml = (enabled) => `
    <span class="ux-rule-status" data-enabled="${Boolean(enabled)}">
      <span class="ux-rule-status__dot" aria-hidden="true"></span>
      <span class="ux-rule-status__label">${enabled ? 'Enabled' : 'Disabled'}</span>
    </span>
  `;

  const getDisabledChartRuleForCase = (c) => {
    if (c?.id && c?.analysisDone) return null;
    const code = c?.selectedChart;
    if (!code || !Array.isArray(store.rules)) return null;
    return store.rules.find((r) => (
      r.type === 'chart_selection'
      && !r.enabled
      && Array.isArray(r.chartCodes)
      && r.chartCodes.includes(code)
    )) || null;
  };

  const isChartSelectionEnabled = (code, preservedCode = '') => {
    if (!code || code === preservedCode) return true;
    return !getDisabledChartRuleForCase({ selectedChart: code });
  };

  const openAppliedRulesModal = (chartCode) => {
    const dlg = dialogs.appliedRules;
    if (!dlg) return;
    const rules = rulesForScope();
    const matching = chartCode
      ? rules.filter((r) => Array.isArray(r.chartCodes) && r.chartCodes.includes(chartCode))
      : rules;

    const titleEl = dlg.querySelector('[data-ux-ar-title]');
    const subEl = dlg.querySelector('[data-ux-ar-sub]');
    const bodyEl = dlg.querySelector('[data-ux-ar-body]');
    if (titleEl) titleEl.textContent = chartCode ? `Applied ratio rules · ${scenarioLabel(chartCode)}` : 'Applied ratio rules';
    if (subEl) subEl.textContent = 'Read-only view · Manage active rule status in Ratio Config.';
    if (bodyEl) {
      bodyEl.innerHTML = `
        <div class="ds-table-wrap ux-ar-table-wrap" tabindex="0">
          <table class="ds-table ux-ar-table" aria-label="Applied ratio rules">
            <thead>
              <tr>
                <th>Code</th>
                <th>Type</th>
                <th>Rule</th>
                <th>Scope</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${matching.length === 0
                ? '<tr class="ds-table__empty-row"><td colspan="5" class="ds-table__empty-cell">No rules mapped to this scenario.</td></tr>'
                : matching.map((r) => {
                  const typeMeta = RULE_TYPE_META[r.type] || RULE_TYPE_META.chart_selection;
                  return `
                    <tr>
                      <td><code class="ux-mono">${esc(r.code)}</code></td>
                      <td><span class="ux-rule-type-label">${esc(typeMeta.label)}</span></td>
                      <td><span class="ux-ar-rule-name">${esc(r.name)}</span></td>
                      <td><span class="ux-rule-scope-text">${esc(formatScenarioScope(r.scopeLabel))}</span></td>
                      <td>${renderStatusHtml(r.enabled)}</td>
                    </tr>
                  `;
                }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    openDialogSmooth(dlg);
  };

  const renderRuleManagementView = () => {
    const sec = ctx.fn.viewSections['rule-management'];
    if (!sec) return;

    const rules = rulesForScope();

    store.ruleModuleTab = getActiveRuleTab();

    const syncModulePane = () => {
      const activeTab = getActiveRuleTab();
      const tabsEl = sec.querySelector('[data-ux-rule-module-tabs]');
      if (tabsEl && tabsEl.value !== activeTab) tabsEl.value = activeTab;
      const showThresholds = activeTab === 'thresholds';
      sec.querySelector('[data-ux-rule-pane="rules"]').hidden = showThresholds;
      const thresholdPane = sec.querySelector('[data-thresholds]');
      thresholdPane.hidden = !showThresholds;
      sec.querySelector('[data-ux-rule-reload]').hidden = showThresholds;
      if (showThresholds) {
        thresholds ??= mountThresholds(thresholdPane, ctx, getAdjustments, renderStatusHtml);
        thresholds.refresh();
        return;
      }
      const isAdjustment = activeTab === 'adjustment';
      const knia = showingKnia();
      const source = sec.querySelector('[data-adjustment-source]');
      source.hidden = !isAdjustment;
      source.value = adjustmentSource;
      const tableLabel = knia ? 'KNIA standard adjustments' : isAdjustment ? 'Internal adjustments' : 'Accident scenarios table';
      const searchEl = sec.querySelector('[data-ux-rule-search]');
      if (searchEl) {
        searchEl.placeholder = isAdjustment ? 'Search adjustments...' : 'Search accident scenarios...';
        searchEl.setAttribute('aria-label', isAdjustment ? 'Search adjustments' : 'Search accident scenarios');
      }
      const table = sec.querySelector('[data-ux-rule-table]');
      table.classList.toggle('ux-rule-table--adjustments', isAdjustment);
      sec.querySelector('[data-ux-rule-type]').hidden = !isAdjustment;
      sec.querySelector('[data-ux-rule-group]').hidden = !isAdjustment || knia;
      sec.querySelector('[data-ux-rule-adjustment-action]').hidden = !isAdjustment || knia;
      table.setAttribute('aria-label', tableLabel);
      sec.querySelector('.ux-rule-table-wrap')?.setAttribute('aria-label', tableLabel);
      const headEl = sec.querySelector('[data-ux-rule-table] thead tr');
      if (headEl) {
        headEl.innerHTML = isAdjustment
          ? '<th>Adjustment</th><th>Percent</th><th>Type</th><th>Exclusive group</th><th>Status</th><th class="ds-table__col-actions"></th>'
          : '<th>Accident scenario</th><th>Base ratio</th><th>Status</th><th>Updated</th><th class="ds-table__col-actions"></th>';
      }
    };

    const adjustmentPercentLabel = rule => showingKnia()
      ? `${rule.signedPct > 0 ? '+' : ''}${rule.signedPct}%`
      : `${getAdjustmentPercent(rule)}%`;

    const renderRowEffectHtml = (rule) => {
      const d = rule.details || {};
      if (rule.type === 'chart_selection') {
        return renderBaseRatioCellHtml({
          baseRatio: d.baseRatio,
          baseInsuredPct: d.insuredPct,
        }, { attrs: 'data-ux-rule-ratio-bar' });
      }
      if (rule.type === 'adjustment') {
        return `
          <span class="ux-rule-effect">
            ${renderDeltaBarSvg(d.deltaPct, true)}
            <span class="ux-rule-effect__val ux-num">${esc(getAdjustmentPercent(rule))}%</span>
          </span>
        `;
      }
      return '';
    };

    const renderHeroVisualHtml = (rule) => {
      const d = rule.details || {};
      if (rule.type === 'chart_selection') {
        const chart = KNIA_CHART_CATALOG.find((c) => c.code === d.chartCode) || null;
        const insuredPct = Number.isFinite(Number(d.insuredPct)) ? Number(d.insuredPct) : 50;
        const counterPct = 100 - insuredPct;
        const simHtml = chart && typeof ctx.fn.buildScenarioSimulationSvg === 'function'
          ? ctx.fn.buildScenarioSimulationSvg(chart, { animated: true })
          : '';
        return `
          <div class="ux-rule-hero" data-vis-type="chart_selection">
            ${simHtml ? `
              <div class="ux-as-sim__stage ux-rule-sim-stage" data-ux-sim-stage="${esc(chart.code)}">
                ${simHtml}
                <ds-button variant="secondary" icon-only class="ux-heading-block__replay" data-ux-rule-replay-sim aria-label="Replay scenario simulation" title="Replay">
                  ${REPLAY_SIM_SVG}
                </ds-button>
              </div>
            ` : ''}
            <div class="ux-rule-chart-out" data-ux-rule-chart-out>
              <span class="ux-rule-chart-out__title">${esc(chart?.title || rule.name)}</span>
              ${renderScenarioSplitHtml(chart || {}, {
                a: insuredPct, b: counterPct, parties: 'keys',
                barOptions: {
                  cls: 'ds-progress-bar ux-ratio-bar--sm ux-as-split-track',
                  role: 'progressbar', ariaLabel: `Base ratio ${d.baseRatio || ''}`, valuenow: insuredPct,
                },
              })}
            </div>
          </div>
        `;
      }

      if (rule.type === 'adjustment') {
        return `
          <div class="ux-rule-hero" data-vis-type="adjustment">
            <div class="ux-rule-delta-top">
              <span class="ux-rule-delta-top__val ux-num">${esc(adjustmentPercentLabel(rule))}</span>
              <span class="ux-rule-delta-top__target">→ ${esc(d.affectedParty || '')}</span>
            </div>
          </div>
        `;
      }

      return '';
    };

    const appliesToAll = (rule) => Boolean(rule?.allScenarios || rule?.details?.allScenarios || !rule?.chartCodes?.length);

    const renderScenarioLink = (code) => {
      const chart = KNIA_CHART_CATALOG.find((item) => item.code === code);
      const target = rules.find((item) => item.type === 'chart_selection' && item.details?.chartCode === code);
      const badge = `<ds-badge pill tone="default">${esc(scenarioLabel(code))}</ds-badge>`;
      if (!chart || !target) return badge;
      return `<ds-popover surface placement="top">
        <ds-button slot="trigger" variant="secondary" size="xs" pill data-ux-scenario-link="${esc(target.id)}"
          aria-label="Open ${esc(scenarioLabel(code))}, ${esc(chart.title)}, ${esc(chart.baseRatio)}">${esc(scenarioLabel(code))}</ds-button>
        <div class="ux-rule-chart-out" data-ux-rule-chart-out role="tooltip">
          <div class="ux-as-sim__stage">${ctx.fn.buildScenarioSimulationSvg(chart, { animated: false })}</div>
          ${renderScenarioSplitHtml(chart, {
            parties: 'none',
            barOptions: { role: 'progressbar', ariaLabel: 'Base ratio', valuenow: chart.insuredFault },
          })}
        </div>
      </ds-popover>`;
    };

    const renderOpenSpecHtml = (rule) => {
      const d = rule.details || {};
      if (rule.type === 'chart_selection') {
        const conds = Array.isArray(d.conditions) ? d.conditions : [];
        return renderApplicabilityCriteriaHtml(conds.map((c) => `<span class="ux-as-cond-hl" data-static="true">${esc(c)}</span>`).join(' '));
      }
      if (rule.type === 'adjustment') {
        return `
          <div class="ux-rule-detail__group">
            <div class="ux-rule-kv-rows">
              <div class="ux-rule-kv-row">
                <span class="ux-rule-kv-row__key">Type</span>
                <span class="ux-rule-kv-row__val">${renderAdjustmentTypeBadgeHtml(rule)}</span>
              </div>
              <div class="ux-rule-kv-row">
                <span class="ux-rule-kv-row__key">Exclusive group</span>
                <span class="ux-rule-kv-row__val">${esc(getGroupLabel(rule))}</span>
              </div>
              <div class="ux-rule-kv-row">
                <span class="ux-rule-kv-row__key">Trigger</span>
                <span class="ux-rule-kv-row__val">${esc(d.condition || '')}</span>
              </div>
              <div class="ux-rule-kv-row">
                <span class="ux-rule-kv-row__key">Applied scenarios</span>
                <div class="ux-rule-adjust-scenario-badges">
                  ${appliesToAll(rule) ? '<ds-badge pill tone="default">All scenarios</ds-badge>' : rule.chartCodes.map(renderScenarioLink).join('')}
                </div>
              </div>
            </div>
          </div>
        `;
      }
      if (rule.type !== 'chart_selection') return '';
      return `
        <div class="ux-rule-detail__group">
          <div class="ux-rule-kv-rows">
            <div class="ux-rule-kv-row">
              <span class="ux-rule-kv-row__key">When</span>
              <span class="ux-rule-kv-row__val">${esc(d.lookupCondition || '')}</span>
            </div>
            <div class="ux-rule-kv-row">
              <span class="ux-rule-kv-row__key">Returns</span>
              <span class="ux-rule-kv-row__val">${esc(d.outputResult || '')}</span>
            </div>
          </div>
          <div class="ux-rule-clause-note">
            <span class="ux-rule-clause-note__icon" aria-hidden="true">${ICON_INFO_CIRCLE}</span>
            <span>${esc(d.clauseNote || 'References only — KNIA clauses stay bound to the chart.')}</span>
          </div>
        </div>
      `;
    };

    const clearFilters = () => {
      searchQ = '';
      typeFilter = 'all';
      groupFilter = 'all';
      statusFilter = 'all';
      rulePager.resetPage();
      const searchEl = sec.querySelector('[data-ux-rule-search]');
      const typeEl = sec.querySelector('[data-ux-rule-type]');
      const groupEl = sec.querySelector('[data-ux-rule-group]');
      const statusEl = sec.querySelector('[data-ux-rule-status]');
      if (searchEl) searchEl.value = '';
      if (typeEl) typeEl.value = '';
      if (groupEl) groupEl.value = '';
      if (statusEl) statusEl.value = '';
    };

    const resetAllFilters = () => {
      clearFilters();
      queueMicrotask(renderRuleRows);
    };

    const resetForTabSwitch = (nextTab, source = adjustmentSource) => {
      if (nextTab === getActiveRuleTab() && source === adjustmentSource) return;
      store.ruleModuleTab = nextTab;
      adjustmentSource = source;
      clearFilters();
      store.selectedQualityCaseId = null;
      pausedRuleId = null;
      closeRuleDetail({ immediate: true });
    };

    const syncWorkspacePanelOpen = (isOpen) => {
      const workspaceEl = sec.querySelector('[data-ux-rule-workspace]');
      if (!workspaceEl) return;
      workspaceEl.dataset.panelOpen = String(Boolean(isOpen));
      workspaceEl.dataset.detailOpen = String(Boolean(isOpen));
    };

    ctx.fn.syncRuleWorkspacePanelOpen = syncWorkspacePanelOpen;
    ctx.fn.clearPausedRulePanel = () => {
      pausedRuleId = null;
    };

    const closeRuleDetail = ({ immediate = false, preserveSelection = false } = {}) => {
      const workspaceEl = sec.querySelector('[data-ux-rule-workspace]');
      const detailEl = sec.querySelector('[data-ux-rule-detail]');
      if (!preserveSelection) editorState = { open: false, ruleId: null };
      detailEl?.querySelectorAll('svg[data-ux-sim-type]').forEach((svgEl) => {
        ctx.fn.stopScenarioSimulation?.(svgEl);
      });
      if (!preserveSelection) {
        store.selectedRuleId = null;
        sec.querySelectorAll('[data-ux-rule-tbody] tr[data-rule-row]').forEach((row) => {
          row.dataset.selected = 'false';
          row.setAttribute('aria-selected', 'false');
        });
      }
      if (!detailEl) {
        syncWorkspacePanelOpen(false);
        return;
      }
      if (detailEl.hidden) {
        syncWorkspacePanelOpen(false);
        detailEl.dataset.open = 'false';
        detailEl.innerHTML = '';
        return;
      }

      animatePushDrawer({
        workspaceEl,
        panelEl: detailEl,
        open: false,
        immediate,
        animState: detailAnimState,
        onAfterClose: () => {
          detailEl.innerHTML = '';
        },
      });
    };

    const uniqueRuleCode = () => {
      const used = new Set(rules.map((rule) => rule.code));
      let next = 1;
      while (used.has(`R-${String(next).padStart(3, '0')}`)) next += 1;
      return `R-${String(next).padStart(3, '0')}`;
    };

    const uniqueGroupId = () => {
      const used = new Set(getRuleGroups().map((group) => group.id));
      let next = 1;
      while (used.has(`group-${String(next).padStart(3, '0')}`)) next += 1;
      return `group-${String(next).padStart(3, '0')}`;
    };

    const ensureActionConfirmDialog = () => {
      let dlg = sec.querySelector('[data-ux-rule-action-confirm]');
      if (dlg || actionConfirmWired) return dlg;
      dlg = document.createElement('ds-dialog');
      dlg.className = 'ux-dialog';
      dlg.setAttribute('size', 'sm');
      dlg.setAttribute('closedby', 'any');
      dlg.setAttribute('hide-close', '');
      dlg.setAttribute('label', 'Confirm ratio configuration change');
      dlg.setAttribute('data-ux-rule-action-confirm', '');
      dlg.innerHTML = `
        <div class="ux-dialog__title-wrap" slot="header">
          <h2 class="ux-dialog__title" data-ux-confirm-title>Confirm change</h2>
          <p class="ux-dialog__desc" data-ux-confirm-desc></p>
        </div>
        <div class="ux-dialog__body-inner">
          <div class="ux-field" data-ux-action-reason-wrap hidden>
            <label class="ds-label" for="ux-rule-action-reason">Reason *</label>
            <ds-textarea id="ux-rule-action-reason" rows="3" data-ux-action-reason placeholder="Explain this change..."></ds-textarea>
            <span class="ux-rt-error" data-ux-action-error role="alert" hidden></span>
          </div>
        </div>
        <div class="ux-dialog__footer" slot="footer">
          <ds-button variant="secondary" data-ux-dialog-close>Cancel</ds-button>
          <ds-button variant="primary" data-ux-confirm-submit>Confirm</ds-button>
        </div>
      `;
      sec.append(dlg);
      const reasonEl = dlg.querySelector('[data-ux-action-reason]');
      const errorEl = dlg.querySelector('[data-ux-action-error]');
      const confirmBtn = dlg.querySelector('[data-ux-confirm-submit]');
      confirmBtn?.addEventListener('click', (e) => {
        if (!pendingAction?.requiresReason || String(reasonEl?.value || '').trim()) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (errorEl) {
          errorEl.textContent = 'Add a reason before deleting this item.';
          errorEl.hidden = false;
        }
        if (reasonEl) reasonEl.invalid = true;
        reasonEl?.focus?.();
      });
      const controller = createConfirmDialogController({
        dialog: dlg,
        openDialogSmooth,
        closeDialogSmooth,
        titleSelector: '[data-ux-confirm-title]',
        descSelector: '[data-ux-confirm-desc]',
        confirmSelector: '[data-ux-confirm-submit]',
        cancelSelector: '[data-ux-dialog-close]',
        onConfirm: () => {},
      });
      dlg._ruleActionController = controller;
      dlg.addEventListener('ux-dialog-closed', () => {
        pendingAction = null;
        if (reasonEl) {
          reasonEl.value = '';
          reasonEl.invalid = false;
        }
        if (errorEl) {
          errorEl.textContent = '';
          errorEl.hidden = true;
        }
      });
      actionConfirmWired = true;
      return dlg;
    };

    const openActionConfirm = ({ title, description, requiresReason = false, onConfirm }) => {
      const dlg = ensureActionConfirmDialog();
      if (!dlg) return;
      const reasonWrap = dlg.querySelector('[data-ux-action-reason-wrap]');
      const reasonEl = dlg.querySelector('[data-ux-action-reason]');
      const confirmBtn = dlg.querySelector('[data-ux-confirm-submit]');
      dlg.querySelector('[data-ux-confirm-title]').textContent = title;
      dlg.querySelector('[data-ux-confirm-desc]').textContent = description;
      reasonWrap.hidden = !requiresReason;
      confirmBtn.textContent = title.startsWith('Delete') ? 'Delete' : 'Confirm';
      const controller = dlg._ruleActionController;
      controller.cancel();
      pendingAction = { requiresReason };
      controller.open({ title, description, confirmLabel: confirmBtn.textContent, onConfirm: () => {
        const reason = String(reasonEl?.value || '').trim();
        onConfirm?.(reason);
      } });
      if (requiresReason) requestAnimationFrame(() => reasonEl?.focus?.());
    };

    const applyGroupMembers = (group, memberIds) => {
      const adjustments = getAdjustments(rules);
      const adjustmentIds = new Set(adjustments.map((rule) => rule.id));
      const cleanIds = [...new Set(memberIds)].filter((id) => adjustmentIds.has(id));
      getRuleGroups().forEach((item) => {
        if (item.id !== group.id) item.memberIds = (item.memberIds || []).filter((id) => !cleanIds.includes(id));
      });
      group.memberIds = cleanIds;
      adjustments.forEach((rule) => {
        const owner = getGroupForRuleId(rule.id);
        rule.groupId = owner?.id || null;
        rule.exclusionGroupId = owner?.id || null;
      });
    };

    const setRuleGroup = (rule, groupId) => {
      getRuleGroups().forEach((group) => {
        group.memberIds = (group.memberIds || []).filter((id) => id !== rule.id);
      });
      const group = groupId ? getGroupById(groupId) : null;
      if (group) group.memberIds = [...new Set([...(group.memberIds || []), rule.id])];
      syncRuleGroupLinks();
    };

    const refreshGroupFilter = () => {
      renderGroupMenu();
      ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-rule-group]'), [
        ['all', 'All exclusive groups'],
        [GROUP_FILTER_INDEPENDENT, 'Independent'],
        ...getRuleGroups().map((group) => [group.id, group.name]),
      ], groupFilter);
    };

    const renderGroupDialog = () => {
      const dlg = sec.querySelector('[data-ux-rule-groups-dialog]');
      if (!dlg || !groupDraft) return;
      const body = dlg.querySelector('[data-ux-groups-body]');
      const selected = getGroupById(groupDraft.id);
      const adjustments = getAdjustments(rules);
      const memberSet = new Set(groupDraft.memberIds);
      body.innerHTML = `
        <form class="ux-form ux-rule-group-form" data-ux-group-form novalidate>
          <div class="ux-field"><label class="ds-label" for="ux-group-name">Name *</label><ds-input id="ux-group-name" data-ux-group-name value="${esc(groupDraft.name || '')}"></ds-input></div>
          <div class="ux-field"><label class="ds-label" for="ux-group-description">Description</label><ds-textarea id="ux-group-description" data-ux-group-description rows="2" value="${esc(groupDraft.description || '')}"></ds-textarea></div>
          <div class="ux-rule-group-members" role="group" aria-labelledby="ux-member-title">
            <div class="ux-rule-group-members__head">
              <span id="ux-member-title" class="ds-label">Adjustments</span>
              <ds-badge pill aria-live="polite" data-ux-member-count></ds-badge>
            </div>
            <ds-select searchable placeholder="Add adjustment" search-placeholder="Search adjustments..." aria-label="Add adjustment" data-ux-group-add></ds-select>
            <div data-ux-group-listing role="list"></div>
          </div>
          <span class="ux-rt-error" data-ux-group-error role="alert" hidden></span>
        </form>
      `;
      const title = selected?.name || 'Create group';
      dlg.querySelector('[data-ux-group-title]').textContent = title;
      dlg.setAttribute('label', title);
      body.scrollTop = 0;
      const list = body.querySelector('[data-ux-group-listing]');
      const picker = body.querySelector('[data-ux-group-add]');
      const refreshPicker = () => {
        body.querySelector('[data-ux-member-count]').textContent = String(memberSet.size);
        list.hidden = !memberSet.size;
        picker.value = '';
        picker.options = adjustments.filter((rule) => !memberSet.has(rule.id)).map((rule) => ({
          value: rule.id,
          label: rule.name,
          badge: getModifierCategoryMeta(getAdjustmentType(rule)),
          meta: selected?.memberIds?.includes(rule.id) ? 'Independent' : getGroupLabel(rule),
        }));
        picker.disabled = !picker.options.length;
        picker.placeholder = picker.disabled ? 'All adjustments added' : 'Add adjustment';
      };
      const appendMember = (rule) => {
        const source = getGroupForRuleId(rule.id);
        const row = document.createElement('div');
        row.setAttribute('role', 'listitem');
        row.innerHTML = `
          <span><span>${esc(rule.name)}${rule.enabled ? '' : ' · Disabled'}</span> ${renderAdjustmentTypeBadgeHtml(rule)}
            ${source && source.id !== selected?.id ? `<small>Move from ${esc(source.name)} on save</small>` : ''}
          </span>
          <ds-button variant="ghost" icon-only aria-label="Remove ${esc(rule.name)} from group" title="Remove from group">${ICON_CLOSE_SM}</ds-button>
        `;
        row.querySelector('ds-button').addEventListener('click', () => {
          const next = row.nextElementSibling || row.previousElementSibling;
          memberSet.delete(rule.id);
          row.remove();
          refreshPicker();
          (next?.querySelector('ds-button') || picker).focus();
        });
        list.append(row);
      };
      adjustments.filter((rule) => memberSet.has(rule.id)).forEach(appendMember);
      refreshPicker();
      picker.addEventListener('ds-change', () => {
        const rule = adjustments.find((item) => item.id === picker.value);
        if (!rule || memberSet.has(rule.id)) return;
        memberSet.add(rule.id);
        appendMember(rule);
        refreshPicker();
      });
      dlg.querySelector('[data-ux-group-save]').hidden = false;
      dlg.querySelector('[data-ux-group-delete]').hidden = !selected;
      dlg.querySelector('[data-ux-group-cancel]').onclick = () => closeDialogSmooth(dlg);
      dlg.querySelector('[data-ux-group-save]').onclick = () => dlg.querySelector('[data-ux-group-form]')?.requestSubmit();
      dlg.querySelector('[data-ux-group-delete]').onclick = () => {
        const group = selected;
        if (!group) return;
        openActionConfirm({
          title: 'Delete group?',
          description: `${group.name} will make its adjustments independent.`,
          onConfirm: () => {
            group.memberIds = [];
            getRuleGroups().splice(getRuleGroups().indexOf(group), 1);
            rules.filter((rule) => rule.type === 'adjustment' && rule.groupId === group.id).forEach((rule) => {
              rule.groupId = null;
              rule.exclusionGroupId = null;
            });
            if (groupFilter === group.id) groupFilter = 'all';
            groupDraft = null;
            closeDialogSmooth(dlg);
            refreshGroupFilter();
            renderRuleRows();
            renderRuleDetail();
            logActivity?.(group.id, 'OTHER', `Deleted adjustment group (${group.name})`, 'AI Governance Manager');
            showUxToast?.(`Deleted ${esc(group.name)}. Adjustments remain enabled.`);
          },
        });
      };
      dlg.querySelector('[data-ux-group-form]')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = String(dlg.querySelector('[data-ux-group-name]')?.value || '').trim();
        const description = String(dlg.querySelector('[data-ux-group-description]')?.value || '').trim();
        const memberIds = [...memberSet];
        const errorEl = dlg.querySelector('[data-ux-group-error]');
        if (!name) {
          errorEl.textContent = 'Add a group name.';
          errorEl.hidden = false;
          return;
        }
        const existing = groupDraft.id ? getGroupById(groupDraft.id) : null;
        const saveGroup = () => {
            const stamp = nowStamp().replace(/:\d\d$/, '');
            const group = existing || { id: uniqueGroupId(), history: [], createdAt: stamp };
            group.name = name;
            group.description = description;
            if (!existing) getRuleGroups().push(group);
            applyGroupMembers(group, memberIds);
            group.updatedAt = stamp;
            group.history.unshift({ time: stamp, actor: 'AI Governance Manager', action: existing ? 'Updated' : 'Created' });
            groupDraft = null;
            closeDialogSmooth(dlg);
            refreshGroupFilter();
            renderRuleRows();
            renderRuleDetail();
            logActivity?.(group.id, 'OTHER', `${existing ? 'Updated' : 'Created'} adjustment group (${group.name})`, 'AI Governance Manager');
            showUxToast?.(`${existing ? 'Updated' : 'Created'} ${esc(group.name)}.`);
        };
        openActionConfirm({
          title: existing ? 'Update group?' : 'Create group?',
          description: `${name} · ${memberIds.length} member${memberIds.length === 1 ? '' : 's'}`,
          onConfirm: saveGroup,
        });
      });
    };

    const openGroupEditor = (draft) => {
      const dlg = ensureGroupsDialog();
      if (!dlg) return;
      groupDraft = draft;
      renderGroupDialog();
      openDialogSmooth(dlg);
    };

    const renderGroupMenu = () => {
      const list = sec.querySelector('[data-ux-group-list]');
      if (!list) return;
      list.replaceChildren(...getRuleGroups().map((group) => {
        const item = document.createElement('ds-menu-item');
        item.value = group.id;
        const row = document.createElement('span');
        row.textContent = group.name;
        const count = document.createElement('ds-badge');
        count.setAttribute('pill', '');
        count.textContent = String(group.memberIds?.length || 0);
        row.append(count);
        item.append(row);
        return item;
      }));
    };

    const ensureGroupsDialog = () => {
      let dlg = sec.querySelector('[data-ux-rule-groups-dialog]');
      if (dlg || groupsDialogWired) return dlg;
      dlg = document.createElement('ds-dialog');
      dlg.className = 'ux-dialog ux-rule-groups-dialog';
      dlg.setAttribute('size', 'md');
      dlg.setAttribute('closedby', 'any');
      dlg.setAttribute('hide-close', '');
      dlg.setAttribute('label', 'Manage adjustment groups');
      dlg.setAttribute('data-ux-rule-groups-dialog', '');
      dlg.innerHTML = `
        <div class="ux-dialog__title-wrap" slot="header"><h2 class="ux-dialog__title" data-ux-group-title>Create group</h2></div>
        <div class="ux-dialog__body-inner ds-scrollbar" data-ux-groups-body></div>
        <div class="ux-dialog__footer" slot="footer">
          <ds-button variant="danger" data-ux-group-delete hidden>Delete group</ds-button>
          <ds-button variant="secondary" data-ux-group-cancel>Cancel</ds-button>
          <ds-button variant="primary" data-ux-group-save>Save</ds-button>
        </div>
      `;
      sec.append(dlg);
      dlg.addEventListener('ux-dialog-closed', () => { groupDraft = null; });
      groupsDialogWired = true;
      return dlg;
    };

    const adjustmentDraftFor = (rule) => {
      const allScenarios = appliesToAll(rule);
      return {
        id: rule?.id || '',
        code: rule?.code || uniqueRuleCode(),
        name: rule?.name || '',
        signedPct: rule ? getAdjustmentPercent(rule) : '',
        adjustmentType: rule ? getAdjustmentType(rule) : '',
        groupId: rule?.groupId || rule?.exclusionGroupId || getGroupForRuleId(rule?.id)?.id || '',
        condition: rule?.details?.condition || '',
        allScenarios,
        chartCodes: allScenarios ? [] : [...(rule?.chartCodes || [])],
      };
    };

    const renderAdjustmentEditor = (detailEl, draft) => {
      const independentValue = '__independent__';
      const groupOptions = getRuleGroups().map((group) => `<option value="${esc(group.id)}"${draft.groupId === group.id ? ' selected' : ''}>${esc(group.name)}</option>`).join('');
      detailEl.innerHTML = `
        <header class="ux-rule-detail__head">
          <div class="ux-rule-detail__head-top">
            <h2 class="ux-rule-detail__title">${draft.id ? 'Edit adjustment' : 'New adjustment'}</h2>
            <ds-button variant="ghost" icon-only data-ux-rule-detail-close aria-label="Close adjustment editor" title="Close">${ICON_CLOSE_SM}</ds-button>
          </div>
        </header>
        <div class="ux-rule-detail__scroll ds-scrollbar">
          <form class="ux-rule-adjust-form" data-ux-adjust-form novalidate>
            <div class="ux-field"><label class="ds-label" for="ux-adjust-name">Name *</label><ds-input id="ux-adjust-name" placeholder="Adjustment name" value="${esc(draft.name)}" data-ux-adjust-name></ds-input></div>
            <div class="ux-field">
              <span id="ux-adjust-type-label" class="ds-label">Type *</span>
              <div class="ux-mod-cat-group" role="radiogroup" aria-labelledby="ux-adjust-type-label" data-ux-adjust-type></div>
            </div>
            <div class="ux-rule-form-grid">
              <div class="ux-field"><label class="ds-label" for="ux-adjust-percent">Percent (%) *</label><ds-input id="ux-adjust-percent" type="number" min="0" max="100" step="1" placeholder="Enter percent" value="${esc(draft.signedPct)}" data-ux-adjust-percent></ds-input></div>
              <div class="ux-field"><label class="ds-label" for="ux-adjust-group">Exclusive group</label><ds-select id="ux-adjust-group" placeholder="Select group" data-ux-adjust-group><option value="${independentValue}"${draft.id && !draft.groupId ? ' selected' : ''}>Independent</option>${groupOptions}</ds-select></div>
            </div>
            <div class="ux-field"><label class="ds-label" for="ux-adjust-condition">Trigger condition *</label><ds-textarea id="ux-adjust-condition" rows="3" data-ux-adjust-condition value="${esc(draft.condition)}"></ds-textarea></div>
            <div class="ux-field">
              <span class="ds-label">Scenarios</span>
              <ds-select multiple searchable aria-label="Scenarios" data-ux-adjust-scenarios placeholder="Select scenarios"></ds-select>
              <div class="ux-rule-adjust-scenario-badges" data-ux-adjust-scenario-badges aria-live="polite" hidden>
                <ds-button variant="ghost" icon-only data-ux-adjust-clear aria-label="Clear all scenarios" title="Clear all scenarios">${ICON_CLOSE_SM}</ds-button>
              </div>
            </div>
            <span class="ux-rt-error" data-ux-adjust-error role="alert" hidden></span>
          </form>
        </div>
        <footer class="ux-rule-detail__footer"><div class="ux-rule-detail__footer-actions"><ds-button variant="secondary" data-ux-adjust-cancel>Cancel</ds-button><ds-button variant="primary" data-ux-adjust-save>Save</ds-button></div></footer>
      `;
      let selectedType = draft.adjustmentType;
      mountAdjustmentTypes(detailEl.querySelector('[data-ux-adjust-type]'), {
        value: selectedType === 'other' ? 'independent' : selectedType,
        onSelect: (key) => { selectedType = key === 'independent' ? 'other' : key; },
      });
      const scenarios = detailEl.querySelector('[data-ux-adjust-scenarios]');
      const allValue = '__all__';
      scenarios.options = [
        { value: allValue, label: 'All scenarios' },
        ...KNIA_CHART_CATALOG.map((chart) => ({ value: chart.code, label: scenarioLabel(chart) })),
      ];
      const badges = detailEl.querySelector('[data-ux-adjust-scenario-badges]');
      const clear = badges.querySelector('[data-ux-adjust-clear]');
      const showSelection = (values) => {
        scenarios.values = values;
        badges.hidden = !values.length;
        badges.querySelectorAll('ds-badge').forEach((badge) => badge.remove());
        for (const code of values) {
          const badge = document.createElement('ds-badge');
          badge.setAttribute('pill', '');
          badge.textContent = code === allValue ? 'All scenarios' : scenarioLabel(code);
          clear.before(badge);
        }
      };
      showSelection(draft.allScenarios ? [allValue] : draft.chartCodes);
      scenarios.addEventListener('ds-change', () => {
        const values = scenarios.values;
        showSelection(values.at(-1) === allValue ? [allValue] : values.filter((code) => code !== allValue));
      });
      clear.addEventListener('click', () => {
        showSelection([]);
        scenarios.focus();
      });
      detailEl.querySelector('[data-ux-rule-detail-close]').addEventListener('click', () => closeRuleDetail());
      detailEl.querySelector('[data-ux-adjust-cancel]').addEventListener('click', () => {
        if (!draft.id) return closeRuleDetail();
        editorState = { open: false, ruleId: null };
        store.selectedRuleId = draft.id;
        renderRuleDetail();
        detailEl.querySelector('[data-ux-rule-edit]')?.focus();
      });
      detailEl.querySelector('[data-ux-adjust-save]').onclick = () => detailEl.querySelector('[data-ux-adjust-form]')?.requestSubmit();
      detailEl.querySelector('[data-ux-adjust-form]').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = String(detailEl.querySelector('[data-ux-adjust-name]')?.value || '').trim();
        const signedPct = Number(detailEl.querySelector('[data-ux-adjust-percent]')?.value);
        const condition = String(detailEl.querySelector('[data-ux-adjust-condition]')?.value || '').trim();
        const selectedGroupId = detailEl.querySelector('[data-ux-adjust-group]')?.value || independentValue;
        const groupId = selectedGroupId === independentValue ? null : selectedGroupId;
        const all = scenarios.values.includes(allValue);
        const chartCodes = all ? [] : [...(scenarios.values || [])];
        const errorEl = detailEl.querySelector('[data-ux-adjust-error]');
        const group = groupId ? getGroupById(groupId) : null;
        if (!name || !Number.isFinite(signedPct) || signedPct < -100 || signedPct > 100 || !condition || (!all && !chartCodes.length)) {
          errorEl.textContent = 'Complete the required fields and choose at least one scenario.';
          errorEl.hidden = false;
          return;
        }
        if (groupId && !group) {
          errorEl.textContent = 'Choose an existing group.';
          errorEl.hidden = false;
          return;
        }
        const existing = draft.id ? rules.find((rule) => rule.id === draft.id) : null;
        const category = selectedType || 'other';
        const saveAdjustment = () => {
            const stamp = nowStamp().replace(/:\d\d$/, '');
            const rule = existing || {
              id: `rule-${draft.code}`,
              code: draft.code,
              type: 'adjustment',
              purpose: 'ratio_adjustment',
              purposeLabel: 'Ratio adjustment',
              relatedCaseIds: [],
              relatedRuns: 0,
              history: [],
            };
            rule.name = name;
            rule.enabled = existing ? existing.enabled : true;
            rule.adjustmentType = category;
            rule.groupId = groupId;
            rule.exclusionGroupId = groupId;
            rule.chartCodes = chartCodes;
            rule.allScenarios = all;
            rule.scopeLabel = all ? 'All scenarios' : chartCodes.map((code) => scenarioLabel(code)).join(' · ');
            rule.signedPct = signedPct;
            rule.updatedAt = stamp;
            rule.updatedBy = 'AI Governance Manager';
            rule.details = { ...(rule.details || {}), signedPct, deltaPct: Math.abs(signedPct), deltaLabel: `${signedPct > 0 ? '+' : ''}${signedPct}%`, affectedParty: rule.details?.affectedParty || 'Applicable party', condition, category, allScenarios: all };
            delete rule.modifierId;
            delete rule.details.modifierId;
            if (!existing) rules.push(rule);
            setRuleGroup(rule, groupId);
            rule.history.unshift({ time: stamp, actor: 'AI Governance Manager', status: existing ? 'Updated' : 'Created', reason: condition });
            store.selectedRuleId = rule.id;
            editorState = { open: false, ruleId: null };
            renderRuleRows();
            renderRuleDetail();
            showUxToast?.(`${existing ? 'Updated' : 'Added'} ${esc(rule.code)}.`);
        };
        saveAdjustment();
      });
    };

    const openAdjustmentEditor = (rule = null) => {
      editorState = { open: true, ruleId: rule?.id || null };
      store.selectedRuleId = null;
      renderRuleDetail();
    };

    const renderRuleDetail = () => {
      const workspaceEl = sec.querySelector('[data-ux-rule-workspace]');
      const detailEl = sec.querySelector('[data-ux-rule-detail]');
      if (!workspaceEl || !detailEl) return;

      detailEl.querySelectorAll('svg[data-ux-sim-type]').forEach((svgEl) => {
        ctx.fn.stopScenarioSimulation?.(svgEl);
      });

      const editableAdjustment = getActiveRuleTab() === 'adjustment' && !showingKnia();
      if (editorState.open && editableAdjustment) {
        const draftRule = rules.find((item) => item.id === editorState.ruleId) || null;
        detailEl.hidden = false;
        detailEl.dataset.open = 'true';
        syncWorkspacePanelOpen(true);
        renderAdjustmentEditor(detailEl, adjustmentDraftFor(draftRule));
        return;
      }

      const rule = displayedRules().find((r) => r.id === store.selectedRuleId && r.type === getActiveRuleTab()) || null;
      if (!rule && store.selectedRuleId) store.selectedRuleId = null;
      if (!rule) {
        detailAnimState.panelAnim?.cancel();
        detailAnimState.panelAnim = null;
        delete workspaceEl.dataset.panelAnimating;
        syncWorkspacePanelOpen(false);
        detailEl.dataset.open = 'false';
        detailEl.hidden = true;
        detailEl.innerHTML = '';
        return;
      }

      const isAdjustment = rule.type === 'adjustment';
      const isScenario = rule.type === 'chart_selection';
      const wasAlreadyOpen = !detailEl.hidden && detailEl.dataset.open === 'true';
      const typeMeta = RULE_TYPE_META[rule.type] || RULE_TYPE_META.chart_selection;
      const caseIds = Array.isArray(rule.relatedCaseIds) ? rule.relatedCaseIds : [];
      const relatedCaseLinks = caseIds.map((id) => ({ label: id, targetId: id }));
      const historyItems = Array.isArray(rule.history) ? rule.history : [];
      const loadState = store.ruleLoadState || 'ready';
      const isLoading = loadState === 'loading';
      const toggleLocked = loadState !== 'ready' || isSavingToggle || isLastEnabledScenario(rule);

      detailEl.innerHTML = `
        <header class="ux-rule-detail__head">
          <div class="ux-rule-detail__head-top">
            <div class="ux-rule-detail__head-meta">
              ${isScenario || isAdjustment ? '' : `<span class="ux-rule-detail__eyebrow"><span>${esc(typeMeta.fullLabel)}</span></span>`}
              ${renderStatusHtml(rule.enabled)}
            </div>
            <ds-button variant="ghost" icon-only data-ux-rule-detail-close aria-label="Close rule inspector" title="Close (Esc)">
              ${ICON_CLOSE_SM}
            </ds-button>
          </div>
          <h2 class="ux-rule-detail__title">${esc(isScenario ? scenarioLabel(rule.details?.chartCode || rule.chartCodes?.[0]) : rule.name)}</h2>
        </header>

        <div class="ux-rule-detail__scroll ds-scrollbar${wasAlreadyOpen ? ' ux-panel-swap' : ''}">
          ${isLoading ? `
            <div class="ux-rule-detail-skel" aria-hidden="true">
              <div class="ds-skeleton ux-rule-skel ux-rule-skel--hero"></div>
              <div class="ds-skeleton ux-rule-skel ux-rule-skel--line"></div>
              <div class="ds-skeleton ux-rule-skel ux-rule-skel--line-sm"></div>
              <div class="ds-skeleton ux-rule-skel ux-rule-skel--line"></div>
            </div>
          ` : `
          ${renderHeroVisualHtml(rule)}

          ${renderOpenSpecHtml(rule)}

          ${relatedCaseLinks.length ? `
          <section class="ux-rule-detail__group ux-rule-detail__static-section">
            <div class="ux-rule-detail__section-head ux-rule-detail__section-head--inline">
              <span class="ux-rule-detail__kicker">Related cases</span>
              <ds-badge pill tone="default" class="ux-num">${relatedCaseLinks.length}</ds-badge>
            </div>
            <div class="ux-rule-detail__cases">
              ${relatedCaseLinks.map(({ label, targetId }) => `<ds-button variant="secondary" class="ux-mono ux-rule-case-link" data-ux-rule-open-case="${esc(targetId)}">${esc(label)}</ds-button>`).join('')}
            </div>
          </section>
          ` : ''}

          <section class="ux-rule-detail__group ux-rule-detail__static-section">
            <div class="ux-rule-detail__section-head">
              <span class="ux-rule-detail__kicker">Toggle history</span>
            </div>
            <div class="ux-rule-timeline">
              ${historyItems.length === 0
                ? '<p class="ux-rule-detail__hint">No changes recorded.</p>'
                : historyItems.map((h) => {
                  const enabledState = String(h.status).toLowerCase() === 'enabled';
                  return `
                    <div class="ux-rule-timeline__item" data-enabled="${enabledState}">
                      <span class="ux-rule-timeline__dot" aria-hidden="true"></span>
                      <div class="ux-rule-timeline__body">
                        <div class="ux-rule-timeline__top">
                          <span class="ux-rule-timeline__meta ux-num"><span>${esc(h.time)}</span><span aria-hidden="true">·</span><span>${esc(h.actor)}</span></span>
                          <span class="ux-rule-timeline__state">${esc(h.status)}</span>
                        </div>
                        ${h.reason ? `<p class="ux-rule-timeline__reason">${esc(h.reason)}</p>` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
            </div>
          </section>
          `}
        </div>

        <footer class="ux-rule-detail__footer" data-rule-type="${esc(rule.type)}">
          ${editableAdjustment ? '<ds-button variant="danger" data-ux-rule-delete>Delete</ds-button>' : ''}
          <div class="ux-rule-detail__footer-actions">
            ${editableAdjustment ? '<ds-button variant="secondary" data-ux-rule-edit>Edit</ds-button>' : ''}
            <ds-button variant="${isAdjustment ? 'primary' : 'secondary'}" data-ux-rule-toggle-trigger="${esc(rule.id)}"${toggleLocked ? ' disabled' : ''} title="${isLastEnabledScenario(rule) ? 'Keep at least one accident scenario enabled' : ''}">${formatRuleFooterAction(rule, rule.enabled ? 'Disable' : 'Enable')}</ds-button>
          </div>
        </footer>
      `;

      if (!isLoading) {
        ctx.fn.mountScenarioSimulations?.(detailEl);

        sec.querySelectorAll('[data-ux-rule-ratio-bar]').forEach((barEl) => {
          barEl.style.setProperty('--ratio-a', String(clampRatioUnit(barEl.getAttribute('aria-valuenow'))));
        });

        detailEl.querySelectorAll('[data-ux-scenario-link]').forEach((button) => {
          const preview = button.closest('ds-popover');
          button.addEventListener('pointerenter', (event) => {
            if (event.pointerType !== 'touch') preview.show();
          });
          button.addEventListener('pointerleave', () => preview.hide());
          button.addEventListener('focusin', () => preview.show());
          button.addEventListener('focusout', () => preview.hide());
          button.addEventListener('click', () => {
            preview.hide();
            resetForTabSwitch('chart_selection');
            store.selectedRuleId = button.dataset.uxScenarioLink;
            syncModulePane();
            renderRuleRows();
            renderRuleDetail();
            sec.querySelector('[data-rule-row][aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
            detailEl.querySelector('[data-ux-rule-detail-close]')?.focus({ preventScroll: true });
          });
        });

        detailEl.querySelectorAll('[data-ux-rule-chart-out] .ux-ratio-bar').forEach((barEl) => {
          barEl.style.setProperty('--ratio-a', String(clampRatioUnit(barEl.getAttribute('aria-valuenow'))));
        });
        const replayBtn = detailEl.querySelector('[data-ux-rule-replay-sim]');
        const simStageEl = detailEl.querySelector('.ux-rule-sim-stage');
        const replayRuleSim = () => {
          const svgEl = detailEl.querySelector('.ux-rule-sim-stage svg[data-ux-sim-type]');
          if (svgEl) ctx.fn.playScenarioSimulation?.(svgEl, { force: true });
        };
        replayBtn?.addEventListener('click', (e) => {
          e.stopPropagation();
          replayRuleSim();
        });
        simStageEl?.addEventListener('click', replayRuleSim);
      }

      detailEl.querySelector('[data-ux-rule-detail-close]')?.addEventListener('click', () => closeRuleDetail());

      detailEl.querySelectorAll('[data-ux-rule-open-case]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.dataset.uxRuleOpenCase;
          getRelatedCasePreview?.(cid, rule.details?.chartCode || rule.chartCodes?.[0] || getCase()?.selectedChart);
          if (cid && typeof ctx.fn.openCaseWorkbench === 'function') {
            ctx.fn.openCaseWorkbench(cid, true);
          }
        });
      });

      detailEl.querySelector('[data-ux-rule-toggle-trigger]')?.addEventListener('click', () => {
        openRuleToggleModal(rule.id);
      });
      detailEl.querySelector('[data-ux-rule-edit]')?.addEventListener('click', () => openAdjustmentEditor(rule));
      detailEl.querySelector('[data-ux-rule-delete]')?.addEventListener('click', () => {
        openActionConfirm({
          title: 'Delete adjustment?',
          description: `${rule.code} · ${rule.name}`,
          requiresReason: true,
          onConfirm: (reason) => {
            const index = rules.indexOf(rule);
            if (index >= 0) rules.splice(index, 1);
            getRuleGroups().forEach((group) => {
              group.memberIds = (group.memberIds || []).filter((id) => id !== rule.id);
            });
            const stamp = nowStamp().replace(/:\d\d$/, '');
            rule.history = Array.isArray(rule.history) ? rule.history : [];
            rule.history.unshift({ time: stamp, actor: 'AI Governance Manager', status: 'Deleted', reason });
            logActivity?.(rule.code, 'OTHER', `Deleted adjustment (${rule.name}) · ${reason}`, 'AI Governance Manager');
            store.selectedRuleId = null;
            closeRuleDetail({ immediate: true });
            renderRuleRows();
            renderRuleDetail();
            showUxToast?.(`Deleted ${esc(rule.code)}.`);
          },
        });
      });

      if (!wasAlreadyOpen || detailAnimState.panelAnim) {
        animatePushDrawer({
          workspaceEl,
          panelEl: detailEl,
          open: true,
          animState: detailAnimState,
        });
      } else {
        syncWorkspacePanelOpen(true);
        detailEl.hidden = false;
        detailEl.dataset.open = 'true';
      }
    };

    const syncErrorBanner = () => {
      const errorWrapEl = sec.querySelector('[data-ux-rule-error-wrap]');
      if (!errorWrapEl) return;
      errorWrapEl.hidden = (store.ruleLoadState || 'ready') !== 'error';
    };

    const renderRuleRows = () => {
      if (getActiveRuleTab() === 'thresholds') return;
      syncErrorBanner();
      const tbodyEl = sec.querySelector('[data-ux-rule-tbody]');
      if (!tbodyEl) return;

      const columnCount = getActiveRuleTab() === 'adjustment' ? 6 : 5;
      if ((store.ruleLoadState || 'ready') === 'loading') {
        tbodyEl.innerHTML = Array.from({ length: 6 }, () => `
          <tr class="ux-rule-skel-row" aria-hidden="true">
            <td><div class="ds-skeleton ux-rule-skel ux-rule-skel--name"></div></td>
            <td><div class="ds-skeleton ux-rule-skel ux-rule-skel--effect"></div></td>
            <td><div class="ds-skeleton ux-rule-skel ux-rule-skel--status"></div></td>
            <td><div class="ds-skeleton ux-rule-skel ux-rule-skel--date"></div></td>
            ${columnCount === 6 ? '<td></td>' : ''}<td class="ds-table__col-actions"></td>
          </tr>
        `).join('');
        return;
      }

      const tabRules = displayedRules().filter(r => r.type === getActiveRuleTab());
      const filtered = tabRules.filter((r) => {
        const matchesType = typeFilter === 'all' || getAdjustmentType(r) === typeFilter;
        const matchesGroup = groupFilter === 'all'
          || (groupFilter === GROUP_FILTER_INDEPENDENT ? !getGroupForRuleId(r.id) : getGroupForRuleId(r.id)?.id === groupFilter);
        const matchesStatus = statusFilter === 'all'
          || (statusFilter === 'enabled' && r.enabled)
          || (statusFilter === 'disabled' && !r.enabled);
        const scenarioCodes = [...new Set([...(r.chartCodes || []), r.details?.chartCode].filter(Boolean))];
        const scenarioLabels = scenarioCodes.map((code) => scenarioLabel(code)).join(' ');
        const scenarioTitles = scenarioCodes.map((code) => KNIA_CHART_CATALOG.find((chart) => chart.code === code)?.title || '').join(' ');
        const haystack = r.type === 'chart_selection'
          ? `${r.scopeLabel} ${formatScenarioScope(r.scopeLabel)} ${scenarioLabels} ${scenarioTitles} ${scenarioCodes.join(' ')}`.toLowerCase()
          : `${r.code} ${r.name} ${r.scopeLabel} ${formatScenarioScope(r.scopeLabel)} ${scenarioLabels} ${scenarioTitles} ${r.purposeLabel} ${RULE_TYPE_META[r.type]?.fullLabel || ''} ${getAdjustmentType(r)} ${getGroupLabel(r)} ${scenarioCodes.join(' ')}`.toLowerCase();
        const matchesSearch = !searchQ || haystack.includes(searchQ);
        return matchesType && matchesGroup && matchesStatus && matchesSearch;
      });

      if (store.selectedRuleId && !filtered.some((r) => r.id === store.selectedRuleId)) {
        closeRuleDetail({ immediate: true });
      }

      const resetBtn = sec.querySelector('[data-ux-rule-shell] [data-ds-filter-reset]');
      if (resetBtn) resetBtn.hidden = !hasActiveFilters();

      const { pageItems } = rulePager.paginate(filtered, sec.querySelector('[data-ux-rule-pagination]'));

      if (filtered.length === 0) {
        tbodyEl.innerHTML = `
          <tr class="ds-table__empty-row" data-ux-rule-empty>
            <td colspan="${columnCount}" class="ds-table__empty-cell">
              <div class="ux-rule-empty">
              <p class="ux-rule-empty__title">${tabRules.length === 0 ? 'No ratio rules available' : 'No rules match the current filters'}</p>
                ${tabRules.length > 0 ? '<ds-button variant="secondary" data-ux-rule-empty-reset>Clear filters</ds-button>' : ''}
              </div>
            </td>
          </tr>
        `;
        tbodyEl.querySelector('[data-ux-rule-empty-reset]')?.addEventListener('click', resetAllFilters);
        return;
      }

      tbodyEl.innerHTML = pageItems.map((r) => {
        const isSelected = store.selectedRuleId === r.id;
        if (r.type === 'adjustment') {
          return `
          <tr data-rule-row data-rule-id="${esc(r.id)}" data-selected="${isSelected}" tabindex="0" aria-selected="${isSelected}">
            <td><div class="ux-rule-primary-cell"><span class="ux-rule-name-text">${esc(r.name)}</span></div></td>
            <td><span class="ux-rule-signed-pct ux-num">${esc(adjustmentPercentLabel(r))}</span></td>
            <td>${renderAdjustmentTypeBadgeHtml(r)}</td>
            <td><span class="ux-rule-group-label" data-independent="${!getGroupForRuleId(r.id)}">${esc(getGroupLabel(r))}</span></td>
            <td>${renderStatusHtml(r.enabled)}</td>
            <td class="ds-table__col-actions"><span class="ux-rule-row-chev" aria-hidden="true">${ICON_ARROW_RIGHT}</span></td>
          </tr>
        `;
        }
        const chartCode = r.details?.chartCode || r.chartCodes?.[0] || '';
        const scenarioCase = {
          selectedChart: chartCode,
          baseRatio: r.details?.baseRatio || '',
          baseInsuredPct: r.details?.insuredPct,
        };
        const scenarioTitle = KNIA_CHART_CATALOG.find((chart) => chart.code === chartCode)?.title || r.name;
        return `
          <tr data-rule-row data-rule-id="${esc(r.id)}" data-selected="${isSelected}" tabindex="0" aria-selected="${isSelected}">
            <td>${renderCaseScenarioCellHtml(scenarioCase, { title: scenarioTitle })}</td>
            <td>${renderRowEffectHtml(r)}</td>
            <td>${renderStatusHtml(r.enabled)}</td>
            <td><span class="ux-rule-updated-text ux-num">${esc(r.updatedAt)}</span></td>
            <td class="ds-table__col-actions">
              <span class="ux-rule-row-chev" aria-hidden="true">${ICON_ARROW_RIGHT}</span>
            </td>
          </tr>
        `;
      }).join('');

      tbodyEl.querySelectorAll('[data-ux-rule-ratio-bar]').forEach((barEl) => {
        barEl.style.setProperty('--ratio-a', String(clampRatioUnit(barEl.getAttribute('aria-valuenow'))));
      });

      const selectRuleRow = (ruleId) => {
        if (!ruleId) return;
        const detailEl = sec.querySelector('[data-ux-rule-detail]');
        if (store.selectedRuleId === ruleId && detailEl && !detailEl.hidden) {
          closeRuleDetail();
          return;
        }
        pausedRuleId = null;
        bridge.setAgentPanelOpen?.(false);
        store.selectedRuleId = ruleId;
        tbodyEl.querySelectorAll('tr[data-rule-row]').forEach((row) => {
          const active = row.dataset.ruleId === ruleId;
          row.dataset.selected = String(active);
          row.setAttribute('aria-selected', String(active));
        });
        renderRuleDetail();
      };

      tbodyEl.querySelectorAll('tr[data-rule-row]').forEach((row) => {
        row.addEventListener('click', () => selectRuleRow(row.dataset.ruleId));
        row.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          selectRuleRow(row.dataset.ruleId);
        });
      });
    };

    const setRuleLoadState = (nextState = 'ready') => {
      const normalized = nextState === 'loading' || nextState === 'error' ? nextState : 'ready';
      store.ruleLoadState = normalized;
      if (normalized !== 'loading') {
        clearTimeout(loadStateTimer);
        clearTimeout(reloadTimer);
        const reloadBtn = sec.querySelector('[data-ux-rule-reload]');
        if (reloadBtn) delete reloadBtn.dataset.reloading;
      }
      renderRuleRows();
      renderRuleDetail();
    };

    const triggerRuleReload = () => {
      clearTimeout(loadStateTimer);
      clearTimeout(reloadTimer);
      const reloadBtn = sec.querySelector('[data-ux-rule-reload]');
      if (reloadBtn) reloadBtn.dataset.reloading = 'true';
      store.ruleLoadState = 'loading';
      renderRuleRows();
      renderRuleDetail();
      const delayMs = isReducedMotionPreferred() ? 100 : 420;
      loadStateTimer = window.setTimeout(() => {
        store.ruleLoadState = 'ready';
        if (reloadBtn) delete reloadBtn.dataset.reloading;
        renderRuleRows();
        renderRuleDetail();
      }, delayMs);
    };

    const wireRuleToggleModal = () => {
      if (modalWired) return;
      const dlg = dialogs.ruleToggle;
      if (!dlg) return;
      modalWired = true;

      const formEl = dlg.querySelector('[data-ux-rt-form]');
      const reasonEl = dlg.querySelector('[data-ux-rt-reason]');
      const errorEl = dlg.querySelector('[data-ux-rt-error]');
      const cancelBtn = dlg.querySelector('[data-ux-rt-cancel]');
      const confirmBtn = dlg.querySelector('[data-ux-rt-confirm]');

      const syncValidationUi = () => {
        if (confirmBtn && !isSavingToggle) {
          confirmBtn.disabled = false;
        }
        if (errorEl) {
          errorEl.textContent = '';
          errorEl.hidden = true;
        }
        if (reasonEl) reasonEl.invalid = false;
        return true;
      };

      const resetModalState = () => {
        isSavingToggle = false;
        pendingToggleRuleId = null;
        dlg.setAttribute('closedby', 'any');
        if (reasonEl) {
          reasonEl.disabled = false;
          reasonEl.invalid = false;
          reasonEl.value = '';
        }
        if (errorEl) {
          errorEl.textContent = '';
          errorEl.hidden = true;
        }
        if (cancelBtn) cancelBtn.disabled = false;
        if (confirmBtn) {
          confirmBtn.disabled = false;
          confirmBtn.removeAttribute('aria-busy');
          confirmBtn.textContent = 'Confirm';
        }
      };

      const onReasonInput = () => {
        syncValidationUi({ showErrorIfMissing: false });
      };

      reasonEl?.addEventListener('input', onReasonInput);
      reasonEl?.addEventListener('ds-input', onReasonInput);
      reasonEl?.addEventListener('focusout', () => {
        if (!isSavingToggle) syncValidationUi({ showErrorIfMissing: true });
      });

      formEl?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (isSavingToggle) return;
        const rule = displayedRules().find((r) => r.id === pendingToggleRuleId && r.type === getActiveRuleTab());
        if (!rule) return;

        const isDisabling = Boolean(rule.enabled);
        const subject = formatRuleSubject(rule);
        const trimmed = String(reasonEl?.value || '').trim();
        if (isDisabling && !trimmed) {
          if (errorEl) {
            errorEl.textContent = `Add a reason before disabling this ${subject}.`;
            errorEl.hidden = false;
          }
          if (reasonEl) reasonEl.invalid = true;
          reasonEl?.focus?.();
          return;
        }

        isSavingToggle = true;
        dlg.setAttribute('closedby', 'none');
        if (reasonEl) reasonEl.disabled = true;
        if (cancelBtn) cancelBtn.disabled = true;
        if (confirmBtn) {
          confirmBtn.disabled = true;
          confirmBtn.setAttribute('aria-busy', 'true');
          confirmBtn.innerHTML = '<span class="ds-spinner ux-rt-spinner" aria-hidden="true"></span><span>Saving...</span>';
        }
        renderRuleDetail();

        const saveDelay = isReducedMotionPreferred() ? 80 : 380;
        window.setTimeout(() => {
          rule.enabled = !isDisabling;
          const stamp = nowStamp().replace(/:\d\d$/, '');
          rule.updatedAt = stamp;
          rule.updatedBy = 'AI Governance Manager';
          if (!Array.isArray(rule.history)) rule.history = [];
          rule.history.unshift({
            time: stamp,
            actor: 'AI Governance Manager',
            status: rule.enabled ? 'Enabled' : 'Disabled',
            reason: trimmed,
          });
          logActivity?.(
            rule.code,
            'OTHER',
            `${rule.enabled ? 'Enabled' : 'Disabled'} ${subject}${trimmed ? ` · ${trimmed}` : ''}`,
            'AI Governance Manager',
          );

          isSavingToggle = false;
          closeDialogSmooth(dlg);
          renderRuleRows();
          renderRuleDetail();
          showUxToast?.(
            `${subject.charAt(0).toUpperCase() + subject.slice(1)} ${rule.enabled ? 'enabled' : 'disabled'} · Applies to new or re-run analyses.`,
          );
        }, saveDelay);
      });

      dlg.addEventListener('ux-dialog-closed', resetModalState);
    };

    const openRuleToggleModal = (ruleId) => {
      if ((store.ruleLoadState || 'ready') !== 'ready' || isSavingToggle) return;
      const dlg = dialogs.ruleToggle;
      const rule = displayedRules().find((r) => r.id === ruleId);
      if (!dlg || !rule) return;
      if (isLastEnabledScenario(rule)) {
        showUxToast?.('Keep at least one accident scenario enabled.', 3600, 'info');
        return;
      }
      wireRuleToggleModal();

      pendingToggleRuleId = rule.id;
      const isDisabling = Boolean(rule.enabled);

      const titleEl = dlg.querySelector('[data-ux-rt-title]');
      const labelEl = dlg.querySelector('[data-ux-rt-reason-label]');
      const reasonEl = dlg.querySelector('[data-ux-rt-reason]');
      const errorEl = dlg.querySelector('[data-ux-rt-error]');
      const cancelBtn = dlg.querySelector('[data-ux-rt-cancel]');
      const confirmBtn = dlg.querySelector('[data-ux-rt-confirm]');

      const subject = formatRuleSubject(rule);
      if (titleEl) titleEl.textContent = `${isDisabling ? 'Disable' : 'Enable'} ${showingKnia() ? rule.name : subject}?`;
      if (labelEl) labelEl.textContent = isDisabling ? 'Reason for disabling *' : 'Reason (optional)';
      if (reasonEl) {
        reasonEl.disabled = false;
        reasonEl.invalid = false;
        reasonEl.value = '';
        reasonEl.placeholder = 'Enter a reason…';
      }
      if (errorEl) {
        errorEl.textContent = '';
        errorEl.hidden = true;
      }
      if (cancelBtn) cancelBtn.disabled = false;
      if (confirmBtn) {
        confirmBtn.removeAttribute('aria-busy');
        confirmBtn.textContent = isDisabling ? 'Confirm disable' : 'Confirm enable';
        confirmBtn.disabled = isDisabling;
      }

      dlg.setAttribute('closedby', 'any');
      openDialogSmooth(dlg);
      requestAnimationFrame(() => reasonEl?.focus?.());
    };

    ctx.fn.setRuleLoadState = setRuleLoadState;
    if (window.SMT_RATIO_APP) window.SMT_RATIO_APP.setRuleLoadState = setRuleLoadState;

    if (!sec.querySelector('[data-ux-rule-shell]')) {
      sec.innerHTML = `
        <header class="ds-workspace-header ux-rule-header">
          <h1 class="ds-workspace-header__title">Ratio Config</h1>
          <div class="ds-workspace-header__actions">
            <ds-button variant="ghost" icon-only data-ux-rule-reload aria-label="Reload rules" title="Reload">
              ${RELOAD_ICON_SVG}
            </ds-button>
            ${ASK_AI_BUTTON_HTML}
          </div>
        </header>

        <div class="ux-rule-workspace" data-ux-rule-workspace data-detail-open="${Boolean(store.selectedRuleId)}" data-panel-open="${Boolean(store.selectedRuleId)}">
          <div class="ux-rule-workspace__main">
            <div class="ux-rule-tabs-bar">
              <ds-tabs class="ux-rule-tabs" data-ux-rule-module-tabs value="${esc(getActiveRuleTab())}" label="Ratio Config sections">
                ${RULE_MODULE_TABS.filter(([id]) => id !== 'thresholds' || canEditThresholds()).map(([value, label]) => `<ds-tab slot="tab" value="${value}">${label}</ds-tab>`).join('')}
              </ds-tabs>
            </div>

            <div class="ux-rule-pane" data-thresholds hidden></div>
            <div class="ux-rule-pane" data-ux-rule-pane="rules">
              <ds-segmented data-adjustment-source aria-label="Adjustment source" value="internal" hidden>
                <button value="internal">Internal</button>
                <button value="knia">KNIA standard</button>
              </ds-segmented>
              <div class="ds-filter-bar ds-workspace-toolbar ux-rule-toolbar" role="toolbar" aria-label="Ratio Config controls" data-ux-rule-shell>
                <div class="ds-filter-bar__group">
                  <ds-input type="search" pill clearable value="${esc(searchQ)}" placeholder="Search accident scenarios..." data-ux-rule-search aria-label="Search accident scenarios"></ds-input>

                  <ds-select variant="filter" clearable data-ux-rule-type placeholder="Type" aria-label="Filter by adjustment type"></ds-select>

                  <ds-select variant="filter" clearable searchable search-placeholder="Search exclusive groups..." data-ux-rule-group placeholder="Exclusive group" aria-label="Filter by exclusive group"></ds-select>

                  <ds-select variant="filter" clearable data-ux-rule-status placeholder="Status" aria-label="Filter by status"></ds-select>

                  <ds-button variant="ghost" size="sm" icon-only data-ds-filter-reset aria-label="Clear all filters" title="Clear all filters" hidden>
                    <ds-icon name="close" size="14"></ds-icon>
                  </ds-button>
                </div>
                <div class="ds-filter-bar__actions" data-ux-rule-adjustment-action hidden>
                  <ds-menu data-ux-rule-groups-popover label="Manage groups" placement="bottom-end">
                    <ds-button slot="trigger" variant="secondary" data-ux-manage-groups aria-haspopup="menu">Manage groups ${ICON_CHEVRON_DOWN_SM}</ds-button>
                    <div data-ux-group-list role="group"></div>
                    <div class="ux-rule-groups-popover__footer">
                      <ds-button variant="primary" data-ux-group-new>New group</ds-button>
                    </div>
                  </ds-menu>
                  <ds-button variant="primary" data-ux-add-adjustment>Add adjustment</ds-button>
                </div>
              </div>

              <div class="ux-rule-error-wrap" data-ux-rule-error-wrap hidden>
                <ds-callout tone="danger" class="ux-rule-error-callout">
                  <span slot="icon" aria-hidden="true">${ICON_ALERT_CIRCLE}</span>
                  Unable to load current ratio rule states. Rule toggles are locked until data is refreshed.
                  <ds-button slot="action" variant="secondary" data-ux-rule-retry>Retry</ds-button>
                </ds-callout>
              </div>

              <div class="ds-table-wrap ds-workspace-table ux-rule-table-wrap" tabindex="0" role="region" aria-label="Accident scenarios table">
                <table class="ds-table ux-rule-table" data-ux-rule-table aria-label="Accident scenarios table">
                  <thead>
                    <tr>
                      <th>Accident scenario</th><th>Base ratio</th><th>Status</th><th>Updated</th>
                      <th class="ds-table__col-actions"></th>
                    </tr>
                  </thead>
                  <tbody data-ux-rule-tbody></tbody>
                </table>
              </div>
              ${renderWorkspacePaginationHtml({ attr: 'data-ux-rule-pagination', label: 'Ratio Config pagination' })}
            </div>

          </div>

          <aside class="ux-rule-detail" data-ux-rule-detail aria-label="Rule details" hidden></aside>
          <aside class="ux-qual-drawer" data-ux-qual-drawer aria-label="Case quality evaluation" hidden></aside>
        </div>
      `;

      const tabsEl = sec.querySelector('[data-ux-rule-module-tabs]');
      const switchTab = (nextTab, source) => {
        resetForTabSwitch(nextTab, source);
        renderRuleRowsFn = renderRuleRows;
        syncModulePane();
        renderRuleRows();
        renderRuleDetail();
      };
      tabsEl.addEventListener('ds-change', e => switchTab(e.detail.value));
      sec.querySelector('[data-adjustment-source]').addEventListener('ds-change', e => switchTab('adjustment', e.detail.value));

      const reloadBtn = sec.querySelector('[data-ux-rule-reload]');
      reloadBtn?.addEventListener('click', triggerRuleReload);
      sec.querySelector('[data-ux-rule-retry]')?.addEventListener('click', triggerRuleReload);

      const searchEl = sec.querySelector('[data-ux-rule-search]');
      const typeEl = sec.querySelector('[data-ux-rule-type]');
      const groupEl = sec.querySelector('[data-ux-rule-group]');
      const statusEl = sec.querySelector('[data-ux-rule-status]');

      rulePager.bind(sec.querySelector('[data-ux-rule-pagination]'), sec.querySelector('.ux-rule-table-wrap'));

      searchEl?.addEventListener('input', (e) => {
        searchQ = (e.target.value || '').trim().toLowerCase();
        rulePager.resetPage();
        renderRuleRows();
      });
      typeEl?.addEventListener('ds-change', (e) => {
        typeFilter = e.detail?.value || 'all';
        rulePager.resetPage();
        renderRuleRows();
      });
      groupEl?.addEventListener('ds-change', (e) => {
        groupFilter = e.detail?.value || 'all';
        rulePager.resetPage();
        renderRuleRows();
      });
      statusEl?.addEventListener('ds-change', (e) => {
        statusFilter = e.detail?.value || 'all';
        rulePager.resetPage();
        renderRuleRows();
      });
      sec.querySelector('[data-ux-rule-shell] [data-ds-filter-reset]')?.addEventListener('click', resetAllFilters);
      const groupMenu = sec.querySelector('[data-ux-rule-groups-popover]');
      groupMenu.addEventListener('ds-select', (event) => {
        const group = getGroupById(event.detail.value);
        if (group) openGroupEditor({ ...group, memberIds: [...(group.memberIds || [])] });
      });
      groupMenu.querySelector('[data-ux-group-new]').addEventListener('click', () => {
        groupMenu.hide();
        openGroupEditor({ id: '', name: '', description: '', memberIds: [] });
      });
      sec.querySelector('[data-ux-add-adjustment]')?.addEventListener('click', () => openAdjustmentEditor());

      if (sec.dataset.ruleAgentWired !== 'true') {
        sec.dataset.ruleAgentWired = 'true';
        document.addEventListener('ux-agent-panel-opened', () => {
          if (store.activeNav !== 'rule-management') return;
          if (!store.selectedRuleId) return;
          pausedRuleId = store.selectedRuleId;
          closeRuleDetail({ immediate: true, preserveSelection: true });
        });
        document.addEventListener('ux-agent-panel-closed', () => {
          if (store.activeNav !== 'rule-management') {
            pausedRuleId = null;
            return;
          }
          if (!pausedRuleId) return;
          const restoreId = pausedRuleId;
          pausedRuleId = null;
          store.selectedRuleId = restoreId;
          sec.querySelectorAll('[data-ux-rule-tbody] tr[data-rule-row]').forEach((row) => {
            const active = row.dataset.ruleId === restoreId;
            row.dataset.selected = String(active);
            row.setAttribute('aria-selected', String(active));
          });
          renderRuleDetail();
        });
      }

      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (store.activeNav !== 'rule-management' || !store.selectedRuleId) return;
        const detailEl = sec.querySelector('[data-ux-rule-detail]');
        if (!detailEl || detailEl.hidden) return;
        if (document.querySelector('ds-dialog[open]')) return;
        closeRuleDetail();
      });
    } else {
      const searchEl = sec.querySelector('[data-ux-rule-search]');
      if (searchEl && document.activeElement !== searchEl && searchEl.value !== searchQ) {
        searchEl.value = searchQ;
      }
    }

    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-rule-type]'), ADJUSTMENT_TYPE_OPTIONS, typeFilter);
    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-rule-group]'), [
      ['all', 'All exclusive groups'],
      [GROUP_FILTER_INDEPENDENT, 'Independent'],
      ...getRuleGroups().map((group) => [group.id, group.name]),
    ], groupFilter);
    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-rule-status]'), RULE_STATUS_OPTIONS, statusFilter);

    renderGroupMenu();
    renderRuleRowsFn = renderRuleRows;
    syncModulePane();
    renderRuleRows();
    renderRuleDetail();
    bridge.syncAgentTriggers?.();
  };

  ctx.fn.renderRuleManagementView = renderRuleManagementView;
  ctx.fn.getDisabledChartRuleForCase = getDisabledChartRuleForCase;
  ctx.fn.isChartSelectionEnabled = isChartSelectionEnabled;
  ctx.fn.openAppliedRulesModal = openAppliedRulesModal;
}
