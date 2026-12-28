import { POLICY_DIRECTORY, SLOT_PRESETS } from '../../data/constants.js';
import { esc, formatSecMMSS, nowStamp } from '../../shared/formatters.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import {
  computeNegotiatedRatio,
  findAgreedOrGroupConflict,
  getSelectedChart,
} from '../../shared/ratio-math.js';
import { normalizePartyStatements, statementSignature } from '../../shared/party-statements.js';
import {
  buildDefaultExcerptsFromReport,
  syncCaseFieldReportContexts,
  toFieldReportContextItems,
  validateFieldReportFile,
} from '../../shared/field-report.js';
import { findLiveAdjustmentForText, getLiveAdjustmentOptions } from '../../data/modifier-catalog.js';

export function registerAgentCardApply(ctx) {
  const { getCase, logActivity, showUxToast, store } = ctx;

  const applyConfirmedAgentCard = (card, sess) => {
    if (!card || card.status !== 'pending') return { ok: false, text: 'This confirmation card is no longer active.' };
    const p = card.payload || {};
    if (p.caseId && ctx.fn.inactiveDraft(getCase(p.caseId))) {
      return { ok: false, text: 'This draft is view only. Open the active draft to make changes.' };
    }

    if (card.uc === 'uc50') {
      const hasClips = Boolean(p.clips?.length);
      const hasReadyReport = Boolean(p.fieldReport && p.fieldReport.status === 'ready');
      const rawPol = String(p.policyNo || '').trim();
      const polMatch = POLICY_DIRECTORY[rawPol] || POLICY_DIRECTORY[rawPol.toUpperCase()];
      const casePolicyNo = polMatch ? (POLICY_DIRECTORY[rawPol] ? rawPol : rawPol.toUpperCase()) : (rawPol || 'POL-2026-88412');
      const caseCustomerName = String(p.customerName || '').trim() || polMatch?.customerName || 'Kim Min-jun';
      const casePlate = String(p.plate || '').trim() || polMatch?.plate || '12가 3456';
      const caseId = String(p.id || '').trim() || `CASE-2026-0${149 + store.cases.length - 8}`;
      p.id = caseId;
      p.policyNo = casePolicyNo;
      p.customerName = caseCustomerName;
      p.plate = casePlate;
      const videos = [1, 2, 3, 4].map((slotNo) => {
        const match = (p.clips || []).find((x) => x.slot === slotNo);
        const preset = SLOT_PRESETS.find((x) => x.slot === slotNo);
        return {
          slot: slotNo,
          label: preset.label,
          name: match ? match.name : 'Empty slot',
          durationSec: match?.durationSec || preset.durationSec,
          sizeMb: match?.sizeMb || 0,
          present: Boolean(match),
        };
      });
      const normalizedStmts = normalizePartyStatements(p.partyStatements).map((s) => ({
        ...s,
        signature: statementSignature(s),
      }));
      const initialContexts = p.summary ? [{ id: 'case-summary', kind: 'text', label: 'Case summary', text: p.summary }] : [];
      initialContexts.push(...toFieldReportContextItems(p.fieldReport));
      const newCase = {
        id: p.id,
        plate: p.plate,
        policyNo: p.policyNo,
        customerName: p.customerName,
        accidentTime: p.accidentTime || '2026-11-18 09:30',
        location: p.location || 'Seoul Arterial Junction',
        summary: p.summary || 'Intersection T-bone',
        scenario: 'Intersection T-bone',
        baseRatio: '20 : 80',
        baseInsuredPct: 20,
        baseOpponentPct: 80,
        stage: 'analyzing',
        analysisDone: false,
        isClosed: false,
        archived: false,
        selectedChart: 'KNIA-205',
        interpretation: '',
        rerunGuidance: p.summary ? { 1: p.summary } : {},
        step1Contexts: initialContexts,
        fieldReport: p.fieldReport ? { ...p.fieldReport } : null,
        partyStatements: normalizedStmts,
        versions: [],
        factors: [
          { id: `f-${Date.now()}`, side: 'counterparty', group: 'Scenario', title: 'Insured entered under green phase', rationale: 'Initial AI flag.', delta: 10, status: 'negotiating', note: '' },
        ],
        videos,
        events: [
          { id: 'ev1', shortTag: 'Entry', kind: 'entry', hud: 'Approach · 42 km/h', name: 'Corridor entry', time: '00:09.8', conf: 95, source: 'CV Track', frame: 'Frame 588', cam: 1 },
          { id: 'ev2', shortTag: 'Signal', kind: 'signal', hud: 'Green · Verified', name: 'Signal check', time: '00:11.6', conf: 92, source: 'Telemetry', frame: 'Frame 696', cam: 4 },
          { id: 'ev3', shortTag: 'Impact', kind: 'impact', hud: 'Impact · 2.8G peak', name: 'Primary impact', time: '00:12.4', conf: 97, source: 'IMU + CV', frame: 'Frame 744', cam: 1 },
          { id: 'ev4', shortTag: 'Stop', kind: 'rest', hud: 'Rest · 0 km/h', name: 'Final resting stop', time: '00:14.8', conf: 94, source: 'IMU', frame: 'Frame 888', cam: 2 },
        ],
        pdfSections: [
          { id: 'sec1', title: '1. Case & policy metadata', enabled: true, body: `${p.id} | Policy ${p.policyNo} | Plate ${p.plate}` },
          { id: 'sec2', title: '2. Primary evidence', enabled: true, body: hasClips ? `Synced ${p.clips.length} clip(s)${hasReadyReport ? ` + ${p.fieldReport.fileName}` : ''}.` : `Field report: ${p.fieldReport?.fileName || 'attached'}.` },
          { id: 'sec3', title: '3. Accident case rationale', enabled: true, body: 'Accident case 205 pending confirmation.' },
        ],
        noticeChannel: 'kakao',
        noticeMessage: hasClips
          ? `Hello ${p.customerName},\nVideo clips for ${p.id} (${p.plate}) were received for accident case review.`
          : `Hello ${p.customerName},\nField report for ${p.id} (${p.plate}) were received for accident case review.`,
        publicNoticeLink: '',
        noticePrecedentState: {},
        selectedEvidenceMap: {},
        selectedFactMap: {},
        factResolutionMap: {},
        evidenceAnalysedChart: null,
        step3AnalysedKey: null,
      };
      store.cases.unshift(newCase);
      logActivity(p.id, 'OTHER', `Created case via AI Chat (${(p.clips || []).length} clips${hasReadyReport ? `, ${p.fieldReport.fileName}` : ''})`, 'Adjuster');
      card.status = 'applied';
      if (sess) {
        sess.navId = 'case-detail';
        sess.caseId = p.id;
        delete store.agentDraftBySession[sess.id];
      }
      ctx.fn.renderCaseQueueRows();
      ctx.fn.openCaseWorkbench(p.id, false);
      showUxToast(`Created ${esc(p.id)}`);
      return { ok: true, text: `Created ${p.id}${hasReadyReport ? ` with ${p.fieldReport.fileName}` : ''}.` };
    }

    if (card.uc === 'uc51') {
      const targetCase = getCase(p.caseId);
      if (!targetCase || targetCase.isClosed) {
        card.status = 'superseded';
        return { ok: false, text: 'Case is closed. Reopen to edit.' };
      }
      const ch = p.changes || {};
      const logParts = [];
      let summaryChanged = false;
      if (ch.policyNo && ch.policyNo !== targetCase.policyNo) {
        const found = POLICY_DIRECTORY[ch.policyNo];
        logParts.push(`policy ${targetCase.policyNo} -> ${ch.policyNo}`);
        targetCase.policyNo = ch.policyNo;
        if (found) {
          targetCase.customerName = found.customerName;
          targetCase.plate = found.plate;
        }
      }
      if (ch.location !== undefined && ch.location !== targetCase.location) {
        logParts.push(`location -> ${ch.location}`);
        targetCase.location = ch.location;
      }
      if (ch.accidentTime !== undefined && ch.accidentTime !== targetCase.accidentTime) {
        logParts.push(`time -> ${ch.accidentTime}`);
        targetCase.accidentTime = ch.accidentTime;
      }
      if (ch.summary !== undefined && ch.summary !== targetCase.summary) {
        logParts.push('updated summary');
        targetCase.summary = ch.summary;
        summaryChanged = true;
        targetCase.step1Contexts = Array.isArray(targetCase.step1Contexts) ? targetCase.step1Contexts : [];
        const sumCtx = targetCase.step1Contexts.find((ctx) => ctx.id === 'case-summary');
        if (sumCtx) sumCtx.text = ch.summary;
        else targetCase.step1Contexts.unshift({ id: 'case-summary', kind: 'text', label: 'Case summary', text: ch.summary });
      }
      let reportChanged = false;
      let statementsUpdated = false;
      let reportNote = '';
      if (ch.fieldReportAction) {
        const act = ch.fieldReportAction;
        if (act.action === 'remove') {
          targetCase.fieldReport = null;
          reportChanged = true;
          logParts.push('removed field report');
          reportNote = 'Field report removed.';
        } else if (act.status === 'ready') {
          targetCase.fieldReport = {
            fileName: act.fileName,
            fileType: act.fileType || 'pdf',
            sizeKb: act.sizeKb || 620,
            status: 'ready',
            uploadedAt: 'Just now',
            errorMessage: '',
            excerpts: act.excerpts || [],
          };
          targetCase.autoHaltReason = null;
          reportChanged = true;
          logParts.push(`field report -> ${act.fileName}`);
          reportNote = `Field report "${act.fileName}" is ready.`;
        } else {
          reportNote = `Could not read "${act.fileName}". Current field report remains active.`;
        }
        syncCaseFieldReportContexts(targetCase);
      }
      if (Array.isArray(ch.partyStatementUpdate) && ch.partyStatementUpdate.length) {
        const existing = normalizePartyStatements(targetCase.partyStatements);
        targetCase.partyStatements = [...existing, ...ch.partyStatementUpdate];
        if (targetCase.exportState?.reportStatus === 'draft') targetCase.step4StatementsUpdated = true;
        statementsUpdated = true;
        logParts.push('updated reference party statement');
      }
      if (Array.isArray(targetCase.pdfSections) && targetCase.pdfSections[0]) {
        targetCase.pdfSections[0].body = `${targetCase.id} | Plate ${targetCase.plate} | ${targetCase.location}`;
      }
      logActivity(targetCase.id, 'OTHER', `Updated case via AI Chat (${logParts.join(', ')})`, 'Adjuster');
      card.status = 'applied';
      if (sess) delete store.agentDraftBySession[sess.id];
      ctx.fn.renderCaseQueueRows();
      if (store.activeNav === 'case-detail' && store.activeCaseId === targetCase.id) {
        ctx.fn.renderBanners?.(targetCase);
        ctx.fn.renderVideoTimeline?.(targetCase);
        if (store.activeStep === 1) ctx.fn.renderStep1(targetCase, false);
        else if (store.activeStep === 2) ctx.fn.renderStep2?.(targetCase, false);
        else if (store.activeStep === 4) ctx.fn.renderStep4?.(targetCase);
        ctx.fn.renderFloatBar(targetCase);
      }
      showUxToast(`Updated ${esc(targetCase.id)}`);
      const shouldOfferRerun = summaryChanged || reportChanged;
      const resultText = [
        reportNote || (statementsUpdated && !shouldOfferRerun ? 'Party statements saved for reference.' : `Updated ${targetCase.id}.`),
      ].filter(Boolean).join(' ');
      return {
        ok: true,
        text: shouldOfferRerun ? reportNote : resultText,
        questionPrompt: shouldOfferRerun ? {
          questions: [{
            mode: 'options',
            text: reportChanged ? 'Re-analyse Step 1 with updated field report?' : 'Re-run AI analysis?',
            options: [
              { label: 'Re-run now', action: 'rerun-step1', caseId: targetCase.id },
              { label: 'Later', value: 'Later', action: 'dismiss-rerun' },
            ],
          }],
        } : null,
      };
    }

    if (card.uc === 'uc52') {
      const targetCase = getCase(p.caseId);
      const ch = KNIA_CHART_CATALOG.find((x) => x.code === p.chartCode);
      if (!targetCase || targetCase.isClosed || !ch) {
        card.status = 'superseded';
        return { ok: false, text: 'Could not apply chart update.' };
      }
      if (ctx.fn.isChartSelectionEnabled?.(ch.code, targetCase.selectedChart) === false) {
        card.status = 'superseded';
        return { ok: false, text: `${scenarioLabel(ch)} is disabled in Ratio Config.` };
      }
      targetCase.analysisDone = true;
      targetCase.lowMatchSimulation = false;
      if ((ch.fitByScenario?.[targetCase.scenario] ?? 0) < 20) {
        if (!Array.isArray(targetCase.manualCharts)) targetCase.manualCharts = [];
        targetCase.manualCharts = [ch.code, ...targetCase.manualCharts.filter((x) => x !== ch.code)];
      }
      ctx.fn.handleSelectChart(targetCase, ch.code, { forceExpand: true, confirmScenario: Boolean(p.isSwitch) });
      if (store.activeNav === 'case-detail' && store.activeCaseId === targetCase.id) {
        ctx.fn.renderBanners(targetCase);
        ctx.fn.selectStep(p.isSwitch ? 2 : 1);
      }
      card.status = 'applied';
      if (sess) delete store.agentDraftBySession[sess.id];
      ctx.fn.syncAgentWelcomePrompts();
      showUxToast(`${scenarioLabel(ch)} applied`);
      return { ok: true, text: `Applied ${scenarioLabel(ch)} (${ch.baseRatio}).` };
    }

    if (card.uc === 'uc53') {
      const targetCase = getCase(p.caseId);
      const chart = KNIA_CHART_CATALOG.find((x) => x.code === p.chartCode);
      if (!targetCase || targetCase.isClosed || !chart || (targetCase.selectedChart && targetCase.selectedChart !== chart.code)) {
        card.status = 'superseded';
        return { ok: false, text: 'Case chart changed or closed.' };
      }
      if (!targetCase.selectedEvidenceMap) targetCase.selectedEvidenceMap = {};
      if (!targetCase.selectedFactMap) targetCase.selectedFactMap = {};
      if (!targetCase.customEvidenceByChart) targetCase.customEvidenceByChart = {};
      if (!Array.isArray(targetCase.customEvidenceByChart[chart.code])) targetCase.customEvidenceByChart[chart.code] = [];
      if (!targetCase.evidenceOverridesByChart) targetCase.evidenceOverridesByChart = {};
      if (!targetCase.evidenceOverridesByChart[chart.code]) targetCase.evidenceOverridesByChart[chart.code] = {};

      (p.ops || []).forEach((op, idx) => {
        if (op.op === 'add') {
          const evId = op.newId || `ev-chat-${Date.now()}-${idx}`;
          const mTime = formatSecMMSS(Math.max(0, Math.min(24, op.masterSec - 2.6)));
          const newEv = op.cueType === 'range' ? {
            id: evId,
            title: op.title,
            supportText: op.supportText,
            type: 'range',
            startTime: formatSecMMSS(Math.max(0, Math.min(24, op.startMasterSec - 2.6))),
            endTime: formatSecMMSS(Math.max(0, Math.min(24, op.endMasterSec - 2.6))),
            cam: op.cam,
            hud: op.title.slice(0, 22),
            reticle: 'lane',
            conf: op.conf ?? 94,
            manual: true,
            keyframes: [{ id: `${evId}-k0`, label: op.title.slice(0, 20), time: mTime, cam: op.cam, hud: op.title.slice(0, 22), reticle: 'lane' }],
          } : {
            id: evId,
            title: op.title,
            supportText: op.supportText,
            type: 'keyframe',
            time: mTime,
            cam: op.cam,
            masterSec: op.masterSec,
            hud: op.title.slice(0, 22),
            reticle: 'impact',
            conf: op.conf ?? 94,
            manual: true,
            moments: [{
              id: `${evId}-m0`,
              label: `${ctx.fn.getCamShortName(op.cam)} · ${ctx.fn.formatMasterShort(op.masterSec)}`,
              cam: op.cam,
              masterSec: op.masterSec,
              cam1Sec: Math.max(0, Math.min(24, op.masterSec - 2.6)),
              time: mTime,
              hud: op.title.slice(0, 22),
              isPrimary: true,
              reticle: 'impact',
            }],
          };
          targetCase.customEvidenceByChart[chart.code].push(newEv);
          targetCase.selectedEvidenceMap[`${chart.code}:${evId}`] = true;
          targetCase.selectedFactMap[`${chart.code}:${evId}`] = true;
        } else if (op.op === 'update') {
          const customList = targetCase.customEvidenceByChart[chart.code];
          const customIdx = customList.findIndex((x) => x.id === op.targetId);
          const mTime = formatSecMMSS(Math.max(0, Math.min(24, op.masterSec - 2.6)));
          const patch = op.cueType === 'range' ? {
            type: 'range',
            cam: op.cam,
            startTime: formatSecMMSS(Math.max(0, Math.min(24, op.startMasterSec - 2.6))),
            endTime: formatSecMMSS(Math.max(0, Math.min(24, op.endMasterSec - 2.6))),
            ...(op.supportText ? { supportText: op.supportText } : {}),
          } : {
            type: 'keyframe',
            cam: op.cam,
            time: mTime,
            masterSec: op.masterSec,
            moments: [{ id: `${op.targetId}-m0`, label: `${ctx.fn.getCamShortName(op.cam)} · ${ctx.fn.formatMasterShort(op.masterSec)}`, cam: op.cam, masterSec: op.masterSec, cam1Sec: Math.max(0, Math.min(24, op.masterSec - 2.6)), time: mTime, hud: op.targetTitle.slice(0, 22), isPrimary: true, reticle: 'impact' }],
            ...(op.supportText ? { supportText: op.supportText } : {}),
          };
          if (customIdx >= 0) {
            customList[customIdx] = { ...customList[customIdx], ...patch };
          } else {
            const orig = (chart.evidenceTemplate || []).find((x) => x.id === op.targetId) || {};
            targetCase.evidenceOverridesByChart[chart.code][op.targetId] = { ...orig, ...patch };
          }
        } else if (op.op === 'exclude') {
          targetCase.selectedEvidenceMap[`${chart.code}:${op.targetId}`] = false;
          targetCase.selectedFactMap[`${chart.code}:${op.targetId}`] = false;
        } else if (op.op === 'restore') {
          targetCase.selectedEvidenceMap[`${chart.code}:${op.targetId}`] = true;
          targetCase.selectedFactMap[`${chart.code}:${op.targetId}`] = true;
        }
      });

      targetCase.step3AnalysedKey = null;
      if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
      logActivity(targetCase.id, 'ANALYSIS', `Updated ${p.ops.length} evidence item(s) via AI Chat`, 'Adjuster');
      card.status = 'applied';
      if (sess) delete store.agentDraftBySession[sess.id];
      if (store.activeNav === 'case-detail' && store.activeCaseId === targetCase.id) {
        if (store.activeStep !== 2) ctx.fn.selectStep(2);
        else {
          ctx.fn.renderStep2Body(targetCase, chart, false);
          ctx.fn.renderFloatBar(targetCase);
        }
      }
      ctx.fn.syncAgentWelcomePrompts();
      showUxToast('Evidence updated');
      return { ok: true, text: `Updated ${p.ops.length} evidence item${p.ops.length === 1 ? '' : 's'}.` };
    }

    if (card.uc === 'uc54') {
      const targetCase = getCase(p.caseId);
      if (!targetCase || targetCase.isClosed) {
        card.status = 'superseded';
        return { ok: false, text: 'Case is closed. Reopen to edit.' };
      }
      targetCase.finalOverrideInsuredPct = null;
      targetCase.finalOverrideReason = '';
      let blockedMsg = '';
      (p.ops || []).forEach((op, idx) => {
        if (op.op === 'add') {
          const chart = getSelectedChart(targetCase);
          const liveOptions = getLiveAdjustmentOptions(store.rules, chart?.code, store.ruleModifierGroups);
          const matched = findLiveAdjustmentForText(op.title, liveOptions);
          if (!matched) {
            blockedMsg = `No active adjustment matches "${op.title}" for ${scenarioLabel(chart)}.`;
            return;
          }
          const duplicate = (targetCase.factors || []).some((factor) => (
            factor.side === op.side
            && (factor.adjustmentId === matched.ruleId || (factor.catalogId && factor.catalogId === matched.catalogId))
          ));
          if (duplicate) {
            blockedMsg = `Adjustment already selected: ${matched.reason}.`;
            return;
          }
          const candidate = {
            id: op.newId || `f-chat-${Date.now()}-${idx}`,
            catalogId: matched.catalogId || null,
            adjustmentId: matched.ruleId,
            side: op.side,
            group: 'Adjustment',
            title: matched.reason,
            category: matched.category,
            exclusive: Boolean(matched.exclusive),
            orGroup: matched.orGroup ?? null,
            exclusionGroupName: matched.groupName || '',
            trigger: matched.trigger || '',
            rationale: op.rationale || matched.trigger || 'Added via AI Chat.',
            delta: matched.points,
            signedPct: matched.signedPct,
            status: op.nextStatus,
            note: op.rationale || matched.trigger || 'Added via AI Chat.',
          };
          targetCase.factors.push(candidate);
          if (candidate.status === 'agreed') {
            const conflict = findAgreedOrGroupConflict(targetCase.factors, candidate);
            if (conflict) {
              candidate.status = 'negotiating';
              ctx.fn.openAdjustmentChoiceDialog?.({ caseRef: targetCase, candidate, current: conflict });
            }
          }
        } else {
          const factor = (targetCase.factors || []).find((f) => f.id === op.factorId);
          if (factor) {
            if (op.nextStatus === 'agreed') {
              const conflict = findAgreedOrGroupConflict(targetCase.factors, factor);
              if (conflict) {
                factor.status = 'negotiating';
                ctx.fn.openAdjustmentChoiceDialog?.({ caseRef: targetCase, candidate: factor, current: conflict });
                return;
              }
            }
            factor.status = op.nextStatus;
          }
        }
      });
      if (!targetCase.versions.length) ctx.fn.commitNewReportVersion(targetCase);
      const nextCalc = computeNegotiatedRatio(targetCase);
      logActivity(targetCase.id, 'NEGO', `Updated ${p.ops.length} adjustment(s) via AI Chat -> ${nextCalc.text}`, 'Adjuster');
      card.status = 'applied';
      if (sess) delete store.agentDraftBySession[sess.id];
      if (store.activeNav === 'case-detail' && store.activeCaseId === targetCase.id) {
        if (store.activeStep !== 3) ctx.fn.selectStep(3);
        else {
          ctx.fn.renderStep3Body(targetCase, false);
          ctx.fn.renderFloatBar(targetCase);
        }
      }
      ctx.fn.syncAgentWelcomePrompts();
      showUxToast(blockedMsg ? esc(blockedMsg) : `Adjustments updated (${nextCalc.text})`);
      return { ok: true, text: blockedMsg || `Updated ${p.ops.length} adjustment${p.ops.length === 1 ? '' : 's'} · ${nextCalc.text}.` };
    }

    return { ok: false, text: 'Unsupported confirmation card.' };
  };

  const getCaseCameraOptions = (targetCase) => {
    const slots = Array.isArray(targetCase?.clips) && targetCase.clips.length
      ? targetCase.clips.map((x) => x.slot)
      : SLOT_PRESETS.map((x) => x.slot);
    return SLOT_PRESETS
      .filter((sp) => slots.includes(sp.slot))
      .map((sp) => ({
        label: sp.label,
        value: sp.slot === 4 ? 'CCTV' : (sp.slot === 3 ? 'Counterparty cam' : (sp.slot === 2 ? 'Rear' : 'Front')),
      }));
  };

  const updateAgentCardField = (card, cardEl, fieldName, rawVal, extra = {}) => {
    if (!card || card.status !== 'pending') return;
    const p = card.payload || {};

    if (card.uc === 'uc50') {
      if (fieldName === 'policyNo') {
        const cleanPol = String(rawVal || '').trim().toUpperCase();
        const dir = POLICY_DIRECTORY[cleanPol];
        ctx.fn.updateAgentCardRowMeta(card, 'policyNo', { value: cleanPol, rawValue: String(rawVal || '') });
        if (!dir) {
          ctx.fn.setCardError(card, cardEl, 'policyNo', 'Policy not found (e.g. POL-2026-8801).');
          return;
        }
        p.policyNo = cleanPol;
        p.customerName = dir.customerName;
        p.plate = dir.plate;
        ctx.fn.updateAgentCardRowMeta(card, 'customer', { value: dir.customerName });
        ctx.fn.updateAgentCardRowMeta(card, 'plate', { value: dir.plate });
        const custEl = cardEl?.querySelector('[data-card-dyn="customer"]');
        const plateEl = cardEl?.querySelector('[data-card-dyn="plate"]');
        if (custEl) custEl.textContent = dir.customerName;
        if (plateEl) plateEl.textContent = dir.plate;
        const dup = store.cases.find((x) => !x.archived && (x.policyNo === cleanPol || x.plate === dir.plate));
        ctx.fn.setCardWarnUi(card, cardEl, dup ? `Duplicate policy with ${dup.id} (${dup.plate}).` : '');
        ctx.fn.setCardError(card, cardEl, 'policyNo', '');
        return;
      }
      if (fieldName === 'accidentTime') {
        const val = String(rawVal || '').trim();
        p.accidentTime = val;
        ctx.fn.updateAgentCardRowMeta(card, 'accidentTime', {
          value: val || 'Deferred (optional)',
          rawValue: String(rawVal || ''),
        });
        return;
      }
      if (fieldName === 'location') {
        const val = String(rawVal || '').trim();
        p.location = val;
        ctx.fn.updateAgentCardRowMeta(card, 'location', {
          value: val || 'Deferred (optional)',
          rawValue: String(rawVal || ''),
        });
        return;
      }
      if (fieldName === 'clips') {
        const clips = Array.isArray(rawVal) ? rawVal : [];
        p.clips = clips;
        if (!clips.length) {
          ctx.fn.setCardError(card, cardEl, 'clips', 'Upload at least 1 clip.');
          return;
        }
        ctx.fn.updateAgentCardRowMeta(card, 'clips', {
          value: `${clips.length} ready · ${clips.map((x) => x.label).join(', ')}`,
        });
        if (!p.userEditedSummary) {
          const autoSum = ctx.fn.buildChatSummaryFromClips(clips) || 'Intersection T-bone';
          p.summary = autoSum;
          ctx.fn.updateAgentCardRowMeta(card, 'summary', { value: autoSum, rawValue: autoSum, provenance: 'AI' });
          const sumEl = cardEl?.querySelector('[data-card-field="summary"]');
          if (sumEl) sumEl.value = autoSum;
        }
        ctx.fn.setCardError(card, cardEl, 'clips', '');
        return;
      }
      if (fieldName === 'summary') {
        const val = String(rawVal || '').trim();
        p.summary = val;
        p.userEditedSummary = true;
        ctx.fn.updateAgentCardRowMeta(card, 'summary', {
          value: val || 'Intersection T-bone',
          rawValue: String(rawVal || ''),
        });
        return;
      }
    }

    if (card.uc === 'uc51') {
      p.changes = p.changes || {};
      if (fieldName === 'policyNo') {
        const cleanPol = String(rawVal || '').trim().toUpperCase();
        const dir = POLICY_DIRECTORY[cleanPol];
        ctx.fn.updateAgentCardRowMeta(card, 'policyNo', { value: cleanPol, rawValue: String(rawVal || '') });
        if (!dir) {
          ctx.fn.setCardError(card, cardEl, 'policyNo', 'Policy not found (e.g. POL-2026-8801).');
          return;
        }
        p.changes.policyNo = cleanPol;
        ctx.fn.updateAgentCardRowMeta(card, 'customer', { value: dir.customerName });
        ctx.fn.updateAgentCardRowMeta(card, 'plate', { value: dir.plate });
        const custEl = cardEl?.querySelector('[data-card-dyn="customer"]');
        const plateEl = cardEl?.querySelector('[data-card-dyn="plate"]');
        if (custEl) custEl.textContent = dir.customerName;
        if (plateEl) plateEl.textContent = dir.plate;
        ctx.fn.setCardError(card, cardEl, 'policyNo', '');
        return;
      }
      const val = String(rawVal || '').trim();
      if (!val) {
        ctx.fn.setCardError(card, cardEl, fieldName, 'Required.');
        return;
      }
      p.changes[fieldName] = val;
      ctx.fn.updateAgentCardRowMeta(card, fieldName, { value: val, rawValue: String(rawVal || '') });
      ctx.fn.setCardError(card, cardEl, fieldName, '');
      return;
    }

    if (card.uc === 'uc52' && fieldName === 'chartCode') {
      const targetCh = KNIA_CHART_CATALOG.find((x) => x.code === rawVal);
      const targetCase = getCase(p.caseId);
      if (!targetCh || !targetCase) return;
      const prevCh = getSelectedChart(targetCase);
      p.chartCode = targetCh.code;
      p.isSwitch = Boolean(targetCase.selectedChart && prevCh && prevCh.code !== targetCh.code);
      card.title = p.isSwitch ? `Switch to ${scenarioLabel(targetCh)}` : `Select ${scenarioLabel(targetCh)}`;
      card.subtitle = targetCh.title;
      card.confirmLabel = p.isSwitch ? 'Confirm switch' : 'Confirm select chart';
      const byId = new Map((targetCh.kniaBasis || []).map((cond) => [cond.id, cond.highlight || '']));
      const resolvedProse = targetCh.kniaProse
        ? String(targetCh.kniaProse).replace(/\{([^}]+)\}/g, (_, id) => byId.get(id) || '').replace(/\s+/g, ' ').trim()
        : '';
      const applicability = resolvedProse || (targetCh.conditions?.length ? targetCh.conditions : targetCh.criteria || []).join(' · ');
      const baseRatioText = p.isSwitch ? `${prevCh.baseRatio} → ${targetCh.baseRatio}` : targetCh.baseRatio;
      const partyAText = targetCh.partyARole || 'Insured';
      const partyBText = targetCh.partyBRole || 'Counterparty';
      ctx.fn.updateAgentCardRowMeta(card, 'chartCode', {
        value: p.isSwitch ? `${scenarioLabel(targetCh)} (${targetCh.baseRatio})` : `${scenarioLabel(targetCh)} · ${targetCh.baseRatio}`,
        rawValue: targetCh.code,
      });
      ctx.fn.updateAgentCardRowMeta(card, 'base-ratio', { value: baseRatioText });
      ctx.fn.updateAgentCardRowMeta(card, 'category', { value: targetCh.category });
      ctx.fn.updateAgentCardRowMeta(card, 'party-a', { value: partyAText });
      ctx.fn.updateAgentCardRowMeta(card, 'party-b', { value: partyBText });
      ctx.fn.updateAgentCardRowMeta(card, 'applicability', { value: applicability });
      const titleEl = cardEl?.querySelector('[data-card-title]');
      const subEl = cardEl?.querySelector('[data-card-subtitle]');
      const baseRatioEl = cardEl?.querySelector('[data-card-dyn="base-ratio"]');
      const catEl = cardEl?.querySelector('[data-card-dyn="category"]');
      const partyAEl = cardEl?.querySelector('[data-card-dyn="party-a"]');
      const partyBEl = cardEl?.querySelector('[data-card-dyn="party-b"]');
      const appEl = cardEl?.querySelector('[data-card-dyn="applicability"]');
      const confirmBtn = cardEl?.querySelector('[data-agent-card-confirm]');
      if (titleEl) titleEl.textContent = card.title;
      if (subEl) subEl.textContent = card.subtitle;
      if (baseRatioEl) baseRatioEl.textContent = baseRatioText;
      if (catEl) catEl.textContent = targetCh.category;
      if (partyAEl) partyAEl.textContent = partyAText;
      if (partyBEl) partyBEl.textContent = partyBText;
      if (appEl) appEl.textContent = applicability;
      if (confirmBtn) confirmBtn.textContent = card.confirmLabel;
      ctx.fn.setCardWarnUi(
        card,
        cardEl,
        p.isSwitch ? 'Resets Step 2–3 analysis and clears override.' : ''
      );
      return;
    }

    if (card.uc === 'uc53') {
      const opIdx = Number(extra.opIdx ?? 0);
      const op = p.ops?.[opIdx];
      const row = (card.rows || []).find((r) => r.edit?.opIdx === opIdx);
      if (!op || !row?.edit) return;
      if (fieldName === 'ev-cam') {
        const nextCam = Number(rawVal) || 1;
        op.cam = nextCam;
        row.edit.cam = nextCam;
        if (op.op === 'add') {
          op.title = `${ctx.fn.getCamShortName(nextCam)} ${op.cueType === 'range' ? 'corridor clip' : 'keyframe'}`;
          row.label = `Add · ${op.title}`;
          const labelEl = cardEl?.querySelector(`[data-card-ev-cam-select="${opIdx}"]`)?.closest('[data-editable]')?.querySelector('.ds-label');
          if (labelEl) labelEl.textContent = row.label;
        }
      } else if (fieldName === 'ev-cue') {
        row.edit.cueText = String(rawVal || '');
        const cueCheck = ctx.fn.validateEvidenceCueText(rawVal);
        if (!cueCheck.ok) {
          ctx.fn.setCardError(card, cardEl, `ev-${opIdx}`, cueCheck.error);
          return;
        }
        const parsed = cueCheck.cue;
        op.cueType = parsed.type;
        op.masterSec = parsed.masterSec;
        op.startMasterSec = parsed.startMasterSec;
        op.endMasterSec = parsed.endMasterSec;
        if (op.op === 'add') {
          op.title = `${ctx.fn.getCamShortName(op.cam)} ${op.cueType === 'range' ? 'corridor clip' : 'keyframe'}`;
          row.label = `Add · ${op.title}`;
          const labelEl = cardEl?.querySelector(`[data-card-ev-cue="${opIdx}"]`)?.closest('[data-editable]')?.querySelector('.ds-label');
          if (labelEl) labelEl.textContent = row.label;
        }
        ctx.fn.setCardError(card, cardEl, `ev-${opIdx}`, '');
      } else if (fieldName === 'ev-rationale') {
        const txt = String(rawVal || '').trim();
        op.supportText = txt;
        row.edit.supportText = String(rawVal || '');
        if (op.op === 'add' && !txt) {
          ctx.fn.setCardError(card, cardEl, `ev-${opIdx}`, 'Required.');
          return;
        }
        ctx.fn.setCardError(card, cardEl, `ev-${opIdx}`, '');
      }
      const cueTxt = op.cueType === 'range'
        ? `${ctx.fn.getCamShortName(op.cam)} · ${ctx.fn.formatMasterShort(op.startMasterSec)}–${ctx.fn.formatMasterShort(op.endMasterSec)}`
        : `${ctx.fn.getCamShortName(op.cam)} · ${ctx.fn.formatMasterShort(op.masterSec)}`;
      row.value = op.supportText || cueTxt;
      card.cues = (p.ops || []).filter((x) => x.op === 'add' || x.op === 'update').map((x) => ({
        label: x.cueType === 'range'
          ? `${ctx.fn.getCamShortName(x.cam)} · ${ctx.fn.formatMasterShort(x.startMasterSec)}–${ctx.fn.formatMasterShort(x.endMasterSec)}`
          : `${ctx.fn.getCamShortName(x.cam)} · ${ctx.fn.formatMasterShort(x.masterSec)}`,
        cam: x.cam,
        kind: x.cueType === 'range' ? 'range' : 'moment',
        masterSec: x.masterSec,
        startMasterSec: x.startMasterSec,
        endMasterSec: x.endMasterSec,
      }));
      const cuesWrap = cardEl?.querySelector('[data-card-cues]');
      if (cuesWrap) cuesWrap.innerHTML = ctx.fn.renderAgentCardCuesInnerHtml(card);
      return;
    }

    if (card.uc === 'uc54') {
      const opIdx = Number(extra.opIdx ?? 0);
      const op = p.ops?.[opIdx];
      if (!op) return;
      if (fieldName === 'mod-title') {
        const txt = String(rawVal || '').trim();
        op.title = txt;
        if (!txt) {
          ctx.fn.setCardError(card, cardEl, `mod-${opIdx}`, 'Required.');
          return;
        }
        ctx.fn.setCardError(card, cardEl, `mod-${opIdx}`, '');
      } else if (fieldName === 'mod-side') {
        op.side = rawVal === 'insured' ? 'insured' : 'counterparty';
        if (op.op === 'add') {
          const pct = Number(op.signedPct ?? op.delta) || 0;
          op.rationale = `Added via AI Chat (${pct > 0 ? '+' : ''}${pct}%).`;
        }
      } else if (fieldName === 'mod-delta') {
        const nextMagnitude = Math.abs(Number(rawVal) || 10);
        if (Number.isFinite(Number(op.signedPct))) {
          const sign = Number(op.signedPct) < 0 ? -1 : 1;
          op.signedPct = sign * nextMagnitude;
        }
        op.delta = nextMagnitude;
        if (op.op === 'add') {
          const pct = Number(op.signedPct ?? op.delta) || 0;
          op.rationale = `Added via AI Chat (${pct > 0 ? '+' : ''}${pct}%).`;
        }
      } else if (fieldName === 'mod-status') {
        op.nextStatus = rawVal;
        op.nextStatusLabel = ctx.fn.KB_STATUS_LABELS[rawVal] || 'Pending';
      }
      ctx.fn.recalcUc54CardProjection(card, cardEl);
      return;
    }
  };

  const handleAgentCardControlEvent = (e) => {
    const target = e.target;
    const cardEl = target?.closest?.('[data-agent-card]');
    if (!cardEl) return;
    const card = ctx.fn.findAgentCardById(cardEl.dataset.agentCard);
    if (!card || card.status !== 'pending') return;

    if (target.matches?.('[data-card-clip-slot]') && card.uc === 'uc50') {
      const cIdx = Number(target.dataset.cardClipSlot);
      const p = card.payload;
      if (Array.isArray(p?.clips) && p.clips[cIdx]) {
        ctx.fn.reassignClipSlot(p.clips, cIdx, Number(target.value));
        p.clips.sort((a, b) => a.slot - b.slot);
        const listEl = cardEl.querySelector('[data-card-clip-list]');
        if (listEl) {
          listEl.innerHTML = p.clips.map((cl, i) => ctx.fn.renderAgentClipItemHtml(cl, { removeAttr: 'data-card-clip-remove', slotAttr: 'data-card-clip-slot', idx: i })).join('');
        }
        updateAgentCardField(card, cardEl, 'clips', p.clips);
      }
      return;
    }

    if (target.matches?.('[data-card-report-file-input]')) {
      const file = target.files?.[0];
      if (file && card.uc === 'uc50') {
        const p = card.payload;
        const check = validateFieldReportFile(file);
        const sizeKb = Math.max(1, Math.round((Number(file.size) || 1024 * 640) / 1024));
        const fileName = file.name || 'Field_Report.pdf';
        p.fieldReport = {
          fileName,
          fileType: check.fileType || 'pdf',
          sizeKb,
          status: check.valid ? 'ready' : 'error',
          uploadedAt: nowStamp(),
          errorMessage: check.error || '',
          excerpts: check.valid ? buildDefaultExcerptsFromReport(fileName) : [],
        };
        const label = `${fileName} (${check.valid ? 'Ready' : 'Read failed'})`;
        const valEl = cardEl.querySelector('[data-card-dyn="fieldReport"]');
        if (valEl) valEl.textContent = label;
        const uploadBtn = cardEl.querySelector('[data-card-report-upload-btn]');
        if (uploadBtn) uploadBtn.textContent = 'Replace report';
        const barEl = target.closest('.ux-agent-card__upload-bar');
        if (barEl && !barEl.querySelector('[data-card-report-remove-btn]')) {
          const rmBtn = document.createElement('ds-button');
          rmBtn.setAttribute('variant', 'ghost');
          rmBtn.setAttribute('data-card-report-remove-btn', '');
          rmBtn.textContent = 'Remove';
          barEl.insertBefore(rmBtn, target);
        }
        ctx.fn.updateAgentCardRowMeta(card, 'fieldReport', { value: label, provenance: 'User' });
      }
      target.value = '';
      return;
    }

    if (target.matches?.('[data-card-clip-file-input]')) {
      const files = target.files;
      if (files?.length && card.uc === 'uc50') {
        const p = card.payload;
        p.clips = Array.isArray(p.clips) ? [...p.clips] : [];
        let firstErr = '';
        Array.from(files).forEach((f) => {
          const check = ctx.fn.validateVideoUploadFile(f);
          if (!check.ok) {
            if (!firstErr) firstErr = check.error;
            return;
          }
          const clipObj = ctx.fn.assignClipSlotFromFile(check, p.clips);
          const existIdx = p.clips.findIndex((x) => x.slot === clipObj.slot);
          if (existIdx >= 0) p.clips[existIdx] = clipObj;
          else p.clips.push(clipObj);
        });
        p.clips.sort((a, b) => a.slot - b.slot);
        const listEl = cardEl.querySelector('[data-card-clip-list]');
        if (listEl) {
          listEl.innerHTML = p.clips.map((cl, i) => ctx.fn.renderAgentClipItemHtml(cl, { removeAttr: 'data-card-clip-remove', slotAttr: 'data-card-clip-slot', idx: i })).join('');
        }
        if (firstErr) {
          ctx.fn.setCardError(card, cardEl, 'clips', firstErr);
        } else {
          updateAgentCardField(card, cardEl, 'clips', p.clips);
        }
      }
      target.value = '';
      return;
    }

    if (target.matches?.('[data-card-field]')) {
      updateAgentCardField(card, cardEl, target.dataset.cardField, target.value);
    } else if (target.matches?.('[data-card-ev-cue]')) {
      updateAgentCardField(card, cardEl, 'ev-cue', target.value, { opIdx: target.dataset.cardEvCue });
    } else if (target.matches?.('[data-card-ev-rationale]')) {
      updateAgentCardField(card, cardEl, 'ev-rationale', target.value, { opIdx: target.dataset.cardEvRationale });
    } else if (target.matches?.('[data-card-mod-title]')) {
      updateAgentCardField(card, cardEl, 'mod-title', target.value, { opIdx: target.dataset.cardModTitle });
    }
  };

  ctx.fn.applyConfirmedAgentCard = applyConfirmedAgentCard;
  ctx.fn.getCaseCameraOptions = getCaseCameraOptions;
  ctx.fn.updateAgentCardField = updateAgentCardField;
  ctx.fn.handleAgentCardControlEvent = handleAgentCardControlEvent;
}
