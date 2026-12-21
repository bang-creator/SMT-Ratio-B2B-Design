import { esc, nowStamp } from '../../shared/formatters.js';
import { computeNegotiatedRatio } from '../../shared/ratio-math.js';
import { computeStep3FactsSignature } from '../../shared/case-facts.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import {
  ICON_CLOSE_SM,
  ICON_PLUS,
  ICON_S4_HISTORY,
} from '../../data/icons.js';

const clone = (val) => {
  if (val === undefined) return undefined;
  return JSON.parse(JSON.stringify(val));
};

const shortTime = (stamp) => {
  const s = String(stamp || '').trim();
  const match = s.match(/(\d{1,2}:\d{2})(?::\d{2})?/);
  if (match) return match[1];
  return s || nowStamp();
};

export function registerCaseVersioning(ctx) {
  const { getCase, logActivity, showUxToast, store } = ctx;

  const chipBtnEl = document.querySelector('[data-ux-version-chip]');
  const chipLabelEl = document.querySelector('[data-ux-version-chip-label]');
  const dockEl = document.querySelector('[data-ux-case-history-dock]');

  let dockOpen = false;
  let viewMode = 'graph';
  let comparePair = null;
  let resizeObserver = null;
  let observedCanvasEl = null;
  let rafDrawId = 0;
  let lastDockRenderKey = '';
  let lastDockCaseId = '';

  const captureCaseSnapshot = (c) => {
    const calc = computeNegotiatedRatio(c);
    const chart = KNIA_CHART_CATALOG.find((x) => x.code === (c.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
    return {
      stage: c.stage,
      analysisDone: Boolean(c.analysisDone),
      selectedChart: c.selectedChart || null,
      chartLabel: chart ? scenarioLabel(chart) : (c.selectedChart || ''),
      baseRatio: c.baseRatio || (chart ? chart.baseRatio : '20 : 80'),
      baseInsuredPct: Number.isFinite(Number(c.baseInsuredPct)) ? Number(c.baseInsuredPct) : 20,
      baseOpponentPct: Number.isFinite(Number(c.baseOpponentPct)) ? Number(c.baseOpponentPct) : 80,
      finalOur: calc.finalOur,
      finalOpp: calc.finalOpp,
      ratioText: calc.text,
      interpretation: c.interpretation || '',
      manualCharts: clone(c.manualCharts || []),
      lowMatchSimulation: Boolean(c.lowMatchSimulation),
      evidenceAnalysedChart: c.evidenceAnalysedChart || null,
      step3AnalysedKey: c.step3AnalysedKey || null,
      selectedEvidenceMap: clone(c.selectedEvidenceMap || {}),
      selectedStatementMap: clone(c.selectedStatementMap || {}),
      selectedFactMap: clone(c.selectedFactMap || {}),
      factResolutionMap: clone(c.factResolutionMap || {}),
      customEvidenceByChart: clone(c.customEvidenceByChart || {}),
      customEvidenceTextOverrides: clone(c.customEvidenceTextOverrides || {}),
      evidenceOverridesByChart: clone(c.evidenceOverridesByChart || {}),
      partyStatements: clone(c.partyStatements || []),
      factors: clone(c.factors || []),
      finalOverrideInsuredPct: c.finalOverrideInsuredPct ?? null,
      finalOverrideReason: c.finalOverrideReason || '',
      rerunGuidance: clone(c.rerunGuidance || {}),
      guidanceBoostByStep: clone(c.guidanceBoostByStep || {}),
      step1Contexts: clone(c.step1Contexts || []),
      versions: clone(c.versions || []),
      step4AiGenerated: Boolean(c.step4AiGenerated || c.stage === 'agreed' || c.stage === 'closed'),
      exportFields: c.exportState?.fields ? clone(c.exportState.fields) : null,
    };
  };

  const applyCaseSnapshot = (c, snap, { isConfirmed = false } = {}) => {
    if (!c || !snap) return;
    c.stage = snap.stage;
    c.analysisDone = Boolean(snap.analysisDone);
    c.selectedChart = snap.selectedChart || null;
    c.baseRatio = snap.baseRatio || c.baseRatio;
    c.baseInsuredPct = Number.isFinite(Number(snap.baseInsuredPct)) ? Number(snap.baseInsuredPct) : c.baseInsuredPct;
    c.baseOpponentPct = Number.isFinite(Number(snap.baseOpponentPct)) ? Number(snap.baseOpponentPct) : c.baseOpponentPct;
    c.interpretation = snap.interpretation || '';
    c.manualCharts = clone(snap.manualCharts || []);
    c.lowMatchSimulation = Boolean(snap.lowMatchSimulation);
    c.evidenceAnalysedChart = snap.evidenceAnalysedChart || null;
    c.step3AnalysedKey = snap.step3AnalysedKey || null;
    c.selectedEvidenceMap = clone(snap.selectedEvidenceMap || {});
    c.selectedStatementMap = clone(snap.selectedStatementMap || {});
    c.selectedFactMap = clone(snap.selectedFactMap || {});
    c.factResolutionMap = clone(snap.factResolutionMap || {});
    c.customEvidenceByChart = clone(snap.customEvidenceByChart || {});
    c.customEvidenceTextOverrides = clone(snap.customEvidenceTextOverrides || {});
    c.evidenceOverridesByChart = clone(snap.evidenceOverridesByChart || {});
    c.partyStatements = clone(snap.partyStatements || []);
    c.factors = clone(snap.factors || []);
    c.finalOverrideInsuredPct = snap.finalOverrideInsuredPct ?? null;
    c.finalOverrideReason = snap.finalOverrideReason || '';
    c.rerunGuidance = clone(snap.rerunGuidance || {});
    c.guidanceBoostByStep = clone(snap.guidanceBoostByStep || {});
    c.step1Contexts = clone(snap.step1Contexts || []);
    c.versions = clone(snap.versions || []);
    c.step4AiGenerated = Boolean(snap.step4AiGenerated);

    if (c.exportState) {
      if (snap.exportFields) c.exportState.fields = clone(snap.exportFields);
      c.exportState.reportStatus = isConfirmed ? 'confirmed' : 'draft';
      c.exportState.inlineEditField = null;
      c.exportState.sourceChanges = [];
    }

    if (ctx.fn.analysingEl) delete ctx.fn.analysingEl.dataset.renderedKey;
    if (ctx.fn.step2AnalysingEl) delete ctx.fn.step2AnalysingEl.dataset.renderedKey;
    if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
  };

  const ensureCaseVersioning = (c) => {
    if (!c) return null;
    if (c.versioning && Array.isArray(c.versioning.confirmedVersions) && Array.isArray(c.versioning.drafts)) {
      return c.versioning;
    }

    const baseSnap = captureCaseSnapshot(c);
    const vList = Array.isArray(c.versions) ? c.versions : [];

    if (c.id === 'CASE-2026-0142' && vList.length >= 2) {
      const v1Meta = vList[0];
      const v1Chart = KNIA_CHART_CATALOG.find((x) => x.code === v1Meta.chartCode) || KNIA_CHART_CATALOG[0];
      const v1Snap = clone(baseSnap);
      v1Snap.selectedChart = v1Meta.chartCode;
      v1Snap.chartLabel = scenarioLabel(v1Chart);
      v1Snap.baseRatio = v1Meta.baseRatio || v1Chart.baseRatio;
      v1Snap.baseInsuredPct = v1Chart.insuredFault;
      v1Snap.baseOpponentPct = v1Chart.counterpartyFault;
      v1Snap.finalOur = v1Chart.insuredFault;
      v1Snap.finalOpp = v1Chart.counterpartyFault;
      v1Snap.ratioText = v1Meta.baseRatio || v1Chart.baseRatio;
      v1Snap.interpretation = v1Meta.interpretation || '';
      v1Snap.versions = [clone(v1Meta)];
      v1Snap.factors = [];
      v1Snap.step4AiGenerated = true;

      c.versioning = {
        confirmedVersions: [
          {
            ver: 'v1',
            seq: 1,
            parentConfirmedVer: null,
            fromDraftLabel: null,
            chartCode: v1Meta.chartCode,
            ratioText: v1Snap.ratioText,
            finalOur: v1Snap.finalOur,
            finalOpp: v1Snap.finalOpp,
            snapshot: v1Snap,
            noticeSent: false,
            pdfExportedAt: null,
            time: v1Meta.createdAt || '2 days ago 10:12',
          },
        ],
        drafts: [
          {
            id: 'draft-1',
            label: 'Draft 1',
            seq: 2,
            rootColId: 'v1',
            parentId: 'v1',
            originReason: 'Re-analyse Step 1',
            snapshot: baseSnap,
            pdfExportedAt: null,
            time: vList[1].createdAt || '2 days ago 14:40',
          },
        ],
        activeNodeId: 'draft-1',
        seqCounter: 2,
        draftCounter: 1,
      };
      return c.versioning;
    }

    if (c.stage === 'agreed' || c.stage === 'closed') {
      const seedVer = vList[vList.length - 1];
      c.versioning = {
        confirmedVersions: [
          {
            ver: 'v1',
            seq: 1,
            parentConfirmedVer: null,
            fromDraftLabel: null,
            chartCode: baseSnap.selectedChart || 'KNIA-205',
            ratioText: baseSnap.ratioText,
            finalOur: baseSnap.finalOur,
            finalOpp: baseSnap.finalOpp,
            snapshot: baseSnap,
            noticeSent: Boolean(c.isClosed),
            pdfExportedAt: seedVer?.createdAt || null,
            time: seedVer?.createdAt || nowStamp(),
          },
        ],
        drafts: [],
        activeNodeId: 'v1',
        seqCounter: 1,
        draftCounter: 0,
      };
      return c.versioning;
    }

    c.versioning = {
      confirmedVersions: [],
      drafts: [
        {
          id: 'draft-1',
          label: 'Draft 1',
          seq: 1,
          rootColId: 'Start',
          parentId: 'Start',
          originReason: 'New case',
          snapshot: baseSnap,
          pdfExportedAt: null,
          time: nowStamp(),
        },
      ],
      activeNodeId: 'draft-1',
      seqCounter: 1,
      draftCounter: 1,
    };
    return c.versioning;
  };

  const getLatestConfirmed = (c) => {
    const v = ensureCaseVersioning(c);
    if (!v || !v.confirmedVersions.length) return null;
    return v.confirmedVersions[v.confirmedVersions.length - 1];
  };

  const getActiveVersionNode = (c) => {
    const v = ensureCaseVersioning(c);
    if (!v) return { isDraft: true, isConfirmed: false, isReadOnly: false, node: null, latestConfirmed: null };
    const latestConfirmed = getLatestConfirmed(c);
    const activeDraft = v.drafts.find((d) => d.id === v.activeNodeId) || null;
    if (activeDraft) {
      return {
        isDraft: true,
        isConfirmed: false,
        isReadOnly: Boolean(c.isClosed),
        node: activeDraft,
        latestConfirmed,
      };
    }
    const activeConf = v.confirmedVersions.find((x) => x.ver === v.activeNodeId) || latestConfirmed;
    if (activeConf) {
      const isHistorical = Boolean(latestConfirmed && activeConf.ver !== latestConfirmed.ver);
      return {
        isDraft: false,
        isConfirmed: true,
        isReadOnly: Boolean(c.isClosed || isHistorical),
        isHistorical,
        node: activeConf,
        latestConfirmed,
      };
    }
    return { isDraft: true, isConfirmed: false, isReadOnly: Boolean(c.isClosed), node: null, latestConfirmed };
  };

  const isViewingHistoricalVersion = (c) => {
    const info = getActiveVersionNode(c);
    return Boolean(info.isConfirmed && info.isHistorical);
  };

  const hasDownstreamDataInSnap = (snap, stepNum) => {
    if (!snap) return false;
    if (stepNum === 1) {
      return Boolean(snap.evidenceAnalysedChart || ['pending_report', 'negotiating', 'agreed', 'closed'].includes(snap.stage));
    }
    if (stepNum === 2) {
      return Boolean(snap.step3AnalysedKey || (snap.versions?.length > 0 && ['negotiating', 'agreed', 'closed'].includes(snap.stage)));
    }
    if (stepNum === 3) {
      return Boolean(snap.stage === 'agreed' || snap.step4AiGenerated);
    }
    return false;
  };

  const hasStepInputChanged = (c, savedSnap, stepNum) => {
    if (!c || !savedSnap) return false;
    if (stepNum === 1) {
      return (c.selectedChart || null) !== (savedSnap.selectedChart || null);
    }
    if (stepNum === 2) {
      const curCode = c.selectedChart || 'KNIA-205';
      const snapCode = savedSnap.selectedChart || 'KNIA-205';
      const curChart = KNIA_CHART_CATALOG.find((x) => x.code === curCode) || KNIA_CHART_CATALOG[0];
      const snapChart = KNIA_CHART_CATALOG.find((x) => x.code === snapCode) || KNIA_CHART_CATALOG[0];
      const snapProxy = { ...c, ...savedSnap };
      if (computeStep3FactsSignature(c, curChart) !== computeStep3FactsSignature(snapProxy, snapChart)) return true;
      if (JSON.stringify(c.customEvidenceByChart || {}) !== JSON.stringify(savedSnap.customEvidenceByChart || {})) return true;
      if (JSON.stringify(c.evidenceOverridesByChart || {}) !== JSON.stringify(savedSnap.evidenceOverridesByChart || {})) return true;
      if (JSON.stringify(c.partyStatements || []) !== JSON.stringify(savedSnap.partyStatements || [])) return true;
      return false;
    }
    if (stepNum === 3) {
      if (JSON.stringify(c.factors || []) !== JSON.stringify(savedSnap.factors || [])) return true;
      if ((c.finalOverrideInsuredPct ?? null) !== (savedSnap.finalOverrideInsuredPct ?? null)) return true;
      if ((c.finalOverrideReason || '') !== (savedSnap.finalOverrideReason || '')) return true;
      return false;
    }
    return false;
  };

  const hasUnforwardedUpstreamEdit = (c, savedSnap) =>
    [1, 2, 3].some((s) => hasDownstreamDataInSnap(savedSnap, s) && hasStepInputChanged(c, savedSnap, s));

  const syncActiveDraftFromCase = (c, { force = false } = {}) => {
    const v = ensureCaseVersioning(c);
    if (!v) return;
    const activeDraft = v.drafts.find((d) => d.id === v.activeNodeId);
    if (!activeDraft) return;
    if (!force && hasUnforwardedUpstreamEdit(c, activeDraft.snapshot)) return;
    activeDraft.snapshot = captureCaseSnapshot(c);
  };

  const createDraftRecord = (c, { rootColId, parentId, snapshot, originReason }) => {
    const v = ensureCaseVersioning(c);
    v.seqCounter += 1;
    v.draftCounter += 1;
    const item = {
      id: `draft-${v.draftCounter}`,
      label: `Draft ${v.draftCounter}`,
      seq: v.seqCounter,
      rootColId,
      parentId,
      originReason,
      snapshot: clone(snapshot),
      pdfExportedAt: null,
      time: nowStamp(),
    };
    v.drafts.push(item);
    v.activeNodeId = item.id;
    logActivity(c.id, 'REPORT', `Created ${item.label} (${originReason} from ${parentId})`, 'Adjuster');
    return item;
  };

  const forkDraftIfConfirmed = (c, originReason = 'Manual edit', { invalidateFromStep = null } = {}) => {
    if (!c || c.isClosed) return null;
    const info = getActiveVersionNode(c);
    if (info.isDraft || info.isHistorical || !info.isConfirmed || !info.node) return null;
    const baseVer = info.node.ver;
    const snap = clone(info.node.snapshot);
    snap.step4AiGenerated = false;
    if (invalidateFromStep !== null) {
      if (invalidateFromStep <= 1) {
        snap.evidenceAnalysedChart = null;
        snap.step3AnalysedKey = null;
        snap.stage = 'pending_chart';
      } else if (invalidateFromStep <= 2) {
        snap.step3AnalysedKey = null;
        snap.stage = 'pending_report';
      } else if (invalidateFromStep <= 3) {
        snap.stage = snap.stage === 'agreed' ? 'negotiating' : snap.stage;
      }
    }
    const created = createDraftRecord(c, {
      rootColId: baseVer,
      parentId: baseVer,
      snapshot: snap,
      originReason,
    });
    if (c.exportState) c.exportState.reportStatus = 'draft';
    c.step4AiGenerated = false;
    syncHeaderVersionChip(c);
    renderCaseHistoryDock(c);
    showUxToast?.(`Created ${esc(created.label)} from ${esc(baseVer)} (${esc(baseVer)} preserved).`, 2800, 'info');
    return created;
  };

  const forkBranchOnStepForward = (c, fromStep) => {
    if (!c || c.isClosed || isViewingHistoricalVersion(c)) return { branched: false, changed: false };
    const info = getActiveVersionNode(c);
    const savedSnap = info.node?.snapshot;
    if (!savedSnap) return { branched: false, changed: false };

    const changed = hasStepInputChanged(c, savedSnap, fromStep);
    if (!changed) {
      if (fromStep === 2 && !c.step3AnalysedKey && savedSnap.step3AnalysedKey) {
        c.step3AnalysedKey = savedSnap.step3AnalysedKey;
      }
      if (fromStep === 1 && !c.evidenceAnalysedChart && savedSnap.evidenceAnalysedChart) {
        c.evidenceAnalysedChart = savedSnap.evidenceAnalysedChart;
      }
      return { branched: false, changed: false };
    }

    const hasDownstream = hasDownstreamDataInSnap(savedSnap, fromStep);
    if (info.isConfirmed || hasDownstream) {
      if (fromStep <= 1) {
        c.evidenceAnalysedChart = null;
        if (ctx.fn.step2AnalysingEl) delete ctx.fn.step2AnalysingEl.dataset.renderedKey;
      }
      if (fromStep <= 2) {
        c.step3AnalysedKey = null;
        if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
      }
      c.step4AiGenerated = false;
      const nextSnap = captureCaseSnapshot(c);
      nextSnap.step4AiGenerated = false;
      const parentId = info.isDraft ? info.node.id : info.node.ver;
      const rootColId = info.isDraft ? info.node.rootColId : info.node.ver;
      const created = createDraftRecord(c, {
        rootColId,
        parentId,
        snapshot: nextSnap,
        originReason: `Updated Step ${fromStep} -> Step ${fromStep + 1}`,
      });
      if (c.exportState) c.exportState.reportStatus = 'draft';
      syncHeaderVersionChip(c);
      renderCaseHistoryDock(c);
      showUxToast?.(`Branched ${esc(created.label)} (previous work preserved).`, 3000, 'info');
      return { branched: true, changed: true, draft: created };
    }

    syncActiveDraftFromCase(c, { force: true });
    return { branched: false, changed: true };
  };

  const hasNextStepDataForCase = (c, stepNum) => {
    if (!c) return false;
    if (stepNum === 1) {
      return Boolean(c.evidenceAnalysedChart || ['pending_report', 'negotiating', 'agreed', 'closed'].includes(c.stage));
    }
    if (stepNum === 2) {
      return Boolean(c.step3AnalysedKey || (c.versions?.length > 0 && ['negotiating', 'agreed', 'closed'].includes(c.stage)));
    }
    if (stepNum === 3) {
      return Boolean(c.stage === 'agreed' || c.step4AiGenerated || c.exportState?.reportStatus === 'confirmed');
    }
    return false;
  };

  const prepareBranchForReanalyse = (c, stepNum) => {
    if (!c || c.isClosed) return { branched: false };
    const info = getActiveVersionNode(c);
    if (info.isHistorical) return { branched: false, blocked: true };
    const nextHasData = hasNextStepDataForCase(c, stepNum);

    if (info.isConfirmed || nextHasData) {
      if (info.isDraft) syncActiveDraftFromCase(c);
      const parentId = info.isDraft ? info.node.id : info.node.ver;
      const rootColId = info.isDraft ? info.node.rootColId : info.node.ver;
      const snap = captureCaseSnapshot(c);
      snap.step4AiGenerated = false;
      const created = createDraftRecord(c, {
        rootColId,
        parentId,
        snapshot: snap,
        originReason: `Re-analyse Step ${stepNum}`,
      });
      c.step4AiGenerated = false;
      if (c.exportState) c.exportState.reportStatus = 'draft';
      syncHeaderVersionChip(c);
      renderCaseHistoryDock(c);
      showUxToast?.(`Branched ${esc(created.label)} (previous work preserved).`, 3000, 'info');
      return { branched: true, draft: created };
    }

    return { branched: false };
  };

  const reparentSubtreeRoot = (drafts, parentId, newRootColId) => {
    drafts.forEach((d) => {
      if (d.parentId === parentId) {
        d.rootColId = newRootColId;
        reparentSubtreeRoot(drafts, d.id, newRootColId);
      }
    });
  };

  const promoteActiveDraftToConfirmed = (c) => {
    if (!c) return null;
    const v = ensureCaseVersioning(c);
    const info = getActiveVersionNode(c);
    const liveSnap = captureCaseSnapshot(c);
    liveSnap.step4AiGenerated = true;
    const prevLatest = getLatestConfirmed(c);

    if (info.isConfirmed && !info.isHistorical) {
      syncHeaderVersionChip(c);
      renderCaseHistoryDock(c);
      return info.node;
    }

    const fromDraft = info.isDraft ? info.node : null;
    const nextNum = v.confirmedVersions.length + 1;
    const ver = `v${nextNum}`;
    v.seqCounter += 1;
    const newConf = {
      ver,
      seq: v.seqCounter,
      parentConfirmedVer: prevLatest ? prevLatest.ver : null,
      fromDraftLabel: fromDraft ? fromDraft.label : null,
      chartCode: liveSnap.selectedChart || 'KNIA-205',
      ratioText: liveSnap.ratioText,
      finalOur: liveSnap.finalOur,
      finalOpp: liveSnap.finalOpp,
      snapshot: liveSnap,
      noticeSent: false,
      pdfExportedAt: fromDraft?.pdfExportedAt || null,
      time: nowStamp(),
    };
    v.confirmedVersions.push(newConf);

    if (fromDraft) {
      v.drafts.forEach((child) => {
        if (child.parentId === fromDraft.id) {
          child.parentId = ver;
          child.rootColId = ver;
          reparentSubtreeRoot(v.drafts, child.id, ver);
        }
      });
      v.drafts = v.drafts.filter((d) => d.id !== fromDraft.id);
    }

    v.activeNodeId = ver;
    syncHeaderVersionChip(c);
    renderCaseHistoryDock(c);
    ctx.fn.renderCaseQueueRows?.();
    return newConf;
  };

  const recordPdfExportOnActiveNode = (c) => {
    if (!c) return;
    const info = getActiveVersionNode(c);
    if (!info.node) return;
    info.node.pdfExportedAt = nowStamp();
    if (info.isDraft) syncActiveDraftFromCase(c);
    renderCaseHistoryDock(c);
  };

  const createDraftFromConfirmed = (c, ver) => {
    if (!c || c.isClosed) return null;
    const v = ensureCaseVersioning(c);
    const targetConf = v.confirmedVersions.find((x) => x.ver === ver);
    if (!targetConf) return null;
    syncActiveDraftFromCase(c);
    const nextSnap = clone(targetConf.snapshot);
    nextSnap.step4AiGenerated = false;
    const created = createDraftRecord(c, {
      rootColId: targetConf.ver,
      parentId: targetConf.ver,
      snapshot: nextSnap,
      originReason: `New draft from ${targetConf.ver}`,
    });
    applyCaseSnapshot(c, created.snapshot, { isConfirmed: false });
    syncHeaderVersionChip(c);
    renderCaseHistoryDock(c);
    ctx.fn.renderBanners?.(c);
    ctx.fn.syncStepperUI?.(c);
    ctx.fn.selectStep?.(Math.min(store.activeStep || 1, c.stage === 'agreed' ? 4 : (c.versions?.length ? 3 : 2)));
    showUxToast?.(`Created ${esc(created.label)} from ${esc(targetConf.ver)}.`, 2800, 'info');
    return created;
  };

  const deleteDraftNode = (c, draftId) => {
    if (!c) return;
    const v = ensureCaseVersioning(c);
    const target = v.drafts.find((d) => d.id === draftId);
    if (!target) return;
    v.drafts.forEach((child) => {
      if (child.parentId === target.id) {
        child.parentId = target.parentId;
      }
    });
    v.drafts = v.drafts.filter((d) => d.id !== draftId);
    if (comparePair && (comparePair.leftId === draftId || comparePair.rightId === draftId)) {
      comparePair = null;
    }
    if (v.activeNodeId === draftId) {
      const parentDraft = v.drafts.find((d) => d.id === target.parentId);
      const parentConf = v.confirmedVersions.find((x) => x.ver === target.parentId);
      const fallbackId = parentDraft?.id || parentConf?.ver || getLatestConfirmed(c)?.ver || v.drafts[0]?.id || null;
      if (fallbackId) {
        v.activeNodeId = fallbackId;
        const nextObj = v.drafts.find((d) => d.id === fallbackId) || v.confirmedVersions.find((x) => x.ver === fallbackId);
        if (nextObj) applyCaseSnapshot(c, nextObj.snapshot, { isConfirmed: !nextObj.id });
      }
    }
    logActivity(c.id, 'REPORT', `Deleted ${target.label}`, 'Adjuster');
    showUxToast?.(`Deleted ${esc(target.label)}.`, 2400, 'info');
    syncHeaderVersionChip(c);
    ctx.fn.renderBanners?.(c);
    ctx.fn.syncStepperUI?.(c);
    ctx.fn.selectStep?.(store.activeStep || 1);
    renderCaseHistoryDock(c);
  };

  const selectVersionNode = (c, nodeId) => {
    if (!c || !nodeId || nodeId === 'Start') return;
    const v = ensureCaseVersioning(c);
    if (v.activeNodeId === nodeId) return;
    syncActiveDraftFromCase(c);
    const targetDraft = v.drafts.find((d) => d.id === nodeId) || null;
    const targetConf = v.confirmedVersions.find((x) => x.ver === nodeId) || null;
    if (!targetDraft && !targetConf) return;

    v.activeNodeId = nodeId;
    const targetSnap = targetDraft ? targetDraft.snapshot : targetConf.snapshot;
    applyCaseSnapshot(c, targetSnap, { isConfirmed: Boolean(targetConf) });

    let nextStep = store.activeStep || 1;
    if (nextStep === 4 && c.stage !== 'agreed' && !c.isClosed && c.exportState?.reportStatus !== 'confirmed') {
      nextStep = c.versions?.length ? 3 : (c.analysisDone ? 2 : 1);
    } else if (nextStep === 3 && !(c.versions?.length > 0) && !c.isClosed) {
      nextStep = c.analysisDone ? 2 : 1;
    } else if (nextStep === 2 && !c.analysisDone) {
      nextStep = 1;
    }
    syncHeaderVersionChip(c);
    ctx.fn.renderBanners?.(c);
    ctx.fn.syncStepperUI?.(c);
    ctx.fn.selectStep?.(nextStep);
    renderCaseHistoryDock(c);
  };

  const syncHeaderVersionChip = (c = getCase()) => {
    if (!chipBtnEl || !chipLabelEl || !c) return;
    const info = getActiveVersionNode(c);
    let tone = 'draft';
    let label = 'Draft 1';
    if (info.isHistorical) {
      tone = 'readonly';
      label = `Viewing ${info.node.ver} · Read-only`;
    } else if (info.isConfirmed && info.node) {
      tone = 'confirmed';
      label = `${info.node.ver} · Confirmed`;
    } else if (info.isDraft && info.node) {
      tone = 'draft';
      label = info.node.label;
    }
    chipBtnEl.dataset.tone = tone;
    chipBtnEl.setAttribute('aria-expanded', String(dockOpen));
    chipLabelEl.textContent = label;
  };

  const buildGraphColumns = (c) => {
    const v = ensureCaseVersioning(c);
    const roots = [];
    if (v.confirmedVersions.length === 0 || v.drafts.some((d) => d.rootColId === 'Start')) {
      roots.push({
        ver: 'Start',
        isOrigin: true,
        ratioText: '—',
        time: 'New case',
        noticeSent: false,
      });
    }
    v.confirmedVersions.forEach((conf) => roots.push(conf));

    return roots.map((root) => {
      const colDrafts = v.drafts.filter((d) => d.rootColId === root.ver);
      const colIds = new Set(colDrafts.map((d) => d.id));
      const childrenMap = new Map();
      colDrafts.forEach((d) => {
        const pKey = (d.parentId === root.ver || colIds.has(d.parentId)) ? d.parentId : root.ver;
        if (!childrenMap.has(pKey)) childrenMap.set(pKey, []);
        childrenMap.get(pKey).push(d);
      });
      childrenMap.forEach((arr) => arr.sort((a, b) => a.seq - b.seq));

      const treeNodes = [];
      const walk = (parentId, depth) => {
        const kids = childrenMap.get(parentId) || [];
        kids.forEach((child) => {
          treeNodes.push({ draft: child, depth });
          walk(child.id, depth + 1);
        });
      };
      walk(root.ver, 1);
      return { root, treeNodes };
    });
  };

  const buildFlatListNodes = (c) => {
    const v = ensureCaseVersioning(c);
    const nodes = [];
    v.drafts.forEach((d) => {
      nodes.push({
        id: d.id,
        kind: 'draft',
        seq: d.seq,
        label: d.label,
        title: d.originReason,
        parentId: d.parentId,
        ratioText: d.snapshot?.ratioText || '—',
        pdfExportedAt: d.pdfExportedAt,
        time: shortTime(d.time),
      });
    });
    v.confirmedVersions.forEach((conf) => {
      nodes.push({
        id: conf.ver,
        kind: 'confirmed',
        seq: conf.seq,
        label: conf.ver,
        title: conf.fromDraftLabel ? `Confirmed from ${conf.fromDraftLabel}` : 'Confirmed decision',
        parentId: conf.parentConfirmedVer,
        ratioText: conf.ratioText || '—',
        pdfExportedAt: conf.pdfExportedAt,
        noticeSent: conf.noticeSent,
        time: shortTime(conf.time),
      });
    });
    return nodes.sort((a, b) => b.seq - a.seq);
  };

  const computeCompareDiff = (leftSnap, rightSnap) => {
    const diffs = [];
    if ((leftSnap?.selectedChart || '') !== (rightSnap?.selectedChart || '')) {
      diffs.push(`Chart: ${leftSnap?.selectedChart || '—'} -> ${rightSnap?.selectedChart || '—'}`);
    }
    const lMods = new Map((leftSnap?.factors || []).filter((f) => !f.archivedUnder).map((f) => [f.id, f]));
    const rMods = new Map((rightSnap?.factors || []).filter((f) => !f.archivedUnder).map((f) => [f.id, f]));
    rMods.forEach((rm, id) => {
      const lm = lMods.get(id);
      if (!lm) diffs.push(`+${rm.title}`);
      else if (lm.status !== rm.status) diffs.push(`${rm.title}: ${lm.status} -> ${rm.status}`);
    });
    return diffs;
  };

  const drawGraphSvg = (c) => {
    if (!dockEl || !dockOpen) return;
    const canvas = dockEl.querySelector('[data-ux-ch-canvas]');
    const svg = canvas?.querySelector('[data-ux-ch-svg]');
    if (!canvas || !svg) return;
    const v = ensureCaseVersioning(c);
    const latest = getLatestConfirmed(c);
    const canvasRect = canvas.getBoundingClientRect();
    const width = Math.max(320, Math.ceil(Math.max(canvas.scrollWidth, canvas.clientWidth)));
    const height = Math.max(100, Math.ceil(canvas.scrollHeight));
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const railSlots = Array.from(canvas.querySelectorAll('[data-ux-ch-rail-node]')).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        ver: el.dataset.uxChRailNode,
        x: Math.round((r.left - canvasRect.left) + 14),
        y: Math.round((r.top - canvasRect.top) + 20),
      };
    });

    const parts = [];
    for (let i = 0; i < railSlots.length - 1; i += 1) {
      const a = railSlots[i];
      const b = railSlots[i + 1];
      if (a.ver === 'Start') {
        parts.push(`<line class="ux-ch-edge ux-ch-edge--origin" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" />`);
      } else {
        parts.push(`<line class="ux-ch-edge ux-ch-edge--confirmed" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" />`);
      }
    }

    const nodePos = new Map(railSlots.map((s) => [s.ver, { x: s.x, y: s.y }]));
    const draftDots = [];

    railSlots.forEach((dot) => {
      const isOrigin = dot.ver === 'Start';
      const confCard = canvas.querySelector(`[data-ux-ch-card="${CSS.escape(dot.ver)}"][data-kind="confirmed"]`);
      if (confCard) {
        const cr = confCard.getBoundingClientRect();
        const cy = Math.round((cr.top - canvasRect.top) + 20);
        const cTargetX = dot.x + 14;
        parts.push(`<path class="ux-ch-edge ${isOrigin ? 'ux-ch-edge--origin-elbow' : 'ux-ch-edge--confirmed-elbow'}" d="M ${dot.x} ${dot.y} L ${dot.x} ${cy - 8} Q ${dot.x} ${cy} ${cTargetX} ${cy}" />`);
      }

      const branchCards = Array.from(canvas.querySelectorAll(`[data-col-ver="${CSS.escape(dot.ver)}"][data-kind="draft"]`)).map((el) => {
        const br = el.getBoundingClientRect();
        const depth = Number(el.dataset.depth) || 1;
        return {
          id: el.dataset.uxChCard,
          parentId: el.dataset.parentNode || dot.ver,
          depth,
          bx: dot.x + 14 + ((depth - 1) * 18),
          by: Math.round((br.top - canvasRect.top) + 20),
        };
      });

      branchCards.forEach((b) => {
        nodePos.set(b.id, { x: b.bx, y: b.by });
        const pPos = nodePos.get(b.parentId) || dot;
        const rCorner = Math.min(10, Math.max(4, b.by - pPos.y));
        const turnX = Math.min(b.bx, pPos.x + rCorner);
        const isActive = v.activeNodeId === b.id;
        parts.push(`<path class="ux-ch-edge ux-ch-edge--draft" data-active="${isActive}" d="M ${pPos.x} ${pPos.y} L ${pPos.x} ${b.by - rCorner} Q ${pPos.x} ${b.by} ${turnX} ${b.by} L ${b.bx} ${b.by}" />`);
        draftDots.push(b);
      });
    });

    railSlots.forEach((dot) => {
      const isOrigin = dot.ver === 'Start';
      const isActive = v.activeNodeId === dot.ver;
      const isHistorical = !isOrigin && isActive && latest && dot.ver !== latest.ver;
      parts.push(`<text class="ux-ch-rail-label" x="${dot.x}" y="${dot.y - 10}" text-anchor="middle">${esc(dot.ver)}</text>`);
      if (isHistorical) {
        parts.push(`<circle class="ux-ch-ring ux-ch-ring--readonly" cx="${dot.x}" cy="${dot.y}" r="10.5" />`);
      } else if (isActive && !isOrigin) {
        parts.push(`<circle class="ux-ch-ring ux-ch-ring--confirmed" cx="${dot.x}" cy="${dot.y}" r="10.5" />`);
      }
      parts.push(`<circle class="ux-ch-dot ${isOrigin ? 'ux-ch-dot--origin' : 'ux-ch-dot--confirmed'}" cx="${dot.x}" cy="${dot.y}" r="${isOrigin ? 5.5 : 6.5}" />`);
    });

    draftDots.forEach((b) => {
      if (v.activeNodeId === b.id) {
        parts.push(`<circle class="ux-ch-ring ux-ch-ring--draft" cx="${b.bx}" cy="${b.by}" r="9.5" />`);
      }
      parts.push(`<circle class="ux-ch-dot ux-ch-dot--draft" cx="${b.bx}" cy="${b.by}" r="5.5" />`);
    });

    svg.innerHTML = parts.join('');
  };

  const scheduleDrawSvg = (c) => {
    if (rafDrawId) cancelAnimationFrame(rafDrawId);
    rafDrawId = requestAnimationFrame(() => {
      rafDrawId = 0;
      drawGraphSvg(c);
    });
  };

  const observeGraphCanvas = (c) => {
    const canvas = dockEl?.querySelector('[data-ux-ch-canvas]') || null;
    if (canvas === observedCanvasEl) return;
    resizeObserver?.disconnect();
    observedCanvasEl = canvas;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    resizeObserver = new ResizeObserver(() => scheduleDrawSvg(c));
    resizeObserver.observe(canvas);
  };

  const computeDockRenderKey = (c, v) => {
    const confKey = v.confirmedVersions
      .map((x) => `${x.ver}:${x.ratioText}:${x.pdfExportedAt || ''}:${x.noticeSent ? 1 : 0}`)
      .join(',');
    const draftKey = v.drafts
      .map((d) => `${d.id}:${d.parentId}:${d.rootColId}:${d.snapshot?.ratioText || ''}:${d.pdfExportedAt || ''}:${d.originReason}`)
      .join(',');
    const cmpKey = comparePair ? `${comparePair.leftId}:${comparePair.rightId}` : '';
    return [
      c.id,
      c.isClosed ? '1' : '0',
      dockOpen ? '1' : '0',
      viewMode,
      v.activeNodeId || '',
      v.seqCounter,
      confKey,
      draftKey,
      cmpKey,
    ].join('|');
  };

  const renderCaseHistoryDock = (c = getCase()) => {
    if (!dockEl || !c) return;
    const v = ensureCaseVersioning(c);
    const info = getActiveVersionNode(c);
    const latest = getLatestConfirmed(c);
    const confirmedCount = v.confirmedVersions.length;
    const draftCount = v.drafts.length;
    const totalVersions = confirmedCount + draftCount;

    const nextKey = computeDockRenderKey(c, v);
    if (nextKey === lastDockRenderKey && (dockOpen ? dockEl.childElementCount > 0 : dockEl.hidden)) {
      syncHeaderVersionChip(c);
      return;
    }

    const preserveScroll = c.id === lastDockCaseId && dockOpen;
    const prevBodyScrollTop = preserveScroll ? (dockEl.querySelector('.ux-ch-dock__body')?.scrollTop || 0) : 0;
    const prevHScrollLeft = preserveScroll ? (dockEl.querySelector('.ux-ch-scroll')?.scrollLeft || 0) : 0;

    lastDockRenderKey = nextKey;
    lastDockCaseId = c.id;

    dockEl.dataset.open = String(dockOpen);

    if (!dockOpen) {
      dockEl.hidden = true;
      resizeObserver?.disconnect();
      observedCanvasEl = null;
      dockEl.replaceChildren();
      syncHeaderVersionChip(c);
      return;
    }

    dockEl.hidden = false;

    const compareHtml = comparePair ? (() => {
      const diffs = computeCompareDiff(comparePair.leftSnap, comparePair.rightSnap);
      return `
        <div class="ux-ch-compare" role="status">
          <div class="ux-ch-compare__text">
            <span class="ux-ch-compare__pair">${esc(comparePair.leftLabel)} -> ${esc(comparePair.rightLabel)}</span>
            <span class="ux-ch-compare__ratio ux-num">${esc(comparePair.leftSnap?.ratioText || '—')} -> ${esc(comparePair.rightSnap?.ratioText || '—')}</span>
            <span class="ux-ch-compare__diff">${esc(diffs.length ? diffs.join(' · ') : 'No modifier changes')}</span>
          </div>
          <ds-button variant="ghost" icon-only data-ux-ch-close-compare aria-label="Close comparison">${ICON_CLOSE_SM}</ds-button>
        </div>
      `;
    })() : '';

    let bodyHtml = '';
    if (viewMode === 'graph') {
      const cols = buildGraphColumns(c);
      bodyHtml = `
        ${compareHtml}
        <div class="ux-ch-scroll ds-scrollbar">
          <div class="ux-ch-canvas" data-ux-ch-canvas>
            <svg class="ux-ch-svg" data-ux-ch-svg width="320" height="120" aria-hidden="true"></svg>
            ${cols.map((col) => {
              const root = col.root;
              const isOrigin = Boolean(root.isOrigin);
              const isActive = v.activeNodeId === root.ver;
              const isHistorical = !isOrigin && isActive && latest && root.ver !== latest.ver;
              const cardState = isHistorical ? 'viewing' : (isActive && !isOrigin ? 'active-confirmed' : 'idle');
              const rootActions = isOrigin ? '' : `
                ${confirmedCount > 1 && root.ver !== 'v1' ? `<ds-button variant="ghost" data-ux-ch-cmp-ver="${esc(root.ver)}">Compare</ds-button>` : ''}
                <ds-button variant="secondary" data-ux-ch-fork="${esc(root.ver)}" ${c.isClosed ? 'disabled' : ''}>${ICON_PLUS}<span>Draft</span></ds-button>
              `;
              return `
                <div class="ux-ch-col">
                  <div class="ux-ch-rail-slot" data-ux-ch-rail-node="${esc(root.ver)}" role="button" tabindex="${isOrigin ? '-1' : '0'}" aria-label="${esc(root.ver)}"></div>
                  ${isOrigin ? '' : `
                    <div class="ux-ch-confirmed-wrap">
                      <div class="ux-ch-card" data-ux-ch-card="${esc(root.ver)}" data-kind="confirmed" data-col-ver="${esc(root.ver)}" data-state="${cardState}" role="button" tabindex="0">
                        <div class="ux-ch-card__top">
                          <ds-badge pill tone="green">${esc(root.ver)} · Confirmed</ds-badge>
                          <span class="ux-ch-card__ratio ux-num">${esc(root.ratioText || '—')}</span>
                        </div>
                        <div class="ux-ch-card__foot">
                          <span class="ux-ch-card__meta">${esc(`${shortTime(root.time)}${root.pdfExportedAt ? ' · PDF' : ''}`)}</span>
                          <div class="ux-ch-card__btns">${rootActions}</div>
                        </div>
                      </div>
                    </div>
                  `}
                  ${col.treeNodes.length ? `
                    <div class="ux-ch-branches">
                      ${col.treeNodes.map(({ draft, depth }) => {
                        const dDepth = Math.min(depth, 4);
                        const isDActive = v.activeNodeId === draft.id;
                        const dRatio = draft.snapshot?.ratioText || '—';
                        return `
                          <div class="ux-ch-branch-wrap ux-ch-depth-${dDepth}">
                            <div class="ux-ch-card" data-ux-ch-card="${esc(draft.id)}" data-kind="draft" data-col-ver="${esc(root.ver)}" data-parent-node="${esc(draft.parentId)}" data-depth="${dDepth}" data-state="${isDActive ? 'active' : 'idle'}" role="button" tabindex="0">
                              <div class="ux-ch-card__top">
                                <ds-badge pill tone="blue">${esc(draft.label)}</ds-badge>
                                <span class="ux-ch-card__title">${esc(draft.originReason)}</span>
                                <span class="ux-ch-card__ratio ux-num">${esc(dRatio)}</span>
                              </div>
                              <div class="ux-ch-card__foot">
                                <span class="ux-ch-card__meta">${esc(`${shortTime(draft.time)}${draft.pdfExportedAt ? ' · PDF' : ''}`)}</span>
                                <div class="ux-ch-card__btns">
                                  ${confirmedCount ? `<ds-button variant="ghost" data-ux-ch-cmp-draft="${esc(draft.id)}">Compare</ds-button>` : ''}
                                  <ds-button variant="ghost" icon-only data-ux-ch-del-draft="${esc(draft.id)}" aria-label="Delete ${esc(draft.label)}">${ICON_CLOSE_SM}</ds-button>
                                </div>
                              </div>
                            </div>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else {
      const listNodes = buildFlatListNodes(c);
      bodyHtml = `
        ${compareHtml}
        <div class="ux-ch-list ds-scrollbar">
          ${listNodes.map((n) => {
            const isActive = v.activeNodeId === n.id;
            const isHistorical = n.kind === 'confirmed' && isActive && latest && n.id !== latest.ver;
            const cardState = isHistorical ? 'viewing' : (isActive && n.kind === 'draft' ? 'active' : (isActive ? 'active-confirmed' : 'idle'));
            return `
              <div class="ux-ch-card ux-ch-card--row" data-ux-ch-card="${esc(n.id)}" data-kind="${n.kind}" data-state="${cardState}" role="button" tabindex="0">
                <div class="ux-ch-row-main">
                  <ds-badge pill tone="${n.kind === 'confirmed' ? 'green' : 'blue'}">${n.kind === 'confirmed' ? `${esc(n.label)} · Confirmed` : esc(n.label)}</ds-badge>
                  <span class="ux-ch-card__title">${esc(n.title)}</span>
                  <span class="ux-ch-card__ratio ux-num">${esc(n.ratioText)}</span>
                  <span class="ux-ch-card__meta">${esc(`${n.time}${n.pdfExportedAt ? ' · PDF' : ''}`)}</span>
                </div>
                <div class="ux-ch-card__btns">
                  ${n.kind === 'draft' ? `
                    ${confirmedCount ? `<ds-button variant="ghost" data-ux-ch-cmp-draft="${esc(n.id)}">Compare</ds-button>` : ''}
                    <ds-button variant="ghost" icon-only data-ux-ch-del-draft="${esc(n.id)}" aria-label="Delete ${esc(n.label)}">${ICON_CLOSE_SM}</ds-button>
                  ` : `
                    ${confirmedCount > 1 && n.id !== 'v1' ? `<ds-button variant="ghost" data-ux-ch-cmp-ver="${esc(n.id)}">Compare</ds-button>` : ''}
                    <ds-button variant="secondary" data-ux-ch-fork="${esc(n.id)}" ${c.isClosed ? 'disabled' : ''}>${ICON_PLUS}<span>Draft</span></ds-button>
                  `}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    dockEl.innerHTML = `
      <div class="ux-ch-dock__bar">
        <div class="ux-ch-dock__lead">
          <span class="ux-ch-dock__icon" aria-hidden="true">${ICON_S4_HISTORY}</span>
          <h3 class="ux-ch-dock__title">Versions</h3>
          <span class="ux-ch-dock__meta ux-num">${totalVersions}</span>
          <div class="ux-ch-legend" aria-label="Version legend">
            <span class="ux-ch-legend__item"><span class="ux-ch-legend__dot ux-ch-legend__dot--confirmed" aria-hidden="true"></span>Confirmed</span>
            <span class="ux-ch-legend__item"><span class="ux-ch-legend__dot ux-ch-legend__dot--draft" aria-hidden="true"></span>Draft</span>
          </div>
        </div>
        <div class="ux-ch-dock__actions">
          <ds-segmented class="ux-ch-seg" data-ux-ch-vmode value="${viewMode}" aria-label="Version view mode">
            <button value="graph">Graph</button>
            <button value="list">List</button>
          </ds-segmented>
          <ds-button variant="ghost" icon-only class="ux-ch-close-btn" data-ux-ch-toggle="close" aria-label="Close versions" title="Close">${ICON_CLOSE_SM}</ds-button>
        </div>
      </div>
      <div class="ux-ch-dock__body">${bodyHtml}</div>
    `;

    dockEl.querySelector('[data-ux-ch-toggle]')?.addEventListener('click', () => toggleCaseHistoryDock(false));
    dockEl.querySelector('[data-ux-ch-vmode]')?.addEventListener('ds-change', (e) => {
      const next = e.detail?.value;
      if (next === 'graph' || next === 'list') {
        viewMode = next;
        renderCaseHistoryDock(c);
      }
    });
    dockEl.querySelector('[data-ux-ch-close-compare]')?.addEventListener('click', () => {
      comparePair = null;
      renderCaseHistoryDock(c);
    });
    dockEl.querySelectorAll('[data-ux-ch-fork]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        createDraftFromConfirmed(c, btn.dataset.uxChFork);
      });
    });
    dockEl.querySelectorAll('[data-ux-ch-del-draft]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteDraftNode(c, btn.dataset.uxChDelDraft);
      });
    });
    dockEl.querySelectorAll('[data-ux-ch-cmp-draft]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const d = v.drafts.find((x) => x.id === btn.dataset.uxChCmpDraft);
        const base = v.confirmedVersions.find((x) => x.ver === d?.rootColId) || latest;
        if (!d || !base) return;
        comparePair = { leftId: base.ver, rightId: d.id, leftLabel: base.ver, rightLabel: d.label, leftSnap: base.snapshot, rightSnap: d.snapshot };
        renderCaseHistoryDock(c);
      });
    });
    dockEl.querySelectorAll('[data-ux-ch-cmp-ver]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const base = v.confirmedVersions[0];
        const target = v.confirmedVersions.find((x) => x.ver === btn.dataset.uxChCmpVer);
        if (!base || !target) return;
        comparePair = { leftId: base.ver, rightId: target.ver, leftLabel: base.ver, rightLabel: target.ver, leftSnap: base.snapshot, rightSnap: target.snapshot };
        renderCaseHistoryDock(c);
      });
    });
    dockEl.querySelectorAll('[data-ux-ch-rail-node]').forEach((slot) => {
      slot.addEventListener('click', () => selectVersionNode(c, slot.dataset.uxChRailNode));
    });
    dockEl.querySelectorAll('[data-ux-ch-card]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('ds-button, button')) return;
        selectVersionNode(c, card.dataset.uxChCard);
      });
    });

    if (preserveScroll) {
      const nextBody = dockEl.querySelector('.ux-ch-dock__body');
      const nextScroll = dockEl.querySelector('.ux-ch-scroll');
      if (nextBody) nextBody.scrollTop = prevBodyScrollTop;
      if (nextScroll) nextScroll.scrollLeft = prevHScrollLeft;
    }

    if (viewMode === 'graph') {
      observeGraphCanvas(c);
      drawGraphSvg(c);
      scheduleDrawSvg(c);
    } else {
      resizeObserver?.disconnect();
      observedCanvasEl = null;
    }

    syncHeaderVersionChip(c);
  };

  const toggleCaseHistoryDock = (forceOpen) => {
    const next = typeof forceOpen === 'boolean' ? forceOpen : !dockOpen;
    dockOpen = next;
    renderCaseHistoryDock(getCase());
  };

  const openCaseHistoryDock = () => toggleCaseHistoryDock(true);

  chipBtnEl?.addEventListener('click', () => {
    toggleCaseHistoryDock();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dockOpen && !document.querySelector('dialog[open], ds-dialog[open]')) {
      toggleCaseHistoryDock(false);
    }
  });

  ctx.fn.ensureCaseVersioning = ensureCaseVersioning;
  ctx.fn.getActiveVersionNode = getActiveVersionNode;
  ctx.fn.isViewingHistoricalVersion = isViewingHistoricalVersion;
  ctx.fn.syncActiveDraftFromCase = syncActiveDraftFromCase;
  ctx.fn.forkDraftIfConfirmed = forkDraftIfConfirmed;
  ctx.fn.forkBranchOnStepForward = forkBranchOnStepForward;
  ctx.fn.hasNextStepDataForCase = hasNextStepDataForCase;
  ctx.fn.prepareBranchForReanalyse = prepareBranchForReanalyse;
  ctx.fn.promoteActiveDraftToConfirmed = promoteActiveDraftToConfirmed;
  ctx.fn.recordPdfExportOnActiveNode = recordPdfExportOnActiveNode;
  ctx.fn.createDraftFromConfirmed = createDraftFromConfirmed;
  ctx.fn.deleteDraftNode = deleteDraftNode;
  ctx.fn.selectVersionNode = selectVersionNode;
  ctx.fn.syncHeaderVersionChip = syncHeaderVersionChip;
  ctx.fn.openCaseHistoryDock = openCaseHistoryDock;
  ctx.fn.toggleCaseHistoryDock = toggleCaseHistoryDock;
  ctx.fn.renderCaseHistoryDock = renderCaseHistoryDock;
}
