import { registerFloatBarMorph } from './float-bar-morph.js';
import { peerActivity } from '../../data/recent-changes.js';
import { requestAnalysisStop, warnIfBusy } from './analysis-presence.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import { computeNegotiatedRatio } from '../../shared/ratio-math.js';
import { ICON_ARROW_RIGHT, ICON_STOP_SM } from '../../data/icons.js';
import { buildCaseFacts, getSelectedFacts, needsFactChoice } from '../../shared/case-facts.js';
import { isReducedMotionPreferred, renderMiniSplitSvg } from '../../shared/formatters.js';

export function registerFloatBar(ctx) {
  registerFloatBarMorph(ctx);
  const { bridge, getCase, logActivity, store } = ctx;

  const floatBarCtrl = {
    mounted: false,
    initialized: false,
    lastCaseId: null,
    lastSig: '',
    barEl: null,
    dangerSlotEl: null,
    dangerBtnEl: null,
    contextEl: null,
    leadEl: null,
    pipsEl: null,
    ctaSlotEl: null,
    ctaBtnEl: null,
    ctaIconLeadEl: null,
    ctaIconTrailEl: null,
    liveEl: null,
    slots: null,
    anims: {
      bar: null,
      dangerSlot: null,
      ctaSlot: null,
      ctaBtn: null,
      lead: null,
      pips: null,
      ctaLead: null,
      ctaTrail: null,
    },
  };

  function ensureFloatBarMounted() {
    if (!ctx.fn.floatBarDockEl) return null;
    if (floatBarCtrl.mounted && ctx.fn.floatBarDockEl.contains(floatBarCtrl.barEl)) {
      return floatBarCtrl;
    }

    ctx.fn.floatBarDockEl.innerHTML = `
      <div class="ux-float-bar" role="region" aria-label="Step actions" data-ux-float-bar data-phase="idle" data-has-danger="false">
        <span class="ux-float-bar__danger-slot" data-ux-fab-danger-slot data-folded="true" aria-hidden="true">
          <ds-button variant="danger" pill class="ux-float-bar__danger" data-ux-fab-close disabled>Complete &amp; close</ds-button>
        </span>
        <span class="ux-float-bar__context ux-num" data-ux-fab-context>
          <span class="ux-float-bar__lead" data-ux-fab-lead data-has-content="false" aria-hidden="true"></span>
          <span class="ux-float-bar__morph" data-ux-fab-ctx-text></span>
          <span class="ux-float-bar__pips-slot" data-ux-fab-pips data-has-content="false" aria-hidden="true"></span>
          <span class="ux-float-bar__morph ux-float-bar__suffix" data-ux-fab-ctx-suffix data-has-content="false"></span>
        </span>
        <span class="ux-float-bar__cta-slot" data-ux-fab-cta-slot data-folded="false">
          <ds-button variant="accent" pill class="ux-float-bar__cta" data-ux-fab-primary>
            <span class="ux-float-bar__cta-icon ux-float-bar__cta-icon--lead" data-ux-fab-icon-lead data-has-content="false" aria-hidden="true"></span>
            <span class="ux-float-bar__morph" data-ux-fab-cta-label></span>
            <span class="ux-float-bar__cta-icon ux-float-bar__cta-icon--trail" data-ux-fab-icon-trail data-has-content="false" aria-hidden="true"></span>
          </ds-button>
        </span>
        <span class="ux-sr-only" role="status" aria-live="polite" data-ux-fab-live></span>
      </div>
    `;

    floatBarCtrl.barEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-float-bar]');
    floatBarCtrl.dangerSlotEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-danger-slot]');
    floatBarCtrl.dangerBtnEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-close]');
    floatBarCtrl.contextEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-context]');
    floatBarCtrl.leadEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-lead]');
    floatBarCtrl.pipsEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-pips]');
    floatBarCtrl.ctaSlotEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-cta-slot]');
    floatBarCtrl.ctaBtnEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-primary]');
    floatBarCtrl.ctaIconLeadEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-icon-lead]');
    floatBarCtrl.ctaIconTrailEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-icon-trail]');
    floatBarCtrl.liveEl = ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-live]');
    floatBarCtrl.slots = {
      ctxText: ctx.fn.createMorphSlot(ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-ctx-text]')),
      ctxSuffix: ctx.fn.createMorphSlot(ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-ctx-suffix]')),
      ctaLabel: ctx.fn.createMorphSlot(ctx.fn.floatBarDockEl.querySelector('[data-ux-fab-cta-label]')),
    };

    floatBarCtrl.dangerBtnEl?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (!btn || btn.disabled || floatBarCtrl.barEl?.dataset.phase === 'working') return;
      ctx.fn.openCloseCaseModal(getCase());
    });

    floatBarCtrl.ctaBtnEl?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (!btn || btn.disabled) return;
      const action = btn.dataset.fabAction;
      if (action === 'stop-analysis') {
        requestAnalysisStop(ctx, getCase());
        return;
      }
      if (floatBarCtrl.barEl?.dataset.phase === 'working') return;
      const curCase = getCase();
      if (!curCase) return;
      if (action === 'review-fact') return ctx.fn.reviewFact(curCase);
      if (action === 'rerun-stopped') {
        if (!curCase.videoChart && warnIfBusy(ctx, curCase)) return;
        const s = store.activeStep || 1;
        if (ctx.fn.stoppedStepState) ctx.fn.stoppedStepState[s] = null;
        if (s === 1) ctx.fn.renderStep1?.(curCase, true);
        else if (s === 2) ctx.fn.renderStep2?.(curCase, true);
        else if (s === 3) ctx.fn.renderStep3?.(curCase, true);
      } else if (action === 'ask-fix') {
        bridge.setAgentPanelOpen?.(true);
        ctx.fn.appendCustomAgentMsg('Resolve paused analysis using impact timestamp 00:12.4', curCase);
      } else if (['next2', 'next3', 'next4'].includes(action)) {
        requestStepForward(curCase, store.activeStep + 1);
      } else if (action === 'go-s2') {
        ctx.fn.selectStep(2);
      } else if (action === 'confirm-report') {
        ctx.fn.confirmStep4Report?.(curCase);
      } else if (action === 'new-report-version') {
        ctx.fn.createNewStep4ReportVersion?.(curCase);
      } else if (action === 'go-notice') {
        ctx.fn.goToStep4Notice?.(curCase);
      } else if (action === 'approve-notice') {
        ctx.fn.approveStep4Notice?.(curCase);
      } else if (action === 'send-notice') {
        if (ctx.fn.confirmStep4Notice) ctx.fn.confirmStep4Notice(curCase);
        else ctx.fn.sendStep4Notice?.(curCase);
      } else if (action === 'retry-send') {
        ctx.fn.retryStep4Notice?.(curCase);
      } else if (action === 'create-notice-update') {
        ctx.fn.createStep4NoticeUpdate?.(curCase);
      } else if (action === 'export-pdf') {
        if (ctx.fn.exportStep4Pdf) ctx.fn.exportStep4Pdf(curCase);
        else ctx.fn.openPdfPreviewModal(curCase, 'Case Dossier Export');
      }
    });

    floatBarCtrl.lastSig = '';
    floatBarCtrl.initialized = false;
    floatBarCtrl.mounted = true;
    return floatBarCtrl;
  }

  // Both entry points use the same CTA gates and confirmation before changing the draft.
  function requestStepForward(c, targetStep, { fromStepper = false } = {}) {
    const from = store.activeStep;
    const next = from + 1;
    if (ctx.fn.inactiveDraft(c)) return ctx.fn.selectStep(targetStep);
    const needsConfirmation = ctx.fn.needsStepReanalysis(c, from);
    if (needsConfirmation && ctx.fn.draftBusy(c)) return;
    if (fromStepper && !needsConfirmation) {
      ctx.fn.selectStep(targetStep);
      return;
    }

    const model = computeFloatBarModel(c);
    if (model.ctaDisabled || model.ctaAction !== `next${next}`) return;

    const advance = () => {
      if (getCase() !== c || store.activeStep !== from) return;
      if (next === 2) {
        ctx.fn.handleSelectChart(c, c.selectedChart, { forceExpand: true, goToStep2: true });
      } else if (next === 3) {
        const chart = KNIA_CHART_CATALOG.find((item) => item.code === c.selectedChart) || KNIA_CHART_CATALOG[0];
        ctx.fn.triggerStep2ToStep3(c, chart, { reanalysisConfirmed: needsConfirmation });
      } else if (next === 4) {
        const reason = ctx.fn.exportBlockReason?.(c);
        if (reason) return ctx.showUxToast(reason, 3200, 'info');
        if (!c.isClosed && c.stage !== 'agreed') {
          c.stage = 'agreed';
          const nextCalc = computeNegotiatedRatio(c);
          logActivity(c.id, 'NEGO', `Settled final fault split at ${nextCalc.text}`, 'Adjuster');
          ctx.fn.renderCaseQueueRows();
        }
        ctx.fn.selectStep(4);
      }
    };

    if (!needsConfirmation) return advance();
    const draftId = ctx.fn.getActiveVersionNode(c).node?.id;
    const changes = peerActivity.filter(event =>
      event.target === c.id && event.draftId === draftId && event.step === from
    ).slice(0, 3);
    ctx.fn.openRerunConfirmModal({
      changes,
      title: `Re-analyse Step ${next}?`,
      description: changes.length
        ? `Step ${from} changed. Results will open in a new draft.`
        : `Your changes will trigger a new analysis and create a new draft branch. Your previous version will be preserved.`,
      onConfirm: advance,
    });
  }

  function computeFloatBarModel(c) {
    const step = store.activeStep || 1;
    const selectedObj = KNIA_CHART_CATALOG.find((ch) => ch.code === c.selectedChart) || null;
    const activeChart = c.videoChart || selectedObj || KNIA_CHART_CATALOG[0];

    if (ctx.fn.runningStepState[step] || (ctx.fn.isAutoRunningForCase?.(c) && step < 4)) {
      return {
        phase: 'working',
        contextVisible: false,
        leadKey: '',
        leadTone: '',
        leadOur: 0,
        leadHtml: '',
        ctxText: '',
        contextTitle: '',
        pips: null,
        ctxSuffix: '',
        ctaVisible: true,
        ctaVariant: 'danger',
        ctaAction: 'stop-analysis',
        ctaDisabled: false,
        ctaLeadIconKey: 'stop',
        ctaLeadIconHtml: ICON_STOP_SM,
        ctaLabel: 'Stop',
        ctaTrailIconKey: '',
        ctaTrailIconHtml: '',
      };
    }

    if (step < 4 && ctx.fn.stoppedStepState?.[step] === c.id) {
      return {
        phase: 'idle',
        contextVisible: true,
        leadKey: 'dot',
        leadTone: 'warning',
        leadOur: 0,
        leadHtml: '<span class="ux-float-bar__dot" data-tone="warning"></span>',
        ctxText: 'Analysis stopped',
        contextTitle: '',
        pips: null,
        ctxSuffix: '',
        ctaVisible: true,
        ctaVariant: 'accent',
        ctaAction: 'rerun-stopped',
        ctaDisabled: Boolean(c.isClosed),
        ctaLeadIconKey: '',
        ctaLeadIconHtml: '',
        ctaLabel: 'Re-analyse',
        ctaTrailIconKey: '',
        ctaTrailIconHtml: '',
      };
    }

    if (step === 1) {
      const disabledRule = ctx.fn.getDisabledChartRuleForCase?.(c);
      if (disabledRule) {
        return {
          phase: 'idle',
          leadKey: 'dot',
          leadTone: 'warning',
          leadOur: 0,
          leadHtml: '<span class="ux-float-bar__dot" data-tone="warning"></span>',
          ctxText: 'Out of supported scope',
          contextTitle: `Rule ${disabledRule.code} for ${c.selectedChart} is disabled`,
          pips: null,
          ctxSuffix: '',
          ctaVisible: true,
          ctaAction: '',
          ctaDisabled: true,
          ctaLeadIconKey: '',
          ctaLeadIconHtml: '',
          ctaLabel: 'Locked',
          ctaTrailIconKey: '',
          ctaTrailIconHtml: '',
        };
      }
      const isPaused = c.stage === 'undetermined' && !c.lowMatchSimulation;
      if (isPaused) {
        return {
          phase: 'idle',
          leadKey: 'dot',
          leadTone: 'warning',
          leadOur: 0,
          leadHtml: '<span class="ux-float-bar__dot" data-tone="warning"></span>',
          ctxText: 'Paused · Needs input',
          contextTitle: '',
          pips: null,
          ctxSuffix: '',
          ctaVisible: true,
          ctaAction: 'ask-fix',
          ctaDisabled: false,
          ctaLeadIconKey: '',
          ctaLeadIconHtml: '',
          ctaLabel: 'Ask AI',
          ctaTrailIconKey: '',
          ctaTrailIconHtml: '',
        };
      }
      const dotTone = selectedObj ? 'default' : 'warning';
      const contextText = selectedObj ? scenarioLabel(selectedObj) : 'Select scenario';
      return {
        phase: 'idle',
        leadKey: 'dot',
        leadTone: dotTone,
        leadOur: 0,
        leadHtml: `<span class="ux-float-bar__dot" data-tone="${dotTone}"></span>`,
        ctxText: contextText,
        contextVisible: true,
        contextTitle: selectedObj ? `${scenarioLabel(selectedObj)} · ${selectedObj.title}` : '',
        pips: null,
        ctxSuffix: '',
        ctaVisible: true,
        ctaAction: 'next2',
        ctaDisabled: !selectedObj,
        ctaLeadIconKey: '',
        ctaLeadIconHtml: '',
        ctaLabel: 'Select',
        ctaTrailIconKey: 'arrow',
        ctaTrailIconHtml: ICON_ARROW_RIGHT,
      };
    }

    if (step === 2) {
      const facts = buildCaseFacts(c, activeChart);
      const selectedFacts = getSelectedFacts(c, activeChart);
      const totalInputs = facts.length;
      const selectedInputs = selectedFacts.length;
      const unresolvedCount = facts.filter((f) => needsFactChoice(c, activeChart.code, f)).length;
      const hasPendingOverride = Boolean(ctx.fn.hasStep2PendingOverride?.(c, activeChart.code));
      const conflictBlocked = !c.isClosed && (unresolvedCount > 0 || hasPendingOverride);
      const hasReport = c.versions.length > 0;
      const latest = hasReport ? c.versions[c.versions.length - 1] : null;
      const needConfirm = !hasReport || Boolean(latest && latest.chartCode !== activeChart.code);
      const noEvidenceSelected = totalInputs > 0 && selectedInputs === 0;
      const review = conflictBlocked && Boolean(c.videoChart && ctx.fn.reviewFact);
      const actionDisabled = (c.isClosed && needConfirm) || noEvidenceSelected || conflictBlocked;
      const showWarnDot = noEvidenceSelected || conflictBlocked;
      const clarify = ctx.fn.needsClarification?.(c);
      const selectable = c.videoChart ? facts.filter(f => !f.empty).length : 0;
      const showSelection = selectable > 0 && !showWarnDot;
      const selectionPct = showSelection ? 100 * selectedInputs / selectable : 0;
      const ctxText = conflictBlocked
        ? (hasPendingOverride ? 'Confirm choice first' : 'Resolve conflict first')
        : (noEvidenceSelected ? (unresolvedCount > 0 ? 'Resolve & select ≥1' : 'Select ≥1 fact') : showSelection ? `${selectedInputs}/${selectable} selected` : 'Case facts');
      return {
        phase: 'idle',
        leadKey: showWarnDot ? 'dot' : showSelection ? 'split' : '',
        leadTone: showWarnDot ? 'warning' : '',
        leadOur: selectionPct,
        leadHtml: showWarnDot ? '<span class="ux-float-bar__dot" data-tone="warning"></span>' : showSelection ? renderMiniSplitSvg(selectionPct) : '',
        ctxText: review ? (hasPendingOverride ? 'Confirm your choice' : 'Video and statement disagree') : ctxText,
        contextTitle: showSelection ? `${selectedInputs} of ${selectable} available facts selected` : '',
        pips: !c.videoChart && !showWarnDot && totalInputs > 0 && totalInputs <= 20 ? { total: totalInputs, active: selectedInputs } : null,
        ctxSuffix: c.videoChart ? '' : `${selectedInputs}/${totalInputs}`,
        ctaVisible: true,
        ctaAction: review ? 'review-fact' : 'next3',
        ctaDisabled: !review && actionDisabled,
        ctaLeadIconKey: '',
        ctaLeadIconHtml: '',
        ctaLabel: review ? 'Review fact' : clarify ? 'Clarify' : 'Negotiation',
        ctaTrailIconKey: 'arrow',
        ctaTrailIconHtml: ICON_ARROW_RIGHT,
      };
    }

    if (step === 3) {
      const locked = c.versions.length === 0 && !c.isClosed;
      if (locked) {
        return {
          phase: 'idle',
          leadKey: 'dot',
          leadTone: 'warning',
          leadOur: 0,
          leadHtml: '<span class="ux-float-bar__dot" data-tone="warning"></span>',
          ctxText: 'Validate evidence first',
          contextTitle: '',
          pips: null,
          ctxSuffix: '',
          ctaVisible: true,
          ctaAction: 'go-s2',
          ctaDisabled: false,
          ctaLeadIconKey: '',
          ctaLeadIconHtml: '',
          ctaLabel: 'Validate evidence',
          ctaTrailIconKey: 'arrow',
          ctaTrailIconHtml: ICON_ARROW_RIGHT,
        };
      }
      const calc = computeNegotiatedRatio(c);
      const blocked = ctx.fn.exportBlockReason?.(c);
      return {
        phase: 'idle',
        leadKey: 'split',
        leadTone: '',
        leadOur: calc.finalOur,
        leadHtml: renderMiniSplitSvg(calc.finalOur),
        ctxText: `${blocked ? 'Current' : 'Final'} ${calc.text}`,
        contextTitle: blocked || '',
        pips: null,
        ctxSuffix: '',
        ctaVisible: true,
        ctaAction: 'next4',
        ctaDisabled: Boolean(blocked),
        ctaLeadIconKey: '',
        ctaLeadIconHtml: '',
        ctaLabel: 'Export',
        ctaTrailIconKey: 'arrow',
        ctaTrailIconHtml: ICON_ARROW_RIGHT,
      };
    }

    const calc = computeNegotiatedRatio(c);
    const vInfo = ctx.fn.getActiveVersionNode?.(c);
    const reportStatus = vInfo
      ? (vInfo.isConfirmed
        ? (c.exportState?.reportStatus === 'stale' ? 'stale' : (c.exportState?.reportStatus === 'draft' ? 'draft' : 'confirmed'))
        : (c.exportState?.reportStatus === 'stale' ? 'stale' : 'draft'))
      : (c.exportState?.reportStatus || (c.isClosed ? 'confirmed' : 'draft'));
    const activeTab = c.exportState?.activeTab || 'report';
    const noticeStatus = c.exportState?.notice?.status || 'draft';
    const noticeAction = noticeStatus === 'failed'
      ? { action: 'retry-send', label: 'Retry Kakao', ctxPrefix: 'Needs attention', tone: 'warning', leadIcon: '', leadKey: '' }
      : noticeStatus === 'sent'
        ? { action: 'create-notice-update', label: 'Create update', ctxPrefix: 'Sent', tone: '', leadIcon: '', leadKey: '' }
        : { action: 'send-notice', label: 'Send notice', ctxPrefix: noticeStatus === 'approved' ? 'Approved' : 'Ready', tone: '', leadIcon: '', leadKey: '' };
    const step4Action = c.videoChart && reportStatus === 'confirmed'
      ? { action: 'export-pdf', label: 'Export PDF', leadIcon: '', leadKey: '' }
      : reportStatus === 'confirmed'
      ? (activeTab === 'notice'
        ? noticeAction
        : { action: 'go-notice', label: 'Next', ctxPrefix: 'Confirmed', tone: '', leadIcon: '', leadKey: '', trailKey: 'arrow', trailIcon: ICON_ARROW_RIGHT })
      : reportStatus === 'stale'
        ? { action: 'new-report-version', label: 'New report version', ctxPrefix: 'Needs review', tone: 'warning', leadIcon: '', leadKey: '' }
        : { action: 'confirm-report', label: 'Confirm report', ctxPrefix: 'Draft', tone: '', leadIcon: '', leadKey: '' };

    const editing = ['confirm-report', 'send-notice'].includes(step4Action.action)
      ? ctx.fn.stepPanels[4]?.querySelector(`ds-tab-panel[value="${activeTab}"] [data-peer-focus]`)
      : null;
    return {
      phase: 'idle',
      contextVisible: Boolean(editing),
      leadKey: '',
      leadTone: '',
      leadOur: calc.finalOur,
      leadHtml: '',
      ctxText: editing?.title || '',
      contextTitle: '',
      pips: null,
      ctxSuffix: '',
      ctaVisible: true,
      ctaAction: step4Action.action,
      ctaDisabled: Boolean(editing || (c.isClosed && reportStatus !== 'confirmed')),
      ctaLeadIconKey: step4Action.leadKey,
      ctaLeadIconHtml: step4Action.leadIcon,
      ctaLabel: step4Action.label,
      ctaTrailIconKey: step4Action.trailKey || '',
      ctaTrailIconHtml: step4Action.trailIcon || '',
    };
  }

  function renderFloatBar(c) {
    if (!ctx.fn.floatBarDockEl || !c) return;
    const isAutoRunning = Boolean(ctx.fn.isAutoRunningForCase?.(c));
    ctx.fn.floatBarDockEl.hidden = Boolean(ctx.fn.inactiveDraft(c));
    if (ctx.fn.floatBarDockEl.hidden) return;

    const ctrl = ensureFloatBarMounted();
    if (!ctrl || !ctrl.barEl) return;

    const model = computeFloatBarModel(c);
    const dangerVisible = (store.activeStep || 1) >= 2 && !c.isClosed && model.phase !== 'working';
    const contextVisible = model.contextVisible !== false;
    const sig = JSON.stringify([
      c.id,
      isAutoRunning,
      dangerVisible,
      contextVisible,
      model.phase,
      model.leadKey,
      model.leadTone,
      model.leadOur,
      model.ctxText,
      model.contextTitle,
      model.pips ? `${model.pips.active}/${model.pips.total}` : '',
      model.ctxSuffix,
      model.ctaVisible,
      model.ctaVariant || 'accent',
      model.ctaAction,
      model.ctaDisabled,
      model.ctaLeadIconKey,
      model.ctaLabel,
      model.ctaTrailIconKey,
    ]);
    if (sig === ctrl.lastSig) return;

    const { barEl, dangerSlotEl, dangerBtnEl, contextEl, leadEl, pipsEl, ctaSlotEl, ctaBtnEl, ctaIconLeadEl, ctaIconTrailEl, liveEl, slots } = ctrl;
    const animate = !isReducedMotionPreferred()
      && ctrl.initialized
      && ctrl.lastCaseId === c.id
      && barEl.getBoundingClientRect().width > 0;

    let pre = null;
    if (animate) {
      const barStyle = getComputedStyle(barEl);
      pre = {
        barW: barEl.getBoundingClientRect().width,
        padL: barStyle.paddingLeft,
        padR: barStyle.paddingRight,
        gap: barStyle.columnGap,
        dangerSlotW: dangerSlotEl ? dangerSlotEl.getBoundingClientRect().width : 0,
        dangerSlotOp: dangerSlotEl ? (parseFloat(getComputedStyle(dangerSlotEl).opacity) || 0) : 0,
        dangerVisible: dangerSlotEl ? dangerSlotEl.dataset.folded !== 'true' : false,
        ctaSlotW: ctaSlotEl.getBoundingClientRect().width,
        ctaSlotOp: parseFloat(getComputedStyle(ctaSlotEl).opacity) || 0,
        ctaVisible: ctaSlotEl.dataset.folded !== 'true',
        ctaW: ctaBtnEl.getBoundingClientRect().width,
        leadW: leadEl.getBoundingClientRect().width,
        pipsW: pipsEl.getBoundingClientRect().width,
        pipsOp: parseFloat(getComputedStyle(pipsEl).opacity) || 0,
        pipsVisible: pipsEl.dataset.hasContent === 'true',
        ctaLeadW: ctaIconLeadEl.getBoundingClientRect().width,
        ctaTrailW: ctaIconTrailEl.getBoundingClientRect().width,
      };
      for (const k of Object.keys(ctrl.anims)) {
        ctrl.anims[k] = ctx.fn.cancelAnim(ctrl.anims[k]);
      }
    }

    barEl.dataset.phase = model.phase;
    barEl.dataset.hasDanger = String(dangerVisible);
    barEl.dataset.hasContext = String(contextVisible);
    barEl.removeAttribute('aria-busy');

    if (dangerSlotEl && dangerBtnEl) {
      dangerSlotEl.dataset.folded = String(!dangerVisible);
      dangerSlotEl.setAttribute('aria-hidden', String(!dangerVisible));
      dangerBtnEl.disabled = !dangerVisible;
    }

    if (model.contextTitle) {
      contextEl.setAttribute('title', model.contextTitle);
    } else {
      contextEl.removeAttribute('title');
    }

    ctx.fn.updateIconSlotDom(leadEl, model.leadKey, model.leadHtml, {
      animate,
      inPlaceCheck: (el) => {
        if (model.leadKey === 'dot') {
          const dot = el.querySelector('.ux-float-bar__dot');
          if (dot && dot.dataset.tone !== model.leadTone) dot.dataset.tone = model.leadTone;
        } else if (model.leadKey === 'split') {
          const activeLayer = el.querySelector('.ux-swap-layer--active');
          if (activeLayer) {
            const tmp = document.createElement('div');
            tmp.innerHTML = model.leadHtml;
            const nextSvg = tmp.firstElementChild;
            const curSvg = activeLayer.firstElementChild;
            if (curSvg && nextSvg) curSvg.innerHTML = nextSvg.innerHTML;
          }
        }
      },
    });

    ctx.fn.updateMorphText(slots.ctxText, model.ctxText, animate);
    const pipsInfo = ctx.fn.updatePipsSlotDom(pipsEl, model.pips);
    ctx.fn.updateMorphText(slots.ctxSuffix, model.ctxSuffix, animate);

    const nextCtaVariant = model.ctaVariant || 'accent';
    ctaBtnEl.variant = nextCtaVariant;
    if (ctaBtnEl.getAttribute('variant') !== nextCtaVariant) {
      ctaBtnEl.setAttribute('variant', nextCtaVariant);
    }

    ctaSlotEl.dataset.folded = String(!model.ctaVisible);
    ctaSlotEl.setAttribute('aria-hidden', String(!model.ctaVisible));
    ctaBtnEl.disabled = Boolean(model.ctaDisabled || !model.ctaVisible);
    if (model.ctaAction) {
      ctaBtnEl.dataset.fabAction = model.ctaAction;
    } else {
      delete ctaBtnEl.dataset.fabAction;
    }
    if (model.ctaVisible && model.ctaLabel) {
      ctaBtnEl.setAttribute('aria-label', model.ctaLabel);
    } else {
      ctaBtnEl.removeAttribute('aria-label');
    }

    ctx.fn.updateIconSlotDom(ctaIconLeadEl, model.ctaLeadIconKey, model.ctaLeadIconHtml, { animate });
    ctx.fn.updateMorphText(slots.ctaLabel, model.ctaLabel, animate);
    ctx.fn.updateIconSlotDom(ctaIconTrailEl, model.ctaTrailIconKey, model.ctaTrailIconHtml, { animate });

    if (liveEl) {
      liveEl.textContent = model.phase === 'working'
        ? 'Analysis running. Stop'
        : (model.ctaVisible ? `${model.ctxText} ${model.ctaLabel}`.trim() : model.ctxText);
    }

    if (animate && pre) {
      const nextBarStyle = getComputedStyle(barEl);
      const nextBarW = barEl.getBoundingClientRect().width;
      const nextDangerSlotW = dangerSlotEl ? dangerSlotEl.getBoundingClientRect().width : 0;
      const nextCtaSlotW = ctaSlotEl.getBoundingClientRect().width;
      const nextCtaW = ctaBtnEl.getBoundingClientRect().width;
      const nextLeadW = leadEl.getBoundingClientRect().width;
      const nextPipsW = pipsEl.getBoundingClientRect().width;
      const nextCtaLeadW = ctaIconLeadEl.getBoundingClientRect().width;
      const nextCtaTrailW = ctaIconTrailEl.getBoundingClientRect().width;

      if (dangerSlotEl && pre.dangerVisible !== dangerVisible && typeof dangerSlotEl.animate === 'function') {
        const dAnim = dangerSlotEl.animate(
          [
            {
              width: `${pre.dangerSlotW}px`,
              opacity: pre.dangerSlotOp,
              transform: pre.dangerVisible ? 'scale(1)' : 'scale(0.92)',
            },
            {
              width: `${nextDangerSlotW}px`,
              opacity: dangerVisible ? 1 : 0,
              transform: dangerVisible ? 'scale(1)' : 'scale(0.92)',
            },
          ],
          { duration: ctx.fn.SWAP_DUR_MORPH, easing: ctx.fn.SWAP_SPRING_MORPH },
        );
        ctrl.anims.dangerSlot = dAnim;
        dAnim.onfinish = () => {
          if (ctrl.anims.dangerSlot === dAnim) ctrl.anims.dangerSlot = null;
        };
      }

      ctx.fn.animateSlotWidth('lead', leadEl, pre.leadW, nextLeadW);
      if (pipsInfo.changedStructure) {
        const nextPipsVisible = Boolean(model.pips && model.pips.total > 0);
        ctx.fn.animateSlotWidth('pips', pipsEl, pre.pipsW, nextPipsW, {
          prevOpacity: pre.pipsOp,
          nextOpacity: nextPipsVisible ? 1 : 0,
        });
      }
      ctx.fn.animateSlotWidth('ctaLead', ctaIconLeadEl, pre.ctaLeadW, nextCtaLeadW);
      ctx.fn.animateSlotWidth('ctaTrail', ctaIconTrailEl, pre.ctaTrailW, nextCtaTrailW);

      if (pre.ctaVisible !== model.ctaVisible && typeof ctaSlotEl.animate === 'function') {
        const foldAnim = ctaSlotEl.animate(
          [
            {
              width: `${pre.ctaSlotW}px`,
              opacity: pre.ctaSlotOp,
              transform: pre.ctaVisible ? 'scale(1)' : 'scale(0.92)',
            },
            {
              width: `${nextCtaSlotW}px`,
              opacity: model.ctaVisible ? 1 : 0,
              transform: model.ctaVisible ? 'scale(1)' : 'scale(0.92)',
            },
          ],
          { duration: ctx.fn.SWAP_DUR_MORPH, easing: ctx.fn.SWAP_SPRING_MORPH },
        );
        ctrl.anims.ctaSlot = foldAnim;
        foldAnim.onfinish = () => {
          if (ctrl.anims.ctaSlot === foldAnim) ctrl.anims.ctaSlot = null;
        };
      } else if (model.ctaVisible && Math.abs(nextCtaW - pre.ctaW) > 0.5 && typeof ctaBtnEl.animate === 'function') {
        const btnAnim = ctaBtnEl.animate(
          [{ width: `${pre.ctaW}px` }, { width: `${nextCtaW}px` }],
          { duration: ctx.fn.SWAP_DUR_MORPH, easing: ctx.fn.SWAP_SPRING_MORPH },
        );
        ctrl.anims.ctaBtn = btnAnim;
        btnAnim.onfinish = () => {
          if (ctrl.anims.ctaBtn === btnAnim) ctrl.anims.ctaBtn = null;
        };
      }

      const barChanged = Math.abs(nextBarW - pre.barW) > 0.5
        || pre.padL !== nextBarStyle.paddingLeft
        || pre.padR !== nextBarStyle.paddingRight
        || pre.gap !== nextBarStyle.columnGap;
      if (barChanged && typeof barEl.animate === 'function') {
        const barAnim = barEl.animate(
          [
            {
              width: `${pre.barW}px`,
              paddingLeft: pre.padL,
              paddingRight: pre.padR,
              columnGap: pre.gap,
            },
            {
              width: `${nextBarW}px`,
              paddingLeft: nextBarStyle.paddingLeft,
              paddingRight: nextBarStyle.paddingRight,
              columnGap: nextBarStyle.columnGap,
            },
          ],
          { duration: ctx.fn.SWAP_DUR_MORPH, easing: ctx.fn.SWAP_SPRING_MORPH },
        );
        ctrl.anims.bar = barAnim;
        barAnim.onfinish = () => {
          if (ctrl.anims.bar === barAnim) ctrl.anims.bar = null;
        };
      }
    }

    ctrl.initialized = true;
    ctrl.lastCaseId = c.id;
    ctrl.lastSig = sig;
  }

  ctx.fn.requestStepForward = requestStepForward;
  ctx.fn.floatBarCtrl = floatBarCtrl;
  ctx.fn.renderFloatBar = renderFloatBar;
}
