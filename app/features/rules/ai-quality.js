import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import {
  ICON_ALERT_TRIANGLE,
  ICON_ARROW_RIGHT,
  ICON_CLOSE_SM,
  ICON_INFO_CIRCLE,
} from '../../data/icons.js';
import {
  QUALITY_ERROR_CAUSES,
  QUALITY_EVAL_META,
  QUALITY_RANGE_OPTIONS,
  QUALITY_STATUS_OPTIONS,
  QUALITY_TEAM_OPTIONS,
} from '../../data/seed-quality.js';
import { animatePushDrawer, esc, isReducedMotionPreferred, nowStamp } from '../../shared/formatters.js';
import {
  createTablePagination,
  renderWorkspacePaginationHtml,
} from '../../shared/table-pagination.js';

const CHART_FILTER_OPTIONS = [
  ['all', 'All scenarios'],
  ...KNIA_CHART_CATALOG.map((ch) => [ch.code, scenarioLabel(ch)]),
];

const QUALITY_FACTOR_OPTIONS = [
  ['accurate', 'Accurate'],
  ['minor_diff', 'Minor delta (<= 5%)'],
  ['mismatch', 'Mismatch'],
  ['undetermined', 'Undetermined'],
];

const RANGE_MAX_DAYS = {
  all: 30,
  '7d': 7,
  '90d': 90,
};

const shortStamp = () => nowStamp().replace(/:\d\d$/, '');

const getFactorEvalKey = (item) => {
  if (item.factorEval) return item.factorEval;
  if (item.outOfScope || item.undetermined) return 'undetermined';
  return item.factorMatch ? 'accurate' : 'mismatch';
};

export function registerAiQuality(ctx) {
  const {
    bridge,
    closeDialogSmooth,
    dialogs,
    logActivity,
    openDialogSmooth,
    showUxToast,
    store,
  } = ctx;

  let pendingNeedsReviewCaseId = null;
  let pausedQualityDraft = null;
  const drawerAnimState = { token: 0, panelAnim: null };
  let renderQualityDashboardFn = () => {};
  let renderQualityDrawerFn = () => {};

  ctx.fn.clearPausedQualityPanel = () => {
    pausedQualityDraft = null;
  };

  const qualityPager = createTablePagination({
    defaultPageSize: 10,
    onChange: () => renderQualityDashboardFn(),
  });

  let searchQ = '';
  let rangeFilter = 'all';
  let chartFilter = 'all';
  let statusFilter = 'all';
  let teamFilter = 'all';
  let ruleFilter = 'all';
  let activeKpiFilter = null;

  const hasNonDefaultFilters = () => Boolean(
    searchQ
    || rangeFilter !== 'all'
    || chartFilter !== 'all'
    || statusFilter !== 'all'
    || teamFilter !== 'all'
    || ruleFilter !== 'all'
    || activeKpiFilter !== null,
  );

  const renderDotStatusHtml = (label, dotTone = 'muted', strongLabel = false) => `
    <span class="ux-qual-status" data-tone="${esc(dotTone)}" data-strong="${Boolean(strongLabel)}">
      <span class="ux-qual-status__dot" aria-hidden="true"></span>
      <span class="ux-qual-status__label">${esc(label)}</span>
    </span>
  `;

  const formatChartCode = (code) => {
    if (!code || code === '—') return '—';
    return scenarioLabel(code);
  };

  const renderChartPairHtml = (item) => {
    const ai = formatChartCode(item.aiChart);
    const fin = item.finalChart;
    if (!fin) {
      return `
        <span class="ux-qual-chart-pair" data-state="pending">
          <code class="ux-mono">${esc(ai)}</code>
          <span class="ux-qual-chart-pair__arrow" aria-hidden="true">→</span>
          <span class="ux-qual-chart-pair__muted">Pending</span>
        </span>
      `;
    }
    if (fin === '—' || item.outOfScope) {
      return `
        <span class="ux-qual-chart-pair" data-state="oos">
          <code class="ux-mono">${esc(ai)}</code>
          <span class="ux-qual-chart-pair__arrow" aria-hidden="true">→</span>
          <span class="ux-qual-chart-pair__muted">—</span>
        </span>
      `;
    }
    const matched = item.aiChart === fin;
    return `
      <span class="ux-qual-chart-pair" data-state="${matched ? 'match' : 'diff'}">
        <code class="ux-mono">${esc(ai)}</code>
        <span class="ux-qual-chart-pair__arrow" aria-hidden="true">→</span>
        <code class="ux-mono ux-qual-chart-pair__final">${esc(formatChartCode(fin))}</code>
      </span>
    `;
  };

  const renderAiQualityPane = (paneEl) => {
    if (!paneEl) return;

    const allCases = Array.isArray(store.qualityCases) ? store.qualityCases : [];
    const rules = Array.isArray(store.rules) ? store.rules : [];
    const ruleOptions = [
      ['all', 'All AI rules'],
      ...rules.map((r) => [r.code, `${r.code} · ${r.name}`]),
    ];

    const resetAllFilters = () => {
      searchQ = '';
      rangeFilter = 'all';
      chartFilter = 'all';
      statusFilter = 'all';
      teamFilter = 'all';
      ruleFilter = 'all';
      activeKpiFilter = null;
      qualityPager.resetPage();

      const searchEl = paneEl.querySelector('[data-ux-qual-search]');
      const rangeEl = paneEl.querySelector('[data-ux-qual-range]');
      const chartEl = paneEl.querySelector('[data-ux-qual-chart]');
      const statusEl = paneEl.querySelector('[data-ux-qual-status]');
      const teamEl = paneEl.querySelector('[data-ux-qual-team]');
      const ruleEl = paneEl.querySelector('[data-ux-qual-rule]');
      if (searchEl) searchEl.value = '';
      if (rangeEl) rangeEl.value = '';
      if (chartEl) chartEl.value = '';
      if (statusEl) statusEl.value = '';
      if (teamEl) teamEl.value = '';
      if (ruleEl) ruleEl.value = '';
      queueMicrotask(renderDashboard);
    };

    const syncTableSelection = () => {
      paneEl.querySelectorAll('[data-ux-qual-tbody] tr[data-qual-row]').forEach((r) => {
        const active = r.dataset.qualId === store.selectedQualityCaseId;
        r.dataset.selected = String(active);
        r.setAttribute('aria-selected', String(active));
      });
    };

    const getDrawerEl = () => paneEl.closest('[data-ux-rule-workspace]')?.querySelector('[data-ux-qual-drawer]') || null;

    const captureDrawerDraft = (drawerEl, caseId) => ({
      caseId,
      factorEval: drawerEl.querySelector('[data-ux-qd-factor]')?.value || '',
      errorCauses: Array.from(drawerEl.querySelectorAll('[data-ux-qd-cause]'))
        .filter((cb) => cb.checked)
        .map((cb) => cb.value),
      otherCauseNote: String(drawerEl.querySelector('[data-ux-qd-other]')?.value || ''),
      note: String(drawerEl.querySelector('[data-ux-qd-note]')?.value || ''),
    });

    const closeQualityDrawer = ({ immediate = false, preserveSelection = false } = {}) => {
      const workspaceEl = paneEl.closest('[data-ux-rule-workspace]');
      if (!preserveSelection) {
        store.selectedQualityCaseId = null;
        syncTableSelection();
      }
      const drawerEl = getDrawerEl();
      if (!drawerEl) {
        ctx.fn.syncRuleWorkspacePanelOpen?.(false);
        return;
      }
      if (drawerEl.hidden) {
        ctx.fn.syncRuleWorkspacePanelOpen?.(false);
        drawerEl.dataset.open = 'false';
        drawerEl.innerHTML = '';
        return;
      }

      animatePushDrawer({
        workspaceEl,
        panelEl: drawerEl,
        open: false,
        immediate,
        animState: drawerAnimState,
        onAfterClose: () => {
          drawerEl.innerHTML = '';
        },
      });
    };

    ctx.fn.closeQualityDrawer = closeQualityDrawer;

    const renderDashboard = () => {
      const maxDays = RANGE_MAX_DAYS[rangeFilter] ?? 30;
      const baseFiltered = allCases.filter((item) => {
        if ((item.daysAgo ?? 0) > maxDays) return false;
        const matchesChart = chartFilter === 'all'
          || item.aiChart === chartFilter
          || item.finalChart === chartFilter;
        const matchesStatus = statusFilter === 'all' || item.evalStatus === statusFilter;
        const matchesTeam = teamFilter === 'all' || item.ownerTeam === teamFilter;
        const matchesRule = ruleFilter === 'all' || (item.ruleIds || []).includes(ruleFilter);
        const hay = `${item.id} ${item.aiChart} ${formatChartCode(item.aiChart)} ${item.finalChart || ''} ${item.finalChart ? formatChartCode(item.finalChart) : ''} ${item.ownerTeam} ${item.factorSummary} ${(item.ruleIds || []).join(' ')}`.toLowerCase();
        const matchesSearch = !searchQ || hay.includes(searchQ);
        return matchesChart && matchesStatus && matchesTeam && matchesRule && matchesSearch;
      });

      // Only confirmed in-scope cases form the accuracy denominator (outOfScope is excluded per UC-19).
      const confirmedInScope = baseFiltered.filter((c) => !c.outOfScope && Boolean(c.finalChart));
      const denom = confirmedInScope.length;
      const insufficientData = denom < 10;

      const chartCorrect = confirmedInScope.filter((c) => c.chartMatch).length;
      const factorCorrect = confirmedInScope.filter((c) => c.factorMatch).length;
      const sufficientEv = confirmedInScope.filter((c) => c.hasSufficientEvidence).length;
      const undeterminedCount = confirmedInScope.filter((c) => c.undetermined).length;
      const outOfScopeCount = baseFiltered.filter((c) => c.outOfScope).length;

      const kpiModels = [
        {
          key: 'chart_acc',
          label: 'Chart accuracy',
          num: chartCorrect,
          denom,
          insufficient: insufficientData,
          pct: denom > 0 ? Math.round((chartCorrect / denom) * 100) : 0,
          tone: 'accent',
          sub: insufficientData ? `${denom} confirmed (<10 min)` : `${chartCorrect} / ${denom} cases`,
        },
        {
          key: 'factor_acc',
          label: 'Factor / ratio accuracy',
          num: factorCorrect,
          denom,
          insufficient: insufficientData,
          pct: denom > 0 ? Math.round((factorCorrect / denom) * 100) : 0,
          tone: 'accent',
          sub: insufficientData ? `${denom} confirmed (<10 min)` : `${factorCorrect} / ${denom} cases`,
        },
        {
          key: 'evidence',
          label: 'Sufficient AI evidence',
          num: sufficientEv,
          denom,
          insufficient: insufficientData,
          pct: denom > 0 ? Math.round((sufficientEv / denom) * 100) : 0,
          tone: 'success',
          sub: insufficientData ? `${denom} confirmed (<10 min)` : `${sufficientEv} / ${denom} cases`,
        },
        {
          key: 'undetermined',
          label: 'Undetermined',
          num: undeterminedCount,
          denom,
          insufficient: insufficientData,
          pct: denom > 0 ? Math.round((undeterminedCount / denom) * 100) : 0,
          tone: 'warning',
          sub: insufficientData ? `${denom} confirmed (<10 min)` : `${undeterminedCount} / ${denom} cases`,
        },
        {
          key: 'out_of_scope',
          label: 'Out of scope',
          num: outOfScopeCount,
          denom: baseFiltered.length,
          insufficient: false,
          isCountOnly: true,
          pct: baseFiltered.length > 0 ? Math.round((outOfScopeCount / baseFiltered.length) * 100) : 0,
          tone: 'muted',
          sub: `${outOfScopeCount} / ${baseFiltered.length} excluded`,
        },
      ];

      const kpiWrap = paneEl.querySelector('[data-ux-qual-kpis]');
      if (kpiWrap) {
        kpiWrap.innerHTML = kpiModels.map((k) => {
          const isActive = activeKpiFilter === k.key;
          const mainVal = k.isCountOnly
            ? String(k.num)
            : (k.insufficient ? 'Insufficient' : `${k.pct}%`);
          return `
            <button
              type="button"
              class="ux-qual-kpi"
              data-ux-qual-kpi="${esc(k.key)}"
              data-tone="${esc(k.tone)}"
              data-active="${isActive}"
              data-insufficient="${Boolean(k.insufficient)}"
              data-count-only="${Boolean(k.isCountOnly)}"
              aria-pressed="${isActive}"
            >
              <span class="ux-qual-kpi__label">${esc(k.label)}</span>
              <div class="ux-qual-kpi__metric-row">
                <span class="ux-qual-kpi__val ux-num">${esc(mainVal)}</span>
                <span class="ux-qual-kpi__sub ux-num">${esc(k.sub)}</span>
              </div>
              ${k.isCountOnly ? '' : `
                <span class="ux-qual-kpi__meter" aria-hidden="true">
                  <span class="ux-qual-kpi__fill" data-ux-qual-kpi-fill="${k.insufficient ? 0 : k.pct}"></span>
                </span>
              `}
            </button>
          `;
        }).join('');

        kpiWrap.querySelectorAll('[data-ux-qual-kpi-fill]').forEach((fillEl) => {
          const pct = Math.max(0, Math.min(100, Number(fillEl.dataset.uxQualKpiFill) || 0));
          fillEl.style.setProperty('--kpi-pct', `${pct}%`);
        });

        kpiWrap.querySelectorAll('[data-ux-qual-kpi]').forEach((cardBtn) => {
          cardBtn.addEventListener('click', () => {
            const key = cardBtn.dataset.uxQualKpi;
            activeKpiFilter = activeKpiFilter === key ? null : key;
            qualityPager.resetPage();
            renderDashboard();
          });
        });
      }

      const tableCases = activeKpiFilter
        ? baseFiltered.filter((c) => {
          if (activeKpiFilter === 'out_of_scope') return c.outOfScope;
          if (c.outOfScope || !c.finalChart) return false;
          if (activeKpiFilter === 'chart_acc') return c.chartMatch;
          if (activeKpiFilter === 'factor_acc') return c.factorMatch;
          if (activeKpiFilter === 'evidence') return c.hasSufficientEvidence;
          if (activeKpiFilter === 'undetermined') return c.undetermined;
          return true;
        })
        : baseFiltered;

      const activeKpiModel = activeKpiFilter
        ? kpiModels.find((k) => k.key === activeKpiFilter)
        : null;
      const clearKpiBtn = paneEl.querySelector('[data-ux-qual-clear-kpi]');
      if (clearKpiBtn) {
        if (activeKpiModel) {
          clearKpiBtn.hidden = false;
          clearKpiBtn.innerHTML = `<span>Filtered: ${esc(activeKpiModel.label)}</span>${ICON_CLOSE_SM}`;
        } else {
          clearKpiBtn.hidden = true;
          clearKpiBtn.textContent = '';
        }
      }

      const resetBtn = paneEl.querySelector('[data-ux-qual-shell] [data-ds-filter-reset]');
      if (resetBtn) resetBtn.hidden = !hasNonDefaultFilters();

      const tbodyEl = paneEl.querySelector('[data-ux-qual-tbody]');
      if (!tbodyEl) return;

      const { pageItems } = qualityPager.paginate(tableCases, paneEl.querySelector('[data-ux-qual-pagination]'));

      if (tableCases.length === 0) {
        tbodyEl.innerHTML = `
          <tr class="ds-table__empty-row" data-ux-qual-empty>
            <td colspan="7" class="ds-table__empty-cell">
              <div class="ux-rule-empty">
                <p class="ux-rule-empty__title">No cases match the current quality filters</p>
                <ds-button variant="secondary" size="sm" data-ux-qual-empty-reset>Reset filters</ds-button>
              </div>
            </td>
          </tr>
        `;
        tbodyEl.querySelector('[data-ux-qual-empty-reset]')?.addEventListener('click', resetAllFilters);
        return;
      }

      tbodyEl.innerHTML = pageItems.map((item) => {
        const evalMeta = QUALITY_EVAL_META[item.evalStatus] || QUALITY_EVAL_META.unreviewed;
        const isSelected = store.selectedQualityCaseId === item.id;
        const inputHtml = item.hasSufficientInput
          ? `<span class="ux-qual-input-ok">${esc(item.inputLabel)}</span>`
          : renderDotStatusHtml(item.inputLabel, 'warning', true);
        return `
          <tr data-qual-row data-qual-id="${esc(item.id)}" data-selected="${isSelected}" tabindex="0" aria-selected="${isSelected}">
            <td><code class="ux-mono ux-qual-case-id">${esc(item.id)}</code></td>
            <td>${inputHtml}</td>
            <td>${renderChartPairHtml(item)}</td>
            <td><span class="ux-qual-factor-text">${esc(item.factorSummary)}</span></td>
            <td>${renderDotStatusHtml(evalMeta.label, evalMeta.dotTone, item.evalStatus === 'golden')}</td>
            <td><span class="ux-rule-updated-text ux-num">${esc(item.updatedAt)}</span></td>
            <td class="ds-table__col-actions">
              <span class="ux-rule-row-chev" aria-hidden="true">${ICON_ARROW_RIGHT}</span>
            </td>
          </tr>
        `;
      }).join('');

      const wireQualityReviewReasonModal = () => {
        const dlg = dialogs?.qualityReviewReason;
        if (!dlg || dlg.dataset.qrrWired === 'true') return;
        dlg.dataset.qrrWired = 'true';

        const formEl = dlg.querySelector('#ux-qrr-form');
        const reasonEl = dlg.querySelector('[data-ux-qrr-reason]');
        const errorEl = dlg.querySelector('[data-ux-qrr-error]');
        const confirmBtn = dlg.querySelector('[data-ux-qrr-confirm]');

        const syncValidation = ({ showIfMissing = false } = {}) => {
          const hasReason = Boolean(String(reasonEl?.value || '').trim());
          if (confirmBtn) confirmBtn.disabled = !hasReason;
          if (reasonEl) reasonEl.invalid = showIfMissing && !hasReason;
          if (errorEl) {
            errorEl.textContent = !hasReason && showIfMissing ? 'Enter a reason before moving this case.' : '';
            errorEl.hidden = !(showIfMissing && !hasReason);
          }
          return hasReason;
        };

        const resetModal = () => {
          pendingNeedsReviewCaseId = null;
          if (reasonEl) {
            reasonEl.invalid = false;
            reasonEl.value = '';
          }
          if (errorEl) {
            errorEl.textContent = '';
            errorEl.hidden = true;
          }
          if (confirmBtn) confirmBtn.disabled = true;
        };

        const onInput = () => syncValidation({ showIfMissing: false });
        reasonEl?.addEventListener('input', onInput);
        reasonEl?.addEventListener('ds-input', onInput);
        reasonEl?.addEventListener('focusout', () => {
          syncValidation({ showIfMissing: true });
        });

        formEl?.addEventListener('submit', (e) => {
          e.preventDefault();
          const item = (store.qualityCases || []).find((c) => c.id === pendingNeedsReviewCaseId);
          if (!item) return;

          if (!syncValidation({ showIfMissing: true })) {
            reasonEl?.focus?.();
            return;
          }

          const trimmed = String(reasonEl?.value || '').trim() || 'Prototype review note';
          const stamp = shortStamp();
          item.evalStatus = 'needs_review';
          item.reviewer = 'QA Lead';
          item.updatedAt = stamp;
          if (!Array.isArray(item.auditTrail)) item.auditTrail = [];
          item.auditTrail.unshift(`QA Lead · ${stamp} · Moved to Needs review · ${trimmed}`);
          logActivity?.(item.id, 'OTHER', `Moved quality case to Needs review · ${trimmed}`, 'QA Lead');

          closeDialogSmooth?.(dlg);
          renderDashboard();
          renderQualityDrawer();
          showUxToast?.(`<strong>${esc(item.id)}</strong> moved to <strong>Needs review</strong>.`);
        });

        dlg.addEventListener('ux-dialog-closed', resetModal);
      };

      const renderQualityDrawer = (draftOverride = null) => {
        const workspaceEl = paneEl.closest('[data-ux-rule-workspace]');
        const drawerEl = getDrawerEl();
        if (!drawerEl) return;

        const item = allCases.find((c) => c.id === store.selectedQualityCaseId);
        if (!item) {
          drawerAnimState.panelAnim?.cancel();
          drawerAnimState.panelAnim = null;
          if (workspaceEl) delete workspaceEl.dataset.panelAnimating;
          ctx.fn.syncRuleWorkspacePanelOpen?.(false);
          drawerEl.dataset.open = 'false';
          drawerEl.hidden = true;
          drawerEl.innerHTML = '';
          return;
        }

        const useDraft = Boolean(draftOverride && draftOverride.caseId === item.id);
        const wasAlreadyOpen = !drawerEl.hidden && drawerEl.dataset.open === 'true';
        const evalMeta = QUALITY_EVAL_META[item.evalStatus] || QUALITY_EVAL_META.unreviewed;
        const goldenLocked = !item.hasSufficientInput || !item.hasSufficientEvidence || Boolean(item.outOfScope);
        const factorKey = (useDraft && draftOverride.factorEval) ? draftOverride.factorEval : getFactorEvalKey(item);
        const activeCauses = (useDraft && Array.isArray(draftOverride.errorCauses))
          ? draftOverride.errorCauses
          : (Array.isArray(item.errorCauses) ? item.errorCauses : []);
        const otherCauseVal = (useDraft && typeof draftOverride.otherCauseNote === 'string')
          ? draftOverride.otherCauseNote
          : (item.otherCauseNote || '');
        const noteVal = (useDraft && typeof draftOverride.note === 'string')
          ? draftOverride.note
          : (item.note || '');
        const hasOtherCause = activeCauses.includes('Other');
        const clipsCount = Number(item.evidenceCount || 0);
        const clipsLabel = `${clipsCount} ${clipsCount === 1 ? 'clip' : 'clips'}`;

        const chartState = item.outOfScope
          ? { key: 'oos', text: 'Out of scope' }
          : !item.finalChart
            ? { key: 'pending', text: 'Pending confirmation' }
            : item.aiChart === item.finalChart
              ? { key: 'match', text: 'Matched' }
              : { key: 'diff', text: 'Chart mismatch' };

        const appliedRulesHtml = (item.ruleIds || []).length > 0
          ? item.ruleIds.map((code) => {
            const matchedRule = rules.find((r) => r.code === code);
            const label = matchedRule ? `${code} · ${matchedRule.name}` : code;
            return `<span class="ux-qual-rule-chip" title="${esc(label)}"><code class="ux-mono">${esc(code)}</code></span>`;
          }).join('')
          : '<span class="ux-qual-muted-text">No mapped sub-rules</span>';

        const missingSummary = Array.isArray(item.missingItems) && item.missingItems.length > 0
          ? item.missingItems.join(', ')
          : 'Missing required evidence angle';

        const auditEntries = Array.isArray(item.auditTrail) ? item.auditTrail : [];
        const auditHtml = auditEntries.length > 0
          ? auditEntries.slice(0, 3).map((entry) => `<li class="ux-qual-audit-item ux-num">${esc(entry)}</li>`).join('')
          : '<li class="ux-qual-audit-item ux-qual-audit-item--empty">No reviews yet.</li>';

        drawerEl.innerHTML = `
          <header class="ux-qual-drawer__head">
            <div class="ux-qual-drawer__title-group">
              <div class="ux-qual-drawer__title-row">
                <code class="ux-mono ux-qual-drawer__id">${esc(item.id)}</code>
                ${renderDotStatusHtml(evalMeta.label, evalMeta.dotTone, item.evalStatus === 'golden')}
              </div>
              <p class="ux-qual-drawer__meta ux-num">Run ${esc(item.runVersion)} · ${esc(item.ownerTeam)} · Updated ${esc(item.updatedAt)}</p>
            </div>
            <ds-button variant="ghost" icon-only data-ux-qd-close aria-label="Close evaluation drawer" title="Close (Esc)">
              ${ICON_CLOSE_SM}
            </ds-button>
          </header>

          <div class="ux-qual-drawer__body ds-scrollbar${wasAlreadyOpen ? ' ux-panel-swap' : ''}">
            <div class="ux-qual-drawer__stack">
              <div class="ux-qual-summary-group">
                <div class="ux-qual-context-card" aria-label="Read-only case context">
                <div class="ux-qual-preview">
                  ${item.thumb
    ? `<img class="ux-qual-preview__img" src="${esc(item.thumb)}" alt="Keyframe preview for ${esc(item.id)}" loading="lazy" />`
    : '<div class="ux-qual-preview__empty">No keyframe available</div>'}
                  <span class="ux-qual-preview__badge ux-num">KF ${esc(item.keyframeTime || '—')}</span>
                </div>

                <dl class="ux-qual-meta-list">
                  <div class="ux-qual-meta-row">
                    <dt>Input data</dt>
                    <dd>${item.hasSufficientInput
    ? `<span class="ux-qual-input-ok">${esc(item.inputLabel)}</span>`
    : renderDotStatusHtml(item.inputLabel, 'warning', true)}</dd>
                  </div>
                  <div class="ux-qual-meta-row">
                    <dt>Evidence</dt>
                    <dd class="ux-num">${esc(clipsLabel)} · ${item.hasSufficientEvidence ? 'Sufficient' : 'Insufficient'}</dd>
                  </div>
                  <div class="ux-qual-meta-row">
                    <dt>Reviewer</dt>
                    <dd>${esc(item.reviewer || '—')}</dd>
                  </div>
                  <div class="ux-qual-meta-row ux-qual-meta-row--stack">
                    <dt>Applied rules</dt>
                    <dd class="ux-qual-rule-chips">${appliedRulesHtml}</dd>
                  </div>
                </dl>
              </div>

              ${!item.hasSufficientInput ? `
                <div class="ux-qual-notice" data-tone="warning" role="status">
                  <span class="ux-qual-notice__icon" aria-hidden="true">${ICON_ALERT_TRIANGLE}</span>
                  <div class="ux-qual-notice__copy">
                    <p class="ux-qual-notice__title">Missing evidence</p>
                    <p class="ux-qual-notice__desc">${esc(missingSummary)}. Golden set marking is locked until input is complete.</p>
                  </div>
                </div>
              ` : ''}

              ${item.outOfScope ? `
                <div class="ux-qual-notice" data-tone="muted" role="status">
                  <span class="ux-qual-notice__icon" aria-hidden="true">${ICON_INFO_CIRCLE}</span>
                  <div class="ux-qual-notice__copy">
                    <p class="ux-qual-notice__title">Out of scope</p>
                    <p class="ux-qual-notice__desc">Excluded from accuracy KPIs. Golden set marking is disabled.</p>
                  </div>
                </div>
              ` : ''}

              <div class="ux-qual-compare-card" data-state="${esc(chartState.key)}">
                <div class="ux-qual-compare-card__top">
                  <span class="ux-qual-compare-card__label">Chart selection</span>
                  ${renderDotStatusHtml(chartState.text, chartState.key === 'match' ? 'success' : chartState.key === 'diff' ? 'warning' : 'muted')}
                </div>
                <div class="ux-qual-compare-card__body">
                  <div class="ux-qual-compare-card__charts">
                    <div class="ux-qual-compare-card__side">
                      <span class="ux-qual-compare-card__sub">AI output</span>
                      <code class="ux-mono ux-qual-compare-card__code">${esc(formatChartCode(item.aiChart))}</code>
                    </div>
                    <span class="ux-qual-chart-pair__arrow" aria-hidden="true">${ICON_ARROW_RIGHT}</span>
                    <div class="ux-qual-compare-card__side">
                      <span class="ux-qual-compare-card__sub">Final confirmed</span>
                      <code class="ux-mono ux-qual-compare-card__code ux-qual-compare-card__code--final">${esc(item.finalChart ? formatChartCode(item.finalChart) : 'Pending')}</code>
                    </div>
                  </div>
                  <div class="ux-qual-compare-card__factor">
                    <span class="ux-qual-compare-card__sub">Factors / Ratio</span>
                    <span>${esc(item.factorSummary)}</span>
                  </div>
                </div>
              </div>
              </div>

              <section class="ux-qual-eval-section" aria-label="Quality evaluation form">
                <h3 class="ux-qual-drawer__section-title">Evaluation</h3>

                <div class="ux-qual-field">
                  <label class="ux-label" for="ux-qd-factor">Factor &amp; ratio accuracy</label>
                  <ds-select id="ux-qd-factor" data-ux-qd-factor aria-label="Factor and ratio accuracy"></ds-select>
                </div>

                <div class="ux-qual-field">
                  <div class="ux-qual-field__head">
                    <span class="ux-label">Error causes</span>
                    <span class="ux-qual-field__opt">Optional</span>
                  </div>
                  <div class="ux-qual-causes" data-ux-qd-causes>
                    ${QUALITY_ERROR_CAUSES.map((cause) => {
    const checked = activeCauses.includes(cause);
    return `<ds-checkbox class="ux-qual-cause-cb" data-ux-qd-cause value="${esc(cause)}" ${checked ? 'checked' : ''}>${esc(cause)}</ds-checkbox>`;
  }).join('')}
                  </div>
                  <div class="ux-qual-other-wrap" data-ux-qd-other-wrap ${hasOtherCause ? '' : 'hidden'}>
                    <ds-input data-ux-qd-other placeholder="Specify other error cause..." value="${esc(otherCauseVal)}"></ds-input>
                  </div>
                </div>

                <div class="ux-qual-field">
                  <label class="ux-label" for="ux-qd-note">Evaluation note</label>
                  <ds-textarea id="ux-qd-note" data-ux-qd-note rows="3" placeholder="Add concise QA observations or rule feedback..."></ds-textarea>
                </div>
              </section>

              <div class="ux-qual-audit-block">
                <span class="ux-qual-audit-block__title">Audit trail</span>
                <ul class="ux-qual-audit-list">${auditHtml}</ul>
              </div>
            </div>
          </div>

          <footer class="ux-qual-drawer__footer">
            <div class="ux-qual-drawer__footer-bar">
              <ds-button variant="ghost" data-ux-qd-needs-review>Move to Needs review</ds-button>
              <div class="ux-qual-drawer__footer-right">
                <ds-button variant="secondary" data-ux-qd-golden ${goldenLocked ? 'disabled' : ''}>Mark as Golden set</ds-button>
                <ds-button variant="primary" data-ux-qd-save>Save review</ds-button>
              </div>
            </div>
            ${goldenLocked ? '<p class="ux-qual-lock-hint">Golden set locked: complete input &amp; in-scope required.</p>' : ''}
          </footer>
        `;

        if (!wasAlreadyOpen || drawerAnimState.panelAnim) {
          animatePushDrawer({
            workspaceEl,
            panelEl: drawerEl,
            open: true,
            animState: drawerAnimState,
          });
        } else {
          ctx.fn.syncRuleWorkspacePanelOpen?.(true);
          drawerEl.hidden = false;
          drawerEl.dataset.open = 'true';
        }

        const factorSelectEl = drawerEl.querySelector('[data-ux-qd-factor]');
        if (factorSelectEl) {
          factorSelectEl.options = QUALITY_FACTOR_OPTIONS.map(([value, label]) => ({ value, label }));
          factorSelectEl.value = factorKey;
        }

        const noteEl = drawerEl.querySelector('[data-ux-qd-note]');
        if (noteEl) noteEl.value = noteVal;

        const otherWrap = drawerEl.querySelector('[data-ux-qd-other-wrap]');
        const otherInput = drawerEl.querySelector('[data-ux-qd-other]');
        const causeBoxes = Array.from(drawerEl.querySelectorAll('[data-ux-qd-cause]'));
        causeBoxes.forEach((cb) => {
          cb.checked = activeCauses.includes(cb.value);
          cb.addEventListener('ds-change', () => {
            if (cb.value === 'Other' && otherWrap) {
              otherWrap.hidden = !cb.checked;
              if (cb.checked) otherInput?.focus?.();
            }
          });
        });

        const collectFormIntoItem = () => {
          const nextFactor = factorSelectEl?.value || factorKey;
          item.factorEval = nextFactor;
          item.factorMatch = nextFactor === 'accurate' || nextFactor === 'minor_diff';
          item.undetermined = nextFactor === 'undetermined';
          item.errorCauses = causeBoxes.filter((cb) => cb.checked).map((cb) => cb.value);
          item.otherCauseNote = String(otherInput?.value || '').trim();
          item.note = String(noteEl?.value || '').trim();
        };

        drawerEl.querySelector('[data-ux-qd-close]')?.addEventListener('click', () => closeQualityDrawer());

        drawerEl.querySelector('[data-ux-qd-save]')?.addEventListener('click', () => {
          collectFormIntoItem();
          const stamp = shortStamp();
          if (!item.outOfScope && item.evalStatus !== 'golden') {
            item.evalStatus = 'evaluated';
          }
          item.reviewer = 'QA Lead';
          item.updatedAt = stamp;
          if (!Array.isArray(item.auditTrail)) item.auditTrail = [];
          item.auditTrail.unshift(`QA Lead · ${stamp} · Saved evaluation (${item.runVersion})`);
          logActivity?.(item.id, 'OTHER', `Saved AI quality evaluation (${item.factorEval})`, 'QA Lead');
          renderDashboard();
          renderQualityDrawer();
          showUxToast?.(`Saved evaluation for <strong>${esc(item.id)}</strong>.`);
        });

        drawerEl.querySelector('[data-ux-qd-golden]')?.addEventListener('click', () => {
          if (goldenLocked) return;
          collectFormIntoItem();
          const stamp = shortStamp();
          item.evalStatus = 'golden';
          item.reviewer = 'QA Lead';
          item.updatedAt = stamp;
          if (!Array.isArray(item.auditTrail)) item.auditTrail = [];
          item.auditTrail.unshift(`QA Lead · ${stamp} · Marked Golden set (${item.runVersion})`);
          logActivity?.(item.id, 'OTHER', `Marked quality case as Golden set (${item.runVersion})`, 'QA Lead');
          renderDashboard();
          renderQualityDrawer();
          showUxToast?.(`<strong>${esc(item.id)}</strong> marked as <strong>Golden set</strong>.`);
        });

        drawerEl.querySelector('[data-ux-qd-needs-review]')?.addEventListener('click', () => {
          wireQualityReviewReasonModal();
          pendingNeedsReviewCaseId = item.id;
          const dlg = dialogs?.qualityReviewReason;
          if (!dlg) return;
          const subEl = dlg.querySelector('[data-ux-qrr-sub]');
          const reasonEl = dlg.querySelector('[data-ux-qrr-reason]');
          const errorEl = dlg.querySelector('[data-ux-qrr-error]');
          const confirmBtn = dlg.querySelector('[data-ux-qrr-confirm]');
          if (subEl) subEl.textContent = `${item.id} · Provide a short reason so the review queue knows what to inspect next.`;
          if (reasonEl) {
            reasonEl.invalid = false;
            reasonEl.value = '';
          }
          if (errorEl) {
            errorEl.textContent = '';
            errorEl.hidden = true;
          }
          if (confirmBtn) confirmBtn.disabled = true;
          openDialogSmooth?.(dlg);
          window.setTimeout(() => reasonEl?.focus?.(), 40);
        });
      };

      renderQualityDrawerFn = renderQualityDrawer;

      const pickRow = (caseId) => {
        if (!caseId) return;
        const drawerEl = getDrawerEl();
        if (store.selectedQualityCaseId === caseId && drawerEl && !drawerEl.hidden) {
          closeQualityDrawer();
          return;
        }
        pausedQualityDraft = null;
        ctx.fn.clearPausedRulePanel?.();
        bridge?.setAgentPanelOpen?.(false);
        store.selectedQualityCaseId = caseId;
        syncTableSelection();
        renderQualityDrawer();
      };

      tbodyEl.querySelectorAll('tr[data-qual-row]').forEach((row) => {
        row.addEventListener('click', () => pickRow(row.dataset.qualId));
        row.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          pickRow(row.dataset.qualId);
        });
      });

      const activeDrawerEl = getDrawerEl();
      if (store.selectedQualityCaseId && !pausedQualityDraft && (!activeDrawerEl || !activeDrawerEl.innerHTML)) {
        renderQualityDrawer();
      }
    };

    if (!paneEl.querySelector('[data-ux-qual-shell]')) {
      paneEl.innerHTML = `
        <div class="ds-filter-bar ds-workspace-toolbar ux-qual-toolbar" role="toolbar" aria-label="AI quality controls" data-ux-qual-shell>
          <div class="ds-filter-bar__group">
            <ds-input type="search" pill clearable value="${esc(searchQ)}" placeholder="Search case ID or scenario..." data-ux-qual-search aria-label="Search quality cases"></ds-input>

            <ds-select variant="filter" clearable data-ux-qual-range placeholder="Last 30 days" aria-label="Filter by date range"></ds-select>

            <ds-select variant="filter" clearable searchable search-placeholder="Search scenarios..." data-ux-qual-chart placeholder="Scenario" aria-label="Filter by scenario"></ds-select>

            <ds-select variant="filter" clearable data-ux-qual-status placeholder="Status" aria-label="Filter by evaluation status"></ds-select>

            <ds-select variant="filter" clearable data-ux-qual-team placeholder="Team" aria-label="Filter by owner or team"></ds-select>

            <ds-select variant="filter" clearable searchable search-placeholder="Search rule code..." data-ux-qual-rule placeholder="AI rule" aria-label="Filter by participating AI sub-rule"></ds-select>

            <ds-button variant="ghost" size="sm" icon-only data-ds-filter-reset aria-label="Reset filters to 30 days" title="Reset filters" hidden>
              <ds-icon name="close" size="14"></ds-icon>
            </ds-button>
          </div>

          <div class="ds-filter-bar__actions">
            <button type="button" class="ux-qual-kpi-pill" data-ux-qual-clear-kpi hidden></button>
            <ds-button variant="primary" data-ux-qual-export>Export</ds-button>
          </div>
        </div>

        <div class="ux-qual-kpis" data-ux-qual-kpis role="region" aria-label="AI quality KPIs"></div>

        <div class="ds-table-wrap ds-workspace-table ux-qual-table-wrap" tabindex="0" role="region" aria-label="AI quality cases table">
          <table class="ds-table ux-qual-table" data-ux-qual-table aria-label="AI quality cases">
            <thead>
              <tr>
                <th>Case</th>
                <th>Input</th>
                <th>AI → Final chart</th>
                <th>Factors / Ratio</th>
                <th>Evaluation</th>
                <th>Updated</th>
                <th class="ds-table__col-actions"></th>
              </tr>
            </thead>
            <tbody data-ux-qual-tbody></tbody>
          </table>
        </div>
        ${renderWorkspacePaginationHtml({ attr: 'data-ux-qual-pagination', label: 'AI quality cases pagination' })}
      `;

      qualityPager.bind(paneEl.querySelector('[data-ux-qual-pagination]'), paneEl.querySelector('.ux-qual-table-wrap'));
      paneEl.querySelector('[data-ux-qual-export]')?.addEventListener('click', () => {
        showUxToast?.('Exporting filtered AI Quality report (CSV / PDF)...');
      });
      paneEl.querySelector('[data-ux-qual-clear-kpi]')?.addEventListener('click', () => {
        activeKpiFilter = null;
        qualityPager.resetPage();
        renderDashboard();
      });

      if (paneEl.dataset.qualAgentWired !== 'true') {
        paneEl.dataset.qualAgentWired = 'true';
        document.addEventListener('ux-agent-panel-opened', () => {
          if (store.activeNav !== 'rule-management' || store.ruleModuleTab !== 'quality') return;
          if (!store.selectedQualityCaseId) return;
          const drawerEl = getDrawerEl();
          pausedQualityDraft = drawerEl && !drawerEl.hidden
            ? captureDrawerDraft(drawerEl, store.selectedQualityCaseId)
            : { caseId: store.selectedQualityCaseId };
          closeQualityDrawer({ immediate: true, preserveSelection: true });
        });
        document.addEventListener('ux-agent-panel-closed', () => {
          if (store.activeNav !== 'rule-management' || store.ruleModuleTab !== 'quality') {
            pausedQualityDraft = null;
            return;
          }
          if (!pausedQualityDraft) return;
          const draft = pausedQualityDraft;
          pausedQualityDraft = null;
          store.selectedQualityCaseId = draft.caseId;
          syncTableSelection();
          renderQualityDrawerFn(draft);
        });
      }

      if (paneEl.dataset.qualEscWired !== 'true') {
        paneEl.dataset.qualEscWired = 'true';
        document.addEventListener('keydown', (e) => {
          if (e.key !== 'Escape') return;
          if (dialogs?.qualityReviewReason?.open) return;
          const drawerEl = getDrawerEl();
          if (!drawerEl || drawerEl.hidden) return;
          closeQualityDrawer();
        });
      }

      const searchEl = paneEl.querySelector('[data-ux-qual-search]');
      const rangeEl = paneEl.querySelector('[data-ux-qual-range]');
      const chartEl = paneEl.querySelector('[data-ux-qual-chart]');
      const statusEl = paneEl.querySelector('[data-ux-qual-status]');
      const teamEl = paneEl.querySelector('[data-ux-qual-team]');
      const ruleEl = paneEl.querySelector('[data-ux-qual-rule]');

      searchEl?.addEventListener('input', (e) => {
        searchQ = (e.target.value || '').trim().toLowerCase();
        qualityPager.resetPage();
        renderDashboard();
      });
      rangeEl?.addEventListener('ds-change', (e) => {
        rangeFilter = e.detail?.value || 'all';
        qualityPager.resetPage();
        renderDashboard();
      });
      chartEl?.addEventListener('ds-change', (e) => {
        chartFilter = e.detail?.value || 'all';
        qualityPager.resetPage();
        renderDashboard();
      });
      statusEl?.addEventListener('ds-change', (e) => {
        statusFilter = e.detail?.value || 'all';
        qualityPager.resetPage();
        renderDashboard();
      });
      teamEl?.addEventListener('ds-change', (e) => {
        teamFilter = e.detail?.value || 'all';
        qualityPager.resetPage();
        renderDashboard();
      });
      ruleEl?.addEventListener('ds-change', (e) => {
        ruleFilter = e.detail?.value || 'all';
        qualityPager.resetPage();
        renderDashboard();
      });
      paneEl.querySelector('[data-ux-qual-shell] [data-ds-filter-reset]')?.addEventListener('click', resetAllFilters);
    }

    ctx.fn.setFilterSelectOptions(paneEl.querySelector('[data-ux-qual-range]'), QUALITY_RANGE_OPTIONS, rangeFilter);
    ctx.fn.setFilterSelectOptions(paneEl.querySelector('[data-ux-qual-chart]'), CHART_FILTER_OPTIONS, chartFilter);
    ctx.fn.setFilterSelectOptions(paneEl.querySelector('[data-ux-qual-status]'), QUALITY_STATUS_OPTIONS, statusFilter);
    ctx.fn.setFilterSelectOptions(paneEl.querySelector('[data-ux-qual-team]'), QUALITY_TEAM_OPTIONS, teamFilter);
    ctx.fn.setFilterSelectOptions(paneEl.querySelector('[data-ux-qual-rule]'), ruleOptions, ruleFilter);

    renderQualityDashboardFn = renderDashboard;
    renderDashboard();
  };

  ctx.fn.renderAiQualityPane = renderAiQualityPane;
}
