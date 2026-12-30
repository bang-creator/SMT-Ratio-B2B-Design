import { KNIA_CHART_CATALOG, getSimilarResolvedCases, scenarioLabel } from '../../data/knia-catalog.js';
import { CASE_SCENARIO_PROFILES } from '../../data/analysing-profiles.js';
import {
  ICON_ALERT_CIRCLE,
  ICON_ALERT_TRIANGLE,
  ICON_ARROW_RIGHT,
  ICON_CHECK,
  ICON_CLOCK_SM,
  ICON_CLOSE_SM,
  ICON_COPY_SM,
  ICON_DOWNLOAD,
  ICON_EXPORT_DOC,
  ICON_FIELD_REPORT,
  ICON_INFO_CIRCLE,
  ICON_PLUS,
  ICON_PRINT,
  ICON_REFERENCE_STMT,
  ICON_ROTATE_CW,
  ICON_S4_ASSESSMENT,
  ICON_S4_EVIDENCE,
  ICON_S4_HISTORY,
  ICON_S4_LEGAL,
  ICON_S4_SCENARIO,
  ICON_S4_STATUS,
  ICON_ZOOM_IN,
  ICON_ZOOM_OUT,
} from '../../data/icons.js';
import {
  bindZeroJumpTabStage,
  clampRatioUnit,
  esc,
  isCounterpartyMod,
  nowStamp,
  renderRingMeterHtml,
  renderSplitBarHtml,
} from '../../shared/formatters.js';
import { renderModifierCardHtml } from '../../shared/ui-patterns.js';
import {
  computeNegotiatedRatio,
  createDefaultKniaReconciliation,
  getModifierDisplayPct,
} from '../../shared/ratio-math.js';
import { renderModifierBadgesHtml } from '../../data/modifier-catalog.js';
import { caseHasReadableFieldReport, formatFieldReportMeta } from '../../shared/field-report.js';
import {
  getPartyRoleLabel,
  normalizePartyStatements,
  renderPartyStatementReadonlyHtml,
  renderReferenceStatementsListHtml,
} from '../../shared/party-statements.js';
import { buildCaseFacts, caseHasVideo, getSelectedFacts } from '../../shared/case-facts.js';
import { syncExportEdit } from './collaboration.js';

export function registerStep4Export(ctx) {
  const {
    closeDialogSmooth,
    dialogs,
    logActivity,
    openDialogSmooth,
    showUxToast,
  } = ctx;

  let activeEditTarget = null;
  let editDialogBound = false;
  let pendingConfirmation = null;

  const getChartForCase = (c) => c?.videoChart ||
    KNIA_CHART_CATALOG.find((x) => x.code === (c?.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];

  const getSelectedEvidence = (c, chart) =>
    ctx.fn.getSelectedEvidenceList ? ctx.fn.getSelectedEvidenceList(c, chart) : [];

  const getSelectedFactsList = (c, chart) =>
    ctx.fn.getSelectedFacts ? ctx.fn.getSelectedFacts(c, chart) : getSelectedFacts(c, chart);

  const getActiveModifiers = (c) =>
    (c?.factors || []).filter((f) => !f.archivedUnder && (c.videoChart ? f.status === 'agreed' : f.status !== 'excluded'));

  const computeSourceSnapshot = (c) => {
    const chart = getChartForCase(c);
    const hasVid = caseHasVideo(c);
    const allFacts = buildCaseFacts(c, chart);
    const selectedFacts = getSelectedFactsList(c, chart);
    const evList = getSelectedEvidence(c, chart);
    const calc = computeNegotiatedRatio(c);
    const mods = getActiveModifiers(c);
    const evCams = hasVid
      ? [...new Set(evList.map((e) => {
          const camId = e.cam || e.moments?.[0]?.cam;
          if (!camId) return '';
          return ctx.fn.getCamShortName ? ctx.fn.getCamShortName(camId) : `Cam ${camId}`;
        }).filter(Boolean))].slice(0, 3)
      : [];
    const videoSig = (c.videos || []).map((v) => `${v.slot}:${v.present ? 1 : 0}`).join(',');
    const evSig = selectedFacts.map((f) => `${f.id}@${f.chosenOption?.id || 'opt'}`).join(',');
    const modSig = mods.map((m) => `${m.id}:${m.status}:${m.signedPct ?? m.delta}:${m.side}`).join(',');
    const frName = c.fieldReport?.fileName || '';
    const frStatus = c.fieldReport?.status || 'none';
    const frMeta = c.fieldReport
      ? {
          fileName: c.fieldReport.fileName,
          fileType: c.fieldReport.fileType,
          sizeKb: c.fieldReport.sizeKb,
          status: c.fieldReport.status,
          uploadedAt: c.fieldReport.uploadedAt,
        }
      : null;
    const stmtSnapshots = normalizePartyStatements(c.partyStatements).map((s) => ({ ...s }));
    const fingerprint = `${chart.code}|${calc.text}|${evSig}|fr:${frName || 'none'}:${frStatus}|${modSig}|${videoSig}`;
    return {
      fingerprint,
      hasVideo: hasVid,
      chartCode: chart.code,
      chartLabel: scenarioLabel(chart),
      chartTitle: chart.title,
      baseRatio: chart.baseRatio,
      finalRatio: calc.text,
      finalOur: calc.finalOur,
      finalOpp: calc.finalOpp,
      videoReview: c.videoChart ? {
        facts: selectedFacts.map(f => ({
          title: f.title,
          value: f.chosenOption?.label || f.observation?.summary || f.chosenOption?.sources[0]?.text || '',
        })),
        adjustments: mods.map(m => {
          const pct = getModifierDisplayPct(m);
          return { title: m.title, value: `${m.side === 'insured' ? 'Insured' : 'Counterparty'} ${pct > 0 ? '+' : ''}${pct}%` };
        }),
        events: (c.events || []).map(event => event.name),
        cameras: c.videos.filter(v => v.present).map(v => v.label),
      } : null,
      evidenceCount: selectedFacts.length,
      evidenceTotal: c.videoChart ? allFacts.filter(f => !f.empty).length : Math.max(selectedFacts.length, allFacts.length),
      evidenceCams: evCams,
      evidenceSummary: selectedFacts.map((f) => f.title).slice(0, 3),
      modifiersCount: mods.length,
      agreedModCount: calc.agreedCount,
      pendingModCount: calc.pendingCount,
      netModDelta: calc.finalOur - calc.baseOur,
      modifiersSummary: mods.map((m) => {
        const pct = getModifierDisplayPct(m);
        return `${m.title} (${pct > 0 ? '+' : ''}${pct}%)`;
      }).slice(0, 3),
      fieldReportName: frName,
      fieldReportStatus: frStatus,
      fieldReport: frMeta,
      partyStatements: stmtSnapshots,
    };
  };

  const buildDefaultNextAction = (c, chart) =>
    `Proceed with ${scenarioLabel(chart)} settlement notice to ${c.customerName || 'the insured party'} and confirm counterparty insurer acknowledgment within 5 business days.`;

  const buildAiNoticeSummary = (c, chart, snap, fields) => {
    const rawInterp = String(fields?.explanation || c?.interpretation || '').trim();
    const evPhrase = snap.evidenceCount > 0
      ? `${snap.evidenceCount} verified case fact${snap.evidenceCount === 1 ? '' : 's'}`
      : (snap.hasVideo ? 'synchronized camera feeds' : 'recorded case statements');
    const baseText = `Case ${c.id} assessment completed under ${scenarioLabel(chart)} (${chart.title}) with a final fault split of Insured ${snap.finalOur}% : Counterparty ${snap.finalOpp}% based on ${evPhrase}.`;
    return rawInterp ? `${baseText} ${rawInterp}` : baseText;
  };

  const ensureKniaReconciliation = (c) => {
    if (!c) return null;
    if (!c.kniaReconciliation) {
      c.kniaReconciliation = createDefaultKniaReconciliation(c);
    }
    if (!['yes', 'no', 'unknown'].includes(c.kniaReconciliation.match)) {
      c.kniaReconciliation.match = 'unknown';
    }
    if (c.kniaReconciliation.match === 'no' && c.kniaReconciliation.kniaChart === c.selectedChart) {
      c.kniaReconciliation.kniaChart = null;
    }
    return c.kniaReconciliation;
  };

  const renderKniaBodyHtml = (c, canEdit) => {
    const rec = ensureKniaReconciliation(c);
    if (!rec || rec.match !== 'no') return '';
    const kniaChartObj = (!rec.undetermined && rec.kniaChart && rec.kniaChart !== c.selectedChart)
      ? KNIA_CHART_CATALOG.find((x) => x.code === rec.kniaChart) || null
      : null;
    const kniaThumbSvg = (kniaChartObj && ctx.fn.buildScenarioSimulationSvg)
      ? ctx.fn.buildScenarioSimulationSvg(kniaChartObj, { animated: false })
      : '';

    let pickInnerHtml = '';
    if (kniaChartObj) {
      pickInnerHtml = `
        <div class="ux-s4-knia__picked">
          ${kniaThumbSvg ? `<div class="ux-s4-row-sim" aria-hidden="true">${kniaThumbSvg}</div>` : ''}
          <div class="ux-s4-knia__pick-info">
            <span class="ux-s4-knia__pick-title">${esc(kniaChartObj.title)}</span>
            <span class="ux-s4-row__meta ux-num">${esc(scenarioLabel(kniaChartObj))}</span>
          </div>
        </div>
        ${canEdit ? '<ds-button variant="secondary" data-ux-s4-knia-pick>Change</ds-button>' : ''}
      `;
    } else if (!canEdit && rec.undetermined) {
      pickInnerHtml = `
        <div class="ux-s4-knia__pick-info ux-s4-knia__pick-info--row">
          <span class="ux-s4-knia__pick-title">No matching KNIA scenario</span>
          <ds-badge pill tone="default">No KNIA</ds-badge>
        </div>
      `;
    } else {
      pickInnerHtml = `
        <span class="ux-s4-knia__pick-placeholder">KNIA scenario</span>
        ${canEdit ? '<ds-button variant="secondary" data-ux-s4-knia-pick>Select scenario</ds-button>' : ''}
      `;
    }

    return `
      <div class="ux-s4-knia__pick">${pickInnerHtml}</div>
      ${canEdit ? `
        <div class="ux-field ux-s4-knia__reason">
          <label class="ux-label" for="ux-s4-knia-reason">Reason</label>
          <ds-input id="ux-s4-knia-reason" type="text" data-ux-s4-knia-reason placeholder="Explain why this differs from KNIA..."></ds-input>
        </div>
      ` : (String(rec.reason || '').trim() ? `
        <div class="ux-field ux-s4-knia__reason">
          <span class="ux-label">Reason</span>
          <p class="ux-s4-row__desc">${esc(String(rec.reason || '').trim())}</p>
        </div>
      ` : '')}
    `;
  };

  const renderKniaReconciliationHtml = (c, canEdit) => {
    const rec = ensureKniaReconciliation(c);
    if (!rec) return '';
    const matchVal = (rec.match === 'yes' || rec.match === 'no' || rec.match === 'unknown') ? rec.match : 'unknown';
    const showNoBody = matchVal === 'no';

    return `
      <div class="ux-s4-knia" data-ux-s4-knia>
        <div class="ux-s4-knia__head">
          <span class="ux-s4-knia__label">Aligns with official KNIA scenario</span>
          <ds-segmented class="ux-s4-knia__seg" data-ux-s4-knia-match value="${esc(matchVal)}" ${canEdit ? '' : 'disabled'} aria-label="Aligns with official KNIA scenario">
            <button value="yes">Yes</button>
            <button value="no">No</button>
            <button value="unknown">Unknown</button>
          </ds-segmented>
        </div>
        ${showNoBody ? `
          <div class="ux-s4-knia__body">${renderKniaBodyHtml(c, canEdit)}</div>
        ` : ''}
      </div>
    `;
  };

  const isReportConfirmed = (c, st) => {
    const vInfo = ctx.fn.getActiveVersionNode?.(c);
    if (vInfo) return Boolean(vInfo.isConfirmed) && st?.reportStatus === 'confirmed';
    return st?.reportStatus === 'confirmed';
  };

  const reportTimestamp = c => c.videoChart
    ? new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : nowStamp();

  const ensureExportState = (c) => {
    if (!c) return null;
    if (c.exportState) return c.exportState;

    const snap = computeSourceSnapshot(c);
    const chart = getChartForCase(c);
    const profile = CASE_SCENARIO_PROFILES[c.scenario] || CASE_SCENARIO_PROFILES['Intersection T-bone'];
    const vInfo = ctx.fn.getActiveVersionNode?.(c);
    const initialConfirmed = Boolean(c.isClosed || vInfo?.isConfirmed);
    const activeNodeId = vInfo?.isConfirmed ? vInfo.node?.ver : vInfo?.node?.id;
    const stamp = reportTimestamp(c);
    const basisSourceText = snap.hasVideo
      ? `verified camera feeds (${profile.signalState.toLowerCase()})`
      : 'submitted party statements (statement-based assessment)';
    const defaultExplanation = c.interpretation
      || `${scenarioLabel(chart)} (${chart.title}) matches ${basisSourceText}. Final fault split ${snap.finalRatio} reflects confirmed base ratio ${snap.baseRatio} and reviewed adjustments.`;
    const defaultNextAction = c.videoChart
      ? 'Review the final ratio and the agreed adjustments with both parties.'
      : buildDefaultNextAction(c, chart);
    const defaultNotes = c.videoChart
      ? `Sources reviewed · ${[...snap.videoReview.cameras.map(label => label + ' video'), snap.fieldReportName,
          ...new Set(snap.partyStatements.map(s => getPartyRoleLabel(s.party) + ' statement'))].filter(Boolean).join(', ')}.`
      : snap.hasVideo
      ? `Internal review completed for ${c.id}. Raw camera clips and statement records retained in internal dossier; excluded from external notice.`
      : `Internal review completed for ${c.id} without video footage. Statement records retained in internal dossier; excluded from external notice.`;
    const defaultUncertainty = c.videoChart
      ? (c.videoFacts?.find(f => f.id === '3-2' && f.videoReading === 'Unreadable')?.unknownNote || 'The recording alone does not establish the exact vehicle speeds.')
      : snap.hasVideo
      ? (c.haltReason || 'Exterior cameras omit driver gaze and CAN brake pressure telemetry.')
      : 'No dashcam or CCTV video attached; assessment relies on submitted party statements.';
    const presentVideos = (Array.isArray(c.videos) ? c.videos : []).filter((v) => v.present);
    const missingVideos = (Array.isArray(c.videos) ? c.videos : []).filter((v) => !v.present).map((v) => v.label || v.slot);
    const defaultCameraCoverage = c.videoChart
      ? presentVideos.map(v => `${v.label} · ${v.name} (${Number(v.durationSec).toFixed(1)} s)`).join(', ')
      : presentVideos.length === 0
      ? 'No video attached · Statement-based assessment.'
      : (missingVideos.length
          ? `Missing camera channels: ${missingVideos.join(', ')}`
          : 'All 4 synced camera channels present.');

    const versions = [];
    if (!c.videoChart && !initialConfirmed && c.versions && c.versions.length > 0) {
      versions.push({
        ver: 'v0',
        status: 'superseded',
        createdAt: c.versions[0]?.createdAt || 'Yesterday 16:30:05',
        confirmedAt: c.versions[0]?.createdAt || 'Yesterday 16:30:05',
        sourceFingerprint: snap.fingerprint,
        snapshot: { ...snap },
        fields: {
          explanation: c.versions[0]?.interpretation || defaultExplanation,
          nextAction: defaultNextAction,
          internalNotes: 'Initial Step 2 corroboration snapshot.',
        },
        exportedPdf: false,
      });
    }

    const reportFields = {
      explanation: defaultExplanation,
      nextAction: defaultNextAction,
      internalNotes: defaultNotes,
      uncertainty: defaultUncertainty,
      cameraCoverage: defaultCameraCoverage,
    };
    const curVer = (vInfo?.isConfirmed && vInfo.node?.ver) ? vInfo.node.ver : `v${versions.length + 1}`;
    versions.unshift({
      ver: curVer,
      status: initialConfirmed ? 'confirmed' : 'draft',
      createdAt: stamp,
      confirmedAt: initialConfirmed ? stamp : null,
      sourceFingerprint: snap.fingerprint,
      snapshot: { ...snap },
      fields: { ...reportFields },
      exportedPdf: Boolean(c.isClosed),
    });

    const latestConfirmedVer = initialConfirmed ? versions[0] : null;
    const noticeNextAction = latestConfirmedVer?.fields?.nextAction || defaultNextAction;

    c.exportState = {
      activeTab: 'report',
      reportStatus: initialConfirmed ? 'confirmed' : 'draft',
      _syncedNodeId: activeNodeId || null,
      currentVer: curVer,
      updatedAt: stamp,
      fields: reportFields,
      reportVersions: versions,
      selectedVer: curVer,
      sourceChanges: [],
      inlineEditField: null,
      justConfirmed: false,
      versionHistoryOpen: true,
      linkHistoryOpen: false,
      noticeHistoryOpen: false,
      notice: {
        status: 'draft',
        versionNum: 1,
        blocks: {
          result: true,
          ratio: true,
          nextAction: true,
          resultLink: true,
        },
        customText: {
          result: buildAiNoticeSummary(c, chart, snap, { explanation: defaultExplanation }),
          ratio: `Insured ${snap.finalOur}% : Counterparty ${snap.finalOpp}%`,
        },
        customEdited: {
          result: false,
          ratio: false,
          nextAction: false,
        },
        confirmedNextAction: noticeNextAction,
        channels: { email: true, kakao: true },
        validationError: '',
        channelResults: { email: 'pending', kakao: 'pending' },
        links: [
          {
            id: 'v1',
            url: `https://result.smtratio.app/r/${String(c.id || 'case').toLowerCase()}-8k2m`,
            status: 'active',
            createdAt: stamp,
            expiresAt: '2026-12-16 23:59',
          },
        ],
        history: [],
      },
    };
    return c.exportState;
  };

  const getLatestConfirmedVersion = (st) =>
    (st?.reportVersions || []).find((v) => v.status === 'confirmed' || v.status === 'stale') || null;

  const computeChangesBetween = (prevSnap, liveSnap) => {
    const changes = [];
    if (!prevSnap || !liveSnap) return changes;
    if (prevSnap.chartCode !== liveSnap.chartCode) {
      changes.push({
        field: 'Accident scenario (Chart)',
        before: `${prevSnap.chartLabel} (${prevSnap.baseRatio})`,
        after: `${liveSnap.chartLabel} (${liveSnap.baseRatio})`,
      });
    }
    if (prevSnap.evidenceCount !== liveSnap.evidenceCount) {
      changes.push({
        field: 'Selected evidence',
        before: `${prevSnap.evidenceCount} cues selected`,
        after: `${liveSnap.evidenceCount} cues selected`,
      });
    }
    if (prevSnap.finalRatio !== liveSnap.finalRatio) {
      changes.push({
        field: 'Final fault ratio',
        before: prevSnap.finalRatio,
        after: liveSnap.finalRatio,
      });
    }
    if (prevSnap.modifiersCount !== liveSnap.modifiersCount) {
      changes.push({
        field: 'Adjustments',
        before: `${prevSnap.modifiersCount} active`,
        after: `${liveSnap.modifiersCount} active`,
      });
    }
    if ((prevSnap.fieldReportName || '') !== (liveSnap.fieldReportName || '') || (prevSnap.fieldReportStatus || 'none') !== (liveSnap.fieldReportStatus || 'none')) {
      changes.push({
        field: 'Field report',
        before: prevSnap.fieldReportName || 'None',
        after: liveSnap.fieldReportName || 'None',
      });
    }
    if (changes.length === 0 && prevSnap.fingerprint !== liveSnap.fingerprint) {
      changes.push({
        field: 'Source case telemetry',
        before: 'Confirmed snapshot state',
        after: 'Updated in upstream module',
      });
    }
    return changes;
  };

  const syncExportStaleness = (c) => {
    const st = ensureExportState(c);
    if (!st) return st;
    const liveSnap = computeSourceSnapshot(c);
    const vInfo = ctx.fn.getActiveVersionNode?.(c);
    const activeNodeId = vInfo?.isConfirmed ? vInfo.node?.ver : vInfo?.node?.id;

    if (vInfo && activeNodeId && st._syncedNodeId !== activeNodeId) {
      st._syncedNodeId = activeNodeId;
      if (vInfo.isConfirmed) {
        const targetVer = vInfo.node.ver;
        st.reportStatus = 'confirmed';
        st.currentVer = targetVer;
        st.selectedVer = targetVer;
        const existing = st.reportVersions.find((v) => v.ver === targetVer);
        if (existing) {
          existing.status = 'confirmed';
          existing.confirmedAt = existing.confirmedAt || vInfo.node?.time || nowStamp();
          existing.sourceFingerprint = liveSnap.fingerprint;
          existing.snapshot = { ...liveSnap };
        } else {
          st.reportVersions.unshift({
            ver: targetVer,
            status: 'confirmed',
            createdAt: vInfo.node?.time || nowStamp(),
            confirmedAt: vInfo.node?.time || nowStamp(),
            sourceFingerprint: liveSnap.fingerprint,
            snapshot: { ...liveSnap },
            fields: { ...st.fields },
            exportedPdf: Boolean(c.isClosed || vInfo.node?.pdfExportedAt),
          });
        }
        st.sourceChanges = [];
      } else {
        st.reportStatus = 'draft';
        st.sourceChanges = [];
      }
    }

    const activeVer = st.reportVersions.find((v) => v.ver === st.currentVer);

    if (st.reportStatus === 'confirmed' && activeVer && activeVer.sourceFingerprint !== liveSnap.fingerprint) {
      st.reportStatus = 'stale';
      activeVer.status = 'stale';
      st.sourceChanges = computeChangesBetween(activeVer.snapshot, liveSnap);
      logActivity(c.id, 'REPORT', `Report ${st.currentVer} flagged Needs review after upstream source update`, 'System');
    } else if (st.reportStatus === 'stale' && activeVer) {
      st.sourceChanges = computeChangesBetween(activeVer.snapshot, liveSnap);
      if (st.sourceChanges.length === 0) {
        st.sourceChanges = [
          {
            field: 'Upstream source modified',
            before: activeVer.snapshot?.finalRatio || liveSnap.finalRatio,
            after: 'Requires new report confirmation',
          },
        ];
      }
    } else if (st.reportStatus === 'draft' && activeVer) {
      activeVer.snapshot = { ...liveSnap };
      activeVer.sourceFingerprint = liveSnap.fingerprint;
      activeVer.fields = { ...st.fields };
      if (!st.notice.customEdited?.nextAction) {
        st.notice.confirmedNextAction = getLatestConfirmedVersion(st)?.fields?.nextAction || st.fields.nextAction;
      }
    }
    return st;
  };

  const getActiveLink = (st) => st?.notice?.links?.[0] || null;

  const applyReportFieldUpdate = (caseRef, key, label, rawVal) => {
    const val = String(rawVal || '').trim() || '-';
    const st = ensureExportState(caseRef);
    const stamp = nowStamp();
    st.fields[key] = val;
    st.updatedAt = stamp;
    const cur = st.reportVersions.find((v) => v.ver === st.currentVer);
    if (cur) {
      cur.fields[key] = val;
      cur.updatedAt = stamp;
    }
    if (key === 'explanation') {
      caseRef.interpretation = val;
      if (!st.notice.customEdited?.result) {
        st.notice.customText.result = buildAiNoticeSummary(
          caseRef,
          getChartForCase(caseRef),
          computeSourceSnapshot(caseRef),
          st.fields
        );
      }
    }
    if (key === 'nextAction' && !st.notice.customEdited?.nextAction) {
      st.notice.confirmedNextAction = val;
    }
    logActivity(caseRef.id, 'REPORT', `Updated ${label.toLowerCase()} in ${st.currentVer}`, 'Adjuster');
    showUxToast(`${label} saved to report ${st.currentVer}.`);
    return true;
  };

  let confirmTimer = 0;

  const focusDsTextarea = (hostEl) => {
    requestAnimationFrame(() => {
      const inner = hostEl?.shadowRoot?.querySelector('textarea') || hostEl?.querySelector('textarea') || hostEl;
      inner?.focus?.({ preventScroll: true });
    });
  };

  const AI_RUN_MS = 1800;
  const aiTimers = new Map();
  ctx.fn.exportRunning = (c, id) => [...aiTimers.keys()].some(key => key.startsWith(`${c.id}:${id}:`));

  const renderAiStatusHtml = (st, key) => {
    const done = st?.aiRun?.[key] === 'done';
    const doneLabel = key === 'mainEvents' ? 'AI listed' : 'AI drafted';
    return `<span class="ux-s4-ai-status" data-ux-s4-ai-key="${key}" data-state="${done ? 'done' : 'running'}">${done
      ? `<ds-badge pill tone="green" class="ux-s4-ai-badge"><span class="ux-s4-ai-status__check" aria-hidden="true">${ICON_CHECK}</span><span>${doneLabel}</span></ds-badge>`
      : '<ds-ai-status variant="thinking" label="AI analyzing"></ds-ai-status>'}</span>`;
  };

  const scheduleAiRuns = (c, st, rootEl) => {
    if (ctx.fn.inactiveDraft(c)) return;
    const draft = c.versioning.activeNodeId;
    const status = st.aiRun;
    rootEl.querySelectorAll('[data-ux-s4-ai-key]').forEach((el) => {
      const key = el.dataset.uxS4AiKey;
      if (st.aiRun[key] === 'done') return;
      const timerKey = `${c.id}:${draft}:${key}`;
      if (aiTimers.has(timerKey)) return;
      aiTimers.set(timerKey, setTimeout(() => {
        aiTimers.delete(timerKey);
        if (!ctx.fn.exportRunning(c, draft)) ctx.fn.dismissFinishedProgress(c, draft);
        status[key] = 'done';
        if (ctx.store.activeCaseId !== c.id || c.versioning.activeNodeId !== draft || ctx.store.activeStep !== 4) return;
        ctx.fn.stepPanels[4]?.querySelectorAll(`[data-ux-s4-ai-key="${key}"]`).forEach((live) => {
          live.outerHTML = renderAiStatusHtml(st, key);
        });
      }, AI_RUN_MS));
    });
  };

  const ASSESSMENT_FIELD_LABELS = {
    explanation: 'Employee explanation',
    nextAction: 'Next action',
    internalNotes: 'Internal notes',
  };

  const renderAssessmentRowInner = (key, label, canEdit, isRowEditing, val) => `
    <div class="ux-s4-row__head">
      <span class="ux-s4-row__title">${esc(label)}</span>
      ${canEdit && !isRowEditing ? `<ds-button variant="secondary" data-ux-s4-edit-report="${key}" aria-label="Edit ${esc(label)}">Edit</ds-button>` : ''}
    </div>
    ${isRowEditing ? `
      <div class="ux-s4-inline-editor">
        <ds-textarea rows="3" data-ux-s4-inline-input="${key}" aria-label="${esc(label)}"></ds-textarea>
        <div class="ux-s4-inline-editor__actions">
          <ds-button variant="secondary" data-ux-s4-inline-cancel>Cancel</ds-button>
          <ds-button variant="primary" data-ux-s4-inline-save="${key}">Save</ds-button>
        </div>
      </div>
    ` : `<p class="ux-s4-row__desc">${esc(val || 'Not provided')}</p>`}
  `;

  const renderScenarioPlainProseHtml = (ch) => {
    const basisMap = new Map((ch?.kniaBasis || []).map((b) => [b.id, b]));
    const template = String(ch?.kniaProse || '');
    if (!template) return esc((ch?.criteria || []).join(' '));
    return esc(template.replace(/\{([a-zA-Z0-9_-]+)\}/g, (_match, id) => basisMap.get(id)?.highlight || ''));
  };

  // Preview, confirmation and print all read the same review snapshot.
  const renderVideoPaper = (c, snap, version, fields) => {
    const { facts, adjustments, events } = snap.videoReview;
    const status = { confirmed: 'Confirmed', stale: 'Needs review', draft: 'Draft' }[version.status] || 'Draft';
    const details = items => `<dl>${items.map(({ title, value }) =>
      `<div><dt>${esc(title)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
    const timeline = fields.mainEvents || events;
    return `
      <article class="ux-s4-report-paper" data-vu-report>
        <header class="ux-s4-report-paper__head">
          <div>
            <span class="ux-s4-report-paper__sub">SMT Ratio · Video Understanding</span>
            <strong>Internal assessment report</strong>
          </div>
          <div>
            <strong>${esc(c.id)}</strong>
            <span class="ux-s4-report-paper__sub">${esc(status)} · ${esc(version.ver)}</span>
          </div>
        </header>
        <div class="ux-s4-report-paper__metrics ux-num">
          <div><span>Insured</span><strong>${snap.finalOur}%</strong></div>
          <div><span>Counterparty</span><strong>${snap.finalOpp}%</strong></div>
          <div><span>Internal base</span><strong>${esc(snap.baseRatio)}</strong></div>
          <div><span>Selected facts</span><strong>${snap.evidenceCount} / ${snap.evidenceTotal}</strong></div>
        </div>
        <section class="ux-s4-report-paper__sec">
          <strong>${esc(snap.chartLabel)} · ${esc(snap.chartTitle)}</strong>
          <p>${esc(fields.explanation)}</p>
        </section>
        ${timeline.length ? `<section class="ux-s4-report-paper__sec">
          <strong>Main events</strong>
          <ol>${timeline.map(event => `<li>${esc(event)}</li>`).join('')}</ol>
        </section>` : ''}
        <section class="ux-s4-report-paper__sec">
          <strong>Agreed adjustments</strong>
          ${adjustments.length ? details(adjustments) : '<p>No adjustments applied.</p>'}
        </section>
        ${facts.length ? `<section class="ux-s4-report-paper__sec" data-vu-report-facts>
          <strong>Selected facts</strong>${details(facts)}
        </section>` : ''}
        ${[['Uncertainty', fields.uncertainty], ['Next action', fields.nextAction], ['Internal notes', fields.internalNotes]]
          .filter(([, value]) => value).map(([label, value]) =>
            `<section class="ux-s4-report-paper__sec"><strong>${label}</strong><p>${esc(value)}</p></section>`).join('')}
        <footer class="ux-s4-report-paper__foot">${esc([c.id, c.plate, fields.cameraCoverage,
          version.confirmedAt && `Confirmed ${version.confirmedAt}`].filter(Boolean).join(' · '))}</footer>
      </article>`;
  };

  const renderReportPaperHtml = (c, st, snapObj, fields) => {
    const snap = snapObj?.snapshot || computeSourceSnapshot(c);
    if (snap.videoReview) return renderVideoPaper(c, snap, snapObj || { ver: st.currentVer }, fields);
    const verLabel = snapObj?.ver || st.currentVer;
    const isConfirmedVer = snapObj?.status === 'confirmed';
    const isDraftVer = !snapObj || snapObj.status === 'draft';
    const refStmts = !isDraftVer && Array.isArray(snapObj?.snapshot?.partyStatements)
      ? snapObj.snapshot.partyStatements
      : normalizePartyStatements(c.partyStatements);
    const stmtPaperSummary = refStmts.length
      ? refStmts.map((s) => `[${getPartyRoleLabel(s.party)}] ${s.title}: ${s.statement}`).join(' · ')
      : 'No party statements recorded';
    const activeReport = !isDraftVer && snapObj?.snapshot && 'fieldReport' in snapObj.snapshot
      ? snapObj.snapshot.fieldReport
      : c.fieldReport;
    const reportLine = (activeReport && activeReport.status === 'ready' && activeReport.fileName) ? activeReport.fileName : 'None attached';
    return `
      <div class="ux-s4-report-paper">
        <div class="ux-s4-report-paper__head">
          <div>
            <strong>SMT Ratio · Internal Assessment Dossier</strong>
            <span class="ux-s4-report-paper__sub">${esc(c.plate || '')} · ${esc(c.location || '')}</span>
          </div>
          <ds-badge pill tone="${isConfirmedVer ? 'green' : 'default'}">${esc(verLabel)}</ds-badge>
        </div>
        <div class="ux-s4-report-paper__metrics">
          <div><span>Accident case</span><strong>${esc(snap.chartLabel)}</strong></div>
          <div><span>Base ratio</span><strong>${esc(snap.baseRatio)}</strong></div>
          <div><span>Final ratio</span><strong>${esc(snap.finalRatio)}</strong></div>
          <div><span>Evidence</span><strong>${snap.evidenceCount} selected</strong></div>
        </div>
        <div class="ux-s4-report-paper__sec"><strong>Accident case</strong><p>${esc(snap.chartTitle)}</p></div>
        <div class="ux-s4-report-paper__sec"><strong>Field report</strong><p>${esc(reportLine)}</p></div>
        <div class="ux-s4-report-paper__sec"><strong>Selected evidence (Video &amp; Field report)</strong><p>${esc((snap.evidenceSummary || []).join(' · ') || 'No evidence selected')}</p></div>
        <div class="ux-s4-report-paper__sec"><strong>Adjustment factors</strong><p>${esc((snap.modifiersSummary || []).join(' · ') || 'No active adjustment factors')}</p></div>
        <div class="ux-s4-report-paper__sec"><strong>Reference · Party statements</strong><p>${esc(stmtPaperSummary)}</p></div>
        <div class="ux-s4-report-paper__sec"><strong>Employee explanation</strong><p>${esc(fields.explanation)}</p></div>
        <div class="ux-s4-report-paper__sec"><strong>Next action</strong><p>${esc(fields.nextAction)}</p></div>
        <div class="ux-s4-report-paper__sec"><strong>Internal notes (not shared)</strong><p>${esc(fields.internalNotes)}</p></div>
        <div class="ux-s4-report-paper__foot">
          Metadata: Version ${esc(verLabel)} · ${esc(snap.chartLabel)} · ${snap.evidenceCount} evidence cues · ${snapObj?.confirmedAt ? `Confirmed ${esc(snapObj.confirmedAt)}` : 'Unconfirmed draft'}
        </div>
      </div>
    `;
  };

  const formatDeltaText = (delta) => {
    const n = Math.round(Number(delta) || 0);
    return n > 0 ? `+${n}%` : n < 0 ? `${n}%` : '0%';
  };

  const formatCompactStamp = (stamp) => String(stamp || '').replace(/(\d{2}:\d{2}):\d{2}\b/, '$1');

  const bindSplitBarTrack = (rootEl, selector, pct) => {
    const track = rootEl?.querySelector(selector);
    if (track) track.style.setProperty('--ratio-a', clampRatioUnit(pct));
  };

  const ensureEditDialogWired = () => {
    if (editDialogBound || !dialogs.exportEdit) return;
    editDialogBound = true;
    const dlg = dialogs.exportEdit;
    const saveBtn = dlg.querySelector('[data-ux-export-edit-save]');
    const textareaEl = dlg.querySelector('#ux-export-edit-textarea');
    const ratioSliderEl = dlg.querySelector('#ux-export-edit-ratio-slider');
    const ratioOurEl = dlg.querySelector('[data-ux-export-ratio-our]');
    const ratioOppEl = dlg.querySelector('[data-ux-export-ratio-opp]');

    const syncRatioSliderUi = (ourVal) => {
      const clamped = Math.max(0, Math.min(100, Math.round(Number(ourVal) || 0)));
      if (ratioSliderEl) {
        ratioSliderEl.value = String(clamped);
        ratioSliderEl.style.setProperty('--ratio-pct', `${clamped}%`);
      }
      if (ratioOurEl) ratioOurEl.textContent = `${clamped}%`;
      if (ratioOppEl) ratioOppEl.textContent = `${100 - clamped}%`;
      dlg.querySelectorAll('[data-ux-ratio-preset]').forEach((btn) => {
        btn.dataset.active = String(Number(btn.dataset.uxRatioPreset) === clamped);
      });
    };

    ratioSliderEl?.addEventListener('input', () => {
      syncRatioSliderUi(ratioSliderEl.value);
    });

    dlg.querySelectorAll('[data-ux-ratio-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncRatioSliderUi(btn.dataset.uxRatioPreset);
      });
    });

    saveBtn?.addEventListener('click', () => {
      if (!activeEditTarget || (ctx.store.activeNav === 'video-detail') !== Boolean(activeEditTarget.caseRef?.videoChart)) return;
      const { caseRef, scope, key, label, mode } = activeEditTarget;
      const st = ensureExportState(caseRef);
      if (scope === 'report' && (ctx.fn.isViewOnly(caseRef) || st.reportStatus !== 'draft')) {
        activeEditTarget = null;
        closeDialogSmooth(dlg);
        showUxToast('Create a new report version before editing.');
        return;
      }
      if (scope === 'notice' && (caseRef.isClosed || !isReportConfirmed(caseRef, st) || st.notice.status !== 'draft')) {
        activeEditTarget = null;
        closeDialogSmooth(dlg);
        showUxToast('Open an editable notice draft before changing its wording.');
        return;
      }
      if (mode === 'ratio-slider') {
        const ourPct = Math.max(0, Math.min(100, Math.round(Number(ratioSliderEl?.value) || 0)));
        const nextRatioText = `Insured ${ourPct}% : Counterparty ${100 - ourPct}%`;
        st.notice.customEdited = st.notice.customEdited || {};
        st.notice.customText.ratio = nextRatioText;
        st.notice.customEdited.ratio = true;
        logActivity(caseRef.id, 'REPORT', `Updated notice "${label}" (${nextRatioText})`, 'Adjuster');
        showUxToast(`Updated "${label}" for customer notice draft.`);
        activeEditTarget = null;
        closeDialogSmooth(dlg);
        renderStep4(caseRef);
        return;
      }
      const val = String(textareaEl?.value || '').trim() || '-';
      if (scope === 'report') {
        if (!applyReportFieldUpdate(caseRef, key, label, val)) return;
      } else if (scope === 'notice') {
        st.notice.customEdited = st.notice.customEdited || {};
        if (key === 'nextAction') {
          st.notice.confirmedNextAction = val;
          st.notice.customEdited.nextAction = true;
        } else {
          st.notice.customText[key] = val;
          st.notice.customEdited[key] = true;
        }
        logActivity(caseRef.id, 'REPORT', `Updated notice "${label}" wording`, 'Adjuster');
        showUxToast(`Updated "${label}" for customer notice draft.`);
      }
      activeEditTarget = null;
      closeDialogSmooth(dlg);
      renderStep4(caseRef);
    });
  };

  const openEditFieldModal = (c, scope, key, label, currentVal) => {
    ensureEditDialogWired();
    const dlg = dialogs.exportEdit;
    if (!dlg) return;
    const isRatioSlider = scope === 'notice' && key === 'ratio';
    activeEditTarget = { caseRef: c, scope, key, label, mode: isRatioSlider ? 'ratio-slider' : 'text' };
    const titleEl = dlg.querySelector('[data-ux-export-edit-title]');
    const subEl = dlg.querySelector('[data-ux-export-edit-sub]');
    const textareaEl = dlg.querySelector('#ux-export-edit-textarea');
    const ratioEditorEl = dlg.querySelector('[data-ux-export-ratio-editor]');
    const ratioSliderEl = dlg.querySelector('#ux-export-edit-ratio-slider');
    const ratioOurEl = dlg.querySelector('[data-ux-export-ratio-our]');
    const ratioOppEl = dlg.querySelector('[data-ux-export-ratio-opp]');

    if (titleEl) titleEl.textContent = isRatioSlider ? 'Adjust final fault ratio' : `Edit ${label}`;
    if (subEl) {
      subEl.textContent = '';
      subEl.hidden = true;
    }
    if (isRatioSlider) {
      const m = String(currentVal || '').match(/(\d+)\s*%/);
      const parsedOur = m ? Number(m[1]) : computeSourceSnapshot(c).finalOur;
      const clampedOur = Math.max(0, Math.min(100, Math.round((Number.isFinite(parsedOur) ? parsedOur : 20) / 5) * 5));
      if (textareaEl) textareaEl.hidden = true;
      if (ratioEditorEl) ratioEditorEl.hidden = false;
      if (ratioSliderEl) {
        ratioSliderEl.value = String(clampedOur);
        ratioSliderEl.style.setProperty('--ratio-pct', `${clampedOur}%`);
      }
      if (ratioOurEl) ratioOurEl.textContent = `${clampedOur}%`;
      if (ratioOppEl) ratioOppEl.textContent = `${100 - clampedOur}%`;
      dlg.querySelectorAll('[data-ux-ratio-preset]').forEach((btn) => {
        btn.dataset.active = String(Number(btn.dataset.uxRatioPreset) === clampedOur);
      });
    } else {
      if (ratioEditorEl) ratioEditorEl.hidden = true;
      if (textareaEl) {
        textareaEl.hidden = false;
        textareaEl.value = currentVal || '';
      }
    }
    openDialogSmooth(dlg);
  };

  const getLegalRulingsForChart = (chart) => ([
    ...(chart?.disputes || []).map((item) => ({ item, kind: 'dispute' })),
    ...(chart?.precedents || []).map((item) => ({ item, kind: 'precedent' })),
  ].sort((a, b) => (Number(b.item?.similarity) || 0) - (Number(a.item?.similarity) || 0)));

  const getRefBasisFactsList = (item) => {
    if (Array.isArray(item?.basisFacts) && item.basisFacts.length > 0) {
      return item.basisFacts.map((s) => String(s || '').trim()).filter(Boolean);
    }
    return String(item?.facts || '')
      .split(/[.;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  };

  const renderReferenceCardHtml = (chart, item, kind, idx) => {
    const rawId = item?.caseId || item?.id || idx;
    const refKey = `${chart.code}:${kind}:${rawId}`;

    const typeLabel = kind === 'precedent'
      ? 'Court precedent'
      : kind === 'dispute'
        ? 'Dispute decision'
        : 'Matching case';

    const favMap = {
      favorable: { label: 'Favorable', tone: 'success' },
      neutral: { label: 'Neutral', tone: 'default' },
      unfavorable: { label: 'Unfavorable', tone: 'danger' },
    };
    const favMeta = favMap[item?.favorability] || null;
    const hasSim = item?.similarity !== null && item?.similarity !== undefined && item?.similarity !== '' && Number.isFinite(Number(item.similarity));
    const simNum = hasSim ? Math.max(0, Math.min(1, Number(item.similarity))) : 0;
    const simPct = Math.round(simNum * 100);
    const simTone = simPct >= 75 ? 'success' : simPct >= 45 ? 'warning' : 'neutral';
    const simScore = hasSim ? Number(item.similarity).toFixed(2) : '';

    const assessment = String(item?.assessment || item?.relevance || '').trim();
    const fallbackCitation = String(item?.id || item?.caseId || '').replace(/^분심위\s+/, 'KNIA Dispute ');
    const sourceLabel = String(item?.source || (fallbackCitation ? `${fallbackCitation} · ${scenarioLabel(chart)}` : scenarioLabel(chart))).trim();
    const basisFacts = getRefBasisFactsList(item);

    return `
      <article class="ux-ref-card" data-expanded="false">
        <div class="ux-ref-card__body">
          <div class="ux-ref-card__top">
            <div class="ux-ref-card__badges">
              <ds-badge pill tone="default">${esc(typeLabel)}</ds-badge>
              ${hasSim ? `<span class="ux-metric-meter ux-ref-card__sim" title="Similarity ${esc(simScore)}" aria-label="Similarity ${esc(simScore)}">${renderRingMeterHtml(simPct, { tone: simTone, size: 'sm' })}<span class="ux-metric-meter__val ux-num">${esc(simScore)}</span></span>` : ''}
            </div>
            ${favMeta ? `<ds-badge pill tone="${favMeta.tone}" class="ux-ref-card__impact">${favMeta.label}</ds-badge>` : ''}
          </div>
          <h4 class="ux-ref-card__title">${esc(item?.title || '')}</h4>
          <p class="ux-ref-card__summary">${esc(item?.summary || '')}</p>
          ${assessment || sourceLabel ? `
            <div class="ux-ref-card__rows">
              ${assessment ? `
                <div class="ux-ref-card__row">
                  <span class="ux-ref-card__kicker">Assessment</span>
                  <p class="ux-ref-card__prose">${esc(assessment)}</p>
                </div>
              ` : ''}
              ${sourceLabel ? `
                <div class="ux-ref-card__row">
                  <span class="ux-ref-card__kicker">Source</span>
                  <code class="ux-ref-card__source">${esc(sourceLabel)}</code>
                </div>
              ` : ''}
            </div>
          ` : ''}
          ${basisFacts.length > 0 ? `
            <div class="ux-ref-card__basis">
              <button type="button" class="ux-ref-card__basis-toggle" data-ux-ref-toggle="${esc(refKey)}" aria-expanded="false">
                <span class="ux-ref-card__basis-label">Supporting facts</span>
                <ds-badge pill tone="default" class="ux-num">${basisFacts.length}</ds-badge>
                <svg class="ux-ref-card__chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M6 8.99993L12 14.9999L18 8.99988" stroke="currentColor" stroke-width="1.5" stroke-miterlimit="16"/>
                </svg>
              </button>
              <div class="ux-collapse" data-open="false" inert>
                <div class="ux-collapse__inner">
                  <ul class="ux-ref-card__basis-list">
                    ${basisFacts.map((factText) => `<li class="ux-ref-card__basis-item">${esc(factText)}</li>`).join('')}
                  </ul>
                </div>
              </div>
            </div>
          ` : ''}
        </div>
      </article>
    `;
  };

  const openReadOnlySectionModal = (c, sectionKey) => {
    const dlg = dialogs.pdfPreview;
    if (!dlg || !c) return;
    const titleEl = dlg.querySelector('[data-ux-pdf-title]');
    const bodyEl = dlg.querySelector('[data-ux-pdf-body]');
    if (!titleEl || !bodyEl) return;

    const videos = Array.isArray(c.videos) ? c.videos : [];
    const missingVideos = videos.filter((v) => !v.present).map((v) => v.label || v.slot);
    dlg.classList.remove('ux-dialog--fit-content', 'ux-dialog--compact-info', 'ux-dialog--scenario', 'ux-dialog--evidence', 'ux-dialog--fixed-680', 'ux-dialog--pdf-viewer', 'ux-dialog--refs');

    if (sectionKey === 'accidentInfo') {
      titleEl.textContent = 'Accident information';
      const infoItems = c.videoChart ? [
        ['Case ID', c.id],
        ...(c.plate ? [['Vehicle plate', c.plate]] : []),
        ['Accident scenario', c.scenario, true],
      ] : [
        ['Case ID', c.id || '—'],
        ['Insured customer', c.customerName || 'Insured party'],
        ['Policy number', c.policyNo || 'POL-2026'],
        ['Vehicle plate', c.plate || '—'],
        ['Accident time', c.accidentTime || 'Recent'],
        ['Scenario', c.scenario || '—'],
        ['Location', c.location || 'Intersection zone', true],
      ];
      const presentVideos = videos.filter((v) => v.present);
      const refStmts = normalizePartyStatements(c.partyStatements);
      const reportObj = c.fieldReport || null;
      const reportReady = caseHasReadableFieldReport(c);
      bodyEl.innerHTML = `
        <div class="ux-s4-info-modal">
          <div class="ux-s4-info-grid">
            ${infoItems.map(([lbl, val, spanFull]) => `
              <div class="ux-s4-info-cell ${spanFull ? 'ux-s4-info-cell--full' : ''}">
                <span class="ux-s4-detail-item__label">${esc(lbl)}</span>
                <span class="ux-s4-detail-item__val">${esc(val)}</span>
              </div>
            `).join('')}
          </div>
          <div class="ux-s4-info-cameras">
            <div class="ux-s4-info-cameras__head">
              <span class="ux-s4-detail-item__label">Field report</span>
              <span class="ux-s4-info-cameras__count">${reportObj?.fileName ? (reportReady ? 'Primary source' : 'Read failed') : 'None'}</span>
            </div>
            ${!reportObj?.fileName ? '<p class="ux-stmt-empty">No field report attached.</p>' : `
              <div class="ux-report-card" data-status="${esc(reportObj.status || 'ready')}">
                <div class="ux-report-card__head">
                  <div class="ux-report-card__lead">
                    <span class="ux-report-card__icon" aria-hidden="true">${ICON_FIELD_REPORT}</span>
                    <div class="ux-report-card__info">
                      <div class="ux-report-card__name">${esc(reportObj.fileName)}</div>
                      <div class="ux-report-card__meta ux-num">${esc(formatFieldReportMeta(reportObj))}</div>
                    </div>
                  </div>
                  ${reportReady ? '<ds-button variant="secondary" data-ux-s4-info-open-report>Open file</ds-button>' : '<ds-badge pill tone="red">Read failed</ds-badge>'}
                </div>
              </div>
            `}
          </div>
          <div class="ux-s4-info-cameras">
            <div class="ux-s4-info-cameras__head">
              <span class="ux-s4-detail-item__label">Camera feeds</span>
              <span class="ux-s4-info-cameras__count ux-num">${presentVideos.length} synced ${presentVideos.length === 1 ? 'feed' : 'feeds'}</span>
            </div>
            ${presentVideos.length === 0 ? '<p class="ux-stmt-empty">No synced camera feeds.</p>' : `
              <div class="ux-slot-grid ux-slot-grid--readonly">
                ${presentVideos.map((v) => {
                  const camLabel = v.label || (ctx.fn.getCamShortName ? ctx.fn.getCamShortName(v.slot) : `Cam ${v.slot}`);
                  const clipMeta = `${v.name || `cam0${v.slot}_synced.mp4`}${v.durationSec ? ` · ${v.durationSec}s` : ''}`;
                  return `
                    <div class="ux-video-slot" data-has-file="true">
                      <div class="ux-video-slot__head">
                        <span class="ux-video-slot__name">${esc(camLabel)}</span>
                        <ds-badge pill tone="green">Ready</ds-badge>
                      </div>
                      <div class="ux-s4-info-slot-meta ux-num">${esc(clipMeta)}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </div>
          <div class="ux-s4-info-statements">
            <div class="ux-s4-info-cameras__head">
              <span class="ux-s4-detail-item__label">Party statements · Reference</span>
              <span class="ux-s4-info-cameras__count ux-num">${refStmts.length} recorded</span>
            </div>
            ${renderReferenceStatementsListHtml(refStmts, { emptyText: 'No party statements recorded.' })}
          </div>
        </div>
      `;
      bodyEl.querySelector('[data-ux-s4-info-open-report]')?.addEventListener('click', () => {
        ctx.fn.openFieldReportPreview?.(reportObj);
      });
    } else if (sectionKey === 'mainEvents') {
      titleEl.textContent = 'Main events';
      const st = ensureExportState(c);
      if (!Array.isArray(st.fields.mainEvents)) {
        const srcEvents = Array.isArray(c.events) && c.events.length
          ? c.events
          : [{ name: 'Intersection approach & entry' }, { name: 'Primary impact point' }];
        st.fields.mainEvents = srcEvents.map((ev) =>
          [ev.name || ev.title || ev.label, ev.hud].filter(Boolean).join(' · ') || 'Keyframe event');
      }
      const renderEventsBody = (editing = false) => {
        const events = st.fields.mainEvents || [];
        bodyEl.innerHTML = `
          <div class="ux-s4-preview-sheet">
            <div class="ux-s4-events-block">
              <div class="ux-s4-events-block__head">
                <span class="ux-s4-detail-item__label">${events.length} key ${events.length === 1 ? 'event' : 'events'}</span>
                ${editing ? `
                  <div class="ux-s4-inline-editor__actions">
                    <ds-button variant="secondary" data-ux-s4-events-cancel>Cancel</ds-button>
                    <ds-button variant="primary" data-ux-s4-events-save>Save</ds-button>
                  </div>
                ` : (!ctx.fn.isViewOnly(c) ? `<ds-button variant="secondary" data-ux-s4-events-edit aria-label="Edit main events">Edit</ds-button>` : '')}
              </div>
              ${editing ? `
                <div class="ux-s4-inline-editor">
                  <ds-textarea rows="6" data-ux-s4-events-input aria-label="Edit main events"></ds-textarea>
                </div>
              ` : `
                <ul class="ux-s4-events-list">
                  ${events.map((txt) => `<li class="ux-s4-events-list__item">${esc(txt)}</li>`).join('')}
                </ul>
              `}
            </div>
          </div>
        `;
        if (editing) {
          const inputEl = bodyEl.querySelector('[data-ux-s4-events-input]');
          if (inputEl) {
            inputEl.value = events.join('\n');
            focusDsTextarea(inputEl);
          }
          bodyEl.querySelector('[data-ux-s4-events-cancel]')?.addEventListener('click', () => renderEventsBody(false));
          bodyEl.querySelector('[data-ux-s4-events-save]')?.addEventListener('click', () => {
            const rawEvents = String(bodyEl.querySelector('[data-ux-s4-events-input]')?.value || '')
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean);
            const nextEvents = rawEvents.length > 0 ? rawEvents : ['No main events recorded.'];
            st.fields.mainEvents = nextEvents;
            st.updatedAt = nowStamp();
            logActivity(c.id, 'REPORT', `Updated main events (${nextEvents.length})`, 'Adjuster');
            showUxToast('Main events saved.');
            renderEventsBody(false);
          });
        } else {
          bodyEl.querySelector('[data-ux-s4-events-edit]')?.addEventListener('click', () => renderEventsBody(true));
        }
      };
      renderEventsBody(false);
    } else if (sectionKey === 'scenario') {
      dlg.classList.add('ux-dialog--scenario');
      titleEl.textContent = 'Accident scenario';
      const chart = getChartForCase(c);
      const label = scenarioLabel(chart);
      bodyEl.innerHTML = `
        <div class="ux-as-detail" role="region" aria-label="${esc(label)} details">
          <div class="ux-as-hero">
            <div class="ux-as-sim">
              <div class="ux-as-sim__stage" data-ux-sim-stage="${esc(chart.code)}">
                ${ctx.fn.buildScenarioSimulationSvg ? ctx.fn.buildScenarioSimulationSvg(chart, { animated: true }) : ''}
                <ds-button variant="ghost" size="xs" icon-only class="ux-heading-block__replay" data-ux-replay-sim="${esc(chart.code)}" aria-label="Replay simulation" title="Replay">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
                  </svg>
                </ds-button>
              </div>
            </div>
            <div class="ux-as-ratio">
              <div class="ux-as-ratio__summary" aria-label="Base ratio ${esc(chart.baseRatio)}">
                <div class="ux-split-header">
                  <div class="ux-split-side"><span class="ux-split-side__num">${esc(chart.insuredFault)}%</span></div>
                  <div class="ux-split-side ux-split-side--right"><span class="ux-split-side__num">${esc(chart.counterpartyFault)}%</span></div>
                </div>
                ${renderSplitBarHtml({ cls: 'ux-as-split-track' })}
                <div class="ux-heading-block__parties">
                  <span class="ux-heading-block__party">
                    <span class="ux-as-dot ux-as-dot--a" aria-hidden="true"></span>
                    <span class="ux-heading-block__party-key">A</span>
                    <span>${esc(chart.partyARole || 'Insured')}</span>
                  </span>
                  <span class="ux-heading-block__party">
                    <span class="ux-heading-block__party-key">B</span>
                    <span>${esc(chart.partyBRole || 'Counterparty')}</span>
                    <span class="ux-as-dot ux-as-dot--b" aria-hidden="true"></span>
                  </span>
                </div>
              </div>
            </div>
            <div class="ux-as-basis">
              <span class="ux-as-detail__kicker">Applicability criteria</span>
              <p class="ux-as-basis__prose">${renderScenarioPlainProseHtml(chart)}</p>
            </div>
          </div>
        </div>
      `;
      bindSplitBarTrack(bodyEl, '.ux-as-split-track', chart.insuredFault);
      ctx.fn.mountScenarioSimulations?.(bodyEl);
      bodyEl.querySelectorAll('[data-ux-replay-sim]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const svg = bodyEl.querySelector('[data-ux-sim-stage] svg');
          if (svg) ctx.fn.playScenarioSimulation?.(svg, { force: true });
        });
      });
    } else if (sectionKey === 'evidence') {
      titleEl.textContent = 'Selected evidence';
      const chart = getChartForCase(c);
      const evList = getSelectedEvidence(c, chart);
      bodyEl.innerHTML = evList.length === 0
        ? '<p class="ux-subtitle">No evidence selected.</p>'
        : `
          <div class="ux-s4-evidence-readonly">
            <div class="ux-ev-list">
              ${evList.map((ev, idx) => {
                const evId = ev.id || idx;
                return `
                  <div class="ux-ev-item" data-ux-ev-id="${esc(evId)}" data-selected="true" data-active="false">
                    <div class="ux-ev-item__head">
                      <span class="ux-ev-item__main">
                        <span class="ux-ev-item__title">${esc(ev.title)}</span>
                      </span>
                      ${ev.manual ? '<span class="ux-ev-item__actions"><ds-badge pill tone="neutral">Manual</ds-badge></span>' : ''}
                    </div>
                    <p class="ux-ev-item__desc">${esc(ev.supportText)}</p>
                    ${ev.type === 'range' ? (() => {
                      const camName = ctx.fn.getCamShortName ? ctx.fn.getCamShortName(ev.cam || 1) : `Cam ${ev.cam || 1}`;
                      const startStr = String(ev.startTime || '00:09.6').replace(/^00:/, '');
                      const endStr = String(ev.endTime || '00:11.2').replace(/^00:/, '');
                      return `<div class="ux-ev-item__tags"><span class="ux-ev-tag ux-ev-tag--readonly">${ICON_CLOCK_SM}<span class="ux-num">${esc(`${camName} · 0:${startStr} – 0:${endStr}`)}</span></span></div>`;
                    })() : (Array.isArray(ev.moments) && ev.moments.length > 0 ? `
                      <div class="ux-ev-item__tags">
                        ${ev.moments.map((m) => {
                          const mMaster = Number.isFinite(m.masterSec) ? m.masterSec : ((ctx.fn.parseTimeSec?.(m.time || ev.time) || 0) + 2.6);
                          const mCam = ctx.fn.getCamShortName ? ctx.fn.getCamShortName(m.cam || ev.cam || 1) : `Cam ${m.cam || ev.cam || 1}`;
                          const mLabel = ctx.fn.formatMasterShort ? `${mCam} · ${ctx.fn.formatMasterShort(mMaster)}` : mCam;
                          return `<span class="ux-ev-tag ux-ev-tag--readonly">${ICON_CLOCK_SM}<span class="ux-num">${esc(mLabel)}</span></span>`;
                        }).join('')}
                      </div>
                    ` : '')}
                    ${ctx.fn.renderEvidenceKeyframeStackHtml ? ctx.fn.renderEvidenceKeyframeStackHtml(c, chart, ev, idx, { showAll: true, readonly: true }) : ''}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
    } else if (sectionKey === 'modifiers') {
      titleEl.textContent = 'Adjustment factors';
      const factors = (c.factors || []).filter((f) => !f.archivedUnder);
      const statusBadgeMap = {
        agreed: { label: c.videoChart ? 'Agreed' : 'Applied', tone: 'green' },
        negotiating: { label: 'Pending', tone: 'yellow' },
        excluded: { label: 'Excluded', tone: 'default' },
      };
      bodyEl.innerHTML = factors.length === 0
        ? '<p class="ux-subtitle">No adjustment factors configured for this case.</p>'
        : `
          <div class="ux-s4-modifiers-readonly" role="list" aria-label="Adjustment factors from Step 3">
            ${factors.map((f) => {
              const isOppAdd = isCounterpartyMod(f);
              const sideKey = isOppAdd ? 'counterparty' : 'insured';
              const signedPct = getModifierDisplayPct(f);
              const signedLabel = signedPct === 0 ? '0%' : `${signedPct > 0 ? '+' : ''}${signedPct}%`;
              const detailText = String(f.note ?? f.rationale ?? '').trim();
              const badge = statusBadgeMap[f.status] || statusBadgeMap.negotiating;
              return renderModifierCardHtml({
                factor: f,
                sideKey,
                partyLabel: isOppAdd ? 'Counterparty' : 'Insured',
                signedLabel,
                badgesHtml: renderModifierBadgesHtml(f),
                detailText,
                readonly: true,
                statusBadge: `<ds-badge pill tone="${badge.tone}">${esc(badge.label)}</ds-badge>`,
              });
            }).join('')}
          </div>
        `;
    } else if (sectionKey === 'matchingCases' || sectionKey === 'legalRulings') {
      dlg.classList.add('ux-dialog--refs');
      const chart = getChartForCase(c);
      const isCases = sectionKey === 'matchingCases';
      titleEl.textContent = isCases ? 'Matching cases' : 'Legal rulings';
      const items = isCases
        ? getSimilarResolvedCases(chart).map((item) => ({ item, kind: 'case' }))
        : getLegalRulingsForChart(chart);
      bodyEl.innerHTML = items.length === 0
        ? `<p class="ux-subtitle">${isCases ? 'No matching settled cases linked.' : 'No dispute decisions or court precedents linked.'}</p>`
        : `
          <div class="ux-ref-list">
            ${items.map((entry, idx) => renderReferenceCardHtml(chart, entry.item, entry.kind, idx)).join('')}
          </div>
        `;
      bodyEl.querySelectorAll('[data-ux-ref-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cardEl = btn.closest('.ux-ref-card');
          const collapseEl = btn.nextElementSibling?.classList.contains('ux-collapse')
            ? btn.nextElementSibling
            : cardEl?.querySelector('.ux-collapse');
          const expanded = !(cardEl?.dataset.expanded === 'true');
          if (cardEl) cardEl.dataset.expanded = String(expanded);
          btn.setAttribute('aria-expanded', String(expanded));
          if (collapseEl) {
            collapseEl.dataset.open = String(expanded);
            collapseEl.inert = !expanded;
          }
        });
      });
    } else {
      const st = ensureExportState(c);
      titleEl.textContent = 'Uncertainty / missing data';
      const defaultCoverage = missingVideos.length
        ? `Missing camera channels: ${missingVideos.join(', ')}`
        : 'All 4 synced camera channels present.';

      const renderUncertaintyModalBody = (editingField = null) => {
        const items = [
          {
            key: 'uncertainty',
            label: 'Edit uncertainty note',
            value: st.fields.uncertainty || c.haltReason || 'Exterior cameras omit driver gaze and CAN brake pressure telemetry.',
          },
          {
            key: 'cameraCoverage',
            label: 'Edit camera coverage note',
            value: st.fields.cameraCoverage || defaultCoverage,
          },
        ];
        bodyEl.innerHTML = `
          <div class="ux-s4-preview-sheet">
            <div class="ux-s4-detail-list">
              ${items.map((item) => `
                <div class="ux-s4-detail-item">
                  ${editingField === item.key ? `
                    <div class="ux-s4-inline-editor">
                      <ds-textarea rows="3" data-ux-s4-uncertainty-input="${item.key}" aria-label="${esc(item.label)}"></ds-textarea>
                      <div class="ux-s4-inline-editor__actions">
                        <ds-button variant="secondary" data-ux-s4-uncertainty-cancel>Cancel</ds-button>
                        <ds-button variant="primary" data-ux-s4-uncertainty-save="${item.key}">Save</ds-button>
                      </div>
                    </div>
                  ` : `
                    <span class="ux-s4-detail-item__val">${esc(item.value)}</span>
                    ${ctx.fn.isViewOnly(c) ? '' : `<div class="ux-s4-detail-item__actions"><ds-button variant="secondary" data-ux-s4-uncertainty-edit="${item.key}" aria-label="${esc(item.label)}">Edit</ds-button></div>`}
                  `}
                </div>
              `).join('')}
            </div>
          </div>
        `;
        if (editingField) {
          const activeItem = items.find((it) => it.key === editingField);
          const inputEl = bodyEl.querySelector(`[data-ux-s4-uncertainty-input="${editingField}"]`);
          if (inputEl && activeItem) {
            inputEl.value = activeItem.value;
            focusDsTextarea(inputEl);
          }
          bodyEl.querySelector('[data-ux-s4-uncertainty-cancel]')?.addEventListener('click', () => {
            renderUncertaintyModalBody(null);
          });
          bodyEl.querySelector('[data-ux-s4-uncertainty-save]')?.addEventListener('click', () => {
            const nextVal = String(bodyEl.querySelector(`[data-ux-s4-uncertainty-input="${editingField}"]`)?.value || '').trim() || '-';
            st.fields[editingField] = nextVal;
            if (editingField === 'uncertainty') c.haltReason = nextVal;
            st.updatedAt = nowStamp();
            logActivity(c.id, 'REPORT', 'Updated uncertainty / missing data note', 'Adjuster');
            showUxToast('Note saved.');
            renderUncertaintyModalBody(null);
          });
        } else {
          bodyEl.querySelectorAll('[data-ux-s4-uncertainty-edit]').forEach((btn) => {
            btn.addEventListener('click', () => {
              renderUncertaintyModalBody(btn.dataset.uxS4UncertaintyEdit || 'uncertainty');
            });
          });
        }
      };

      renderUncertaintyModalBody(null);
    }
    openDialogSmooth(dlg);
  };

  let printJob;
  const printVideoPaper = (paper, filename) => {
    if (printJob?.loading) return;
    printJob?.dispose();
    const frame = document.createElement('iframe');
    frame.dataset.vuPrint = '';
    frame.className = 'ux-sr-only';
    frame.title = filename;
    frame.tabIndex = -1;
    const dispose = () => {
      clearTimeout(timer);
      frame.remove();
      if (printJob === job) printJob = null;
    };
    const job = { loading: true, dispose };
    printJob = job;
    // Some browsers don't fire afterprint when the user cancels or printing is blocked.
    const timer = setTimeout(dispose, 60000);
    frame.addEventListener('load', async () => {
      try {
        await frame.contentDocument.fonts.ready;
        if (!frame.isConnected) return;
        const win = frame.contentWindow;
        let started = false;
        win.addEventListener('beforeprint', () => { started = true; }, { once: true });
        win.addEventListener('afterprint', dispose, { once: true });
        win.print();
        job.loading = false;
        if (!started) setTimeout(dispose, 1000);
      } catch {
        dispose();
        showUxToast('Print preview is unavailable. Open the report in a desktop browser.');
      }
    }, { once: true });
    frame.srcdoc = `<!doctype html><html lang="en" data-theme="light"><head>
      <meta charset="utf-8"><title>${esc(filename)}</title>
      <link rel="stylesheet" href="./dist/ds-shell.css">
      <link rel="stylesheet" href="./app/styles/workbench-step4.css">
      <link rel="stylesheet" href="./app/styles/video-understanding.css">
      </head><body data-vu-print>${paper}</body></html>`;
    document.body.appendChild(frame);
  };

  const mountPdfViewerIntoBody = (c, st, snapObj, fields, { dlg, titleEl = null, bodyEl, showCloseBtn = true }) => {
    const ver = snapObj?.ver || st.currentVer || 'v2';
    const pdfFilename = `${c.id}_Internal-Report_${ver}.pdf`;
    const pdfAssetUrl = 'assets/reports/CASE-2026-0145_Internal-Report_v2.pdf';
    const paper = renderReportPaperHtml(c, st, snapObj, fields);
    const video = Boolean(c.videoChart);
    const pageUrls = video ? [] : [
      'assets/reports/CASE-2026-0145_Internal-Report_v2_p1.png',
      'assets/reports/CASE-2026-0145_Internal-Report_v2_p2.png',
      'assets/reports/CASE-2026-0145_Internal-Report_v2_p3.png',
    ];
    if (titleEl) titleEl.textContent = pdfFilename;
    bodyEl.innerHTML = `
      <div class="ux-pdfv" data-ux-pdfv-root ${video ? 'data-vu-viewer' : ''}>
        <header class="ux-pdfv__bar">
          <div class="ux-pdfv__left">
            ${showCloseBtn ? `<ds-button variant="ghost" icon-only class="ux-pdfv__tool" data-ux-pdfv-close aria-label="Close preview">${ICON_CLOSE_SM}</ds-button>` : ''}
            <span class="ux-pdfv__filename" title="${esc(pdfFilename)}">${esc(pdfFilename)}</span>
          </div>
          <div class="ux-pdfv__center">
            <ds-button variant="ghost" icon-only class="ux-pdfv__tool" data-ux-pdfv-act="zoom-out" aria-label="Zoom out" title="Zoom out">${ICON_ZOOM_OUT}</ds-button>
            <ds-button variant="ghost" icon-only class="ux-pdfv__tool" data-ux-pdfv-act="zoom-in" aria-label="Zoom in" title="Zoom in">${ICON_ZOOM_IN}</ds-button>
            ${video ? '' : `<span class="ux-pdfv__sep" aria-hidden="true"></span>
            <ds-button variant="ghost" icon-only class="ux-pdfv__tool" data-ux-pdfv-act="rotate" aria-label="Rotate clockwise" title="Rotate clockwise">${ICON_ROTATE_CW}</ds-button>`}
          </div>
          <div class="ux-pdfv__right">
            <ds-button variant="ghost" icon-only class="ux-pdfv__tool" data-ux-pdfv-act="print" aria-label="Print PDF" title="Print">${ICON_PRINT}</ds-button>
            ${video ? '' : `<ds-button variant="ghost" icon-only class="ux-pdfv__tool" data-ux-pdfv-act="download" aria-label="Download PDF" title="Download">${ICON_DOWNLOAD}</ds-button>`}
          </div>
        </header>
        <div class="ux-pdfv__workspace">
          ${video ? '' : `<aside class="ux-pdfv__rail" role="navigation" aria-label="Document pages">
            ${pageUrls.map((src, i) => `
              <button type="button" class="ux-pdfv__thumb" data-ux-pdfv-page="${i + 1}" data-active="${i === 0 ? 'true' : 'false'}" aria-label="Page ${i + 1}">
                <span class="ux-pdfv__thumb-frame">
                  <img src="${src}" alt="Report page ${i + 1} thumbnail" />
                </span>
                <span class="ux-pdfv__thumb-num ux-num">${i + 1}</span>
              </button>
            `).join('')}
          </aside>`}
          <div class="ux-pdfv__stage" data-ux-pdfv-stage tabindex="0" aria-label="Report preview">
            <div class="ux-pdfv__pages" data-ux-pdfv-pages>
              ${video ? paper : ''}
              ${pageUrls.map((src, i) => `
                <div class="ux-pdfv__page" data-ux-pdfv-sheet="${i + 1}">
                  <div class="ux-pdfv__sheet-inner">
                    <img src="${src}" alt="${esc(pdfFilename)} page ${i + 1}" />
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
        ${video ? '' : `<div class="ux-sr-only">${paper}</div>`}
      </div>
    `;

    if (video) {
      dlg.addEventListener('ux-dialog-closed', () => {
        bodyEl.replaceChildren();
        if (pendingConfirmation?.caseObj === c) pendingConfirmation = null;
      }, { once: true });
    }
    const stageEl = bodyEl.querySelector('[data-ux-pdfv-stage]');
    const pagesEl = bodyEl.querySelector('[data-ux-pdfv-pages]');
    const thumbEls = Array.from(bodyEl.querySelectorAll('[data-ux-pdfv-page]'));
    const sheetEls = Array.from(bodyEl.querySelectorAll('[data-ux-pdfv-sheet]'));
    let zoom = 1;
    let rot = 0;

    const setActivePage = (pageNum) => {
      thumbEls.forEach((btn) => {
        btn.dataset.active = btn.dataset.uxPdfvPage === String(pageNum) ? 'true' : 'false';
      });
    };

    const applyTransform = () => {
      if (pagesEl) {
        pagesEl.style.setProperty('--pdfv-zoom', String(zoom));
        pagesEl.style.setProperty('--pdfv-rot', `${rot}deg`);
      }
      if (stageEl) {
        stageEl.dataset.rotated = String(rot % 180 !== 0);
      }
    };

    bodyEl.querySelector('[data-ux-pdfv-close]')?.addEventListener('click', () => closeDialogSmooth(dlg));

    bodyEl.querySelectorAll('[data-ux-pdfv-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.uxPdfvAct;
        if (act === 'zoom-in') {
          zoom = Math.min(1.8, Math.round((zoom + 0.15) * 100) / 100);
          applyTransform();
        } else if (act === 'zoom-out') {
          zoom = Math.max(0.6, Math.round((zoom - 0.15) * 100) / 100);
          applyTransform();
        } else if (act === 'rotate') {
          rot = (rot + 90) % 360;
          applyTransform();
        } else if (act === 'download') {
          const link = document.createElement('a');
          link.href = pdfAssetUrl;
          link.download = pdfFilename;
          document.body.appendChild(link);
          link.click();
          link.remove();
          showUxToast(`Downloading ${pdfFilename}`);
        } else if (act === 'print') {
          if (video) return printVideoPaper(paper, pdfFilename);
          const win = window.open(pdfAssetUrl, '_blank', 'noopener');
          if (win) {
            try {
              win.focus();
              win.print();
            } catch {
              // Cross-viewer print handled by browser PDF tab
            }
          } else {
            showUxToast(`Open ${pdfFilename} to print`);
          }
        }
      });
    });

    thumbEls.forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = Number(btn.dataset.uxPdfvPage) || 1;
        setActivePage(p);
        const target = sheetEls[p - 1];
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    if (!sheetEls.length) return;
    stageEl?.addEventListener('scroll', () => {
      const stageTop = stageEl.getBoundingClientRect().top + 120;
      let bestPage = 1;
      let bestDist = Infinity;
      sheetEls.forEach((sheet, idx) => {
        const d = Math.abs(sheet.getBoundingClientRect().top - stageTop);
        if (d < bestDist) {
          bestDist = d;
          bestPage = idx + 1;
        }
      });
      setActivePage(bestPage);
    }, { passive: true });
  };

  const openStep4PreviewModal = (c, mode = 'report', snapshotOverride = null) => {
    const dlg = dialogs.pdfPreview;
    if (!dlg) return;
    const st = syncExportStaleness(c);
    const snapObj = snapshotOverride || st.reportVersions.find((v) => v.ver === st.currentVer) || st.reportVersions[0];
    const snap = snapObj?.snapshot || computeSourceSnapshot(c);
    const fields = snapObj?.fields || st.fields;
    const titleEl = dlg.querySelector('[data-ux-pdf-title]');
    const bodyEl = dlg.querySelector('[data-ux-pdf-body]');
    if (!titleEl || !bodyEl) return;
    dlg.classList.remove('ux-dialog--fit-content', 'ux-dialog--compact-info', 'ux-dialog--scenario', 'ux-dialog--evidence', 'ux-dialog--fixed-680', 'ux-dialog--pdf-viewer');

    if (mode === 'changes') {
      titleEl.textContent = `Source changes since ${st.currentVer}`;
      const rowsHtml = (st.sourceChanges || []).map((ch) => `
        <div class="ux-s4-diff-row">
          <span class="ux-s4-diff-row__field">${esc(ch.field)}</span>
          <div class="ux-s4-diff-row__vals">
            <span class="ux-s4-diff-row__before">${esc(ch.before)}</span>
            <span class="ux-s4-diff-row__arrow" aria-hidden="true">→</span>
            <span class="ux-s4-diff-row__after">${esc(ch.after)}</span>
          </div>
        </div>
      `).join('');
      bodyEl.innerHTML = `
        <div class="ux-s4-preview-stack">
          <ds-callout tone="warning" title="Report ${esc(st.currentVer)} no longer matches upstream analysis">
            <span slot="icon" aria-hidden="true">${ICON_ALERT_TRIANGLE}</span>
            <p class="ux-s4-callout-text">Customer notices are blocked until you create and confirm a new report version.</p>
          </ds-callout>
          <div class="ux-s4-preview-sheet">${rowsHtml || '<p class="ux-subtitle">Upstream case data changed.</p>'}</div>
        </div>
      `;
    } else if (mode === 'notice') {
      const n = st.notice;
      titleEl.textContent = `Customer notice preview · v${n.versionNum}`;
      bodyEl.innerHTML = `
        <div class="ux-s4-preview-stack">
          <ds-callout tone="info" title="Customer-facing message preview">
            <span slot="icon" aria-hidden="true">${ICON_INFO_CIRCLE}</span>
            <p class="ux-s4-callout-text">No login required · Video &amp; internal adjuster notes excluded.</p>
          </ds-callout>
          <div class="ux-s4-customer-paper">
            <div class="ux-s4-customer-paper__head">
              <strong>Accident case result · ${esc(c.id)}</strong>
              <span class="ux-s4-customer-paper__meta">Customer: ${esc(c.customerName || 'Insured')} · Policy ${esc(c.policyNo || 'POL-2026')}</span>
            </div>
            ${n.blocks.result ? `<div class="ux-s4-customer-paper__sec"><span class="ux-s4-customer-paper__lbl">Processing result &amp; conclusion</span><p>${esc(n.customText.result)}</p></div>` : ''}
            ${n.blocks.ratio ? `<div class="ux-s4-customer-paper__ratio"><span class="ux-s4-customer-paper__lbl">Final fault ratio</span><strong>${esc(n.customText.ratio)}</strong></div>` : ''}
            ${n.blocks.nextAction ? `<div class="ux-s4-customer-paper__sec"><span class="ux-s4-customer-paper__lbl">Next action</span><p>${esc(n.confirmedNextAction)}</p></div>` : ''}
          </div>
        </div>
      `;
    } else {
      dlg.classList.add('ux-dialog--pdf-viewer');
      mountPdfViewerIntoBody(c, st, snapObj, fields, { dlg, titleEl, bodyEl, showCloseBtn: true });
    }
    openDialogSmooth(dlg);
  };

  const setExportConfirmChrome = (title, submitLabel) => {
    const dlg = dialogs.exportConfirm;
    if (!dlg) return;
    dlg.setAttribute('label', title);
    const titleEl = dlg.querySelector('.ux-dialog__title');
    if (titleEl) titleEl.textContent = title;
    const submitBtn = dlg.querySelector('[data-ux-export-confirm-submit]');
    if (submitBtn) submitBtn.textContent = submitLabel;
  };

  const bindPhoneCustomScrollbars = (root) => {
    if (!root) return;
    root.querySelectorAll('[data-ux-phone-scroll-wrap]').forEach((wrap) => {
      const vp = wrap.querySelector('.ux-s4-phone__viewport');
      const bar = wrap.querySelector('[data-ux-phone-scrollbar]');
      const thumb = wrap.querySelector('[data-ux-phone-scrollthumb]');
      if (!vp || !bar || !thumb) return;

      const sync = () => {
        const viewH = vp.clientHeight;
        const scrollH = vp.scrollHeight;
        const hasOverflow = viewH > 0 && scrollH > viewH + 1;
        bar.dataset.overflow = hasOverflow ? 'true' : 'false';
        if (!hasOverflow) return;
        const trackH = bar.clientHeight || Math.max(0, viewH - 16);
        const minThumb = 24;
        const thumbH = Math.max(minThumb, Math.round((viewH / scrollH) * trackH));
        const maxScroll = Math.max(1, scrollH - viewH);
        const maxY = Math.max(0, trackH - thumbH);
        const thumbY = Math.round((vp.scrollTop / maxScroll) * maxY);
        thumb.style.setProperty('--phone-thumb-h', `${thumbH}px`);
        thumb.style.setProperty('--phone-thumb-y', `${thumbY}px`);
      };

      vp.addEventListener('scroll', sync, { passive: true });
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(sync);
        ro.observe(vp);
      }
      requestAnimationFrame(sync);
      setTimeout(sync, 200);
    });
  };

  const renderPhonePreviewBodyHtml = (c, st) => {
    const n = st.notice;
    const link = getActiveLink(st);
    const linkBad = link && (link.status === 'revoked' || link.status === 'expired');
    return `
      <div class="ux-s4-customer-paper__head">
        <strong>Accident case result</strong>
        <span class="ux-s4-customer-paper__meta">${esc(c.id)} · ${esc(c.customerName || 'Insured')}</span>
      </div>
      ${n.blocks.result ? `<div class="ux-s4-customer-paper__sec"><span class="ux-s4-customer-paper__lbl">Processing result &amp; conclusion</span><p>${esc(n.customText.result)}</p></div>` : ''}
      ${n.blocks.ratio ? `<div class="ux-s4-customer-paper__ratio"><span class="ux-s4-customer-paper__lbl">Final fault ratio</span><strong>${esc(n.customText.ratio)}</strong></div>` : ''}
      ${n.blocks.nextAction ? `<div class="ux-s4-customer-paper__sec"><span class="ux-s4-customer-paper__lbl">Next action</span><p>${esc(n.confirmedNextAction)}</p></div>` : ''}
      ${n.blocks.resultLink ? `<div class="ux-s4-customer-paper__link">${linkBad ? 'New result link required before sharing' : 'View result online'}</div>` : ''}
      <div class="ux-s4-phone__footer-note">
        <span>Policy ${esc(c.policyNo || 'POL-2026')}${c.plate ? ` · ${esc(c.plate)}` : ''}</span>
        <span>Official automated notice · View-only portal</span>
      </div>
    `;
  };

  const renderPhonePreviewHtml = (c, st) => `
    <div class="ux-s4-phone" role="region" aria-label="Mobile customer notice preview">
      <span class="ux-s4-phone__hw ux-s4-phone__hw--mute" aria-hidden="true"></span>
      <span class="ux-s4-phone__hw ux-s4-phone__hw--vol-up" aria-hidden="true"></span>
      <span class="ux-s4-phone__hw ux-s4-phone__hw--vol-dn" aria-hidden="true"></span>
      <span class="ux-s4-phone__hw ux-s4-phone__hw--power" aria-hidden="true"></span>
      <div class="ux-s4-phone__bezel">
        <div class="ux-s4-phone__screen">
          <div class="ux-s4-phone__status" aria-hidden="true">
            <span class="ux-s4-phone__time ux-num">9:41</span>
            <span class="ux-s4-phone__island"><span class="ux-s4-phone__lens"></span></span>
            <span class="ux-s4-phone__indicators">
              <svg width="14" height="10" viewBox="0 0 14 10" fill="none"><rect x="0.5" y="6" width="2" height="3.5" rx="0.6" fill="currentColor"/><rect x="4" y="4.2" width="2" height="5.3" rx="0.6" fill="currentColor"/><rect x="7.5" y="2.4" width="2" height="7.1" rx="0.6" fill="currentColor"/><rect x="11" y="0.5" width="2" height="9" rx="0.6" fill="currentColor"/></svg>
              <svg width="18" height="10" viewBox="0 0 18 10" fill="none"><rect x="0.75" y="1.25" width="13.5" height="7.5" rx="2" stroke="currentColor" stroke-width="1.2"/><rect x="2.5" y="3" width="9.5" height="4" rx="0.8" fill="currentColor"/><rect x="15.5" y="3.2" width="1.6" height="3.6" rx="0.6" fill="currentColor"/></svg>
            </span>
          </div>
          <div class="ux-s4-phone__scroll-wrap" data-ux-phone-scroll-wrap>
            <div class="ux-s4-phone__viewport" tabindex="0" aria-label="Scrollable mobile notice content">
              <div class="ux-s4-phone__appbar">
                <span class="ux-s4-phone__brand">SMT Ratio</span>
                <span class="ux-s4-phone__url-pill">result.smtratio.app</span>
              </div>
              <div class="ux-s4-phone__body" data-ux-s4-phone-preview-body>${renderPhonePreviewBodyHtml(c, st)}</div>
            </div>
            <div class="ux-s4-phone__scrollbar" data-ux-phone-scrollbar data-overflow="false" aria-hidden="true">
              <span class="ux-s4-phone__scrollthumb" data-ux-phone-scrollthumb></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const confirmStep4Report = (c) => {
    if (!c || c.isClosed) return;
    const st = syncExportStaleness(c);
    if (st.reportStatus !== 'draft' || !dialogs.exportConfirm) return;
    const snapObj = st.reportVersions.find((v) => v.ver === st.currentVer) || st.reportVersions[0];
    const summary = dialogs.exportConfirm.querySelector('[data-ux-export-confirm-summary]');
    if (!summary) return;
    dialogs.exportConfirm.classList.remove('ux-dialog--notice-confirm');
    dialogs.exportConfirm.classList.add('ux-dialog--report-confirm');
    setExportConfirmChrome('Confirm report', 'Confirm report');
    mountPdfViewerIntoBody(c, st, snapObj, st.fields, {
      dlg: dialogs.exportConfirm,
      titleEl: null,
      bodyEl: summary,
      showCloseBtn: false,
    });
    pendingConfirmation = { type: 'report', caseObj: c };
    openDialogSmooth(dialogs.exportConfirm);
  };

  const markLinkRevoked = (link, actor) => {
    link.status = 'revoked';
    link.revokedBy = actor;
    link.revokedAt = new Date().toTimeString().slice(0, 5);
  };

  const handleLinkAction = (c, val) => {
    const st = syncExportStaleness(c);
    const linkObj = getActiveLink(st);
    const canMutateLink = !c.isClosed && isReportConfirmed(c, st);
    if (val === 'revoke-link' && linkObj && canMutateLink && linkObj.status !== 'revoked') {
      markLinkRevoked(linkObj, 'You');
      logActivity(c.id, 'REPORT', `Revoked customer result link ${linkObj.id}`, 'Adjuster');
      showUxToast('Result link revoked. Create a new link before sharing.');
      renderStep4(c);
    } else if (val === 'regen-link' && canMutateLink && st.notice.status === 'draft') {
      st.notice.links.forEach((lk) => {
        if (lk.status === 'active') lk.status = 'revoked';
      });
      const nextId = `v${st.notice.links.length + 1}`;
      st.notice.links.unshift({
        id: nextId,
        url: `https://result.smtratio.app/r/${String(c.id || 'case').toLowerCase()}-${Math.random().toString(36).slice(2, 6)}`,
        status: 'active',
        createdAt: nowStamp(),
        expiresAt: '2026-12-23 23:59',
      });
      st.notice.validationError = '';
      logActivity(c.id, 'REPORT', `Created new customer result link ${nextId}`, 'Adjuster');
      showUxToast('New link created. Review the notice before sending.');
      renderStep4(c);
    }
  };

  const validateStep4NoticeReady = (c, st) => {
    const n = st.notice;
    const linkObj = getActiveLink(st);
    const missingRequired = ['result', 'ratio', 'nextAction'].some((k) => !n.blocks[k]);
    const missingChannel = !n.channels.email && !n.channels.kakao;
    const badLink = n.blocks.resultLink && linkObj && linkObj.status !== 'active';
    if (missingRequired) {
      n.validationError = 'Select all required content blocks before sending.';
      return false;
    }
    if (badLink) {
      n.validationError = 'Active result link is revoked or expired. Create a new link or uncheck Result view link.';
      return false;
    }
    if (missingChannel) {
      n.validationError = 'Select at least one delivery channel (Email or Kakao).';
      return false;
    }
    n.validationError = '';
    return true;
  };

  const confirmStep4Notice = (c) => {
    if (!c || c.isClosed) return;
    const st = syncExportStaleness(c);
    if (!isReportConfirmed(c, st) || !dialogs.exportConfirm) return;
    const n = st.notice;
    if (!validateStep4NoticeReady(c, st)) {
      renderStep4(c);
      return;
    }
    const summary = dialogs.exportConfirm.querySelector('[data-ux-export-confirm-summary]');
    if (!summary) return;
    const channelsText = [n.channels.email ? 'Email' : '', n.channels.kakao ? 'Kakao' : ''].filter(Boolean).join(' + ');
    dialogs.exportConfirm.classList.remove('ux-dialog--report-confirm');
    dialogs.exportConfirm.classList.add('ux-dialog--notice-confirm');
    setExportConfirmChrome('Send customer notice', 'Send notice');
    summary.innerHTML = `
      <div class="ux-s4-notice-confirm">
        <div class="ux-s4-notice-confirm__meta">
          <div class="ux-s4-notice-confirm__rows">
            <div class="ux-s4-notice-confirm__row">
              <span class="ux-s4-notice-confirm__lbl">Notice version</span>
              <span class="ux-s4-notice-confirm__val ux-num">v${n.versionNum}</span>
            </div>
            <div class="ux-s4-notice-confirm__row">
              <span class="ux-s4-notice-confirm__lbl">Recipient</span>
              <span class="ux-s4-notice-confirm__val">${esc(c.customerName || 'Insured')}</span>
            </div>
            <div class="ux-s4-notice-confirm__row">
              <span class="ux-s4-notice-confirm__lbl">Channels</span>
              <span class="ux-s4-notice-confirm__val">${esc(channelsText)}</span>
            </div>
          </div>
        </div>
        <div class="ux-s4-phone-stage ux-s4-phone-stage--modal">
          ${renderPhonePreviewHtml(c, st)}
        </div>
      </div>
    `;
    pendingConfirmation = { type: 'notice', caseObj: c, link: n.blocks.resultLink ? getActiveLink(st) : null };
    openDialogSmooth(dialogs.exportConfirm);
    bindPhoneCustomScrollbars(summary);
  };

  const showRevokedLink = (c, link) => {
    const dlg = dialogs.exportConfirm;
    dlg.classList.remove('ux-dialog--notice-confirm');
    setExportConfirmChrome('Result link revoked', 'Create new link');
    const message = document.createElement('p');
    message.className = 'ux-dialog__desc';
    message.setAttribute('role', 'alert');
    const reason = link.revokedBy
      ? `${link.revokedBy} revoked the result link at ${link.revokedAt}.`
      : 'The result link was revoked.';
    message.textContent = `${reason} Your notice hasn’t been sent. Create a new link, then review the notice before sending.`;
    dlg.querySelector('[data-ux-export-confirm-summary]').replaceChildren(message);
    pendingConfirmation = { type: 'replace-link', caseObj: c };
    dlg.querySelector('[data-ux-dialog-close]').focus();
    renderStep4(c);
  };

  dialogs.exportConfirm?.querySelector('[data-ux-export-confirm-submit]')?.addEventListener('click', () => {
    const pending = pendingConfirmation;
    if (!pending || (ctx.store.activeNav === 'video-detail') !== Boolean(pending.caseObj?.videoChart)) return;
    pendingConfirmation = null;
    const c = pending?.caseObj;
    if (pending?.type === 'notice' && pending.link && !c.isClosed) {
      // Simulate a single concurrent revocation at the final Send click.
      if (pending.previewRevoke) markLinkRevoked(pending.link, 'Minh Tran');
      if (pending.link.status === 'revoked') {
        showRevokedLink(c, pending.link);
        return;
      }
    }
    closeDialogSmooth(dialogs.exportConfirm);
    if (!c || c.isClosed) return;
    const st = syncExportStaleness(c);
    if (pending.type === 'replace-link') {
      handleLinkAction(c, 'regen-link');
      return;
    }
    if (pending.type === 'notice') {
      if (!isReportConfirmed(c, st)) return;
      sendStep4Notice(c, false);
      return;
    }
    if (st.reportStatus !== 'draft') return;
    finalizeStep4Report(c);
  });

  const finalizeStep4Report = (c) => {
    if (!c) return;
    const st = syncExportStaleness(c);
    if (c.isClosed || st.reportStatus !== 'draft') return;
    const liveSnap = computeSourceSnapshot(c);
    const stamp = reportTimestamp(c);
    st.reportStatus = 'confirmed';
    st.selectedVer = st.currentVer;
    st.inlineEditField = null;
    st.justConfirmed = true;
    clearTimeout(confirmTimer);
    confirmTimer = setTimeout(() => {
      st.justConfirmed = false;
    }, 500);
    st.updatedAt = stamp;
    st.sourceChanges = [];

    const cur = st.reportVersions.find((v) => v.ver === st.currentVer);
    if (cur) {
      cur.status = 'confirmed';
      cur.confirmedAt = stamp;
      cur.updatedAt = stamp;
      cur.sourceFingerprint = liveSnap.fingerprint;
      cur.snapshot = { ...liveSnap };
      cur.fields = { ...st.fields };
    }
    const liveChart = getChartForCase(c);
    if (!st.notice.customEdited?.nextAction) {
      st.notice.confirmedNextAction = st.fields.nextAction;
    }
    if (!st.notice.customEdited?.ratio) {
      st.notice.customText.ratio = `Insured ${liveSnap.finalOur}% : Counterparty ${liveSnap.finalOpp}%`;
    }
    if (!st.notice.customEdited?.result) {
      st.notice.customText.result = buildAiNoticeSummary(c, liveChart, liveSnap, st.fields);
    }
    c.step4StatementsUpdated = false;
    const rec = ensureKniaReconciliation(c);
    if (rec) {
      if (rec.match === 'yes') {
        c.kniaReconciliation = {
          match: 'yes',
          kniaChart: c.selectedChart || null,
          reason: '',
        };
      } else if (rec.match === 'no') {
        c.kniaReconciliation = {
          match: 'no',
          kniaChart: rec.kniaChart || null,
          reason: String(rec.reason || '').trim(),
        };
      } else {
        c.kniaReconciliation = {
          match: 'unknown',
          kniaChart: null,
          reason: '',
        };
      }
    }
    logActivity(c.id, 'REPORT', `Confirmed internal report ${st.currentVer} (${liveSnap.chartLabel} · ${liveSnap.finalRatio})`, 'Adjuster');
    ctx.fn.promoteActiveDraftToConfirmed?.(c);
    ctx.fn.renderCaseQueueRows?.();
    const promotedInfo = ctx.fn.getActiveVersionNode?.(c);
    if (promotedInfo?.isConfirmed && promotedInfo.node?.ver) {
      st._syncedNodeId = promotedInfo.node.ver;
    }
    showUxToast(`Report ${st.currentVer} confirmed.${c.videoChart ? '' : ' Customer notice is now unlocked.'}`);
    renderStep4(c);
  };

  const createNewStep4ReportVersion = (c) => {
    if (!c) return;
    const st = ensureExportState(c);
    if (c.isClosed) return;
    const liveSnap = computeSourceSnapshot(c);
    const stamp = nowStamp();
    st.reportVersions.forEach((v) => {
      if (v.status === 'confirmed') v.status = 'superseded';
    });
    const nextNum = st.reportVersions.length + 1;
    const nextVer = `v${nextNum}`;
    st.currentVer = nextVer;
    st.selectedVer = nextVer;
    st.reportStatus = 'draft';
    st.activeTab = 'report';
    st.updatedAt = stamp;
    st.sourceChanges = [];
    if (st.notice.status !== 'draft') {
      st.notice.versionNum += 1;
      st.notice.status = 'draft';
      st.notice.channelResults = { email: 'pending', kakao: 'pending' };
      st.notice.validationError = '';
    }
    st.reportVersions.unshift({
      ver: nextVer,
      status: 'draft',
      createdAt: stamp,
      confirmedAt: null,
      updatedAt: stamp,
      sourceFingerprint: liveSnap.fingerprint,
      snapshot: { ...liveSnap },
      fields: { ...st.fields },
      exportedPdf: false,
    });
    logActivity(c.id, 'REPORT', `Created new report draft ${nextVer} from current case data`, 'Adjuster');
    showUxToast(`Created new report draft ${nextVer} with latest analysis data.`);
    renderStep4(c);
  };

  const exportStep4Pdf = (c, archiveMode = false) => {
    if (!c) return;
    const st = syncExportStaleness(c);
    const cur = st.reportVersions.find((v) => v.ver === st.currentVer);
    if (c.videoChart) {
      const paper = renderReportPaperHtml(c, st, cur, cur?.fields || st.fields);
      return printVideoPaper(paper, `${c.id}_Internal-Report_${st.currentVer}.pdf`);
    }
    if (cur) cur.exportedPdf = true;
    ctx.fn.recordPdfExportOnActiveNode?.(c);
    const label = archiveMode ? `Archived previous snapshot ${st.currentVer} (internal only)` : `Exported PDF for ${st.currentVer}`;
    logActivity(c.id, 'REPORT', label, 'Adjuster');
    showUxToast(archiveMode ? `Downloaded stale ${st.currentVer} for internal archive only.` : `PDF exported for ${c.id} (no new version created).`);
    renderStep4(c);
  };

  const copySecureLink = async (url) => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      showUxToast('Result view link copied to clipboard.');
    } catch {
      showUxToast(`Link ready: ${url}`);
    }
  };

  const renderReportTabHtml = (c, st, snap) => {
    const isConfirmed = isReportConfirmed(c, st);
    const isStale = !isConfirmed && st.reportStatus === 'stale';
    const isDraft = !isConfirmed && !isStale;
    const canEdit = isDraft && !c.isClosed && !ctx.fn.inactiveDraft(c);
    const netDeltaText = formatDeltaText(snap.netModDelta).replace('%', c.videoChart ? ' pp' : '%');
    const liveChart = getChartForCase(c);
    const heroSimSvg = ctx.fn.buildScenarioSimulationSvg ? ctx.fn.buildScenarioSimulationSvg(liveChart, { animated: true, loop: true }) : '';
    const scenarioRow = (chart, title, label, ratio) => {
      const svg = ctx.fn.buildScenarioSimulationSvg?.(chart, { animated: false });
      return `<div class="ux-s4-row-visual">
        ${svg ? `<div class="ux-s4-row-sim" aria-hidden="true">${svg}</div>` : ''}
        <div class="ux-s4-row-visual__body">
          <p class="ux-s4-row__desc">${esc(title)}</p>
          <span class="ux-s4-row__meta ux-num">${label} ${esc(ratio)}</span>
        </div>
      </div>`;
    };
    const baseOur = Math.max(0, Math.min(100, snap.finalOur - snap.netModDelta));
    const netOurShift = snap.netModDelta;
    const deltaDir = netOurShift < 0 ? 'decrease' : (netOurShift > 0 ? 'increase' : 'none');
    const similarCases = getSimilarResolvedCases(liveChart);
    const legalRulings = getLegalRulingsForChart(liveChart);

    const bannerHtml = isStale
      ? `
        <ds-callout tone="warning" title="Needs review · ${esc(st.currentVer)}" class="ux-s4-callout">
          <span slot="icon" aria-hidden="true">${ICON_ALERT_TRIANGLE}</span>
          <p class="ux-s4-callout-text">Chart, evidence, ratio, adjustments, or video changed after confirmation. Notice sending is blocked.</p>
          <div slot="action" class="ux-s4-callout-actions">
            <ds-button variant="secondary" data-ux-s4-act="view-changes">View changes</ds-button>
            <ds-button variant="primary" data-ux-s4-act="new-version">Create new report version</ds-button>
          </div>
        </ds-callout>
      `
      : '';

    const stmtUpdatedBannerHtml = (isDraft && c.step4StatementsUpdated)
      ? `
        <ds-callout tone="warning" title="Party statements updated" class="ux-s4-callout">
          <span slot="icon" aria-hidden="true">${ICON_ALERT_TRIANGLE}</span>
          <p class="ux-s4-callout-text">Reference statements changed while editing this draft. Review the Party statements section before confirming.</p>
          <div slot="action" class="ux-s4-callout-actions">
            <ds-button variant="secondary" data-ux-s4-act="mark-stmt-reviewed">Mark reviewed</ds-button>
          </div>
        </ds-callout>
      `
      : '';
    const activeVerObj = st.reportVersions.find((v) => v.ver === (st.selectedVer || st.currentVer))
      || st.reportVersions.find((v) => v.ver === st.currentVer)
      || null;
    const useFrozenSnap = Boolean(activeVerObj && activeVerObj.status !== 'draft' && activeVerObj.snapshot);
    const refStatements = useFrozenSnap && Array.isArray(activeVerObj.snapshot.partyStatements)
      ? activeVerObj.snapshot.partyStatements
      : normalizePartyStatements(c.partyStatements);
    return `
      <div class="ux-s4-stack">
        ${bannerHtml}
        ${stmtUpdatedBannerHtml}

        <section class="ux-heading-block ux-tug-card ux-s4-ratio-hero" aria-label="Final fault ratio summary">
          <div class="ux-s4-ratio-hero__main">
            <div class="ux-split-header">
              <div class="ux-split-side">
                <span class="ux-split-side__num" data-ux-tug-our>${snap.finalOur}%</span>
              </div>
              <div class="ux-split-center">
                ${netOurShift !== 0
                  ? `<span class="ux-split-side__label ux-s4-ratio-legend__delta ux-num" data-dir="${deltaDir}"><span class="ux-s4-ratio-legend__swatch" aria-hidden="true"></span><span>Base ${baseOur}% → Final ${snap.finalOur}%</span></span>`
                  : `<span class="ux-split-side__label ux-num">Base ${baseOur}%</span>`}
              </div>
              <div class="ux-split-side ux-split-side--right">
                <span class="ux-split-side__num" data-ux-tug-opp>${snap.finalOpp}%</span>
              </div>
            </div>
            ${renderSplitBarHtml({
              cls: 'ds-progress-bar ux-split-bar ux-s4-ratio-bar',
              attrs: 'data-ux-s4-ratio-bar',
              baseTick: true,
              baseShifted: netOurShift !== 0,
              deltaHighlight: true,
              deltaDir,
              role: 'img',
              ariaLabel: `Final ratio Insured ${snap.finalOur}% vs Counterparty ${snap.finalOpp}%, base ${baseOur}% (${netDeltaText})`,
              valuenow: snap.finalOur,
            })}
            <div class="ux-split-legend">
              <span class="ux-split-side__label"><span class="ux-as-dot ux-as-dot--insured" aria-hidden="true"></span><span>Insured</span></span>
              <span class="ux-split-side__label"><span>Counterparty</span><span class="ux-as-dot ux-as-dot--counterparty" aria-hidden="true"></span></span>
            </div>
            <div class="ux-s4-ratio-stats" role="group" aria-label="Selected evidence and adjustments">
              <div class="ux-s4-ratio-stat ux-s4-ratio-stat--evidence">
                <span class="ux-s4-ratio-stat__label">
                  <span class="ux-s4-ratio-stat__dot" aria-hidden="true"></span>
                  <span>Evidence</span>
                </span>
                <span class="ux-s4-ratio-stat__val">${snap.evidenceCount} selected</span>
              </div>
              <div class="ux-s4-ratio-stat ux-s4-ratio-stat--modifiers" data-dir="${deltaDir}">
                <span class="ux-s4-ratio-stat__label">
                  <span class="ux-s4-ratio-stat__dot" aria-hidden="true"></span>
                  <span>Adjustments</span>
                </span>
                <span class="ux-s4-ratio-stat__vals">
                  <span class="ux-s4-ratio-stat__val">${snap.modifiersCount} ${c.videoChart ? 'agreed' : 'selected'}</span>
                  <span class="ux-s4-ratio-stat__delta">${esc(netDeltaText)}</span>
                </span>
              </div>
            </div>
          </div>
          ${heroSimSvg ? `
            <div class="ux-s4-ratio-hero__aside">
              <div class="ux-heading-block__thumb ux-s4-ratio-hero__thumb" data-ux-s4-sim-stage>
                ${heroSimSvg}
                <ds-button variant="ghost" size="xs" icon-only class="ux-heading-block__replay" data-ux-s4-replay-sim aria-label="Replay simulation" title="Replay">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
                  </svg>
                </ds-button>
              </div>
            </div>
          ` : ''}
        </section>

        <div class="ux-s4-grid ux-s4-report-grid">
          <div class="ux-s4-col">
            <section class="ux-s4-card ux-s4-card--primary" aria-label="Accident and scenario">
              <div class="ux-s4-card__head"><span class="ux-s4-card__title-group"><span class="ux-s4-card__icon" aria-hidden="true">${ICON_S4_SCENARIO}</span><h4 class="ux-s4-card__title">Accident and scenario</h4></span></div>
              <div class="ux-s4-rows">
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Accident information</span><ds-button variant="secondary" data-ux-s4-view-section="accidentInfo" aria-label="View accident information">View details</ds-button></div>
                </div>
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title-group"><span class="ux-s4-row__title">Main events</span>${renderAiStatusHtml(st, 'mainEvents')}</span><ds-button variant="secondary" data-ux-s4-view-section="mainEvents">View events</ds-button></div>
                </div>
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Accident scenario</span><ds-button variant="secondary" data-ux-s4-view-section="scenario">View details</ds-button></div>
                  ${scenarioRow(liveChart, snap.chartTitle, c.videoChart ? 'Internal base' : 'Base ratio', snap.baseRatio)}
                  ${c.videoChart ? '' : renderKniaReconciliationHtml(c, canEdit)}
                </div>
              </div>
            </section>

            <section class="ux-s4-card ux-s4-card--primary" aria-label="Evidence and adjustments">
              <div class="ux-s4-card__head"><span class="ux-s4-card__title-group"><span class="ux-s4-card__icon" aria-hidden="true">${ICON_S4_EVIDENCE}</span><h4 class="ux-s4-card__title">Evidence and adjustments</h4></span></div>
              <div class="ux-s4-rows">
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Selected evidence</span><ds-button variant="secondary" data-ux-s4-view-section="evidence">View details</ds-button></div>
                  <p class="ux-s4-row__desc">${snap.evidenceCount} ${c.videoChart ? (snap.evidenceCount === 1 ? 'selected fact' : 'selected facts') : (snap.evidenceCount === 1 ? 'item' : 'items')}</p>
                </div>
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Adjustment factors &amp; ratio</span><ds-button variant="secondary" data-ux-s4-view-section="modifiers">View details</ds-button></div>
                  <p class="ux-s4-row__desc ux-s4-row__desc--inline"><span>${snap.modifiersCount} adjustment ${snap.modifiersCount === 1 ? 'factor' : 'factors'}</span><span class="ux-s4-delta-accent ux-s4-delta-pill ux-num">${esc(netDeltaText)}</span></p>
                </div>
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Uncertainty / missing data</span><ds-button variant="secondary" data-ux-s4-view-section="uncertainty" aria-label="View uncertainty and missing data">View details</ds-button></div>
                </div>
              </div>
            </section>

            ${c.videoChart && !similarCases.length && !legalRulings.length ? '' : `
            <section class="ux-s4-card ux-s4-card--primary" aria-label="Matching cases and legal rulings">
              <div class="ux-s4-card__head"><span class="ux-s4-card__title-group"><span class="ux-s4-card__icon" aria-hidden="true">${ICON_S4_LEGAL}</span><h4 class="ux-s4-card__title">${c.videoChart && !legalRulings.length ? 'Matching cases' : 'Matching cases &amp; legal rulings'}</h4></span></div>
              <div class="ux-s4-rows">
                <div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Matching cases</span><ds-button variant="secondary" data-ux-s4-view-section="matchingCases">View details</ds-button></div>
                  <p class="ux-s4-row__desc">${similarCases.length} ${similarCases.length === 1 ? 'matching case' : 'matching cases'}</p>
                </div>
                ${c.videoChart && !legalRulings.length ? '' : `<div class="ux-s4-row">
                  <div class="ux-s4-row__head"><span class="ux-s4-row__title">Legal rulings</span><ds-button variant="secondary" data-ux-s4-view-section="legalRulings">View details</ds-button></div>
                  <p class="ux-s4-row__desc">${legalRulings.length} ${legalRulings.length === 1 ? 'ruling &amp; precedent' : 'rulings &amp; precedents'}</p>
                </div>`}
              </div>
            </section>`}

            <section class="ux-s4-card ux-s4-card--primary" aria-label="Employee assessment">
              <div class="ux-s4-card__head"><span class="ux-s4-card__title-group"><span class="ux-s4-card__icon" aria-hidden="true">${ICON_S4_ASSESSMENT}</span><h4 class="ux-s4-card__title">Employee assessment</h4></span><span class="ux-s4-tag-muted">${canEdit ? 'Draft' : 'Read-only'}</span></div>
              <div class="ux-s4-rows">
                ${[
                  ['explanation', 'Employee explanation'],
                  ['nextAction', 'Next action'],
                  ['internalNotes', 'Internal notes'],
                ].map(([key, label]) => {
                  const isRowEditing = canEdit && st.inlineEditField === key;
                  return `<div class="ux-s4-row" data-ux-s4-field-row="${key}">${renderAssessmentRowInner(key, label, canEdit, isRowEditing, st.fields[key])}</div>`;
                }).join('')}
              </div>
            </section>
          </div>

          <div class="ux-s4-col">
            <section class="ux-s4-card ux-s4-card--aside" aria-label="Report status">
              <div class="ux-s4-aside-sec" aria-label="Report status">
                <div class="ux-s4-card__head">
                  <span class="ux-s4-card__title-group"><span class="ux-s4-card__icon" aria-hidden="true">${ICON_S4_STATUS}</span><h4 class="ux-s4-card__title">Report status</h4></span>
                  <ds-badge pill tone="${isStale ? 'yellow' : isConfirmed ? 'green' : 'blue'}">${isStale ? 'Needs review' : isConfirmed ? 'Confirmed' : 'Draft'}</ds-badge>
                </div>
                ${isStale ? `
                  <div class="ux-s4-stale-box">
                    <div class="ux-s4-stale-box__title"><span aria-hidden="true">${ICON_ALERT_TRIANGLE}</span><span>Source data changed</span></div>
                    <p class="ux-s4-stale-box__desc">${esc(st.sourceChanges[0]?.field || 'Source data')} changed after ${esc(st.currentVer)} was confirmed.</p>
                    <div class="ux-s4-status-actions">
                      <ds-button variant="secondary" block data-ux-s4-act="preview-report">Preview ${esc(st.currentVer)}</ds-button>
                      <ds-button variant="secondary" block data-ux-s4-act="view-changes">View changes</ds-button>
                    </div>
                  </div>
                ` : `
                  <div class="ux-s4-status-actions">
                    <ds-button variant="secondary" block data-ux-s4-act="preview-report">Preview report</ds-button>
                    <ds-button variant="primary" block data-ux-s4-act="export-pdf">${ICON_EXPORT_DOC}<span>Export PDF</span></ds-button>
                  </div>
                `}
              </div>
            </section>
          </div>
        </div>
      </div>
    `;
  };

  const renderNoticeTabHtml = (c, st) => {
    const n = st.notice;
    const link = getActiveLink(st);
    const linkBad = link && (link.status === 'revoked' || link.status === 'expired');
    const closedAttr = c.isClosed ? 'disabled' : '';
    const editAttr = c.isClosed || n.status !== 'draft' ? 'disabled' : '';

    const linkTone = link?.status === 'active' ? 'green' : (link?.status === 'revoked' ? 'red' : 'yellow');
    const linkLabel = link?.status === 'active' ? 'Active' : (link?.status === 'revoked' ? 'Revoked' : 'Expired');

    return `
      <div class="ux-s4-stack">
        <div class="ux-s4-grid ux-s4-grid--notice">
          <div class="ux-s4-col">
            <section class="ux-s4-card ux-s4-card--primary" aria-label="Compose notice content">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">Compose notice content</h4>
                <ds-badge pill tone="default">Report ${esc(st.currentVer)}</ds-badge>
              </div>
              <div class="ux-s4-check-compose">
                <div class="ux-s4-compose-item">
                  <ds-checkbox aria-label="Processing result and conclusion" data-ux-s4-nblock="result" ${n.blocks.result ? 'checked' : ''} ${editAttr}>Processing result &amp; conclusion</ds-checkbox>
                  <div class="ux-s4-compose-item__meta">
                    ${renderAiStatusHtml(st, 'noticeResult')}
                    <ds-button variant="secondary" aria-label="Edit processing result and conclusion" data-ux-s4-edit-notice="result" ${editAttr}>Edit wording</ds-button>
                  </div>
                </div>
                <div class="ux-s4-compose-item">
                  <ds-checkbox aria-label="Final fault ratio" data-ux-s4-nblock="ratio" ${n.blocks.ratio ? 'checked' : ''} ${editAttr}>Final fault ratio</ds-checkbox>
                  <div class="ux-s4-compose-item__meta">
                    <ds-button variant="secondary" aria-label="Edit final fault ratio" data-ux-s4-edit-notice="ratio" ${editAttr}>Edit wording</ds-button>
                  </div>
                </div>
                <div class="ux-s4-compose-item">
                  <ds-checkbox aria-label="Next action" data-ux-s4-nblock="nextAction" ${n.blocks.nextAction ? 'checked' : ''} ${editAttr}>Next action</ds-checkbox>
                  <div class="ux-s4-compose-item__meta">
                    <ds-button variant="secondary" aria-label="Edit next action" data-ux-s4-edit-notice="nextAction" ${editAttr}>Edit wording</ds-button>
                  </div>
                </div>
                <div class="ux-s4-compose-item">
                  <ds-checkbox aria-label="Result view link" data-ux-s4-nblock="resultLink" ${n.blocks.resultLink ? 'checked' : ''} ${editAttr}>Result view link</ds-checkbox>
                </div>
              </div>
              ${n.validationError ? `
                <ds-callout tone="danger" title="${esc(n.validationError)}" class="ux-s4-callout ux-s4-callout--compact" data-ux-s4-notice-validation>
                  <span slot="icon" aria-hidden="true">${ICON_ALERT_CIRCLE}</span>
                </ds-callout>
              ` : ''}
            </section>

            <section class="ux-s4-card" aria-label="Result view link">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">Result view link</h4>
                <ds-badge pill tone="${linkTone}">${esc(linkLabel)}</ds-badge>
              </div>
              <div class="ux-s4-link-box" data-state="${esc(link?.status || 'active')}">
                <div class="ux-s4-link-box__url" title="${esc(link?.url || '')}">${esc(link?.url || '')}</div>
                <ds-button variant="ghost" icon-only class="ux-s4-link-copy" data-ux-s4-act="copy-link" aria-label="Copy result view link" title="Copy link" ${linkBad ? 'disabled' : ''}>${ICON_COPY_SM}</ds-button>
              </div>
              <div class="ux-s4-link-foot">
                <div class="ux-s4-link-foot__left">
                  ${linkBad
                    ? (!c.isClosed && n.status === 'draft'
                      ? `<ds-button variant="secondary" data-ux-s4-act="regen-link">Create new link</ds-button>`
                      : '')
                    : `<ds-button variant="ghost" class="ux-s4-link-revoke" data-ux-s4-act="revoke-link" ${c.isClosed ? 'disabled' : ''}>Revoke access</ds-button>`}
                </div>
                <div class="ux-s4-link-box__meta ux-num">
                  ${linkBad ? `Link ${esc(linkLabel.toLowerCase())}` : `Expires ${esc(link?.expiresAt || '')}`}
                </div>
              </div>
            </section>

            <section class="ux-s4-card" aria-label="Delivery channels">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">Delivery channels</h4>
              </div>
              <div class="ux-s4-channels">
                <ds-checkbox aria-label="Email" data-ux-s4-channel="email" ${n.channels.email ? 'checked' : ''} ${editAttr}>Email</ds-checkbox>
                <ds-checkbox aria-label="Kakao" data-ux-s4-channel="kakao" ${n.channels.kakao ? 'checked' : ''} ${editAttr}>Kakao</ds-checkbox>
              </div>
            </section>
          </div>

          <div class="ux-s4-col">
            <section class="ux-s4-card ux-s4-card--primary ux-s4-card--preview-fill" aria-label="Customer preview">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">What customer will see</h4>
              </div>
              <div class="ux-s4-phone-stage">
                ${renderPhonePreviewHtml(c, st)}
              </div>
            </section>

            <section class="ux-s4-card ux-s4-card--secondary ux-s4-notice-history" aria-label="Notice history">
              <div class="ux-s4-card__head">
                <h4 class="ux-s4-card__title">Notice history</h4>
              </div>
              ${(n.status === 'draft' || n.status === 'approved') || n.history.length ? `
                <div class="ux-s4-history-list">
                  ${(n.status === 'draft' || n.status === 'approved') ? `
                    <div class="ux-s4-history-row ux-s4-history-row--draft">
                      <div class="ux-s4-history-row__info">
                        <strong>Notice v${n.versionNum}</strong>
                        <ds-badge pill tone="default">Draft</ds-badge>
                      </div>
                    </div>
                  ` : ''}
                  ${n.history.map((h) => `
                    <div class="ux-s4-history-row">
                      <div class="ux-s4-history-row__info">
                        <strong>Notice v${h.ver}</strong>
                        <span class="ux-s4-history-date ux-num">${esc(h.sentAt)}</span>
                      </div>
                      ${h.hasFailedChannel ? `<ds-button variant="ghost" size="xs" data-ux-s4-act="retry-send" ${closedAttr}>Retry</ds-button>` : ''}
                    </div>
                  `).join('')}
                </div>
              ` : '<p class="ux-s4-muted-line">No notices sent yet for this case.</p>'}
            </section>
          </div>
        </div>
      </div>
    `;
  };

  const renderStep4 = (c) => {
    const panel = ctx.fn.stepPanels[4];
    if (!panel || !c) return;
    const primaryScrollEl = document.querySelector('.ds-detail-workspace--primary');
    const prevScrollTop = primaryScrollEl && panel.querySelector('.ux-s4-root') ? primaryScrollEl.scrollTop : null;
    const prevPanelH = prevScrollTop != null ? Math.ceil(panel.getBoundingClientRect().height) : 0;
    if (prevPanelH > 0) panel.style.minHeight = `${prevPanelH}px`;
    const st = syncExportStaleness(c);
    const snap = computeSourceSnapshot(c);
    const closeDisposition = c.closeReason || 'Mutual settlement';
    const vInfo = ctx.fn.getActiveVersionNode?.(c);
    st.aiByVersion ??= {};
    st.aiRun = st.aiByVersion[c.versioning.activeNodeId] ??= {};
    if (ctx.fn.inactiveDraft(c)) st.aiRun = { mainEvents: 'done', noticeResult: 'done' };
    const reportTabBadge = vInfo?.isConfirmed && st.reportStatus === 'confirmed' ? vInfo.node.ver : (st.reportStatus === 'stale' ? st.currentVer : (vInfo?.node?.label || st.currentVer));
    const noticeUnlocked = isReportConfirmed(c, st);
    const reportTabTone = noticeUnlocked ? 'green' : (st.reportStatus === 'stale' ? 'yellow' : 'blue');
    if ((c.videoChart || !noticeUnlocked) && st.activeTab === 'notice') st.activeTab = 'report';
    const noticeLabel = !noticeUnlocked ? 'Locked' : c.isClosed ? 'Read-only' : st.notice.status === 'approved' ? 'Approved' : st.notice.status === 'sent' ? 'Sent' : st.notice.status === 'failed' ? 'Needs attention' : 'Ready';
    const noticeTone = !noticeUnlocked || c.isClosed
      ? 'default'
      : (st.notice.status === 'draft' || st.notice.status === 'failed')
        ? 'yellow'
        : 'green';
    const workspaces = panel.closest('.ds-detail-workspaces');
    panel.innerHTML = `
      <div class="ux-section ux-s4-root">
        <section class="ux-info-canvas" aria-label="${c.videoChart ? 'Internal report' : 'Report and customer notice'}">
          ${c.isClosed ? `
            <div class="ux-canvas-head">
              <div class="ux-canvas-head__title-group">
                <h3 class="ux-canvas-head__title ux-s4-page-title">Closed · ${esc(closeDisposition)}</h3>
              </div>
              <div class="ux-toolbar-group"><ds-button variant="secondary" data-ux-reopen-case>Reopen case</ds-button></div>
            </div>
          ` : ''}

          ${c.videoChart ? `
            <div class="ux-canvas-head__title-group">
              <h2 class="ux-title">Internal report</h2>
              <ds-badge pill tone="${reportTabTone}">${esc(reportTabBadge)}</ds-badge>
            </div>
            ${renderReportTabHtml(c, st, snap)}
          ` : `<ds-tabs class="ux-s4-tabs" data-ux-s4-tabs value="${esc(st.activeTab)}" label="Export output sections">
            <ds-tab slot="tab" value="report"><span class="ux-s4-tab-step ux-num">1</span><span class="ux-s4-tab-full">Internal report</span><span class="ux-s4-tab-short">Report</span> <ds-badge pill tone="${reportTabTone}">${esc(reportTabBadge)}</ds-badge></ds-tab>
            <span slot="tab" class="ux-s4-tab-sep" aria-hidden="true">${ICON_ARROW_RIGHT}</span>
            <ds-tab slot="tab" value="notice" ${noticeUnlocked ? '' : 'disabled'}><span class="ux-s4-tab-step ux-num">2</span><span class="ux-s4-tab-full">Customer notice</span><span class="ux-s4-tab-short">Notice</span> <ds-badge pill tone="${noticeTone}">${noticeLabel}</ds-badge></ds-tab>

            <ds-tab-panel class="ux-tabpanel" value="report">
              ${renderReportTabHtml(c, st, snap)}
            </ds-tab-panel>
            <ds-tab-panel class="ux-tabpanel" value="notice">
              ${noticeUnlocked ? renderNoticeTabHtml(c, st) : ''}
            </ds-tab-panel>
          </ds-tabs>`}
        </section>
      </div>
    `;

    syncExportEdit(ctx, c, panel, st.activeTab);
    const stepperH = Math.round(document.querySelector('.ux-stepper')?.getBoundingClientRect().height || 118);
    panel.style.setProperty('--ux-s4-sticky-top', `${stepperH}px`);

    const s4RatioBar = panel.querySelector('[data-ux-s4-ratio-bar]');
    if (s4RatioBar) {
      const baseOurForBar = Math.max(0, Math.min(100, snap.finalOur - snap.netModDelta));
      const deltaStart = Math.min(snap.finalOur, baseOurForBar);
      const deltaSpan = Math.abs(snap.finalOur - baseOurForBar);
      s4RatioBar.style.setProperty('--ratio-a', String(clampRatioUnit(snap.finalOur)));
      const baseTickEl = s4RatioBar.querySelector('[data-ux-tug-base]');
      if (baseTickEl) baseTickEl.style.setProperty('--base-a-scale', String(clampRatioUnit(baseOurForBar)));
      const deltaEl = s4RatioBar.querySelector('[data-ux-s4-delta]');
      if (deltaEl) {
        deltaEl.style.setProperty('--delta-start', String(clampRatioUnit(deltaStart)));
        deltaEl.style.setProperty('--delta-span', String(clampRatioUnit(deltaSpan)));
      }
    }
    bindPhoneCustomScrollbars(panel);
    scheduleAiRuns(c, st, panel);

    ctx.fn.mountScenarioSimulations?.(panel);

    const s4SimStageEl = panel.querySelector('[data-ux-s4-sim-stage]');
    if (s4SimStageEl) {
      const replayS4HeroSim = () => {
        const curSvg = s4SimStageEl.querySelector('.ux-as-sim__svg');
        if (curSvg) ctx.fn.playScenarioSimulation?.(curSvg, { force: true });
      };
      s4SimStageEl.addEventListener('click', replayS4HeroSim);
      s4SimStageEl.querySelector('[data-ux-s4-replay-sim]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        replayS4HeroSim();
      });
    }

    if (st.inlineEditField) {
      const inlineInputEl = panel.querySelector(`[data-ux-s4-inline-input="${st.inlineEditField}"]`);
      if (inlineInputEl) {
        inlineInputEl.value = st.fields[st.inlineEditField] || '';
        focusDsTextarea(inlineInputEl);
      }
    }

    panel.querySelector('[data-ux-reopen-case]')?.addEventListener('click', () => ctx.fn.reopenCase(c));

    const s4TabsEl = panel.querySelector('[data-ux-s4-tabs]');
    if (s4TabsEl) {
      bindZeroJumpTabStage({
        tabsEl: s4TabsEl,
        stageEl: s4TabsEl,
        scrollEl: primaryScrollEl,
      });
    }
    s4TabsEl?.addEventListener('ds-change', (e) => {
      if (e.target !== s4TabsEl) return;
      const next = e.detail?.value;
      if (next === 'notice' && !isReportConfirmed(c, st)) {
        s4TabsEl.value = 'report';
        return;
      }
      if ((next === 'report' || next === 'notice') && next !== st.activeTab) {
        st.activeTab = next;
        syncExportEdit(ctx, c, panel, next);
        ctx.fn.renderFloatBar(c);
      }
    });

    panel.querySelectorAll('[data-ux-s4-view-section]').forEach((btn) => {
      btn.addEventListener('click', () => openReadOnlySectionModal(c, btn.dataset.uxS4ViewSection));
    });

    const canEdit = !c.isClosed && !ctx.fn.inactiveDraft(c) && st.reportStatus === 'draft';
    const syncKniaBody = () => {
      const kniaRoot = panel.querySelector('[data-ux-s4-knia]');
      if (!kniaRoot) return;
      const rec = ensureKniaReconciliation(c);
      let bodyEl = kniaRoot.querySelector('.ux-s4-knia__body');
      if (rec?.match === 'no') {
        if (!bodyEl) {
          kniaRoot.querySelector('.ux-s4-knia__head')?.insertAdjacentHTML(
            'afterend',
            `<div class="ux-s4-knia__body">${renderKniaBodyHtml(c, canEdit)}</div>`,
          );
          bodyEl = kniaRoot.querySelector('.ux-s4-knia__body');
        } else {
          bodyEl.innerHTML = renderKniaBodyHtml(c, canEdit);
        }
      } else {
        bodyEl?.remove();
        return;
      }

      bodyEl?.querySelector('[data-ux-s4-knia-pick]')?.addEventListener('click', () => {
        if (!canEdit) return;
        const currentRec = ensureKniaReconciliation(c);
        if (!currentRec) return;
        ctx.fn.openKniaLibraryModal?.(c, {
          mode: 'knia',
          selectedKniaChart: currentRec.kniaChart,
          onSelect: ({ kniaChart }) => {
            currentRec.match = 'no';
            currentRec.kniaChart = kniaChart;
            currentRec.undetermined = false;
            currentRec.draftKniaChart = currentRec.kniaChart;
            syncKniaBody();
          },
        });
      });

      const reasonEl = bodyEl?.querySelector('[data-ux-s4-knia-reason]');
      if (reasonEl) {
        reasonEl.value = rec?.reason || '';
        const syncReason = (e) => {
          const currentRec = ensureKniaReconciliation(c);
          if (!currentRec || !canEdit) return;
          const val = typeof e?.detail?.value === 'string' ? e.detail.value : (reasonEl.value || '');
          currentRec.reason = val;
          currentRec.draftReason = val;
        };
        reasonEl.addEventListener('ds-input', syncReason);
        reasonEl.addEventListener('input', syncReason);
        reasonEl.addEventListener('ds-change', syncReason);
      }
    };

    const kniaSegEl = panel.querySelector('[data-ux-s4-knia-match]');
    if (kniaSegEl) {
      kniaSegEl.addEventListener('ds-change', (e) => {
        if (e.target !== kniaSegEl || !canEdit) return;
        const nextVal = e.detail?.value;
        if (nextVal !== 'yes' && nextVal !== 'no' && nextVal !== 'unknown') return;
        const rec = ensureKniaReconciliation(c);
        if (!rec || rec.match === nextVal) return;
        const savedScroll = primaryScrollEl ? primaryScrollEl.scrollTop : null;
        if (nextVal === 'yes' || nextVal === 'unknown') {
          if (rec.match === 'no') {
            rec.draftKniaChart = rec.kniaChart;
            rec.draftReason = rec.reason || '';
          }
          rec.match = nextVal;
        } else {
          rec.kniaChart = rec.kniaChart ?? rec.draftKniaChart ?? null;
          rec.reason = rec.reason || rec.draftReason || '';
          rec.match = 'no';
        }
        syncKniaBody();
        if (savedScroll != null && primaryScrollEl) {
          primaryScrollEl.scrollTop = savedScroll;
          requestAnimationFrame(() => {
            if (primaryScrollEl) primaryScrollEl.scrollTop = savedScroll;
          });
        }
      });
    }

    syncKniaBody();

    panel.querySelectorAll('[data-ux-s4-jump]').forEach((btn) => {
      btn.addEventListener('click', () => ctx.fn.selectStep(Number(btn.dataset.uxS4Jump) || 1));
    });

    const wireAssessmentRowEvents = (rowEl) => {
      if (!rowEl) return;
      const key = rowEl.dataset.uxS4FieldRow;
      const label = ASSESSMENT_FIELD_LABELS[key] || 'Field';

      const restoreScrollStable = (savedScroll, waitEl = null) => {
        if (savedScroll == null || !primaryScrollEl) return;
        primaryScrollEl.scrollTop = savedScroll;
        Promise.resolve(waitEl?.updateComplete).then(() => {
          primaryScrollEl.scrollTop = savedScroll;
          requestAnimationFrame(() => {
            primaryScrollEl.scrollTop = savedScroll;
          });
        });
      };

      const lockRowHeightForSwap = () => {
        const curH = Math.ceil(rowEl.getBoundingClientRect().height);
        if (curH > 0) {
          rowEl.style.setProperty('--ux-s4-row-lock-h', `${curH}px`);
          rowEl.dataset.editingLock = 'true';
        }
      };

      rowEl.querySelector('[data-ux-s4-edit-report]')?.addEventListener('click', () => {
        if (c.isClosed || st.reportStatus !== 'draft') return;
        const savedScroll = primaryScrollEl ? primaryScrollEl.scrollTop : null;
        lockRowHeightForSwap();
        st.inlineEditField = key;
        rowEl.innerHTML = renderAssessmentRowInner(key, label, true, true, st.fields[key]);
        const inputEl = rowEl.querySelector(`[data-ux-s4-inline-input="${key}"]`);
        if (inputEl) {
          inputEl.value = st.fields[key] || '';
          Promise.resolve(inputEl.updateComplete).then(() => {
            delete rowEl.dataset.editingLock;
            restoreScrollStable(savedScroll);
            focusDsTextarea(inputEl);
          });
        }
        wireAssessmentRowEvents(rowEl);
        restoreScrollStable(savedScroll, inputEl);
      });

      rowEl.querySelector('[data-ux-s4-inline-cancel]')?.addEventListener('click', () => {
        const savedScroll = primaryScrollEl ? primaryScrollEl.scrollTop : null;
        delete rowEl.dataset.editingLock;
        st.inlineEditField = null;
        rowEl.innerHTML = renderAssessmentRowInner(key, label, true, false, st.fields[key]);
        wireAssessmentRowEvents(rowEl);
        restoreScrollStable(savedScroll);
      });

      rowEl.querySelector('[data-ux-s4-inline-save]')?.addEventListener('click', () => {
        if (c.isClosed || st.reportStatus !== 'draft') return;
        const inputEl = rowEl.querySelector(`[data-ux-s4-inline-input="${key}"]`);
        if (applyReportFieldUpdate(c, key, label, inputEl?.value)) {
          const savedScroll = primaryScrollEl ? primaryScrollEl.scrollTop : null;
          delete rowEl.dataset.editingLock;
          st.inlineEditField = null;
          rowEl.innerHTML = renderAssessmentRowInner(key, label, true, false, st.fields[key]);
          const updatedValEl = panel.querySelector('[data-ux-s4-updated-val]');
          if (updatedValEl) updatedValEl.textContent = formatCompactStamp(st.updatedAt);
          wireAssessmentRowEvents(rowEl);
          restoreScrollStable(savedScroll);
        }
      });
    };

    panel.querySelectorAll('[data-ux-s4-field-row]').forEach(wireAssessmentRowEvents);

    panel.querySelectorAll('[data-ux-s4-edit-notice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (c.isClosed || !isReportConfirmed(c, st) || st.notice.status !== 'draft') return;
        const key = btn.dataset.uxS4EditNotice;
        const labels = {
          result: 'Processing result & conclusion wording',
          ratio: 'Final fault ratio wording',
          nextAction: 'Next action wording',
        };
        const lbl = labels[key] || 'Notice wording';
        const val = key === 'nextAction' ? st.notice.confirmedNextAction : st.notice.customText[key];
        openEditFieldModal(c, 'notice', key, lbl, val);
      });
    });

    panel.querySelectorAll('[data-ux-s4-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prop = btn.dataset.uxS4Toggle;
        st[prop] = !st[prop];
        renderStep4(c);
      });
    });

    panel.querySelectorAll('[data-ux-s4-open-ver]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.uxS4OpenVer);
        const snapObj = st.reportVersions[idx];
        if (snapObj) {
          st.selectedVer = snapObj.ver;
          renderStep4(c);
          openStep4PreviewModal(c, 'report', snapObj);
        }
      });
    });

    panel.querySelectorAll('[data-ux-s4-nblock]').forEach((chk) => {
      chk.addEventListener('ds-change', (e) => {
        e.stopPropagation();
        if (c.isClosed || !isReportConfirmed(c, st) || st.notice.status !== 'draft') return;
        const key = chk.dataset.uxS4Nblock;
        st.notice.blocks[key] = Boolean(e.detail?.checked);
        st.notice.validationError = '';
        panel.querySelector('[data-ux-s4-notice-validation]')?.remove();
        panel.querySelectorAll('[data-ux-s4-phone-preview-body]').forEach((previewBodyEl) => {
          previewBodyEl.innerHTML = renderPhonePreviewBodyHtml(c, st);
        });
        ctx.fn.renderFloatBar(c);
      });
    });

    panel.querySelectorAll('[data-ux-s4-channel]').forEach((chk) => {
      chk.addEventListener('ds-change', (e) => {
        e.stopPropagation();
        if (c.isClosed || !isReportConfirmed(c, st) || st.notice.status !== 'draft') return;
        const ch = chk.dataset.uxS4Channel;
        st.notice.channels[ch] = Boolean(e.detail?.checked);
        st.notice.validationError = '';
        panel.querySelector('[data-ux-s4-notice-validation]')?.remove();
        ctx.fn.renderFloatBar(c);
      });
    });

    panel.querySelectorAll('[data-ux-s4-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.uxS4Act;
        const n = st.notice;
        const linkObj = getActiveLink(st);

        if (act === 'preview-report') openStep4PreviewModal(c, 'report');
        else if (act === 'view-changes') openStep4PreviewModal(c, 'changes');
        else if (act === 'save-draft') {
          st.updatedAt = nowStamp();
          showUxToast(`Report draft ${st.currentVer} saved.`);
          renderStep4(c);
        } else if (act === 'confirm-report') confirmStep4Report(c);
        else if (act === 'rerun-ai') {
          c.analysisDone = false;
          c.lowMatchSimulation = false;
          c.evidenceAnalysedChart = null;
          c.step3AnalysedKey = null;
          if (ctx.fn.analysingEl) delete ctx.fn.analysingEl.dataset.renderedKey;
          if (ctx.fn.step2AnalysingEl) delete ctx.fn.step2AnalysingEl.dataset.renderedKey;
          if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
          logActivity(c.id, 'REPORT', `Restarted AI analysis from Step 1 (report ${st.currentVer} needed review)`, 'Adjuster');
          showUxToast('Re-running AI analysis from Step 1…');
          ctx.fn.selectStep(1);
        } else if (act === 'new-version') createNewStep4ReportVersion(c);
        else if (act === 'export-pdf') exportStep4Pdf(c, false);
        else if (act === 'open-case-history') ctx.fn.openCaseHistoryDock?.();
        else if (act === 'mark-stmt-reviewed') {
          c.step4StatementsUpdated = false;
          renderStep4(c);
        }
        else if (act === 'download-archive') exportStep4Pdf(c, true);
        else if (act === 'go-notice') {
          if (!isReportConfirmed(c, st)) return;
          st.activeTab = 'notice';
          if (s4TabsEl) s4TabsEl.value = 'notice';
          else renderStep4(c);
          ctx.fn.renderFloatBar(c);
        } else if (act === 'go-report') {
          st.activeTab = 'report';
          if (s4TabsEl) s4TabsEl.value = 'report';
          else renderStep4(c);
          ctx.fn.renderFloatBar(c);
        } else if (act === 'copy-link' && linkObj) copySecureLink(linkObj.url);
        else if (act === 'revoke-link') handleLinkAction(c, 'revoke-link');
        else if (act === 'regen-link') handleLinkAction(c, 'regen-link');
        else if (act === 'preview-notice') openStep4PreviewModal(c, 'notice');
        else if (act === 'approve-notice') approveStep4Notice(c);
        else if (act === 'cancel-send') {
          n.status = 'draft';
          showUxToast('Send cancelled. Draft and approved wording preserved.');
          renderStep4(c);
        } else if (act === 'edit-notice-draft' || act === 'cancel-retry') {
          n.status = 'draft';
          renderStep4(c);
        } else if (act === 'send-notice') {
          confirmStep4Notice(c);
        } else if (act === 'send-notice-fail') {
          sendStep4Notice(c, true);
        } else if (act === 'retry-send') {
          retryStep4Notice(c);
        } else if (act === 'create-notice-update') {
          createStep4NoticeUpdate(c);
        }
      });
    });

    if (prevScrollTop != null && primaryScrollEl) {
      primaryScrollEl.scrollTop = prevScrollTop;
      Promise.resolve(s4TabsEl?.updateComplete).then(() => {
        primaryScrollEl.scrollTop = prevScrollTop;
        requestAnimationFrame(() => {
          primaryScrollEl.scrollTop = prevScrollTop;
          panel.style.minHeight = '';
        });
      });
    } else {
      panel.style.minHeight = '';
    }

    ctx.fn.renderFloatBar(c);
  };

  const approveStep4Notice = (c) => {
    if (!c || c.isClosed) return;
    const st = syncExportStaleness(c);
    if (!isReportConfirmed(c, st)) return;
    const n = st.notice;
    const linkObj = getActiveLink(st);
    const missingRequired = ['result', 'ratio', 'nextAction'].some((k) => !n.blocks[k]);
    const missingChannel = !n.channels.email && !n.channels.kakao;
    const badLink = n.blocks.resultLink && linkObj && linkObj.status !== 'active';
    if (missingRequired) {
      n.validationError = 'Select all required content blocks before approving.';
    } else if (badLink) {
      n.validationError = 'Active result link is revoked or expired. Create a new link or uncheck Result view link.';
    } else if (missingChannel) {
      n.validationError = 'Select at least one delivery channel (Email or Kakao).';
    } else {
      n.validationError = '';
      n.status = 'approved';
      logActivity(c.id, 'REPORT', `Approved customer notice v${n.versionNum} (Report ${st.currentVer})`, 'Adjuster');
      showUxToast(`Customer notice v${n.versionNum} approved.`);
    }
    renderStep4(c);
  };

  const sendStep4Notice = (c, allowPartialFail = false) => {
    if (!c || c.isClosed) return;
    const st = syncExportStaleness(c);
    if (!isReportConfirmed(c, st)) return;
    const n = st.notice;
    if (!validateStep4NoticeReady(c, st)) {
      renderStep4(c);
      return;
    }
    const isPartialFail = Boolean(allowPartialFail && n.channels.kakao);
    const chList = [n.channels.email ? 'Email' : '', n.channels.kakao ? 'Kakao' : ''].filter(Boolean).join(' + ');
    n.channelResults = {
      email: n.channels.email ? 'sent' : 'pending',
      kakao: n.channels.kakao ? (isPartialFail ? 'failed' : 'sent') : 'pending',
    };
    n.status = isPartialFail ? 'failed' : 'sent';
    const summary = [
      n.channels.email ? `Email ${n.channelResults.email}` : '',
      n.channels.kakao ? `Kakao ${n.channelResults.kakao}` : '',
    ].filter(Boolean).join(' · ');
    n.history.unshift({
      ver: n.versionNum,
      reportVer: st.currentVer,
      channels: chList,
      statusLabel: isPartialFail ? 'Partial fail' : 'Sent',
      channelSummary: summary,
      sentAt: nowStamp(),
      hasFailedChannel: isPartialFail,
    });
    logActivity(c.id, 'REPORT', `Notice v${n.versionNum}: ${summary}`, 'Adjuster');
    showUxToast(isPartialFail ? 'Email sent · Kakao delivery failed. Retry available.' : `Customer notice sent (${summary}).`);
    renderStep4(c);
  };

  const retryStep4Notice = (c) => {
    if (!c || c.isClosed) return;
    const st = syncExportStaleness(c);
    const n = st.notice;
    n.channelResults.kakao = 'sent';
    n.status = 'sent';
    if (n.history[0]?.hasFailedChannel) {
      n.history[0].hasFailedChannel = false;
      n.history[0].statusLabel = 'Sent (Retried)';
      n.history[0].channelSummary = 'Email sent · Kakao sent';
    }
    logActivity(c.id, 'REPORT', `Retried Kakao delivery for notice v${n.versionNum} — succeeded`, 'Adjuster');
    showUxToast('Kakao delivery retry succeeded.');
    renderStep4(c);
  };

  const createStep4NoticeUpdate = (c) => {
    if (!c || c.isClosed) return;
    const st = syncExportStaleness(c);
    const n = st.notice;
    n.versionNum += 1;
    n.status = 'draft';
    n.channelResults = { email: 'pending', kakao: 'pending' };
    showUxToast(`Created new customer notice draft v${n.versionNum}.`);
    renderStep4(c);
  };

  ctx.fn.renderStep4 = renderStep4;
  ctx.fn.openExportReportPreview = (c, _heading) => openStep4PreviewModal(c, 'report');
  ctx.fn.confirmStep4Report = confirmStep4Report;
  ctx.fn.confirmStep4Notice = confirmStep4Notice;
  ctx.fn.previewLinkRevoked = (c) => {
    ctx.fn.goToStep4Notice(c);
    confirmStep4Notice(c);
    if (pendingConfirmation?.type === 'notice') pendingConfirmation.previewRevoke = true;
  };
  ctx.fn.createNewStep4ReportVersion = createNewStep4ReportVersion;
  ctx.fn.approveStep4Notice = approveStep4Notice;
  ctx.fn.sendStep4Notice = sendStep4Notice;
  ctx.fn.retryStep4Notice = retryStep4Notice;
  ctx.fn.createStep4NoticeUpdate = createStep4NoticeUpdate;
  ctx.fn.goToStep4Notice = (c) => {
    const st = syncExportStaleness(c);
    if (!st || !isReportConfirmed(c, st)) return;
    st.activeTab = 'notice';
    renderStep4(c);
  };
  ctx.fn.exportStep4Pdf = (c) => exportStep4Pdf(c, false);
}
