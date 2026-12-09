import { POLICY_DIRECTORY, SLOT_PRESETS } from '../../data/constants.js';
import { computeNegotiatedRatio, getSelectedChart } from '../../shared/ratio-math.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import { formatSecMMSS, isCounterpartyMod } from '../../shared/formatters.js';

export function registerAgentParsersCards(ctx) {
  const { getCase, store } = ctx;

  const findCaseMentioned = (text, fallbackCase = null) => {
    const m = String(text || '').match(/\b(CASE-\d{4}-\d{3,4})\b/i);
    if (m) return getCase(m[1].toUpperCase());
    const shortM = String(text || '').match(/\bcase\s+#?(\d{3,4})\b/i);
    if (shortM) {
      const suffix = shortM[1].padStart(4, '0');
      const bySuffix = store.cases.find((x) => x.id.endsWith(`-${suffix}`));
      if (bySuffix) return bySuffix;
    }
    return fallbackCase;
  };

  const validateVideoUploadFile = (file) => {
    if (!file || !file.name) return { ok: false, error: 'Choose a video clip.' };
    if (!/\.(mp4|mov|avi|mkv)$/i.test(file.name)) {
      return { ok: false, error: 'Use .mp4, .mov, .avi, or .mkv.' };
    }
    const sizeMb = Math.max(1, Math.round((file.size || 1024 * 1024 * 12) / (1024 * 1024)));
    if (sizeMb > 200) {
      return { ok: false, error: 'File exceeds 200MB.' };
    }
    return { ok: true, name: file.name, sizeMb, durationSec: 24 };
  };

  const assignClipSlotFromFile = (fileMeta, existingClips = []) => {
    const fl = String(fileMeta.name || '').toLowerCase();
    let slotNo = null;
    if (/rear/.test(fl)) slotNo = 2;
    else if (/counter|opp|other/.test(fl)) slotNo = 3;
    else if (/cctv|junction/.test(fl)) slotNo = 4;
    else if (/front|dash/.test(fl)) slotNo = 1;
    if (!slotNo) {
      const unused = SLOT_PRESETS.find((sp) => !existingClips.some((x) => x.slot === sp.slot));
      slotNo = unused ? unused.slot : 1;
    }
    const preset = SLOT_PRESETS.find((sp) => sp.slot === slotNo) || SLOT_PRESETS[0];
    return {
      slot: preset.slot,
      label: preset.label,
      name: fileMeta.name,
      durationSec: fileMeta.durationSec || preset.durationSec,
      sizeMb: fileMeta.sizeMb || preset.sizeMb,
    };
  };

  const validateEvidenceCueText = (raw) => {
    const s = String(raw || '').trim().replace(/^(?:at|tại)\s+/i, '');
    if (!s) return { ok: false, error: 'Enter a timestamp (e.g. 00:11.6).' };
    const rangeM = s.match(/^(\d{1,2}):(\d{2}(?:\.\d+)?)\s*(?:-|–|to|đến)\s*(\d{1,2}):(\d{2}(?:\.\d+)?)$/i);
    if (rangeM) {
      const m1 = parseInt(rangeM[1], 10);
      const s1 = parseFloat(rangeM[2]);
      const m2 = parseInt(rangeM[3], 10);
      const s2 = parseFloat(rangeM[4]);
      const t1 = m1 * 60 + s1;
      const t2 = m2 * 60 + s2;
      if (s1 >= 60 || s2 >= 60 || t1 < 0 || t2 > 30 || t2 <= t1) {
        return { ok: false, error: 'Invalid timestamp (00:00–00:30).' };
      }
      return { ok: true, cue: { type: 'range', startMasterSec: t1, endMasterSec: t2, masterSec: t1 } };
    }
    const mmssM = s.match(/^(\d{1,2}):(\d{2}(?:\.\d+)?)$/);
    if (mmssM) {
      const m1 = parseInt(mmssM[1], 10);
      const s1 = parseFloat(mmssM[2]);
      const t = m1 * 60 + s1;
      if (s1 >= 60 || t < 0 || t > 30) {
        return { ok: false, error: 'Invalid timestamp (00:00–00:30).' };
      }
      return { ok: true, cue: { type: 'keyframe', masterSec: t } };
    }
    const secM = s.match(/^(\d{1,2}(?:\.\d+)?)\s*s?$/i);
    if (secM) {
      const t = parseFloat(secM[1]);
      if (!Number.isFinite(t) || t < 0 || t > 30) {
        return { ok: false, error: 'Invalid timestamp (00:00–00:30).' };
      }
      return { ok: true, cue: { type: 'keyframe', masterSec: t } };
    }
    return { ok: false, error: 'Invalid timestamp (00:00–00:30).' };
  };

  const parsePolicyInText = (text) => {
    const m = String(text || '').match(/\b(POL-\d{4}-\d{4})\b/i);
    if (m) return m[1].toUpperCase();
    const digitsOnly = String(text || '').match(/\b(\d{4})\b/);
    if (digitsOnly && /8801|7742|9105|6620/.test(digitsOnly[1])) return `POL-2026-${digitsOnly[1]}`;
    return null;
  };

  const buildChatSummaryFromClips = (clips = []) => {
    if (!clips.length) return '';
    const labels = clips.map((s) => (s.slot === 4 ? 'CCTV' : s.slot === 3 ? 'Counterparty cam' : s.slot === 2 ? 'Rear cam' : 'Front dashcam'));
    return `${labels.join(' & ')} capture green-phase intersection collision.`;
  };

  const extractClipsFromText = (text) => {
    const lower = String(text || '').toLowerCase();
    const attachedMatch = String(text || '').match(/\[Attached:\s*([^\]]+)\]/i);
    const clips = [];
    const pushSlot = (slotNo, customName = null) => {
      const preset = SLOT_PRESETS.find((x) => x.slot === slotNo);
      if (!preset || clips.some((c) => c.slot === slotNo)) return;
      clips.push({
        slot: preset.slot,
        label: preset.label,
        name: customName || preset.name,
        durationSec: preset.durationSec,
        sizeMb: preset.sizeMb,
      });
    };
    if (attachedMatch) {
      const files = attachedMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
      files.forEach((f, idx) => {
        const fl = f.toLowerCase();
        if (/rear/.test(fl)) pushSlot(2, f);
        else if (/opp|counter|other/.test(fl)) pushSlot(3, f);
        else if (/cctv/.test(fl)) pushSlot(4, f);
        else pushSlot((idx % 4) + 1, f);
      });
    }
    if (/demo clip|sample clip|đính kèm video mẫu|video mẫu/.test(lower)) {
      pushSlot(1);
      pushSlot(4);
    }
    if (/\bfront\b|dashcam/.test(lower)) pushSlot(1);
    if (/\brear\b/.test(lower)) pushSlot(2);
    if (/counterparty|opponent/.test(lower)) pushSlot(3);
    if (/cctv/.test(lower)) pushSlot(4);
    return clips;
  };

  const parseCamFromText = (text) => {
    const lower = String(text || '').toLowerCase();
    if (/cam\s*0?4|\bcctv\b|junction\s+cam/.test(lower)) return 4;
    if (/cam\s*0?1|\bfront\b|dashcam/.test(lower)) return 1;
    if (/cam\s*0?2|\brear\b/.test(lower)) return 2;
    if (/cam\s*0?3|(?:counterparty|opponent|other)\s*(?:cam|camera|view|feed)/.test(lower)) return 3;
    if (/counterparty|opponent|\bother\b/.test(lower)) return 3;
    if (/junction/.test(lower)) return 4;
    return null;
  };

  const parseEvidenceCueFromText = (text) => {
    const s = String(text || '');
    const rangeM = s.match(/(\d{1,2}:\d{2}(?:\.\d+)?)\s*(?:-|–|to|đến)\s*(\d{1,2}:\d{2}(?:\.\d+)?)/i);
    if (rangeM) {
      const a = Math.max(0, Math.min(29.5, ctx.fn.parseDraftSec(rangeM[1], 10)));
      const b = Math.max(a + 0.5, Math.min(30, ctx.fn.parseDraftSec(rangeM[2], 12)));
      return { type: 'range', startMasterSec: a, endMasterSec: b, masterSec: a };
    }
    const mmssM = s.match(/\b(\d{1,2}:\d{2}(?:\.\d+)?)\b/);
    if (mmssM) {
      const parsed = ctx.fn.parseDraftSec(mmssM[1], 15.0);
      const mSec = Math.max(0, Math.min(30, parsed));
      return { type: 'keyframe', masterSec: mSec };
    }
    const secM = s.match(/(?:at|giây|tại)\s*(\d{1,2}(?:\.\d+)?)s?\b/i);
    if (secM) {
      const parsed = parseFloat(secM[1]);
      if (Number.isFinite(parsed)) {
        const mSec = Math.max(0, Math.min(30, parsed));
        return { type: 'keyframe', masterSec: mSec };
      }
    }
    return null;
  };

  const buildUc50Card = (data) => {
    const nextNum = 149 + store.cases.length - 8;
    const genId = `CASE-2026-0${nextNum}`;
    const policyDir = POLICY_DIRECTORY[data.policyNo];
    const autoSummary = data.summary || buildChatSummaryFromClips(data.clips);
    const duplicate = store.cases.find((x) => !x.archived && (x.policyNo === data.policyNo || (policyDir && x.plate === policyDir.plate)));
    return {
      id: `card-${Date.now()}`,
      uc: 'uc50',
      status: 'pending',
      title: `Create ${genId}`,
      subtitle: '',
      warning: duplicate ? `Duplicate policy with ${duplicate.id} (${duplicate.plate}).` : '',
      confirmLabel: 'Confirm create',
      errors: {},
      hasErrors: false,
      rows: [
        { label: 'Case ID', value: genId, provenance: 'Auto-filled' },
        {
          label: 'Policy number',
          value: data.policyNo,
          provenance: 'User',
          errorKey: 'policyNo',
          edit: { kind: 'text', field: 'policyNo', rawValue: data.policyNo || '', placeholder: 'e.g. POL-2026-8801' },
        },
        { label: 'Customer', value: policyDir?.customerName || 'Verified customer', provenance: 'Auto-filled', dynKey: 'customer' },
        { label: 'License plate', value: policyDir?.plate || 'Pending', provenance: 'Auto-filled', dynKey: 'plate' },
        {
          label: 'Accident time',
          value: data.accidentTime || 'Deferred (optional)',
          provenance: data.accidentTime ? 'User' : 'Auto-filled',
          provKey: 'accidentTime',
          edit: { kind: 'text', field: 'accidentTime', rawValue: data.accidentTime || '', placeholder: 'Optional · YYYY-MM-DD HH:MM' },
        },
        {
          label: 'Location',
          value: data.location || 'Deferred (optional)',
          provenance: data.location ? 'User' : 'Auto-filled',
          provKey: 'location',
          edit: { kind: 'text', field: 'location', rawValue: data.location || '', placeholder: 'Optional · Street, junction, or city...' },
        },
        {
          label: 'Camera clips',
          value: `${data.clips.length} ready · ${data.clips.map((c) => c.label).join(', ')}`,
          provenance: 'User',
          errorKey: 'clips',
          edit: { kind: 'clips', field: 'clips' },
        },
        {
          label: 'Summary',
          value: autoSummary || 'Intersection T-bone',
          provenance: data.userSummary ? 'User' : 'AI',
          provKey: 'summary',
          edit: { kind: 'textarea', field: 'summary', rawValue: autoSummary || 'Intersection T-bone', placeholder: 'Case summary...' },
        },
      ],
      payload: {
        id: genId,
        policyNo: data.policyNo,
        customerName: policyDir?.customerName || 'Customer',
        plate: policyDir?.plate || '00A-000.00',
        accidentTime: data.accidentTime || '',
        location: data.location || '',
        summary: autoSummary || 'Intersection T-bone',
        userEditedSummary: Boolean(data.userSummary),
        clips: data.clips.map((x) => ({ ...x })),
      },
    };
  };

  const buildUc51Card = (c, changes) => {
    const rows = [];
    if (changes.policyNo && changes.policyNo !== c.policyNo) {
      const found = POLICY_DIRECTORY[changes.policyNo];
      rows.push({
        label: 'Policy number',
        oldValue: c.policyNo || '—',
        value: changes.policyNo,
        provenance: 'User',
        errorKey: 'policyNo',
        edit: { kind: 'text', field: 'policyNo', rawValue: changes.policyNo, placeholder: 'e.g. POL-2026-7742' },
      });
      if (found) {
        rows.push({ label: 'Customer', oldValue: c.customerName || '—', value: found.customerName, provenance: 'Auto-filled', dynKey: 'customer' });
        rows.push({ label: 'License plate', oldValue: c.plate || '—', value: found.plate, provenance: 'Auto-filled', dynKey: 'plate' });
      }
    }
    if (changes.location !== undefined && changes.location !== c.location) {
      rows.push({
        label: 'Location',
        oldValue: c.location || '—',
        value: changes.location,
        provenance: 'User',
        errorKey: 'location',
        edit: { kind: 'text', field: 'location', rawValue: changes.location, placeholder: 'Street, junction, or city...' },
      });
    }
    if (changes.accidentTime !== undefined && changes.accidentTime !== c.accidentTime) {
      rows.push({
        label: 'Accident time',
        oldValue: c.accidentTime || '—',
        value: changes.accidentTime,
        provenance: 'User',
        errorKey: 'accidentTime',
        edit: { kind: 'text', field: 'accidentTime', rawValue: changes.accidentTime, placeholder: 'YYYY-MM-DD HH:MM' },
      });
    }
    if (changes.summary !== undefined && changes.summary !== c.summary) {
      rows.push({
        label: 'Summary',
        oldValue: c.summary || '—',
        value: changes.summary,
        provenance: 'User',
        errorKey: 'summary',
        edit: { kind: 'textarea', field: 'summary', rawValue: changes.summary, placeholder: 'Case summary...' },
      });
    }
    return {
      id: `card-${Date.now()}`,
      uc: 'uc51',
      status: 'pending',
      title: `Update ${c.id}`,
      subtitle: '',
      confirmLabel: 'Confirm update',
      errors: {},
      hasErrors: false,
      rows,
      payload: { caseId: c.id, changes: { ...changes } },
    };
  };

  const buildUc52Card = (c, targetCh) => {
    const prevCh = getSelectedChart(c);
    const isSwitch = Boolean(c.selectedChart && prevCh && prevCh.code !== targetCh.code);
    return {
      id: `card-${Date.now()}`,
      uc: 'uc52',
      status: 'pending',
      title: isSwitch ? `Switch to ${scenarioLabel(targetCh)}` : `Select ${scenarioLabel(targetCh)}`,
      subtitle: targetCh.title,
      warning: isSwitch
        ? 'Resets Step 2–3 analysis and clears override.'
        : '',
      confirmLabel: isSwitch ? 'Confirm switch' : 'Confirm select chart',
      errors: {},
      hasErrors: false,
      rows: [
        isSwitch
          ? {
              label: 'KNIA Chart',
              oldValue: `${scenarioLabel(prevCh)} (${prevCh.baseRatio})`,
              value: `${scenarioLabel(targetCh)} (${targetCh.baseRatio})`,
              provenance: 'KNIA',
              edit: {
                kind: 'select',
                field: 'chartCode',
                rawValue: targetCh.code,
                options: KNIA_CHART_CATALOG.filter((x) => x.code !== prevCh.code).map((x) => ({
                  value: x.code,
                  label: `${scenarioLabel(x)} (${x.baseRatio})`,
                })),
              },
            }
          : {
              label: 'KNIA Chart',
              value: `${scenarioLabel(targetCh)} · ${targetCh.baseRatio}`,
              provenance: 'KNIA',
              edit: {
                kind: 'select',
                field: 'chartCode',
                rawValue: targetCh.code,
                options: KNIA_CHART_CATALOG.map((x) => ({
                  value: x.code,
                  label: `${scenarioLabel(x)} (${x.baseRatio})`,
                })),
              },
            },
        { label: 'Category', value: targetCh.category, provenance: 'KNIA', dynKey: 'category' },
        { label: 'Applicability', value: (targetCh.conditions?.length ? targetCh.conditions : targetCh.criteria || []).join(' · '), provenance: 'KNIA', dynKey: 'applicability' },
      ],
      payload: { caseId: c.id, chartCode: targetCh.code, isSwitch },
    };
  };

  const buildUc53Card = (c, chart, ops) => {
    const rows = ops.map((op, idx) => {
      if (op.op === 'add') {
        const cueTxt = op.cueType === 'range'
          ? `${ctx.fn.getCamShortName(op.cam)} · ${ctx.fn.formatMasterShort(op.startMasterSec)}–${ctx.fn.formatMasterShort(op.endMasterSec)}`
          : `${ctx.fn.getCamShortName(op.cam)} · ${ctx.fn.formatMasterShort(op.masterSec)}`;
        const rawCueText = op.cueType === 'range'
          ? `${formatSecMMSS(Math.max(0, op.startMasterSec))}-${formatSecMMSS(Math.max(0, op.endMasterSec))}`
          : formatSecMMSS(Math.max(0, op.masterSec));
        return {
          label: `Add · ${op.title}`,
          value: op.supportText || cueTxt,
          provenance: 'User + AI',
          errorKey: `ev-${idx}`,
          edit: {
            kind: 'evidence',
            opIdx: idx,
            cam: op.cam,
            cueText: rawCueText,
            supportText: op.supportText || '',
            showRationale: true,
          },
        };
      }
      if (op.op === 'update') {
        const cueTxt = op.cueType === 'range'
          ? `${ctx.fn.getCamShortName(op.cam)} · ${ctx.fn.formatMasterShort(op.startMasterSec)}–${ctx.fn.formatMasterShort(op.endMasterSec)}`
          : `${ctx.fn.getCamShortName(op.cam)} · ${ctx.fn.formatMasterShort(op.masterSec)}`;
        const rawCueText = op.cueType === 'range'
          ? `${formatSecMMSS(Math.max(0, op.startMasterSec))}-${formatSecMMSS(Math.max(0, op.endMasterSec))}`
          : formatSecMMSS(Math.max(0, op.masterSec));
        return {
          label: `Edit · ${op.targetTitle}`,
          ...(op.supportText ? {} : { oldValue: op.oldCueLabel }),
          value: op.supportText || cueTxt,
          provenance: 'User',
          errorKey: `ev-${idx}`,
          edit: {
            kind: 'evidence',
            opIdx: idx,
            cam: op.cam,
            cueText: rawCueText,
            supportText: op.supportText || '',
            showRationale: true,
          },
        };
      }
      return {
        label: op.op === 'exclude' ? `Exclude · ${op.targetTitle}` : `Restore · ${op.targetTitle}`,
        oldValue: op.op === 'exclude' ? 'Selected' : 'Excluded',
        value: op.op === 'exclude' ? 'Excluded (kept in history)' : 'Selected',
        provenance: 'User',
      };
    });
    const cues = ops.filter((op) => op.op === 'add' || op.op === 'update').map((op) => ({
      label: op.cueType === 'range'
        ? `${ctx.fn.getCamShortName(op.cam)} · ${ctx.fn.formatMasterShort(op.startMasterSec)}–${ctx.fn.formatMasterShort(op.endMasterSec)}`
        : `${ctx.fn.getCamShortName(op.cam)} · ${ctx.fn.formatMasterShort(op.masterSec)}`,
      cam: op.cam,
      kind: op.cueType === 'range' ? 'range' : 'moment',
      masterSec: op.masterSec,
      startMasterSec: op.startMasterSec,
      endMasterSec: op.endMasterSec,
    }));
    return {
      id: `card-${Date.now()}`,
      uc: 'uc53',
      status: 'pending',
      title: `Evidence update (${scenarioLabel(chart)})`,
      subtitle: '',
      confirmLabel: 'Confirm evidence',
      errors: {},
      hasErrors: false,
      rows,
      cues,
      payload: { caseId: c.id, chartCode: chart.code, ops },
    };
  };

  const buildUc54Card = (c, ops) => {
    const beforeCalc = computeNegotiatedRatio(c);
    const simFactors = (c.factors || []).map((f) => ({ ...f }));
    ops.forEach((op) => {
      if (op.op === 'add') {
        simFactors.push({ id: op.newId, side: op.side, delta: op.delta, status: op.nextStatus, title: op.title });
      } else {
        const target = simFactors.find((f) => f.id === op.factorId);
        if (target) target.status = op.nextStatus;
      }
    });
    const afterCalc = computeNegotiatedRatio({ ...c, finalOverrideInsuredPct: null, factors: simFactors });
    const rows = ops.map((op, idx) => {
      const partyTxt = op.side === 'insured' ? 'Insured' : 'Counterparty';
      const signPct = op.side === 'insured' ? `+${op.delta}%` : `-${op.delta}%`;
      if (op.op === 'add') {
        return {
          label: `${partyTxt} (${signPct}) · ${op.title}`,
          oldValue: op.oldStatusLabel || 'New',
          value: op.nextStatusLabel,
          provenance: 'KNIA',
          errorKey: `mod-${idx}`,
          edit: {
            kind: 'modifier-add',
            opIdx: idx,
            title: op.title,
            side: op.side,
            delta: op.delta,
            nextStatus: op.nextStatus,
          },
        };
      }
      return {
        label: `${partyTxt} (${signPct}) · ${op.title}`,
        oldValue: op.oldStatusLabel || 'New',
        value: op.nextStatusLabel,
        provenance: 'KNIA',
        edit: {
          kind: 'modifier-status',
          opIdx: idx,
          nextStatus: op.nextStatus,
        },
      };
    });
    rows.push({
      label: 'Projected ratio impact',
      oldValue: beforeCalc.calcText,
      value: afterCalc.calcText,
      provenance: 'Auto-filled',
      dynKey: 'projected-ratio',
    });
    return {
      id: `card-${Date.now()}`,
      uc: 'uc54',
      status: 'pending',
      title: `Modifiers update (${ops.length} item${ops.length === 1 ? '' : 's'})`,
      subtitle: '',
      confirmLabel: 'Confirm modifiers',
      errors: {},
      hasErrors: false,
      rows,
      payload: { caseId: c.id, ops },
    };
  };

  const buildUc55Card = (c, chart, calc, { customOurPct = null, overrideReason = '' } = {}) => {
    const hasCustom = Number.isFinite(customOurPct);
    const finalOur = hasCustom ? customOurPct : calc.calcOur;
    const finalOpp = 100 - finalOur;
    const finalText = `${finalOur} : ${finalOpp}`;
    const isOverride = finalOur !== calc.calcOur;
    const agreedList = (c.factors || []).filter((f) => !f.archivedUnder && f.status === 'agreed');
    const modSummary = agreedList.length
      ? agreedList.map((f) => `${f.title} (${isCounterpartyMod(f) ? `-${f.delta}%` : `+${f.delta}%`})`).join('; ')
      : 'None (0% net shift)';
    const rows = [
      { label: 'Scenario & base ratio', value: `${scenarioLabel(chart)} · Base ${c.baseRatio}`, provenance: 'KNIA' },
      { label: `Agreed modifiers (${agreedList.length})`, value: modSummary, provenance: 'Auto-filled' },
      { label: 'Calculated from modifiers', value: calc.calcText, provenance: 'Auto-filled' },
      isOverride
        ? {
            label: 'Final ratio to apply',
            oldValue: calc.calcText,
            value: finalText,
            provenance: 'User',
            errorKey: 'finalOur',
            edit: { kind: 'ratio', field: 'finalOur', rawValue: String(finalOur), calcOur: calc.calcOur },
          }
        : {
            label: 'Final ratio to apply',
            value: finalText,
            provenance: 'Auto-filled',
            provKey: 'finalOur',
            errorKey: 'finalOur',
            edit: { kind: 'ratio', field: 'finalOur', rawValue: String(finalOur), calcOur: calc.calcOur },
          },
      {
        label: 'Override reason',
        value: overrideReason || '',
        provenance: 'User',
        dynKey: 'override-reason-row',
        hidden: !isOverride,
        errorKey: 'overrideReason',
        edit: { kind: 'text', field: 'overrideReason', rawValue: overrideReason || '', placeholder: 'Required when overriding calculated ratio...' },
      },
    ];
    return {
      id: `card-${Date.now()}`,
      uc: 'uc55',
      status: 'pending',
      title: `Final ratio (${finalText})`,
      subtitle: '',
      confirmLabel: 'Confirm ratio',
      errors: {},
      hasErrors: false,
      rows,
      payload: {
        caseId: c.id,
        chartCode: chart.code,
        calcOur: calc.calcOur,
        calcText: calc.calcText,
        finalOur,
        finalOpp,
        finalText,
        isOverride,
        overrideReason: overrideReason || '',
      },
    };
  };

  const setCardError = (card, cardEl, errorKey, msg) => {
    card.errors = card.errors || {};
    if (msg) card.errors[errorKey] = msg;
    else delete card.errors[errorKey];
    const errEl = cardEl?.querySelector(`[data-card-error="${errorKey}"]`);
    if (errEl) errEl.textContent = msg || '';
    card.hasErrors = Object.values(card.errors).some(Boolean);
    const confirmBtn = cardEl?.querySelector('[data-agent-card-confirm]');
    if (confirmBtn) confirmBtn.disabled = card.hasErrors;
  };

  const setCardWarnUi = (card, cardEl, warningText) => {
    card.warning = warningText || '';
    const scopeEl = cardEl?.closest?.('.ux-agent-card-wrap') || cardEl;
    const warnEl = scopeEl?.querySelector('[data-card-warn]');
    const warnTxt = scopeEl?.querySelector('[data-card-warn-text]');
    if (warnTxt) warnTxt.textContent = card.warning;
    if (warnEl) warnEl.hidden = !card.warning;
  };

  const updateAgentCardRowMeta = (card, fieldOrLabelMatch, patch = {}) => {
    const row = (card.rows || []).find((r) => (
      r.edit?.field === fieldOrLabelMatch
      || r.dynKey === fieldOrLabelMatch
      || r.label === fieldOrLabelMatch
    ));
    if (!row) return null;
    if (patch.value !== undefined) row.value = patch.value;
    if (patch.provenance !== undefined) row.provenance = patch.provenance;
    if (row.edit && patch.rawValue !== undefined) row.edit.rawValue = patch.rawValue;
    return row;
  };

  const recalcUc54CardProjection = (card, cardEl) => {
    const targetCase = getCase(card.payload?.caseId);
    if (!targetCase) return;
    const simFactors = (targetCase.factors || []).map((f) => ({ ...f }));
    (card.payload?.ops || []).forEach((op, idx) => {
      const row = (card.rows || []).find((r) => r.edit?.opIdx === idx);
      if (row) {
        const partyTxt = op.side === 'insured' ? 'Insured' : 'Counterparty';
        const signPct = op.side === 'insured' ? `+${op.delta}%` : `-${op.delta}%`;
        row.label = `${partyTxt} (${signPct}) · ${op.title}`;
        row.value = op.nextStatusLabel;
        if (row.edit) {
          row.edit.title = op.title;
          row.edit.side = op.side;
          row.edit.delta = op.delta;
          row.edit.nextStatus = op.nextStatus;
        }
        const labelEl = cardEl?.querySelector(`[data-card-mod-seg="mod-status"][data-op-idx="${idx}"]`)?.closest('[data-editable]')?.querySelector('.ds-label');
        if (labelEl) labelEl.textContent = row.label;
      }
      if (op.op === 'add') {
        simFactors.push({ id: op.newId, side: op.side, delta: op.delta, status: op.nextStatus, title: op.title });
      } else {
        const f = simFactors.find((x) => x.id === op.factorId);
        if (f) f.status = op.nextStatus;
      }
    });
    const afterCalc = computeNegotiatedRatio({ ...targetCase, finalOverrideInsuredPct: null, factors: simFactors });
    updateAgentCardRowMeta(card, 'projected-ratio', { value: afterCalc.calcText });
    const dynEl = cardEl?.querySelector('[data-card-dyn="projected-ratio"]');
    if (dynEl) dynEl.textContent = afterCalc.calcText;
  };

  ctx.fn.findCaseMentioned = findCaseMentioned;
  ctx.fn.validateVideoUploadFile = validateVideoUploadFile;
  ctx.fn.assignClipSlotFromFile = assignClipSlotFromFile;
  ctx.fn.validateEvidenceCueText = validateEvidenceCueText;
  ctx.fn.parsePolicyInText = parsePolicyInText;
  ctx.fn.buildChatSummaryFromClips = buildChatSummaryFromClips;
  ctx.fn.extractClipsFromText = extractClipsFromText;
  ctx.fn.parseCamFromText = parseCamFromText;
  ctx.fn.parseEvidenceCueFromText = parseEvidenceCueFromText;
  ctx.fn.buildUc50Card = buildUc50Card;
  ctx.fn.buildUc51Card = buildUc51Card;
  ctx.fn.buildUc52Card = buildUc52Card;
  ctx.fn.buildUc53Card = buildUc53Card;
  ctx.fn.buildUc54Card = buildUc54Card;
  ctx.fn.buildUc55Card = buildUc55Card;
  ctx.fn.setCardError = setCardError;
  ctx.fn.setCardWarnUi = setCardWarnUi;
  ctx.fn.updateAgentCardRowMeta = updateAgentCardRowMeta;
  ctx.fn.recalcUc54CardProjection = recalcUc54CardProjection;
}
