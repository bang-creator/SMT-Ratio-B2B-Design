import { KNIA_CHART_CATALOG } from '../../data/knia-catalog.js';
import { buildCaseFacts, caseHasVideo } from '../../shared/case-facts.js';
import { caseHasFieldReportError } from '../../shared/field-report.js';
import { esc, isReducedMotionPreferred } from '../../shared/formatters.js';
import { computeNegotiatedRatio, getTopConfidenceChartCode } from '../../shared/ratio-math.js';

export function registerAutoMode(ctx) {
  const { getCase, logActivity, showUxToast, store } = ctx;

  store.autoRun = { active: false, caseId: null, timerId: 0 };

  const headerToggleEl = document.querySelector('[data-action="toggle-auto-mode"]');

  const clearAutoTimer = () => {
    if (store.autoRun.timerId) {
      window.clearTimeout(store.autoRun.timerId);
      store.autoRun.timerId = 0;
    }
  };

  const isAutoRunningForCase = (c = getCase()) =>
    Boolean(store.autoRun?.active && c && store.autoRun.caseId === c.id);

  const getGlimpseDelayMs = () => (isReducedMotionPreferred() ? 200 : 900);

  const syncAutoModeToggle = (c = getCase()) => {
    if (!headerToggleEl) return;
    const checked = isAutoRunningForCase(c);
    const disabled = Boolean(!c || c.isClosed);
    headerToggleEl.dataset.checked = String(checked);
    headerToggleEl.setAttribute('aria-checked', String(checked));
    headerToggleEl.disabled = disabled;
  };

  const stopAutoRun = (c = getCase(), { silent = false, error = '', tone = 'danger' } = {}) => {
    const prevCaseId = store.autoRun.caseId;
    clearAutoTimer();
    store.autoRun.active = false;
    store.autoRun.caseId = null;

    const activeCase = c || getCase(prevCaseId);
    syncAutoModeToggle(getCase());
    if (store.activeNav === 'case-detail' && activeCase && store.activeCaseId === activeCase.id) {
      ctx.fn.renderFloatBar?.(activeCase);
    }

    if (error) {
      showUxToast?.(esc(error), 4500, tone);
    } else if (!silent) {
      showUxToast?.('Auto mode stopped.', 2400, 'info');
    }
  };

  const onAutoStepReady = (c, stepNum) => {
    if (!isAutoRunningForCase(c) || store.activeNav !== 'case-detail' || store.activeStep !== stepNum) {
      return;
    }
    clearAutoTimer();

    if (stepNum === 1) {
      if (caseHasFieldReportError(c)) {
        c.autoHaltReason = 'report_error';
        stopAutoRun(c, {
          error: 'Auto mode stopped: Field report could not be read. Replace the report or continue with video.',
          tone: 'danger',
        });
        ctx.fn.renderBanners?.(c);
        return;
      }
      const disabledRule = ctx.fn.getDisabledChartRuleForCase?.(c);
      if (disabledRule) {
        stopAutoRun(c, {
          error: `Auto mode stopped: ${c.selectedChart} is blocked by disabled rule ${disabledRule.code}.`,
          tone: 'danger',
        });
        return;
      }
      if (c.stage === 'undetermined' && !c.lowMatchSimulation) {
        stopAutoRun(c, {
          error: 'Auto mode stopped: Analysis is paused and requires manual input in Step 1.',
          tone: 'danger',
        });
        return;
      }

      const topCode = getTopConfidenceChartCode(c) || c.selectedChart || 'KNIA-205';
      if (ctx.fn.areTopCandidateCriteriaAllUnknown?.(c, topCode)) {
        c.autoHaltReason = 'all_unknown';
        stopAutoRun(c, {
          error: 'Auto mode stopped: All criteria for the top accident case are Unknown. Review and select manually.',
          tone: 'warning',
        });
        ctx.fn.renderBanners?.(c);
        return;
      }
      const topDisabledRule = ctx.fn.getDisabledChartRuleForCase?.({ selectedChart: topCode });
      if (topDisabledRule) {
        stopAutoRun(c, {
          error: `Auto mode stopped: ${topCode} is blocked by disabled rule ${topDisabledRule.code}.`,
          tone: 'danger',
        });
        return;
      }

      ctx.fn.handleSelectChart?.(c, topCode, { forceExpand: true, preserveExpand: false });
      ctx.fn.renderFloatBar?.(c);

      store.autoRun.timerId = window.setTimeout(() => {
        store.autoRun.timerId = 0;
        if (!isAutoRunningForCase(c) || store.activeStep !== 1) return;
        ctx.fn.handleSelectChart?.(c, topCode, { forceExpand: true, goToStep2: true });
      }, getGlimpseDelayMs());
      return;
    }

    if (stepNum === 2) {
      const chart = KNIA_CHART_CATALOG.find((x) => x.code === (c.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
      const facts = buildCaseFacts(c, chart);
      const validFacts = facts.filter((f) => !f.hasConflict && f.status !== 'unmatched');

      if (facts.length > 0 && validFacts.length === 0) {
        stopAutoRun(c, {
          error: 'Auto mode stopped: Only unmatched facts found. Resolve at least one fact in Step 2 to continue.',
          tone: 'danger',
        });
        return;
      }

      if (!c.selectedFactMap) c.selectedFactMap = {};
      facts.forEach((f) => {
        const isSelectable = !f.hasConflict && f.status !== 'unmatched';
        c.selectedFactMap[`${chart.code}:${f.id}`] = isSelectable;
      });

      ctx.fn.renderStep2Body?.(c, chart, false);
      ctx.fn.renderFloatBar?.(c);

      store.autoRun.timerId = window.setTimeout(() => {
        store.autoRun.timerId = 0;
        if (!isAutoRunningForCase(c) || store.activeStep !== 2) return;
        const hasReport = c.versions.length > 0;
        const latest = hasReport ? c.versions[c.versions.length - 1] : null;
        const needConfirm = !hasReport || Boolean(latest && latest.chartCode !== chart.code);
        if (needConfirm) {
          c.interpretation = c.interpretation || (caseHasVideo(c)
            ? 'Corroborated synchronized video and field report proof bundle.'
            : 'Corroborated field-report case facts bundle.');
          const hasNegoActivity = c.versions.length > 0 && (c.factors || []).length > 0;
          ctx.fn.commitNewReportVersion?.(c, hasNegoActivity);
        } else {
          ctx.fn.selectStep?.(3);
        }
      }, getGlimpseDelayMs());
      return;
    }

    if (stepNum === 3) {
      (c.factors || []).forEach((f) => {
        if (!f.archivedUnder) f.status = 'agreed';
      });
      c.finalOverrideInsuredPct = null;

      ctx.fn.renderStep3Body?.(c, false);
      ctx.fn.renderFloatBar?.(c);

      store.autoRun.timerId = window.setTimeout(() => {
        store.autoRun.timerId = 0;
        if (!isAutoRunningForCase(c) || store.activeStep !== 3) return;
        c.stage = 'agreed';
        const nextCalc = computeNegotiatedRatio(c);
        logActivity(c.id, 'NEGO', `Auto mode settled final fault split at ${nextCalc.text}`, 'AI Auto');
        stopAutoRun(c, { silent: true });
        ctx.fn.renderCaseQueueRows?.();
        ctx.fn.selectStep?.(4);
      }, getGlimpseDelayMs());
    }
  };

  const startAutoRun = (c = getCase()) => {
    if (!c || c.isClosed) {
      syncAutoModeToggle(c);
      return;
    }
    if (store.activeStep === 4 && c.stage === 'agreed') {
      syncAutoModeToggle(c);
      showUxToast?.('Case is already at Step 4.', 2400, 'info');
      return;
    }
    const curStep = store.activeStep || 1;
    if (curStep === 1 || !c.analysisDone) {
      if (caseHasFieldReportError(c)) {
        c.autoHaltReason = 'report_error';
        syncAutoModeToggle(c);
        ctx.fn.renderBanners?.(c);
        showUxToast?.('Auto mode stopped: Field report could not be read. Replace the report or continue with video.', 4500, 'danger');
        return;
      }
      const disabledRule = ctx.fn.getDisabledChartRuleForCase?.(c);
      if (disabledRule) {
        syncAutoModeToggle(c);
        showUxToast?.(esc(`Auto mode stopped: ${c.selectedChart} is blocked by disabled rule ${disabledRule.code}.`), 4500, 'danger');
        return;
      }
      if (c.stage === 'undetermined' && !c.lowMatchSimulation) {
        syncAutoModeToggle(c);
        showUxToast?.('Auto mode stopped: Analysis is paused and requires manual input in Step 1.', 4500, 'danger');
        return;
      }
    }

    clearAutoTimer();
    store.autoRun = { active: true, caseId: c.id, timerId: 0 };
    syncAutoModeToggle(c);
    ctx.fn.renderFloatBar?.(c);

    if (curStep === 1) {
      if (ctx.fn.runningStepState?.[1]) return;
      if (ctx.fn.stoppedStepState?.[1] === c.id) {
        ctx.fn.renderStep1?.(c, true);
      } else if (!c.analysisDone) {
        ctx.fn.selectStep?.(1);
      } else {
        onAutoStepReady(c, 1);
      }
      return;
    }

    if (curStep === 2) {
      if (ctx.fn.runningStepState?.[2]) return;
      const ch = KNIA_CHART_CATALOG.find((x) => x.code === (c.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
      if (ctx.fn.stoppedStepState?.[2] === c.id) {
        ctx.fn.renderStep2?.(c, true);
      } else if (c.evidenceAnalysedChart !== ch.code) {
        ctx.fn.renderStep2?.(c);
      } else {
        onAutoStepReady(c, 2);
      }
      return;
    }

    if (curStep === 3) {
      if (ctx.fn.runningStepState?.[3]) return;
      if (c.versions.length === 0) {
        ctx.fn.selectStep?.(2);
      } else if (ctx.fn.stoppedStepState?.[3] === c.id) {
        ctx.fn.renderStep3?.(c, true);
      } else {
        onAutoStepReady(c, 3);
      }
      return;
    }

    if (curStep === 4 && c.stage !== 'agreed') {
      ctx.fn.selectStep?.(3);
    }
  };

  headerToggleEl?.addEventListener('click', () => {
    const c = getCase();
    if (!c || c.isClosed) return;
    if (isAutoRunningForCase(c)) {
      stopAutoRun(c);
    } else {
      startAutoRun(c);
    }
  });

  ctx.fn.isAutoRunningForCase = isAutoRunningForCase;
  ctx.fn.syncAutoModeToggle = syncAutoModeToggle;
  ctx.fn.startAutoRun = startAutoRun;
  ctx.fn.stopAutoRun = stopAutoRun;
  ctx.fn.onAutoStepReady = onAutoStepReady;
}
