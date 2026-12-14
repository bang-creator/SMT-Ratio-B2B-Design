import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import { ICON_ALERT_CIRCLE, ICON_ARROW_RIGHT, ICON_CLOSE_SM, ICON_INFO_CIRCLE } from '../../data/icons.js';
import {
  RULE_STATUS_OPTIONS,
  RULE_TYPE_META,
  RULE_TYPE_OPTIONS,
} from '../../data/seed-rules.js';
import {
  ASK_AI_BUTTON_HTML,
  animatePushDrawer,
  clampRatioUnit,
  esc,
  isReducedMotionPreferred,
  nowStamp,
  renderDeltaBarSvg,
  renderMiniSplitSvg,
  renderRingMeterHtml,
  renderSplitBarHtml,
} from '../../shared/formatters.js';
import {
  createTablePagination,
  renderWorkspacePaginationHtml,
} from '../../shared/table-pagination.js';

const RELOAD_ICON_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M15.9686 1.25098L16.6528 3.9152C16.7487 4.28871 16.6213 4.6841 16.3254 4.93135C16.0294 5.1786 15.6177 5.23366 15.2672 5.07284C14.2759 4.61801 13.1696 4.36336 12 4.36336C7.70743 4.36336 4.25 7.79455 4.25 11.9997C4.25 13.4732 4.67255 14.847 5.40528 16.0131L3.71183 17.0772C2.7854 15.6028 2.25 13.8619 2.25 11.9997C2.25 6.66542 6.62759 2.36336 12 2.36336C12.7758 2.36336 13.5313 2.4531 14.256 2.62284L14.0314 1.74846L15.9686 1.25098ZM19.75 11.9997C19.75 10.5263 19.3275 9.15243 18.5947 7.9863L20.2882 6.92223C21.2146 8.39664 21.75 10.1376 21.75 11.9997C21.75 17.334 17.3724 21.6361 12 21.6361C11.2242 21.6361 10.4687 21.5463 9.74402 21.3766L9.96857 22.251L8.03143 22.7485L7.34722 20.0842C7.2513 19.7107 7.37869 19.3153 7.67463 19.0681C7.97057 18.8208 8.38231 18.7658 8.73281 18.9266C9.72411 19.3814 10.8304 19.6361 12 19.6361C16.2926 19.6361 19.75 16.2049 19.75 11.9997Z" fill="currentColor"/></svg>';

const REPLAY_SIM_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

const formatScenarioScope = (val) => {
  const raw = String(val || '');
  if (!raw) return '';
  if (/^KNIA-\d+$/i.test(raw.trim())) return scenarioLabel(raw.trim());
  return raw.replace(/\bKNIA-(\d+)/g, 'Scenario $1');
};

const CHART_FILTER_OPTIONS = [
  ['all', 'All scenarios'],
  ...KNIA_CHART_CATALOG.map((ch) => [ch.code, `${scenarioLabel(ch)} · ${ch.category}`]),
];

const DELTA_SCALE_TICKS = [0, 5, 10, 15, 20];

export function registerRuleManagement(ctx) {
  const {
    bridge,
    closeDialogSmooth,
    dialogs,
    logActivity,
    openDialogSmooth,
    showUxToast,
    store,
  } = ctx;

  let searchQ = '';
  let typeFilter = 'all';
  let chartFilter = 'all';
  let statusFilter = 'all';
  let reloadTimer = 0;
  let loadStateTimer = 0;
  const detailAnimState = { token: 0, panelAnim: null };
  let pausedRuleId = null;
  let pendingToggleRuleId = null;
  let isSavingToggle = false;
  let modalWired = false;
  let renderRuleRowsFn = () => {};

  const rulePager = createTablePagination({
    defaultPageSize: 10,
    onChange: () => renderRuleRowsFn(),
  });

  const hasActiveFilters = () => Boolean(
    searchQ
    || typeFilter !== 'all'
    || chartFilter !== 'all'
    || statusFilter !== 'all',
  );

  const renderStatusHtml = (enabled) => `
    <span class="ux-rule-status" data-enabled="${Boolean(enabled)}">
      <span class="ux-rule-status__dot" aria-hidden="true"></span>
      <span class="ux-rule-status__label">${enabled ? 'Enabled' : 'Disabled'}</span>
    </span>
  `;

  const getDisabledChartRuleForCase = (c) => {
    const code = c?.selectedChart;
    if (!code || !Array.isArray(store.rules)) return null;
    return store.rules.find((r) => (
      r.type === 'chart_selection'
      && !r.enabled
      && Array.isArray(r.chartCodes)
      && r.chartCodes.includes(code)
    )) || null;
  };

  const openAppliedRulesModal = (chartCode) => {
    const dlg = dialogs.appliedRules;
    if (!dlg) return;
    const rules = Array.isArray(store.rules) ? store.rules : [];
    const matching = chartCode
      ? rules.filter((r) => Array.isArray(r.chartCodes) && r.chartCodes.includes(chartCode))
      : rules;

    const titleEl = dlg.querySelector('[data-ux-ar-title]');
    const subEl = dlg.querySelector('[data-ux-ar-sub]');
    const bodyEl = dlg.querySelector('[data-ux-ar-body]');
    if (titleEl) titleEl.textContent = chartCode ? `Applied AI rules · ${scenarioLabel(chartCode)}` : 'Applied AI rules';
    if (subEl) subEl.textContent = 'Read-only view · Manage active rule status in Rule Management.';
    if (bodyEl) {
      bodyEl.innerHTML = `
        <div class="ds-table-wrap ux-ar-table-wrap" tabindex="0">
          <table class="ds-table ux-ar-table" aria-label="Applied AI rules">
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

    const rules = Array.isArray(store.rules) ? store.rules : [];

    const syncModulePane = () => {
      const activeTab = store.ruleModuleTab === 'quality' ? 'quality' : 'rules';
      const tabsEl = sec.querySelector('[data-ux-rule-module-tabs]');
      if (tabsEl && tabsEl.value !== activeTab) tabsEl.value = activeTab;

      if (activeTab !== 'rules') {
        pausedRuleId = null;
        if (store.selectedRuleId) closeRuleDetail({ immediate: true });
      }
      if (activeTab !== 'quality') {
        ctx.fn.clearPausedQualityPanel?.();
        ctx.fn.closeQualityDrawer?.({ immediate: true });
      }

      const qualPane = sec.querySelector('[data-ux-rule-pane="quality"]');
      sec.querySelectorAll('[data-ux-rule-pane]').forEach((pane) => {
        pane.hidden = pane.dataset.uxRulePane !== activeTab;
      });
      if (activeTab === 'quality' && qualPane) {
        ctx.fn.renderAiQualityPane?.(qualPane);
      }
    };

    const renderRowEffectHtml = (rule) => {
      const d = rule.details || {};
      if (rule.type === 'chart_selection') {
        return `
          <span class="ux-rule-effect">
            <code class="ux-mono ux-rule-effect__code">${esc(d.chartCode ? scenarioLabel(d.chartCode) : formatScenarioScope(rule.scopeLabel))}</code>
            ${renderMiniSplitSvg(d.insuredPct)}
            <span class="ux-rule-effect__val ux-num">${esc(d.baseRatio || '')}</span>
          </span>
        `;
      }
      if (rule.type === 'adjustment') {
        return `
          <span class="ux-rule-effect">
            ${renderDeltaBarSvg(d.deltaPct, true)}
            <span class="ux-rule-effect__val ux-num">${esc(d.deltaLabel || '')}</span>
          </span>
        `;
      }
      const sourcesText = (d.sources || []).join(' · ') || rule.scopeLabel;
      return `
        <span class="ux-rule-effect">
          <span class="ux-rule-effect__src">${esc(sourcesText)}</span>
        </span>
      `;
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
              <div class="ux-rule-chart-out__top">
                <div class="ux-rule-chart-out__id">
                  <code class="ux-mono ux-rule-chart-out__code">${esc(d.chartCode ? scenarioLabel(d.chartCode) : formatScenarioScope(rule.scopeLabel))}</code>
                  <span class="ux-rule-chart-out__short">${esc(d.scopeSummary || '')}</span>
                </div>
                <span class="ux-rule-chart-out__ratio ux-num">${esc(d.baseRatio || '')}</span>
              </div>
              ${renderSplitBarHtml({
                cls: 'ds-progress-bar ux-ratio-bar--sm ux-as-split-track',
                role: 'progressbar',
                ariaLabel: `Base fault ratio ${d.baseRatio || ''}`,
                valuenow: insuredPct,
              })}
              <div class="ux-rule-chart-out__parties">
                <span class="ux-rule-party-tag"><span class="ux-as-dot ux-as-dot--a" aria-hidden="true"></span>Insured ${insuredPct}%</span>
                <span class="ux-rule-party-tag">Counterparty ${counterPct}%<span class="ux-as-dot ux-as-dot--b" aria-hidden="true"></span></span>
              </div>
            </div>
          </div>
        `;
      }

      if (rule.type === 'adjustment') {
        const deltaPct = Number(d.deltaPct) || 10;
        return `
          <div class="ux-rule-hero" data-vis-type="adjustment">
            <div class="ux-rule-delta-top">
              <span class="ux-rule-delta-top__val ux-num">${esc(d.deltaLabel || '')}</span>
              <span class="ux-rule-delta-top__target">→ ${esc(d.affectedParty || '')}</span>
            </div>
            <div class="ux-rule-scale" aria-hidden="true">
              <div class="ux-rule-scale__track">
                <span class="ux-rule-scale__fill" data-ux-rule-delta-fill="${esc(deltaPct)}"></span>
              </div>
              <div class="ux-rule-scale__ticks ux-num">
                ${DELTA_SCALE_TICKS.map((t) => `<span class="ux-rule-scale__tick" data-active="${deltaPct >= t}">${t}%</span>`).join('')}
              </div>
            </div>
          </div>
        `;
      }

      const sources = Array.isArray(d.sources) ? d.sources : [];
      const thresholdPct = Number(d.thresholdPct) || 80;
      return `
        <div class="ux-rule-hero" data-vis-type="reference_selection">
          <div class="ux-rule-ref-flow">
            <div class="ux-rule-ref-node">
              ${renderRingMeterHtml(thresholdPct, { tone: 'neutral', size: 'sm' })}
              <span class="ux-rule-ref-node__label ux-num">${esc(d.threshold || '')}</span>
            </div>
            <span class="ux-rule-ref-flow__arrow" aria-hidden="true">${ICON_ARROW_RIGHT}</span>
            <div class="ux-rule-source-chips">
              ${sources.map((src) => `<span class="ux-rule-source-chip">${esc(src)}</span>`).join('')}
            </div>
          </div>
        </div>
      `;
    };

    const renderOpenSpecHtml = (rule) => {
      const d = rule.details || {};
      if (rule.type === 'chart_selection') {
        const conds = Array.isArray(d.conditions) ? d.conditions : [];
        return `
          <div class="ux-rule-detail__group">
            <span class="ux-rule-detail__kicker">Match conditions</span>
            <div class="ux-rule-cond-chips">
              ${conds.map((c) => `<span class="ux-rule-cond-chip">${esc(c)}</span>`).join('')}
            </div>
          </div>
        `;
      }
      if (rule.type === 'adjustment') {
        return `
          <div class="ux-rule-detail__group">
            <div class="ux-rule-kv-rows">
              <div class="ux-rule-kv-row">
                <span class="ux-rule-kv-row__key">Trigger</span>
                <span class="ux-rule-kv-row__val">${esc(d.condition || '')}</span>
              </div>
              <div class="ux-rule-kv-row">
                <span class="ux-rule-kv-row__key">Evidence</span>
                <span class="ux-rule-kv-row__val">${esc(d.requiredEvidence || '')}</span>
              </div>
              <div class="ux-rule-kv-row">
                <span class="ux-rule-kv-row__key">Applies to</span>
                <span class="ux-rule-kv-row__val">${esc((rule.chartCodes || []).map((code) => scenarioLabel(code)).join(' · ') || formatScenarioScope(rule.scopeLabel))}</span>
              </div>
            </div>
          </div>
        `;
      }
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

    const resetAllFilters = () => {
      searchQ = '';
      typeFilter = 'all';
      chartFilter = 'all';
      statusFilter = 'all';
      rulePager.resetPage();
      const searchEl = sec.querySelector('[data-ux-rule-search]');
      const typeEl = sec.querySelector('[data-ux-rule-type]');
      const chartEl = sec.querySelector('[data-ux-rule-chart]');
      const statusEl = sec.querySelector('[data-ux-rule-status]');
      if (searchEl) searchEl.value = '';
      if (typeEl) typeEl.value = '';
      if (chartEl) chartEl.value = '';
      if (statusEl) statusEl.value = '';
      queueMicrotask(renderRuleRows);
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

    const renderRuleDetail = () => {
      const workspaceEl = sec.querySelector('[data-ux-rule-workspace]');
      const detailEl = sec.querySelector('[data-ux-rule-detail]');
      if (!workspaceEl || !detailEl) return;

      detailEl.querySelectorAll('svg[data-ux-sim-type]').forEach((svgEl) => {
        ctx.fn.stopScenarioSimulation?.(svgEl);
      });

      const rule = rules.find((r) => r.id === store.selectedRuleId) || null;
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

      const wasAlreadyOpen = !detailEl.hidden && detailEl.dataset.open === 'true';
      const typeMeta = RULE_TYPE_META[rule.type] || RULE_TYPE_META.chart_selection;
      const liveCaseSet = new Set((store.cases || []).map((c) => c.id));
      const caseIds = Array.isArray(rule.relatedCaseIds) ? rule.relatedCaseIds : [];
      const historyItems = Array.isArray(rule.history) ? rule.history : [];
      const loadState = store.ruleLoadState || 'ready';
      const isLoading = loadState === 'loading';
      const toggleLocked = loadState !== 'ready' || isSavingToggle;

      detailEl.innerHTML = `
        <header class="ux-rule-detail__head">
          <div class="ux-rule-detail__head-top">
            <div class="ux-rule-detail__head-meta">
              <span class="ux-rule-detail__eyebrow">
                <code class="ux-mono">${esc(rule.code)}</code>
                <span aria-hidden="true">·</span>
                <span>${esc(typeMeta.fullLabel)}</span>
              </span>
              ${renderStatusHtml(rule.enabled)}
            </div>
            <ds-button variant="ghost" icon-only data-ux-rule-detail-close aria-label="Close rule inspector" title="Close (Esc)">
              ${ICON_CLOSE_SM}
            </ds-button>
          </div>
          <h2 class="ux-rule-detail__title">${esc(rule.name)}</h2>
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

          <div class="ux-rule-detail__group">
            <div class="ux-rule-detail__section-head ux-rule-detail__section-head--inline">
              <h3 class="ux-rule-detail__kicker">Related cases</h3>
              <ds-badge pill tone="default" size="sm" class="ux-num">${caseIds.length}</ds-badge>
            </div>
            <div class="ux-rule-detail__cases">
              ${caseIds.map((id) => (liveCaseSet.has(id)
                ? `<ds-button variant="secondary" class="ux-mono ux-rule-case-link" data-ux-rule-open-case="${esc(id)}">${esc(id)}</ds-button>`
                : `<span class="ux-mono ux-rule-case-chip" title="Historical reference case">${esc(id)}</span>`)).join('')}
            </div>
          </div>

          <div class="ux-rule-detail__group" data-ux-rule-history-section>
            <div class="ux-rule-detail__section-head">
              <h3 class="ux-rule-detail__kicker">Toggle history</h3>
              <span class="ux-rule-detail__readonly">Read-only</span>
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
                          <span class="ux-rule-timeline__meta ux-num">${esc(h.time)} · ${esc(h.actor)}</span>
                          <span class="ux-rule-timeline__state">${esc(h.status)}</span>
                        </div>
                        ${h.reason ? `<p class="ux-rule-timeline__reason">${esc(h.reason)}</p>` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
            </div>
          </div>
          `}
        </div>

        <footer class="ux-rule-detail__footer">
          <span class="ux-rule-detail__footer-note">Applies to new or re-run analyses · KNIA read-only</span>
          <ds-button variant="secondary" data-ux-rule-toggle-trigger="${esc(rule.id)}"${toggleLocked ? ' disabled' : ''}>${rule.enabled ? 'Disable rule' : 'Enable rule'}</ds-button>
        </footer>
      `;

      if (!isLoading) {
        ctx.fn.mountScenarioSimulations?.(detailEl);

        detailEl.querySelectorAll('[data-ux-rule-chart-out] .ux-ratio-bar').forEach((barEl) => {
          barEl.style.setProperty('--ratio-a', String(clampRatioUnit(barEl.getAttribute('aria-valuenow'))));
        });
        detailEl.querySelectorAll('[data-ux-rule-delta-fill]').forEach((fillEl) => {
          const pct = Math.max(8, Math.min(100, (Number(fillEl.dataset.uxRuleDeltaFill) || 0) * 5));
          fillEl.style.setProperty('--delta-pct', `${pct}%`);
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
          if (cid && typeof ctx.fn.openCaseWorkbench === 'function') {
            ctx.fn.openCaseWorkbench(cid, true);
          }
        });
      });

      detailEl.querySelector('[data-ux-rule-toggle-trigger]')?.addEventListener('click', () => {
        openRuleToggleModal(rule.id);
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
      syncErrorBanner();
      const tbodyEl = sec.querySelector('[data-ux-rule-tbody]');
      if (!tbodyEl) return;

      if ((store.ruleLoadState || 'ready') === 'loading') {
        tbodyEl.innerHTML = Array.from({ length: 6 }, () => `
          <tr class="ux-rule-skel-row" aria-hidden="true">
            <td><div class="ds-skeleton ux-rule-skel ux-rule-skel--name"></div></td>
            <td><div class="ds-skeleton ux-rule-skel ux-rule-skel--type"></div></td>
            <td><div class="ds-skeleton ux-rule-skel ux-rule-skel--effect"></div></td>
            <td><div class="ds-skeleton ux-rule-skel ux-rule-skel--status"></div></td>
            <td><div class="ds-skeleton ux-rule-skel ux-rule-skel--date"></div></td>
            <td class="ds-table__col-actions"></td>
          </tr>
        `).join('');
        return;
      }

      const filtered = rules.filter((r) => {
        const matchesType = typeFilter === 'all' || r.type === typeFilter;
        const matchesChart = chartFilter === 'all' || (r.chartCodes || []).includes(chartFilter);
        const matchesStatus = statusFilter === 'all'
          || (statusFilter === 'enabled' && r.enabled)
          || (statusFilter === 'disabled' && !r.enabled);
        const scenarioLabels = (r.chartCodes || []).map((code) => scenarioLabel(code)).join(' ');
        const haystack = `${r.code} ${r.name} ${r.scopeLabel} ${formatScenarioScope(r.scopeLabel)} ${scenarioLabels} ${r.purposeLabel} ${RULE_TYPE_META[r.type]?.fullLabel || ''} ${(r.chartCodes || []).join(' ')}`.toLowerCase();
        const matchesSearch = !searchQ || haystack.includes(searchQ);
        return matchesType && matchesChart && matchesStatus && matchesSearch;
      });

      const resetBtn = sec.querySelector('[data-ux-rule-shell] [data-ds-filter-reset]');
      if (resetBtn) resetBtn.hidden = !hasActiveFilters();

      const { pageItems } = rulePager.paginate(filtered, sec.querySelector('[data-ux-rule-pagination]'));

      if (filtered.length === 0) {
        tbodyEl.innerHTML = `
          <tr class="ds-table__empty-row" data-ux-rule-empty>
            <td colspan="6" class="ds-table__empty-cell">
              <div class="ux-rule-empty">
                <p class="ux-rule-empty__title">${rules.length === 0 ? 'No AI rules available' : 'No rules match the current filters'}</p>
                ${rules.length > 0 ? '<ds-button variant="secondary" size="sm" data-ux-rule-empty-reset>Clear filters</ds-button>' : ''}
              </div>
            </td>
          </tr>
        `;
        tbodyEl.querySelector('[data-ux-rule-empty-reset]')?.addEventListener('click', resetAllFilters);
        return;
      }

      tbodyEl.innerHTML = pageItems.map((r) => {
        const typeMeta = RULE_TYPE_META[r.type] || RULE_TYPE_META.chart_selection;
        const isSelected = store.selectedRuleId === r.id;
        return `
          <tr data-rule-row data-rule-id="${esc(r.id)}" data-selected="${isSelected}" tabindex="0" aria-selected="${isSelected}">
            <td>
              <div class="ux-rule-primary-cell">
                <code class="ux-mono ux-rule-primary-cell__code">${esc(r.code)}</code>
                <span class="ux-rule-name-text">${esc(r.name)}</span>
              </div>
            </td>
            <td><span class="ux-rule-type-label">${esc(typeMeta.label)}</span></td>
            <td>${renderRowEffectHtml(r)}</td>
            <td>${renderStatusHtml(r.enabled)}</td>
            <td><span class="ux-rule-updated-text ux-num">${esc(r.updatedAt)}</span></td>
            <td class="ds-table__col-actions">
              <span class="ux-rule-row-chev" aria-hidden="true">${ICON_ARROW_RIGHT}</span>
            </td>
          </tr>
        `;
      }).join('');

      const selectRuleRow = (ruleId) => {
        if (!ruleId) return;
        const detailEl = sec.querySelector('[data-ux-rule-detail]');
        if (store.selectedRuleId === ruleId && detailEl && !detailEl.hidden) {
          closeRuleDetail();
          return;
        }
        pausedRuleId = null;
        ctx.fn.clearPausedQualityPanel?.();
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
        if (store.ruleModuleTab === 'quality') {
          ctx.fn.renderAiQualityPane?.(sec.querySelector('[data-ux-rule-pane="quality"]'));
        }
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

      const syncValidationUi = ({ showErrorIfMissing = false } = {}) => {
        const rule = rules.find((r) => r.id === pendingToggleRuleId);
        if (!rule) return true;
        const isDisabling = Boolean(rule.enabled);
        const trimmed = String(reasonEl?.value || '').trim();
        const valid = !isDisabling || trimmed.length > 0;

        if (confirmBtn && !isSavingToggle) {
          confirmBtn.disabled = !valid;
        }
        if (valid) {
          if (errorEl) {
            errorEl.textContent = '';
            errorEl.hidden = true;
          }
          if (reasonEl) reasonEl.invalid = false;
        } else if (showErrorIfMissing) {
          if (errorEl) {
            errorEl.textContent = 'Please enter a reason before disabling this rule.';
            errorEl.hidden = false;
          }
          if (reasonEl) reasonEl.invalid = true;
        }
        return valid;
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
        const rule = rules.find((r) => r.id === pendingToggleRuleId);
        if (!rule) return;

        if (!syncValidationUi({ showErrorIfMissing: true })) {
          reasonEl?.focus?.();
          return;
        }

        const isDisabling = Boolean(rule.enabled);
        const trimmed = String(reasonEl?.value || '').trim();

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
            `${rule.enabled ? 'Enabled' : 'Disabled'} AI rule (${rule.name})${trimmed ? ` · ${trimmed}` : ''}`,
            'AI Governance Manager',
          );

          isSavingToggle = false;
          closeDialogSmooth(dlg);
          renderRuleRows();
          renderRuleDetail();
          showUxToast?.(
            `<strong>${esc(rule.code)}</strong> ${rule.enabled ? 'enabled' : 'disabled'} · Applies to new or re-run analyses.`,
          );
        }, saveDelay);
      });

      dlg.addEventListener('ux-dialog-closed', resetModalState);
    };

    const openRuleToggleModal = (ruleId) => {
      if ((store.ruleLoadState || 'ready') !== 'ready' || isSavingToggle) return;
      const dlg = dialogs.ruleToggle;
      const rule = rules.find((r) => r.id === ruleId);
      if (!dlg || !rule) return;
      wireRuleToggleModal();

      pendingToggleRuleId = rule.id;
      const isDisabling = Boolean(rule.enabled);

      const titleEl = dlg.querySelector('[data-ux-rt-title]');
      const subEl = dlg.querySelector('[data-ux-rt-sub]');
      const transEl = dlg.querySelector('[data-ux-rt-transition]');
      const labelEl = dlg.querySelector('[data-ux-rt-reason-label]');
      const reasonEl = dlg.querySelector('[data-ux-rt-reason]');
      const errorEl = dlg.querySelector('[data-ux-rt-error]');
      const cancelBtn = dlg.querySelector('[data-ux-rt-cancel]');
      const confirmBtn = dlg.querySelector('[data-ux-rt-confirm]');

      if (titleEl) titleEl.textContent = `${isDisabling ? 'Disable' : 'Enable'} rule ${rule.code}?`;
      if (subEl) subEl.textContent = rule.name;
      if (transEl) {
        transEl.innerHTML = `
          <div class="ux-rt-transition__side">
            <span class="ux-rt-transition__label">Before</span>
            ${renderStatusHtml(rule.enabled)}
          </div>
          <span class="ux-rt-transition__arrow" aria-hidden="true">${ICON_ARROW_RIGHT}</span>
          <div class="ux-rt-transition__side">
            <span class="ux-rt-transition__label">After</span>
            ${renderStatusHtml(!rule.enabled)}
          </div>
        `;
      }
      if (labelEl) labelEl.textContent = isDisabling ? 'Reason for disabling *' : 'Reason (optional)';
      if (reasonEl) {
        reasonEl.disabled = false;
        reasonEl.invalid = false;
        reasonEl.value = '';
        reasonEl.placeholder = isDisabling
          ? 'Explain why this rule is being disabled...'
          : 'Optional note for re-enabling this rule...';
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
          <h1 class="ds-workspace-header__title">Rule Management</h1>
          <div class="ds-workspace-header__actions">
            <ds-button variant="ghost" icon-only data-ux-rule-reload aria-label="Reload rules" title="Reload">
              ${RELOAD_ICON_SVG}
            </ds-button>
            ${ASK_AI_BUTTON_HTML}
          </div>
        </header>

        <div class="ux-rule-workspace" data-ux-rule-workspace data-detail-open="${Boolean(store.selectedRuleId)}" data-panel-open="${Boolean(store.selectedRuleId || store.selectedQualityCaseId)}">
          <div class="ux-rule-workspace__main">
            <div class="ux-rule-tabs-bar">
              <ds-tabs class="ux-rule-tabs" data-ux-rule-module-tabs value="${esc(store.ruleModuleTab || 'rules')}" label="Rule Management sections">
                <ds-tab slot="tab" value="rules">AI Rules</ds-tab>
                <ds-tab slot="tab" value="quality">AI Quality</ds-tab>
              </ds-tabs>
            </div>

            <div class="ux-rule-pane" data-ux-rule-pane="rules">
              <div class="ds-filter-bar ds-workspace-toolbar ux-rule-toolbar" role="toolbar" aria-label="AI rules controls" data-ux-rule-shell>
                <div class="ds-filter-bar__group">
                  <ds-input type="search" pill clearable value="${esc(searchQ)}" placeholder="Search code or rule..." data-ux-rule-search aria-label="Search AI rules"></ds-input>

                  <ds-select variant="filter" clearable data-ux-rule-type placeholder="Type" aria-label="Filter by rule type"></ds-select>

                  <ds-select variant="filter" clearable searchable search-placeholder="Search scenarios..." data-ux-rule-chart placeholder="Scenario" aria-label="Filter by scenario"></ds-select>

                  <ds-select variant="filter" clearable data-ux-rule-status placeholder="Status" aria-label="Filter by status"></ds-select>

                  <ds-button variant="ghost" size="sm" icon-only data-ds-filter-reset aria-label="Clear all filters" title="Clear all filters" hidden>
                    <ds-icon name="close" size="14"></ds-icon>
                  </ds-button>
                </div>
              </div>

              <div class="ux-rule-error-wrap" data-ux-rule-error-wrap hidden>
                <ds-callout tone="danger" class="ux-rule-error-callout">
                  <span slot="icon" aria-hidden="true">${ICON_ALERT_CIRCLE}</span>
                  Unable to load current AI rule states. Rule toggles are locked until data is refreshed.
                  <ds-button slot="action" variant="secondary" size="sm" data-ux-rule-retry>Retry</ds-button>
                </ds-callout>
              </div>

              <div class="ds-table-wrap ds-workspace-table ux-rule-table-wrap" tabindex="0" role="region" aria-label="AI rules table">
                <table class="ds-table ux-rule-table" data-ux-rule-table aria-label="AI rules">
                  <thead>
                    <tr>
                      <th>Rule</th>
                      <th>Type</th>
                      <th>Effect</th>
                      <th>Status</th>
                      <th>Updated</th>
                      <th class="ds-table__col-actions"></th>
                    </tr>
                  </thead>
                  <tbody data-ux-rule-tbody></tbody>
                </table>
              </div>
              ${renderWorkspacePaginationHtml({ attr: 'data-ux-rule-pagination', label: 'AI rules pagination' })}
            </div>

            <div class="ux-rule-pane" data-ux-rule-pane="quality" hidden></div>
          </div>

          <aside class="ux-rule-detail" data-ux-rule-detail aria-label="Rule details" hidden></aside>
          <aside class="ux-qual-drawer" data-ux-qual-drawer aria-label="Case quality evaluation" hidden></aside>
        </div>
      `;

      const tabsEl = sec.querySelector('[data-ux-rule-module-tabs]');
      tabsEl?.addEventListener('ds-change', (e) => {
        const nextTab = e.detail?.value === 'quality' ? 'quality' : 'rules';
        if (nextTab !== store.ruleModuleTab) {
          store.ruleModuleTab = nextTab;
          renderRuleRowsFn = renderRuleRows;
    syncModulePane();
        }
      });

      const reloadBtn = sec.querySelector('[data-ux-rule-reload]');
      reloadBtn?.addEventListener('click', triggerRuleReload);
      sec.querySelector('[data-ux-rule-retry]')?.addEventListener('click', triggerRuleReload);

      const searchEl = sec.querySelector('[data-ux-rule-search]');
      const typeEl = sec.querySelector('[data-ux-rule-type]');
      const chartEl = sec.querySelector('[data-ux-rule-chart]');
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
      chartEl?.addEventListener('ds-change', (e) => {
        chartFilter = e.detail?.value || 'all';
        rulePager.resetPage();
        renderRuleRows();
      });
      statusEl?.addEventListener('ds-change', (e) => {
        statusFilter = e.detail?.value || 'all';
        rulePager.resetPage();
        renderRuleRows();
      });
      sec.querySelector('[data-ux-rule-shell] [data-ds-filter-reset]')?.addEventListener('click', resetAllFilters);

      if (sec.dataset.ruleAgentWired !== 'true') {
        sec.dataset.ruleAgentWired = 'true';
        document.addEventListener('ux-agent-panel-opened', () => {
          if (store.activeNav !== 'rule-management' || (store.ruleModuleTab || 'rules') !== 'rules') return;
          if (!store.selectedRuleId) return;
          pausedRuleId = store.selectedRuleId;
          closeRuleDetail({ immediate: true, preserveSelection: true });
        });
        document.addEventListener('ux-agent-panel-closed', () => {
          if (store.activeNav !== 'rule-management' || (store.ruleModuleTab || 'rules') !== 'rules') {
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

    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-rule-type]'), RULE_TYPE_OPTIONS, typeFilter);
    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-rule-chart]'), CHART_FILTER_OPTIONS, chartFilter);
    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-rule-status]'), RULE_STATUS_OPTIONS, statusFilter);

    renderRuleRowsFn = renderRuleRows;
    syncModulePane();
    renderRuleRows();
    renderRuleDetail();
    bridge.syncAgentTriggers?.();
  };

  ctx.fn.renderRuleManagementView = renderRuleManagementView;
  ctx.fn.getDisabledChartRuleForCase = getDisabledChartRuleForCase;
  ctx.fn.openAppliedRulesModal = openAppliedRulesModal;
}
