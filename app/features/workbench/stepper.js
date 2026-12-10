import { esc } from '../../shared/formatters.js';
import { ICON_ALERT_CIRCLE, ICON_ALERT_TRIANGLE } from '../../data/icons.js';
import { KNIA_CHART_CATALOG } from '../../data/knia-catalog.js';
import { getTopConfidenceChartCode } from '../../shared/ratio-math.js';
import { STAGE_META } from '../../data/constants.js';

export function registerStepper(ctx) {
  const { bridge, dialogs, getCase, logActivity, openDialogSmooth, store } = ctx;

  const STEP_LABELS = ['Accident scenario', 'Validate evidence', 'Negotiation', 'Export'];

  const stepperEl = document.querySelector('[data-ux-stepper]');

  const stepperControlEl = stepperEl?.querySelector('[data-ux-stepper-control]');

  let lastStepperCaseId = null;

  const bannersEl = document.querySelector('[data-ux-banners]');

  const stepPanels = {
    1: document.querySelector('[data-ux-step-panel="1"]'),
    2: document.querySelector('[data-ux-step-panel="2"]'),
    3: document.querySelector('[data-ux-step-panel="3"]'),
    4: document.querySelector('[data-ux-step-panel="4"]'),
  };

  const getFurthestStep = (c) => {
    if (!c) return 1;
    if (store.furthestStepByCase[c.id] != null) return store.furthestStepByCase[c.id];
    if (c.isClosed) return 4;
    if (c.stage === 'agreed' || (c.versions && c.versions.length > 0)) return 3;
    return Math.max(1, store.activeStep || 1);
  };

  const syncStepperUI = (c) => {
    const isCaseSwitch = Boolean(c?.id && c.id !== lastStepperCaseId);
    if (stepperControlEl) {
      if (isCaseSwitch) stepperControlEl.instant = true;

      const lockedAfterReport = c.versions.length === 0 && !c.isClosed;
      const furthestStep = getFurthestStep(c);
      const activeId = String(store.activeStep || 1);

      stepperControlEl.active = activeId;
      stepperControlEl.steps = STEP_LABELS.map((label, idx) => {
        const s = idx + 1;
        const selected = s === (store.activeStep || 1);
        const locked = (s === 3 || s === 4) && lockedAfterReport;
        let done = false;
        if (s === 1 && (c.analysisDone || furthestStep >= 2 || store.activeStep >= 2) && Boolean(c.selectedChart) && c.stage !== 'undetermined') done = true;
        else if (s === 2 && c.versions.length > 0) done = true;
        else if (s === 3 && (c.stage === 'agreed' || c.stage === 'closed')) done = true;
        else if (s === 4 && c.isClosed) done = true;

        const status = selected ? 'current' : (done ? 'completed' : 'upcoming');
        const showCheck = status === 'completed' || (done && c.isClosed && selected);
        return {
          id: String(s),
          label,
          status,
          done,
          locked,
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

  const renderBanners = (c) => {
    if (!bannersEl) return;

    const parts = [];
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
    bannersEl.innerHTML = parts.join('');
    bannersEl.querySelector('[data-ux-reopen-case]')?.addEventListener('click', () => reopenCase(c));
    bannersEl.querySelector('[data-ux-go-step1]')?.addEventListener('click', () => selectStep(1));
  };

  const floatBarDockEl = document.querySelector('[data-ux-float-bar-dock]');

  const runningStepState = { 1: false, 2: false, 3: false };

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
    renderBanners(c);
    ctx.fn.renderVideoTimeline(c);
    if (stepNum === 1) ctx.fn.renderStep1(c, false);
    else if (stepNum === 2) ctx.fn.renderStep2(c);
    else if (stepNum === 3) ctx.fn.renderStep3(c);
    else if (stepNum === 4) ctx.fn.renderStep4(c);
    ctx.fn.renderFloatBar(c);
  };

  const selectStep = (stepNum) => {
    const c = getCase();
    if ((stepNum === 3 || stepNum === 4) && c && c.versions.length === 0 && !c.isClosed) return;
    const prevStep = store.activeStep;
    // Compare starts closed each time the scenario step is entered
    if (c && stepNum !== prevStep) delete store.compareOpenByCase[c.id];
    if (prevStep === 1 && stepNum !== 1 && (!c.analysisDone || runningStepState[1])) {
      runningStepState[1] = false;
      bridge.stopCaseAnalysis();
      if (analysingEl) delete analysingEl.dataset.renderedKey;
      if (stepNum >= 2 && c.selectedChart && c.stage !== 'undetermined') {
        c.analysisDone = true;
      }
    }
    if (prevStep === 2 && stepNum !== 2 && (c.evidenceAnalysedChart !== (c.selectedChart || 'KNIA-205') || runningStepState[2])) {
      runningStepState[2] = false;
      bridge.stopStep2Analysis?.();
      if (step2AnalysingEl) delete step2AnalysingEl.dataset.renderedKey;
    }
    if (prevStep === 3 && stepNum !== 3) {
      const ch = KNIA_CHART_CATALOG.find((x) => x.code === (c.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
      const sig = ctx.fn.getStep3Signature(ch, ctx.fn.getSelectedEvidenceList(c, ch));
      if (c.step3AnalysedKey !== sig || runningStepState[3]) {
        runningStepState[3] = false;
        bridge.stopStep3Analysis?.();
        if (step3AnalysingEl) delete step3AnalysingEl.dataset.renderedKey;
      }
    }
    if (prevStep !== stepNum) {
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
    if (stepNum >= 2 && c && c.stage !== 'undetermined') {
      if (!c.selectedChart) {
        const fallbackCode = getTopConfidenceChartCode(c) || 'KNIA-205';
        const fallbackCh = KNIA_CHART_CATALOG.find((x) => x.code === fallbackCode) || KNIA_CHART_CATALOG[0];
        if (fallbackCh) {
          c.selectedChart = fallbackCh.code;
          c.baseRatio = fallbackCh.baseRatio;
          c.baseInsuredPct = fallbackCh.insuredFault;
          c.baseOpponentPct = fallbackCh.counterpartyFault;
        }
      }
      c.analysisDone = true;
    }
    store.activeStep = stepNum;
    if (c?.id) store.furthestStepByCase[c.id] = Math.max(getFurthestStep(c), stepNum);
    syncStepperUI(c);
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
      selectStep(nextStep);
    } else {
      syncStepperUI(getCase());
    }
  });

  const reopenCase = (c) => {
    if (!c) return;
    c.isClosed = false;
    c.stage = c.versions.length ? 'negotiating' : 'pending_chart';
    logActivity(c.id, 'OTHER', `Reopened case (prev: ${c.closeReason || 'Mutual settlement'})`, 'Adjuster');
    ctx.fn.syncCaseClosedControls(c);
    ctx.fn.renderCaseQueueRows();
    renderBanners(c);
    selectStep(store.activeStep);
  };

  const openCaseWorkbench = (caseId, respectClosedPrompt = true) => {
    const c = getCase(caseId);
    if (!c) return;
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
    store.activeCaseId = c.id;
    store.activeConditionTarget = null;
    store.activeStep2EvidenceTag = null;
    store.evidenceDraft = null;
    ctx.fn.hideCondThumbTip();
    ctx.fn.closeStep1ReanalyseSheet({ discardDraft: true });
    bridge.setTimelineDraftMode?.(false);
    ctx.fn.clearTimelineRangeFocus(null, false);
    bridge.stopCaseAnalysis();
    bridge.stopStep2Analysis?.();
    bridge.stopStep3Analysis?.();
    ctx.fn.renderStageOverlay(null);
    ctx.fn.setActiveNavView('case-detail');
    ctx.state.syncAgentContextForView();
    ctx.fn.syncDetailSwitcherActiveState();
    ctx.fn.syncCaseClosedControls(c);
    const targetInitialSec = ctx.fn.isRawVideoState(c) ? 0 : 12.4;
    ctx.state.lastCam1RefSec = targetInitialSec;
    bridge.setVideoPlaying(false);
    const firstPresentCam = (c.videos || []).find((v) => v.present);
    bridge.setActiveCamera(String(firstPresentCam ? firstPresentCam.slot : 1));
    bridge.setScrubberValue(targetInitialSec);
    if (bridge.detailCaseIdEl) bridge.detailCaseIdEl.textContent = c.id;
    const stageInfo = STAGE_META[c.stage] || STAGE_META.pending_chart;

    const initialStep = !c.analysisDone ? 1 : (stageInfo.step || 1);
    if (analysingEl) delete analysingEl.dataset.renderedKey;
    if (step2AnalysingEl) delete step2AnalysingEl.dataset.renderedKey;
    if (step3AnalysingEl) delete step3AnalysingEl.dataset.renderedKey;
    selectStep(initialStep);
    requestAnimationFrame(bridge.syncVideoTabsThumb);
  };

  ctx.fn.stepPanels = stepPanels;
  ctx.fn.syncStepperUI = syncStepperUI;
  ctx.fn.renderBanners = renderBanners;
  ctx.fn.floatBarDockEl = floatBarDockEl;
  ctx.fn.runningStepState = runningStepState;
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
