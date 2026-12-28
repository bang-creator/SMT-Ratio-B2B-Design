import { draftAnalysisStep, isAnalysing, warnIfBusy } from './analysis-presence.js';
import { esc } from '../../shared/formatters.js';
import { ICON_ALERT_CIRCLE, ICON_ALERT_TRIANGLE } from '../../data/icons.js';
import { KNIA_CHART_CATALOG } from '../../data/knia-catalog.js';
import { STAGE_META } from '../../data/constants.js';
import { buildCaseFacts, needsFactChoice } from '../../shared/case-facts.js';

export function createWorkflowStepper(stepperControlEl, labels) {
  let lastStepperCaseId = null;
  return (c, activeStep, locks, running = s => isAnalysing(c, s), closed = c?.isClosed) => {
    const isCaseSwitch = Boolean(c?.id && c.id !== lastStepperCaseId);
    if (stepperControlEl) {
      if (isCaseSwitch) stepperControlEl.instant = true;

      stepperControlEl.active = String(activeStep);
      stepperControlEl.steps = labels.map((label, idx) => {
        const s = idx + 1;
        const selected = s === activeStep;
        const done = s < activeStep;
        const status = selected ? 'current' : (done ? 'completed' : 'upcoming');
        const showCheck = status === 'completed' || (closed && selected && s === labels.length);
        return {
          id: String(s),
          label,
          description: !selected && running(s) ? 'Analysing…' : '',
          status,
          done,
          locked: locks[idx].locked,
          lockReason: locks[idx].reason,
          showCheck,
        };
      });
    }

    if (isCaseSwitch) {
      lastStepperCaseId = c.id;
      if (stepperControlEl) {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (stepperControlEl) stepperControlEl.instant = false;
        }));
      }
    }
  };
}

export function registerStepper(ctx) {
  const { bridge, dialogs, getCase, logActivity, openDialogSmooth, showUxToast, store } = ctx;

  const STEP_LABELS = ['Accident case', 'Validate evidence', 'Negotiation', 'Export'];

  const stepperEl = document.querySelector('[data-ux-stepper]');
  const stepperControlEl = stepperEl?.querySelector('[data-ux-stepper-control]');
  const updateWorkflow = createWorkflowStepper(stepperControlEl, STEP_LABELS);

  const bannersEl = document.querySelector('[data-ux-banners]');

  const stepPanels = {
    1: document.querySelector('[data-ux-step-panel="1"]'),
    2: document.querySelector('[data-ux-step-panel="2"]'),
    3: document.querySelector('[data-ux-step-panel="3"]'),
    4: document.querySelector('[data-ux-step-panel="4"]'),
  };

  const runningStepState = { 1: false, 2: false, 3: false };
  const stoppedStepState = { 1: null, 2: null, 3: null };

  const stopCurrentAnalysis = (c = getCase()) => {
    const step = store.activeStep || 1;
    const wasAutoRunning = Boolean(ctx.fn.isAutoRunningForCase?.(c));
    const wasStepRunning = Boolean(runningStepState[step]);
    if (!c || (!wasAutoRunning && !wasStepRunning)) return;

    if (wasAutoRunning) {
      ctx.fn.stopAutoRun?.(c, { silent: true });
    }

    if (wasStepRunning) {
      runningStepState[step] = false;
      stoppedStepState[step] = c.id;
      if (step === 1) {
        bridge.stopCaseAnalysis({ markStopped: true });
        if (analysingEl) analysingEl.dataset.renderedKey = `${c.id}:stopped`;
      } else if (step === 2) {
        bridge.stopStep2Analysis?.({ markStopped: true });
        if (step2AnalysingEl) step2AnalysingEl.dataset.renderedKey = `${c.id}:${c.selectedChart || 'KNIA-205'}:stopped`;
      } else if (step === 3) {
        bridge.stopStep3Analysis?.({ markStopped: true });
        if (step3AnalysingEl) step3AnalysingEl.dataset.renderedKey = `${c.id}:stopped`;
      }
      ctx.fn.renderVideoTimeline?.(c);
      syncStepperUI(c);
      ctx.fn.renderFloatBar?.(c);
      showUxToast?.('Analysis stopped.', 2400, 'info');
    } else if (wasAutoRunning) {
      ctx.fn.renderFloatBar?.(c);
      showUxToast?.('Auto mode stopped.', 2400, 'info');
    }
  };

  const getStepLockInfo = (c) => {
    if (!c) {
      return STEP_LABELS.map((_, idx) => ({
        locked: idx > 0,
        reason: idx > 0 ? 'Select an accident case in Step 1 first' : '',
      }));
    }

    const disabledRule = ctx.fn.getDisabledChartRuleForCase?.(c);
    const isPaused = c.stage === 'undetermined';
    const isRunning1 = Boolean(runningStepState[1]) || c.stage === 'analyzing' || c.stage === 'pending_analysis';

    const step1Confirmed = Boolean(
      !disabledRule
      && !isPaused
      && c.analysisDone
      && c.selectedChart
      && ['pending_report', 'negotiating', 'agreed', 'closed'].includes(c.stage),
    );
    const latestVer = c.versions?.length ? c.versions[c.versions.length - 1] : null;
    const step2ChartStale = Boolean(step1Confirmed && latestVer && c.selectedChart && latestVer.chartCode !== c.selectedChart && !c.isClosed);
    const activeChart = KNIA_CHART_CATALOG.find((x) => x.code === (c.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
    const hasUnresolvedConflict = Boolean(
      step1Confirmed
      && !c.isClosed
      && buildCaseFacts(c, activeChart).some((f) => needsFactChoice(c, activeChart.code, f)),
    );
    const hasPendingOverride = Boolean(
      step1Confirmed
      && !c.isClosed
      && ctx.fn.hasStep2PendingOverride?.(c, activeChart.code),
    );
    const step2Confirmed = Boolean(
      step1Confirmed
      && !hasUnresolvedConflict
      && !hasPendingOverride
      && ((c.versions?.length > 0 && !step2ChartStale) || c.isClosed),
    );
    const step3Settled = Boolean(step2Confirmed && (c.stage === 'agreed' || c.isClosed));

    const step2Reason = disabledRule
      ? `Blocked by disabled rule ${disabledRule.code}`
      : isPaused
        ? 'Resolve paused analysis in Step 1 first'
        : isRunning1
          ? 'Wait for Step 1 analysis to finish'
          : 'Select an accident case in Step 1 first';

    const step3Reason = disabledRule
      ? `Blocked by disabled rule ${disabledRule.code}`
      : step2ChartStale
        ? 'Confirm updated accident case in Step 2 first'
        : !step1Confirmed
          ? step2Reason
          : hasPendingOverride
            ? 'Confirm your basis choice in Step 2 first'
            : hasUnresolvedConflict
              ? 'Resolve conflicting evidence in Step 2 first'
              : 'Confirm evidence report in Step 2 first';

    const step4Reason = disabledRule
      ? `Blocked by disabled rule ${disabledRule.code}`
      : !step1Confirmed
        ? step2Reason
        : !step2Confirmed
          ? step3Reason
          : 'Settle final fault split in Step 3 first';

    return [
      { locked: false, reason: '' },
      { locked: !step1Confirmed, reason: !step1Confirmed ? step2Reason : '' },
      { locked: !step2Confirmed, reason: !step2Confirmed ? step3Reason : '' },
      { locked: !step3Settled, reason: !step3Settled ? step4Reason : '' },
    ];
  };

  const detachAnalysisView = step => {
    const panel = [null, analysingEl, step2AnalysingEl, step3AnalysingEl][step];
    if (step === 1) bridge.stopCaseAnalysis();
    else if (step === 2) bridge.stopStep2Analysis?.();
    else if (step === 3) bridge.stopStep3Analysis?.();
    runningStepState[step] = false;
    if (panel) delete panel.dataset.renderedKey;
  };

  const syncStepperUI = (c) => {
    for (const step of [1, 2, 3]) {
      const panel = step === 1 ? analysingEl : step === 2 ? step2AnalysingEl : step3AnalysingEl;
      if (panel?.dataset.runDraft && panel.dataset.runDraft !== c?.versioning?.activeNodeId) {
        detachAnalysisView(step);
        delete panel.dataset.runDraft;
        stoppedStepState[step] = null;
      }
    }
    updateWorkflow(c, store.activeStep || 1, getStepLockInfo(c));
  };

  const renderBanners = (c) => {
    if (!bannersEl) return;

    const parts = [];
    const inactive = ctx.fn.inactiveDraft(c);
    if (inactive && !c.isClosed) {
      const active = c.versioning.drafts.find(d => d.id === c.versioning.activeDraftId);
      parts.push(`
        <ds-callout tone="info" title="${esc(inactive.label)} · View only" class="ux-callout">
          <div slot="action" class="ux-oos-callout__actions">
            ${active ? `<ds-button variant="ghost" data-open-active>Open ${esc(active.label)}</ds-button>` : ''}
            <ds-button variant="secondary" data-activate-draft>Set as active</ds-button>
          </div>
        </ds-callout>`);
    }
    if (c.isClosed && store.activeStep !== 4) {
      parts.push(`
        <ds-callout tone="warning" title="Closed (${esc(c.closeReason || 'Mutual settlement')}) · Read-only" class="ux-callout">
          <span slot="icon" aria-hidden="true">${ICON_ALERT_TRIANGLE}</span>
          <ds-button slot="action" variant="secondary" data-ux-reopen-case>Reopen case</ds-button>
        </ds-callout>
      `);
    }
    if (c.stage === 'undetermined' && store.activeStep !== 1) {
      parts.push(`
        <ds-callout tone="danger" title="Paused · ${esc(c.haltStage || 'Unclear lane marking')}" class="ux-callout">
          <span slot="icon" aria-hidden="true">${ICON_ALERT_CIRCLE}</span>
          <ds-button slot="action" variant="secondary" data-ux-go-step1>Resume in Step 1</ds-button>
        </ds-callout>
      `);
    }
    if (c.autoHaltReason === 'report_error') {
      const hasVid = Boolean(c.videos?.some((v) => v.present));
      parts.push(`
        <ds-callout tone="danger" title="Auto mode stopped · Field report unreadable" class="ux-callout">
          <span slot="icon" aria-hidden="true">${ICON_ALERT_CIRCLE}</span>
          ${esc(c.fieldReport?.errorMessage || 'Replace the unreadable field report or continue with valid camera clips.')}
          <div slot="action" class="ux-oos-callout__actions">
            <ds-button variant="secondary" data-ux-halt-replace-report>Replace report</ds-button>
            ${hasVid ? '<ds-button variant="primary" data-ux-halt-continue-video>Continue with video</ds-button>' : ''}
          </div>
        </ds-callout>
      `);
    } else if (c.autoHaltReason === 'all_unknown') {
      parts.push(`
        <ds-callout tone="warning" title="Auto mode stopped · All criteria Unknown" class="ux-callout">
          <span slot="icon" aria-hidden="true">${ICON_ALERT_TRIANGLE}</span>
          Top-ranked accident case lacks readable evidence from field report or video. Review and select an accident case manually.
        </ds-callout>
      `);
    }
    const disabledRule = ctx.fn.getDisabledChartRuleForCase?.(c);
    if (disabledRule) {
      parts.push(`
        <ds-callout tone="warning" title="Case outside current supported scope" class="ux-callout ux-oos-callout">
          <span slot="icon" aria-hidden="true">${ICON_ALERT_TRIANGLE}</span>
          Accident case ${esc(c.selectedChart)} belongs to disabled rule ${esc(disabledRule.code)}. Evidence review and fault calculation are locked.
          <div slot="action" class="ux-oos-callout__actions">
            <ds-button variant="secondary" data-ux-oos-back-chart>Back to accident case</ds-button>
            <ds-button variant="ghost" data-ux-oos-view-rules>View applied rules</ds-button>
          </div>
        </ds-callout>
      `);
    }
    bannersEl.innerHTML = parts.join('');
    bannersEl.querySelector('[data-activate-draft]')?.addEventListener('click', () => ctx.fn.setActiveDraft(c));
    bannersEl.querySelector('[data-open-active]')?.addEventListener('click', () => ctx.fn.selectVersionNode(c, c.versioning.activeDraftId));
    bannersEl.querySelector('[data-ux-reopen-case]')?.addEventListener('click', () => reopenCase(c));
    bannersEl.querySelector('[data-ux-go-step1]')?.addEventListener('click', () => selectStep(1));
    bannersEl.querySelector('[data-ux-halt-replace-report]')?.addEventListener('click', () => {
      ctx.state.openCaseEditModal?.(c.id);
    });
    bannersEl.querySelector('[data-ux-halt-continue-video]')?.addEventListener('click', () => {
      c.autoHaltReason = null;
      if (c.fieldReport?.status === 'error') {
        c.fieldReport = { ...c.fieldReport, status: 'dismissed' };
      }
      if (c.stage === 'undetermined') c.stage = 'pending_chart';
      renderBanners(c);
      ctx.fn.renderVideoTimeline?.(c);
      ctx.fn.startAutoRun?.(c);
    });
    bannersEl.querySelector('[data-ux-oos-back-chart]')?.addEventListener('click', () => {
      if (store.activeStep !== 1) selectStep(1);
      step1ChartsEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    bannersEl.querySelector('[data-ux-oos-view-rules]')?.addEventListener('click', () => {
      ctx.fn.openAppliedRulesModal?.(c.selectedChart);
    });
  };

  const floatBarDockEl = document.querySelector('[data-ux-float-bar-dock]');
  const step1WrapEl = document.querySelector('[data-ux-analysing-wrap]');
  const step1ChartsEl = document.querySelector('[data-ux-step1-charts]');
  const analysingEl = document.querySelector('[data-case-analysing]');
  const step2WrapEl = document.querySelector('[data-ux-step2-analysing-wrap]');
  const step2AnalysingEl = document.querySelector('[data-step2-analysing]');
  const step2BodyEl = document.querySelector('[data-ux-step2-body]');
  const step3WrapEl = document.querySelector('[data-ux-step3-analysing-wrap]');
  const step3AnalysingEl = document.querySelector('[data-step3-analysing]');
  const step3BodyEl = document.querySelector('[data-ux-step3-body]');

  const renderCurrentStepContent = (stepNum) => {
    const c = getCase();
    ctx.fn.ensureCaseVersioning?.(c);
    if (stepNum === 4 && c) {
      const vInfo = ctx.fn.getActiveVersionNode?.(c);
      if (vInfo?.isDraft && !vInfo.isReadOnly) c.step4AiGenerated = true;
    }
    ctx.fn.syncCaseClosedControls(c);
    renderBanners(c);
    ctx.fn.renderVideoTimeline(c);
    if (stepNum === 1) ctx.fn.renderStep1(c, false);
    else if (stepNum === 2) ctx.fn.renderStep2(c);
    else if (stepNum === 3) ctx.fn.renderStep3(c);
    else if (stepNum === 4) ctx.fn.renderStep4(c);
    ctx.fn.renderFloatBar(c);
    ctx.fn.syncActiveDraftFromCase?.(c);
    ctx.fn.syncHeaderVersionChip?.(c);
    ctx.fn.renderCaseHistoryDock?.(c);
  };

  const selectStep = (stepNum, { switchingDraft = false } = {}) => {
    const c = getCase();
    const locks = getStepLockInfo(c);
    const lockInfo = locks[stepNum - 1];
    if (lockInfo?.locked) {
      if (lockInfo.reason) showUxToast?.(esc(lockInfo.reason), 2600);
      syncStepperUI(c);
      return;
    }

    const prevStep = store.activeStep;
    if (!switchingDraft && c && !ctx.fn.inactiveDraft(c) && prevStep >= 1 && prevStep <= 3 && stepNum === prevStep + 1) {
      if (ctx.fn.forkBranchOnStepForward?.(c, prevStep)?.blocked) return syncStepperUI(c);
    }
    // Check the destination draft after the existing branch decision.
    if (c && !ctx.fn.inactiveDraft(c) && stepNum > prevStep && !isAnalysing(c, stepNum)) {
      const startsAnalysis = (stepNum === 2 && c.evidenceAnalysedChart !== c.selectedChart)
        || (stepNum === 3 && !c.step3AnalysedKey);
      if (startsAnalysis && warnIfBusy(ctx, c)) {
        syncStepperUI(c);
        return;
      }
    }
    if (c && stepNum !== prevStep) delete store.compareOpenByCase[c.id];
    // Only the current step owns the shared video overlay. Detach its view
    // on navigation while the draft clock keeps running independently.
    if (prevStep !== stepNum && runningStepState[prevStep]) detachAnalysisView(prevStep);
    if (prevStep !== stepNum) {
      if (prevStep in stoppedStepState) stoppedStepState[prevStep] = null;
      ctx.fn.hideCondThumbTip();
      if (store.evidenceDraft) {
        store.evidenceDraft = null;
        bridge.setTimelineDraftMode?.(false);
      }
      ctx.fn.closeStep1ReanalyseSheet({ discardDraft: false });
      store.activeStep2EvidenceTag = null;
      if (store.activeTimelineRange) {
        store.activeTimelineRange = null;
        bridge.setTimelineFocusRange?.(null);
      }
      if (store.activeConditionTarget) {
        store.activeConditionTarget = null;
        ctx.fn.renderStageOverlay(null);
      }
    }

    store.activeStep = stepNum;
    syncStepperUI(c);
    ctx.fn.syncAutoModeToggle?.(c);
    Object.entries(stepPanels).forEach(([k, panel]) => {
      if (panel) panel.hidden = Number(k) !== stepNum;
    });
    if (prevStep !== stepNum) {
      const primaryScrollEl = document.querySelector('.ds-detail-workspace--primary');
      if (primaryScrollEl) primaryScrollEl.scrollTop = 0;
    }
    renderCurrentStepContent(stepNum);
    if (prevStep !== stepNum) store.agentScopeDetached = false;
    ctx.fn.syncAgentWelcomePrompts(store.activeNav);
  };

  stepperControlEl?.addEventListener('ds-step-change', (e) => {
    const nextStep = Number(e.detail?.id);
    if (!nextStep) return;
    if (nextStep !== store.activeStep) {
      if (ctx.fn.isAutoRunningForCase?.(getCase())) {
        ctx.fn.stopAutoRun?.(getCase(), { silent: true });
      }
      if (nextStep > store.activeStep) {
        const c = getCase();
        syncStepperUI(c);
        ctx.fn.requestStepForward(c, nextStep, { fromStepper: true });
      } else {
        selectStep(nextStep);
      }
    } else {
      syncStepperUI(getCase());
    }
  });

  stepperControlEl?.addEventListener('ds-step-blocked', (e) => {
    const reason = e.detail?.reason || 'Complete previous step first';
    showUxToast?.(esc(reason), 2600);
  });

  const reopenCase = (c) => {
    if (!c) return;
    c.isClosed = false;
    c.stage = c.versions.length ? 'negotiating' : 'pending_chart';
    logActivity(c.id, 'OTHER', `Reopened case (prev: ${c.closeReason || 'Mutual settlement'})`, 'Adjuster');
    ctx.fn.syncCaseClosedControls(c);
    ctx.fn.renderCaseQueueRows();
    renderBanners(c);
    const locks = getStepLockInfo(c);
    const nextStep = locks[(store.activeStep || 1) - 1]?.locked ? (c.versions.length ? 3 : 1) : (store.activeStep || 1);
    selectStep(nextStep);
  };

  const openCaseWorkbench = (caseId, respectClosedPrompt = true) => {
    const c = getCase(caseId);
    if (!c) return;
    if (c.id !== caseId) {
      showUxToast('This case is no longer available.', 4000, 'info');
      return;
    }
    if (c.accessRevoked) {
      showUxToast('You no longer have access to this case.', 5200, 'warning');
      return;
    }
    if (respectClosedPrompt && c.isClosed) {
      const dlg = dialogs.closedEntry;
      if (dlg) {
        dlg.dataset.pendingCaseId = c.id;
        dlg.querySelector('[data-ux-closed-summary]').textContent = `${c.id} · ${c.plate} is closed. Open in read-only mode or reopen to edit.`;
        openDialogSmooth(dlg);
        return;
      }
    }
    delete store.compareOpenByCase[c.id];
    ctx.fn.ensureCaseVersioning?.(c);
    store.activeCaseId = c.id;
    store.activeConditionTarget = null;
    store.activeStep2EvidenceTag = null;
    store.evidenceDraft = null;
    ctx.fn.hideCondThumbTip();
    ctx.fn.closeStep1ReanalyseSheet({ discardDraft: true });
    bridge.setTimelineDraftMode?.(false);
    ctx.fn.clearTimelineRangeFocus(null, false);
    ctx.fn.stopAutoRun?.(null, { silent: true });
    runningStepState[1] = runningStepState[2] = runningStepState[3] = false;
    stoppedStepState[1] = stoppedStepState[2] = stoppedStepState[3] = null;
    bridge.stopCaseAnalysis();
    bridge.stopStep2Analysis?.();
    bridge.stopStep3Analysis?.();
    ctx.fn.renderStageOverlay(null);
    ctx.fn.setActiveNavView('case-detail');
    ctx.state.syncAgentContextForView();
    ctx.fn.syncCaseClosedControls(c);
    const targetInitialSec = ctx.fn.isRawVideoState(c) ? 0 : 12.4;
    ctx.state.lastCam1RefSec = targetInitialSec;
    bridge.setVideoPlaying(false);
    const firstPresentCam = (c.videos || []).find((v) => v.present);
    bridge.setActiveCamera(String(firstPresentCam ? firstPresentCam.slot : 1));
    bridge.setScrubberValue(targetInitialSec);
    if (bridge.detailCaseIdEl) bridge.detailCaseIdEl.textContent = c.id;

    if (ctx.fn.inactiveDraft(c) && c.versioning.activeDraftId) {
      ctx.fn.selectVersionNode(c, c.versioning.activeDraftId);
      return;
    }
    const locks = getStepLockInfo(c);
    const stageInfo = STAGE_META[c.stage] || STAGE_META.pending_chart;
    let initialStep = (!c.analysisDone || ctx.fn.getDisabledChartRuleForCase?.(c)) ? 1 : (stageInfo.step || 1);
    if (locks[initialStep - 1]?.locked) {
      initialStep = 1;
    }
    if (analysingEl) delete analysingEl.dataset.renderedKey;
    if (step2AnalysingEl) delete step2AnalysingEl.dataset.renderedKey;
    if (step3AnalysingEl) delete step3AnalysingEl.dataset.renderedKey;
    selectStep(draftAnalysisStep(c) || initialStep, { switchingDraft: true });
    ctx.fn.syncAutoModeToggle?.(c);
    ctx.fn.syncHeaderVersionChip?.(c);
    ctx.fn.renderCaseHistoryDock?.(c);
    requestAnimationFrame(bridge.syncVideoTabsThumb);
  };

  ctx.fn.stepPanels = stepPanels;
  ctx.fn.syncStepperUI = syncStepperUI;
  ctx.fn.renderBanners = renderBanners;
  ctx.fn.floatBarDockEl = floatBarDockEl;
  ctx.fn.runningStepState = runningStepState;
  ctx.fn.stoppedStepState = stoppedStepState;
  ctx.fn.stopCurrentAnalysis = stopCurrentAnalysis;
  ctx.fn.step1WrapEl = step1WrapEl;
  ctx.fn.step1ChartsEl = step1ChartsEl;
  ctx.fn.analysingEl = analysingEl;
  ctx.fn.step2WrapEl = step2WrapEl;
  ctx.fn.step2AnalysingEl = step2AnalysingEl;
  ctx.fn.step2BodyEl = step2BodyEl;
  ctx.fn.step3WrapEl = step3WrapEl;
  ctx.fn.step3AnalysingEl = step3AnalysingEl;
  ctx.fn.step3BodyEl = step3BodyEl;
  ctx.fn.selectStep = selectStep;
  ctx.fn.reopenCase = reopenCase;
  ctx.fn.openCaseWorkbench = openCaseWorkbench;
}
