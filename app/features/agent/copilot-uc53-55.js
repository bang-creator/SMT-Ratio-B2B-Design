import { computeNegotiatedRatio, getSelectedChart } from '../../shared/ratio-math.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import { isCounterpartyMod } from '../../shared/formatters.js';

export function handleCopilotUc53To55(ctx, { trimmed, lower, activeView, c, activeSess, draft, newUcIntent, activeUc }) {
  const { store } = ctx;

  if (activeUc === 'uc53') {
    const targetCase = ctx.fn.findCaseMentioned(trimmed, c);
    if (!targetCase) {
      const editable = store.cases.filter((x) => !x.archived && !x.isClosed);
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'options',
            shortLabel: 'Case',
            text: 'Select case',
            options: editable.slice(0, 4).map((x) => ({
              label: `${x.id} · ${x.plate || x.customerName || 'Open'}`,
              value: `${trimmed} on ${x.id}`,
            })),
          }],
        },
      };
    }
    const chart = getSelectedChart(targetCase);
    if (targetCase.isClosed) {
      delete store.agentDraftBySession[activeSess.id];
      return { text: 'Case is closed. Reopen to edit.' };
    }
    if (!chart) {
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'options',
            shortLabel: 'Scenario',
            text: 'KNIA scenario',
            options: KNIA_CHART_CATALOG.slice(0, 4).map((x) => ({
              label: `${scenarioLabel(x)} (${x.baseRatio})`,
              value: `Select ${x.code}`,
            })),
          }],
        },
      };
    }

    const evList = ctx.fn.getEvidenceList(targetCase, chart);
    const nextDraft = (draft?.uc === 'uc53' && draft.caseId === targetCase.id && !newUcIntent)
      ? { ...draft }
      : { uc: 'uc53', caseId: targetCase.id, chartCode: chart.code, op: null, cam: null, cue: null, title: '', supportText: '', targetEv: null };

    if (/\b(exclude|bỏ\s*chọn|loại\s*trừ)\b/i.test(lower)) nextDraft.op = 'exclude';
    else if (/\b(restore|khôi\s*phục)\b/i.test(lower)) nextDraft.op = 'restore';
    else if (/\b(edit|sửa|update)\b/i.test(lower) && !newUcIntent?.includes('add')) nextDraft.op = 'update';
    else if (/\b(add|thêm)\b/i.test(lower)) nextDraft.op = 'add';
    else if (!nextDraft.op) nextDraft.op = 'pick-op';

    const camFound = ctx.fn.parseCamFromText(trimmed);
    if (camFound) nextDraft.cam = camFound;
    const cueFound = ctx.fn.parseEvidenceCueFromText(trimmed);
    if (cueFound) nextDraft.cue = cueFound;

    const matchedEvs = evList.filter((ev) => lower.includes(String(ev.title || '').toLowerCase()));
    if (!matchedEvs.length && (lower.includes('first evidence') || lower.includes('evidence 1')) && evList[0]) {
      matchedEvs.push(evList[0]);
    }
    if (matchedEvs.length) {
      nextDraft.targetEv = matchedEvs[0];
      nextDraft.targetEvs = matchedEvs;
    }

    if (nextDraft.op === 'add') {
      const descM = trimmed.match(/(?:reason|rationale|description|note|about|showing|shows|proving|proves|capturing|captures|confirming|confirms|vì|cho\s*thấy)\s*[:\-]?\s*([^;\n]+)/i);
      if (descM) nextDraft.supportText = descM[1].trim();
      else if (draft?.uc === 'uc53' && !camFound && !cueFound && trimmed.length > 8 && !/^(add|edit|exclude|restore)/i.test(trimmed)) {
        nextDraft.supportText = trimmed;
      }
      const titleM = trimmed.match(/(?:title|named)\s*[:\-]?\s*([^;\n]+)/i);
      if (titleM) nextDraft.title = titleM[1].trim();
    }

    store.agentDraftBySession[activeSess.id] = nextDraft;

    if (nextDraft.op === 'pick-op') {
      const firstExcluded = evList.find((ev, i) => !ctx.fn.isEvidenceSelected(targetCase, chart.code, ev.id || i));
      const hasSelected = evList.some((ev, i) => ctx.fn.isEvidenceSelected(targetCase, chart.code, ev.id || i));
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'options',
            shortLabel: 'Action',
            text: 'Evidence action',
            options: [
              { label: 'Add new evidence', value: 'Add evidence' },
              ...(evList.length ? [{ label: 'Edit existing evidence', value: 'Edit evidence' }] : []),
              ...(hasSelected ? [{ label: 'Exclude evidence', value: 'Exclude evidence' }] : []),
              ...(firstExcluded ? [{ label: 'Restore evidence', value: 'Restore evidence' }] : []),
            ],
          }],
        },
      };
    }

    if (nextDraft.op === 'exclude' || nextDraft.op === 'restore') {
      const wantSelected = nextDraft.op === 'exclude';
      const candidates = evList.filter((ev, i) => ctx.fn.isEvidenceSelected(targetCase, chart.code, ev.id || i) === wantSelected);
      const targets = Array.isArray(nextDraft.targetEvs) && nextDraft.targetEvs.length
        ? nextDraft.targetEvs.filter((ev) => candidates.some((cEv) => cEv.id === ev.id))
        : (nextDraft.targetEv && candidates.some((cEv) => cEv.id === nextDraft.targetEv.id) ? [nextDraft.targetEv] : []);
      if (!targets.length) {
        if (!candidates.length) {
          return { text: wantSelected ? 'All evidence excluded.' : 'No excluded evidence.' };
        }
        return {
          text: '',
          questionPrompt: {
            questions: [{
              mode: 'options',
              multi: true,
              shortLabel: 'Evidence',
              text: 'Select evidence',
              options: candidates.map((ev) => ({
                label: `${ev.title} (${ctx.fn.getCamShortName(ev.cam || 1)} · ${ctx.fn.formatEvidenceCue(ev)})`,
                value: `${nextDraft.op === 'exclude' ? 'Exclude' : 'Restore'} evidence ${ev.title}`,
              })),
            }],
          },
        };
      }
      ctx.fn.supersedePendingCardsInSession(activeSess);
      const card = ctx.fn.buildUc53Card(targetCase, chart, targets.map((ev) => ({
        op: nextDraft.op,
        targetId: ev.id,
        targetTitle: ev.title,
      })));
      return { text: '', card };
    }

    if (nextDraft.op === 'add') {
      const questions = [];
      if (!nextDraft.cam) {
        questions.push({
          mode: 'options',
          shortLabel: 'Camera',
          text: 'Camera source',
          options: ctx.fn.getCaseCameraOptions(targetCase),
        });
      }
      if (!nextDraft.cue) {
        questions.push({
          mode: 'timestamp-range',
          shortLabel: 'Timestamp',
          text: 'Timestamp',
          placeholder: '00:11.6 or 00:09.6–00:11.2',
          valuePrefix: 'at ',
          validate: (ans) => {
            const check = ctx.fn.validateEvidenceCueText(ans?.customText);
            return check.ok ? { error: '' } : { error: check.error };
          },
        });
      }
      if (!nextDraft.supportText) {
        questions.push({
          mode: 'input',
          shortLabel: 'Rationale',
          text: 'Rationale',
          placeholder: 'What the footage shows...',
          valuePrefix: 'rationale: ',
          validate: (ans) => (
            (ans?.customText || '').trim().length >= 3
              ? { error: '' }
              : { error: 'Min 3 characters.' }
          ),
        });
      }
      if (questions.length) {
        return {
          text: '',
          questionPrompt: { questions },
        };
      }
      ctx.fn.supersedePendingCardsInSession(activeSess);
      const card = ctx.fn.buildUc53Card(targetCase, chart, [{
        op: 'add',
        newId: `ev-chat-${Date.now()}`,
        cam: nextDraft.cam,
        cueType: nextDraft.cue.type,
        masterSec: nextDraft.cue.masterSec,
        startMasterSec: nextDraft.cue.startMasterSec,
        endMasterSec: nextDraft.cue.endMasterSec,
        title: nextDraft.title || `${ctx.fn.getCamShortName(nextDraft.cam)} ${nextDraft.cue.type === 'range' ? 'corridor clip' : 'keyframe'}`,
        supportText: nextDraft.supportText,
        conf: 94,
        confLabel: '94%',
      }]);
      return { text: '', card };
    }

    // Edit existing evidence
    const editQuestions = [];
    if (!nextDraft.targetEv) {
      editQuestions.push({
        mode: 'options',
        shortLabel: 'Evidence',
        text: 'Select evidence',
        options: evList.map((ev) => ({
          label: `${ev.title} (${ctx.fn.getCamShortName(ev.cam || 1)} · ${ctx.fn.formatEvidenceCue(ev)})`,
          value: `Edit evidence ${ev.title}`,
        })),
      });
    }
    if (!nextDraft.cam && !nextDraft.cue) {
      editQuestions.push({
        mode: 'options',
        shortLabel: 'Camera',
        text: 'Camera source',
        options: ctx.fn.getCaseCameraOptions(targetCase),
      });
      editQuestions.push({
        mode: 'timestamp-range',
        shortLabel: 'Timestamp',
        text: 'Timestamp',
        placeholder: '00:11.6 or 00:09.6–00:11.2',
        valuePrefix: 'at ',
        validate: (ans) => {
          const check = ctx.fn.validateEvidenceCueText(ans?.customText);
          return check.ok ? { error: '' } : { error: check.error };
        },
      });
    }
    if (editQuestions.length) {
      return {
        text: '',
        questionPrompt: { questions: editQuestions },
      };
    }
    const evOrig = nextDraft.targetEv;
    const newCam = nextDraft.cam || evOrig.cam || 1;
    const newCue = nextDraft.cue || {
      type: evOrig.type === 'range' ? 'range' : 'keyframe',
      masterSec: ctx.fn.parseDraftSec(evOrig.time, 12.4) + 2.6,
      startMasterSec: ctx.fn.parseDraftSec(evOrig.startTime, 10) + 2.6,
      endMasterSec: ctx.fn.parseDraftSec(evOrig.endTime, 12) + 2.6,
    };
    ctx.fn.supersedePendingCardsInSession(activeSess);
    const card = ctx.fn.buildUc53Card(targetCase, chart, [{
      op: 'update',
      targetId: evOrig.id,
      targetTitle: evOrig.title,
      oldCueLabel: `${ctx.fn.getCamShortName(evOrig.cam || 1)} · ${ctx.fn.formatEvidenceCue(evOrig)}`,
      cam: newCam,
      cueType: newCue.type,
      masterSec: newCue.masterSec,
      startMasterSec: newCue.startMasterSec,
      endMasterSec: newCue.endMasterSec,
      supportText: nextDraft.supportText || '',
    }]);
    return { text: '', card };
  }

  if (activeUc === 'uc54') {
    const targetCase = ctx.fn.findCaseMentioned(trimmed, c);
    if (!targetCase) {
      const editable = store.cases.filter((x) => !x.archived && !x.isClosed);
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'options',
            shortLabel: 'Case',
            text: 'Select case',
            options: editable.slice(0, 4).map((x) => ({
              label: `${x.id} · ${x.plate || x.customerName || 'Open'}`,
              value: `${trimmed} on ${x.id}`,
            })),
          }],
        },
      };
    }
    if (targetCase.isClosed) {
      delete store.agentDraftBySession[activeSess.id];
      return { text: 'Case is closed. Reopen to edit.' };
    }
    const activeFactors = (targetCase.factors || []).filter((f) => !f.archivedUnder);
    const pendingList = activeFactors.filter((f) => f.status === 'negotiating');

    if (/agree\s+all|đồng\s*thuận\s+tất\s*cả/i.test(lower)) {
      if (!pendingList.length) {
        return { text: 'No pending modifiers.' };
      }
      const ops = pendingList.map((f) => ({
        op: 'status',
        factorId: f.id,
        title: f.title,
        side: isCounterpartyMod(f) ? 'counterparty' : 'insured',
        delta: Math.abs(Number(f.delta) || 0),
        oldStatusLabel: 'Pending',
        nextStatus: 'agreed',
        nextStatusLabel: 'Agreed',
      }));
      store.agentDraftBySession[activeSess.id] = { uc: 'uc54', caseId: targetCase.id, ops };
      ctx.fn.supersedePendingCardsInSession(activeSess);
      return {
        text: '',
        card: ctx.fn.buildUc54Card(targetCase, ops),
      };
    }

    const isAddIntent = /\b(add|thêm)\b/i.test(lower) || (draft?.uc === 'uc54' && draft.op === 'add' && !/\b(exclude|restore)\b/i.test(lower));
    if (isAddIntent) {
      const addDraft = (draft?.uc === 'uc54' && draft.caseId === targetCase.id && draft.op === 'add' && !newUcIntent)
        ? { ...draft }
        : { uc: 'uc54', caseId: targetCase.id, op: 'add', title: '', side: null, pct: null, nextStatus: null };

      const pctM = trimmed.match(/(\d{1,2})\s*%/);
      if (pctM) {
        const parsedPct = Number(pctM[1]);
        const allowedPcts = [5, 10, 15, 20];
        if (!allowedPcts.includes(parsedPct)) {
          return {
            text: '',
            questionPrompt: {
              questions: [{
                mode: 'options',
                shortLabel: 'Adjustment',
                text: 'Adjustment',
                options: allowedPcts.map((n) => ({ label: `${n}%`, value: `${n}%` })),
              }],
            },
          };
        }
        addDraft.pct = parsedPct;
      }
      if (/\binsured\b|chủ\s*xe/i.test(lower)) addDraft.side = 'insured';
      else if (/\bcounterparty\b|đối\s*phương/i.test(lower)) addDraft.side = 'counterparty';

      if (/\b(?:and\s+)?agree(?:d)?\b|đồng\s*thuận/i.test(lower)) addDraft.nextStatus = 'agreed';
      else if (/\bpending\b|chờ/i.test(lower)) addDraft.nextStatus = 'negotiating';

      const titleClean = trimmed
        .replace(/\b(add\s+modifier|add\s+and\s+agree|and\s+agree|add|thêm\s+yếu\s*tố|thêm|agree(?:d)?|pending|counterparty|insured|\+?-?\d{1,2}%|đồng\s*thuận|chờ|chủ\s*xe|đối\s*phương)\b/gi, '')
        .replace(/[;]+/g, ' ')
        .replace(/^[\s:,-]+|[\s:,-]+$/g, '')
        .replace(/\s{2,}/g, ' ');
      if (titleClean && titleClean.length >= 3) addDraft.title = titleClean;

      store.agentDraftBySession[activeSess.id] = addDraft;

      const addQuestions = [];
      if (!addDraft.title) {
        addQuestions.push({
          mode: 'input',
          shortLabel: 'Title',
          text: 'Modifier title',
          placeholder: 'e.g. Unsignaled lane change',
          valuePrefix: 'Add modifier ',
          validate: (ans) => (
            (ans?.customText || '').trim().length >= 3
              ? { error: '' }
              : { error: 'Min 3 characters.' }
          ),
        });
      }
      if (!addDraft.side) {
        addQuestions.push({
          mode: 'options',
          shortLabel: 'Party',
          text: 'Party',
          options: [
            { label: 'Counterparty (-)', value: 'counterparty' },
            { label: 'Insured (+)', value: 'insured' },
          ],
        });
      }
      if (!addDraft.pct) {
        addQuestions.push({
          mode: 'options',
          shortLabel: 'Adjustment',
          text: 'Adjustment',
          options: [5, 10, 15, 20].map((n) => ({ label: `${n}%`, value: `${n}%` })),
        });
      }
      if (!addDraft.nextStatus) {
        addQuestions.push({
          mode: 'options',
          shortLabel: 'Status',
          text: 'Status',
          options: [
            { label: 'Pending', value: 'pending' },
            { label: 'Agreed', value: 'and agree' },
          ],
        });
      }
      if (addQuestions.length) {
        return {
          text: '',
          questionPrompt: { questions: addQuestions },
        };
      }

      const agreeNow = addDraft.nextStatus === 'agreed';
      const ops = [{
        op: 'add',
        newId: `f-chat-${Date.now()}`,
        title: addDraft.title,
        side: addDraft.side,
        delta: addDraft.pct,
        oldStatusLabel: 'New',
        nextStatus: addDraft.nextStatus,
        nextStatusLabel: agreeNow ? 'Agreed' : 'Pending',
        rationale: `Added via AI Chat (${addDraft.side === 'counterparty' ? `-${addDraft.pct}%` : `+${addDraft.pct}%`}).`,
      }];
      store.agentDraftBySession[activeSess.id] = { uc: 'uc54', caseId: targetCase.id, ops };
      ctx.fn.supersedePendingCardsInSession(activeSess);
      return {
        text: '',
        card: ctx.fn.buildUc54Card(targetCase, ops),
      };
    }

    const isExclude = /\b(exclude|loại\s*trừ)\b/i.test(lower);
    const isRestore = /\b(restore|khôi\s*phục)\b/i.test(lower);
    const matchedFactors = activeFactors.filter((f) => lower.includes(f.title.toLowerCase()));
    if (matchedFactors.length) {
      const nextStatus = isExclude ? 'excluded' : (isRestore ? (/agreed|đồng\s*thuận/i.test(lower) ? 'agreed' : 'negotiating') : 'agreed');
      const nextLabel = ctx.fn.KB_STATUS_LABELS[nextStatus] || 'Agreed';
      const ops = matchedFactors.map((matchedFactor) => ({
        op: 'status',
        factorId: matchedFactor.id,
        title: matchedFactor.title,
        side: isCounterpartyMod(matchedFactor) ? 'counterparty' : 'insured',
        delta: Math.abs(Number(matchedFactor.delta) || 0),
        oldStatusLabel: ctx.fn.KB_STATUS_LABELS[matchedFactor.status] || 'Pending',
        nextStatus,
        nextStatusLabel: nextLabel,
      }));
      store.agentDraftBySession[activeSess.id] = { uc: 'uc54', caseId: targetCase.id, ops };
      ctx.fn.supersedePendingCardsInSession(activeSess);
      return { text: '', card: ctx.fn.buildUc54Card(targetCase, ops) };
    }

    if (isExclude || isRestore) {
      const pool = isExclude
        ? activeFactors.filter((f) => f.status !== 'excluded')
        : activeFactors.filter((f) => f.status === 'excluded');
      if (!pool.length) {
        return { text: isExclude ? 'No active modifiers.' : 'No excluded modifiers.' };
      }
      store.agentDraftBySession[activeSess.id] = { uc: 'uc54', caseId: targetCase.id };
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'options',
            multi: true,
            shortLabel: 'Modifier',
            text: isExclude ? 'Exclude modifier' : 'Restore modifier',
            options: pool.slice(0, 5).map((f) => ({
              label: `${f.title} (${isCounterpartyMod(f) ? '-' : '+'}${Math.abs(Number(f.delta) || 0)}%)`,
              value: `${isExclude ? 'Exclude' : 'Restore'} modifier ${f.title}`,
            })),
          }],
        },
      };
    }

    store.agentDraftBySession[activeSess.id] = { uc: 'uc54', caseId: targetCase.id };
    const excludable = activeFactors.filter((f) => f.status !== 'excluded');
    const restorable = activeFactors.filter((f) => f.status === 'excluded');
    return {
      text: '',
      questionPrompt: {
        questions: [{
          mode: 'options',
          shortLabel: 'Action',
          text: 'Modifier action',
          options: [
            ...(pendingList.length ? [{ label: `Agree all pending (${pendingList.length})`, value: 'Agree all pending modifiers' }] : []),
            { label: 'Add modifier', value: 'Add modifier' },
            ...(excludable.length ? [{ label: 'Exclude modifier', value: 'Exclude modifier' }] : []),
            ...(restorable.length ? [{ label: 'Restore modifier', value: 'Restore modifier' }] : []),
          ],
        }],
      },
    };
  }

  if (activeUc === 'uc55') {
    const targetCase = ctx.fn.findCaseMentioned(trimmed, c);
    if (!targetCase) {
      const editable = store.cases.filter((x) => !x.archived && !x.isClosed);
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'options',
            shortLabel: 'Case',
            text: 'Select case',
            options: editable.slice(0, 4).map((x) => ({
              label: `${x.id} · ${x.plate || x.customerName || 'Open'}`,
              value: `${trimmed} on ${x.id}`,
            })),
          }],
        },
      };
    }
    const chart = getSelectedChart(targetCase);
    if (targetCase.isClosed) {
      delete store.agentDraftBySession[activeSess.id];
      return { text: 'Case is closed. Reopen to edit.' };
    }
    if (!chart || ctx.fn.getSelectedEvidenceList(targetCase, chart).length === 0) {
      return { text: 'Select a KNIA chart and at least 1 evidence item first.' };
    }

    const calc = computeNegotiatedRatio(targetCase);
    const nextDraft = (draft?.uc === 'uc55' && draft.caseId === targetCase.id && !newUcIntent)
      ? { ...draft }
      : { uc: 'uc55', caseId: targetCase.id, customOurPct: null, overrideReason: '' };

    const ratioM = trimmed.match(/\b(\d{1,3})\s*[:\/]\s*(\d{1,3})\b/);
    if (ratioM) {
      const a = Math.max(0, Math.min(100, parseInt(ratioM[1], 10)));
      nextDraft.customOurPct = a;
    }
    const reasonM = trimmed.match(/(?:because|reason|note|vì|lý\s*do)\s*[:\-]?\s*([^;\n]+)/i);
    if (reasonM) nextDraft.overrideReason = reasonM[1].trim();
    else if (draft?.uc === 'uc55' && Number.isFinite(draft.customOurPct) && !draft.overrideReason && !ratioM && trimmed.length >= 5) {
      nextDraft.overrideReason = trimmed;
    }

    store.agentDraftBySession[activeSess.id] = nextDraft;

    const isOverridden = Number.isFinite(nextDraft.customOurPct) && nextDraft.customOurPct !== calc.calcOur;
    if (isOverridden && !nextDraft.overrideReason) {
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'input',
            shortLabel: 'Reason',
            text: 'Override reason',
            placeholder: 'Reason for manual override...',
            valuePrefix: 'Reason: ',
            validate: (ans) => (
              (ans?.customText || '').trim().length >= 4
                ? { error: '' }
                : { error: 'Min 4 characters.' }
            ),
          }],
        },
      };
    }

    ctx.fn.supersedePendingCardsInSession(activeSess);
    return {
      text: '',
      card: ctx.fn.buildUc55Card(targetCase, chart, calc, nextDraft),
    };
  }

  return null;
}
