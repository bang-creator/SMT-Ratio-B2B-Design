import { POLICY_DIRECTORY } from '../../data/constants.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';

export function handleCopilotUc50To52(ctx, { trimmed, lower, activeView, c, activeSess, draft, newUcIntent, activeUc }) {
  const { getCase, store } = ctx;

  if (activeUc === 'uc50') {
    const nextDraft = (draft?.uc === 'uc50' && !newUcIntent)
      ? { ...draft, clips: [...(draft.clips || [])], fieldReport: draft.fieldReport || null, partyStatements: [...(draft.partyStatements || [])] }
      : { uc: 'uc50', policyNo: null, location: null, accidentTime: null, summary: '', userSummary: '', clips: [], fieldReport: null, partyStatements: [] };

    const polM = ctx.fn.parsePolicyInText(trimmed);
    if (polM) {
      if (!POLICY_DIRECTORY[polM]) {
        return {
          text: '',
          questionPrompt: {
            questions: [{
              mode: 'input',
              shortLabel: 'Policy',
              text: 'Policy number',
              placeholder: 'Enter policy number...',
              validate: (ans) => {
                const raw = (ans?.customText || '').trim();
                if (!raw) return { error: 'Required.' };
                const code = ctx.fn.parsePolicyInText(raw);
                const dir = code ? POLICY_DIRECTORY[code] : null;
                if (!dir) return { error: 'Policy not found.' };
                return { error: '', okHint: `${dir.customerName} (${dir.plate})` };
              },
            }],
          },
        };
      }
      nextDraft.policyNo = polM;
    } else if (/pol-/i.test(trimmed)) {
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'input',
            shortLabel: 'Policy',
            text: 'Policy number',
            placeholder: 'Enter policy number...',
            validate: (ans) => {
              const raw = (ans?.customText || '').trim();
              if (!raw) return { error: 'Required.' };
              const code = ctx.fn.parsePolicyInText(raw);
              const dir = code ? POLICY_DIRECTORY[code] : null;
              if (!dir) return { error: 'Policy not found.' };
              return { error: '', okHint: `${dir.customerName} (${dir.plate})` };
            },
          }],
        },
      };
    }

    const uploadedClips = Array.isArray(store.agentSubmittedUploadClips) ? store.agentSubmittedUploadClips : null;
    if (uploadedClips?.length) {
      uploadedClips.forEach((nc) => {
        const existingIdx = nextDraft.clips.findIndex((x) => x.slot === nc.slot);
        if (existingIdx >= 0) nextDraft.clips[existingIdx] = { ...nc };
        else nextDraft.clips.push({ ...nc });
      });
      store.agentSubmittedUploadClips = null;
    } else {
      const newClips = ctx.fn.extractClipsFromText(trimmed);
      newClips.forEach((nc) => {
        if (!nextDraft.clips.some((x) => x.slot === nc.slot)) nextDraft.clips.push(nc);
      });
    }

    const locM = trimmed.match(/(?:location|địa\s*điểm)\s*[:\-]\s*([^;\n]+)/i);
    if (locM) nextDraft.location = locM[1].trim();
    const timeM = trimmed.match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/);
    if (timeM) nextDraft.accidentTime = timeM[1];
    const sumM = trimmed.match(/(?:summary|tóm\s*tắt)\s*[:\-]\s*([^;\n]+)/i);
    if (sumM) {
      nextDraft.userSummary = sumM[1].trim();
      nextDraft.summary = sumM[1].trim();
    } else if (/skip\s+optional|để\s*sau|bỏ\s*qua/i.test(lower)) {
      nextDraft.optionalSkipped = true;
    }
    if (store.agentSubmittedFieldReport) {
      nextDraft.fieldReport = { ...store.agentSubmittedFieldReport };
      delete store.agentSubmittedFieldReport;
    } else {
      const parsedReport = ctx.fn.extractFieldReportFromText?.(trimmed);
      if (parsedReport && parsedReport.action !== 'remove') {
        nextDraft.fieldReport = parsedReport;
      }
    }
    const stmtM = trimmed.match(/(?:party\s+statement|statement|lời\s*khai)\s*[:\-]\s*([^;\n]+)/i);
    if (stmtM) {
      const rawStmt = stmtM[1].trim();
      if (rawStmt) {
        nextDraft.partyStatements = [{
          id: `stmt-${Date.now()}`,
          party: /counterparty|đối\s*phương/i.test(rawStmt) ? 'counterparty' : (/other|witness|nhân\s*chứng/i.test(rawStmt) ? 'other' : 'insured'),
          title: rawStmt.length > 48 ? `${rawStmt.slice(0, 45).trim()}...` : rawStmt,
          statement: rawStmt,
          status: 'unknown',
          evidenceNote: 'Reference statement entered via AI Chat.',
        }];
      }
    }

    store.agentDraftBySession[activeSess.id] = nextDraft;

    const hasPrimaryReport = Boolean(nextDraft.fieldReport && nextDraft.fieldReport.status === 'ready');
    const hasPrimaryInput = Boolean(nextDraft.clips.length || hasPrimaryReport);

    const uc50ClipQuestion = {
      mode: 'clips',
      shortLabel: 'Clips',
      text: 'Camera clips or field report',
      validate: (ans) => (
        Array.isArray(ans?.clips) && ans.clips.length
          ? { error: '', okHint: `${ans.clips.length} clip${ans.clips.length === 1 ? '' : 's'} ready` }
          : { error: 'Upload at least 1 clip or attach a readable field report (.pdf/.docx).' }
      ),
    };
    const uc50PolicyQuestion = {
      mode: 'input',
      shortLabel: 'Policy',
      text: 'Policy number',
      placeholder: 'Enter policy number...',
      validate: (ans) => {
        const raw = (ans?.customText || '').trim();
        if (!raw) return { error: 'Required.' };
        const code = ctx.fn.parsePolicyInText(raw);
        const dir = code ? POLICY_DIRECTORY[code] : null;
        if (!dir) return { error: 'Policy not found.' };
        return { error: '', okHint: `${dir.customerName} (${dir.plate})` };
      },
    };

    if (!nextDraft.policyNo && !hasPrimaryInput) {
      return {
        text: '',
        questionPrompt: {
          questions: [
            uc50PolicyQuestion,
            uc50ClipQuestion,
            {
              mode: 'input',
              optional: true,
              shortLabel: 'Optional',
              text: 'Optional details',
              placeholder: 'Location, time, or party statement',
            },
          ],
        },
      };
    }
    if (!nextDraft.policyNo) {
      return {
        text: '',
        questionPrompt: { questions: [uc50PolicyQuestion] },
      };
    }
    if (!hasPrimaryInput) {
      return {
        text: '',
        questionPrompt: { questions: [uc50ClipQuestion] },
      };
    }

    ctx.fn.supersedePendingCardsInSession(activeSess);
    const card = ctx.fn.buildUc50Card(nextDraft);
    nextDraft.cardMsgId = card.id;
    return {
      text: '',
      card,
    };
  }

  if (activeUc === 'uc51') {
    const targetCase = ctx.fn.findCaseMentioned(trimmed, draft?.uc === 'uc51' && draft.caseId ? getCase(draft.caseId) : (activeView === 'case-detail' ? c : null));
    if (!targetCase) {
      store.agentDraftBySession[activeSess.id] = { uc: 'uc51', caseId: null, changes: {} };
      const editable = store.cases.filter((x) => !x.closed && !x.isClosed && !x.archived);
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'options-or-input',
            shortLabel: 'Case',
            text: 'Select case',
            placeholder: 'Or type Case ID / plate...',
            options: editable.map((x) => ({
              label: `${x.id} · ${x.plate || x.customerName || 'Open'}`,
              value: `Edit case ${x.id}`,
            })),
          }],
        },
      };
    }
    if (targetCase.isClosed) {
      delete store.agentDraftBySession[activeSess.id];
      return { text: 'Case is closed. Reopen to edit.' };
    }
    if (/replace\s+video|thay\s+video|đổi\s+video/i.test(lower)) {
      delete store.agentDraftBySession[activeSess.id];
      return { text: 'Use Videos -> Manage to replace clips.' };
    }
    if (/(?:change|edit|set|đổi|sửa)\s+(?:customer|plate|license\s*plate|biển\s*số|khách\s*hàng)/i.test(lower) && !ctx.fn.parsePolicyInText(trimmed)) {
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'input',
            shortLabel: 'Policy',
            text: 'New policy number',
            placeholder: 'Enter policy number...',
            valuePrefix: 'Update policy to ',
          }],
        },
      };
    }

    const nextDraft = (draft?.uc === 'uc51' && draft.caseId === targetCase.id && !newUcIntent)
      ? { ...draft, changes: { ...(draft.changes || {}) } }
      : { uc: 'uc51', caseId: targetCase.id, changes: {} };

    if (/remove\s+location|bỏ\s+địa\s*điểm/i.test(lower)) delete nextDraft.changes.location;
    if (/remove\s+summary|bỏ\s+tóm\s*tắt/i.test(lower)) delete nextDraft.changes.summary;
    if (/remove\s+policy|bỏ\s+hợp\s*đồng/i.test(lower)) delete nextDraft.changes.policyNo;
    if (/remove\s+time|bỏ\s+thời\s*gian/i.test(lower)) delete nextDraft.changes.accidentTime;

    const polM = ctx.fn.parsePolicyInText(trimmed);
    if (polM) {
      if (!POLICY_DIRECTORY[polM]) {
        return {
          text: '',
          questionPrompt: {
            questions: [{
              mode: 'input',
              shortLabel: 'Policy',
              text: 'New policy number',
              placeholder: 'Enter policy number...',
              valuePrefix: 'Update policy to ',
            }],
          },
        };
      }
      nextDraft.changes.policyNo = polM;
    }
    const locM = trimmed.match(/(?:location(?:\s+to)?|địa\s*điểm(?:\s+thành)?)\s*[:\-]\s*([^;\n]+)/i)
      || trimmed.match(/(?:location(?:\s+to)|địa\s*điểm(?:\s+thành))\s+([^;\n]+)/i);
    if (locM && !/remove|bỏ/i.test(locM[1])) nextDraft.changes.location = locM[1].trim();
    const timeLabeledM = trimmed.match(/(?:accident\s*time|time)(?:\s+to)?\s*[:\-]\s*([^;\n]+)/i);
    const timeIsoM = trimmed.match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/);
    if (timeLabeledM) nextDraft.changes.accidentTime = timeLabeledM[1].trim();
    else if (timeIsoM) nextDraft.changes.accidentTime = timeIsoM[1];
    const sumM = trimmed.match(/(?:summary(?:\s+to)?|tóm\s*tắt(?:\s+thành)?)\s*[:\-]\s*([^;\n]+)/i)
      || trimmed.match(/(?:summary(?:\s+to)|tóm\s*tắt(?:\s+thành))\s+([^;\n]+)/i);
    if (sumM && !/remove|bỏ/i.test(sumM[1])) nextDraft.changes.summary = sumM[1].trim();
    const reportAct = ctx.fn.extractFieldReportFromText?.(trimmed);
    if (reportAct) nextDraft.changes.fieldReportAction = reportAct;
    const stmtEditM = trimmed.match(/(?:party\s+statement|statement|lời\s*khai)\s*[:\-]\s*([^;\n]+)/i);
    if (stmtEditM) {
      const rawStmt = stmtEditM[1].trim();
      if (rawStmt) {
        nextDraft.changes.partyStatementUpdate = [{
          id: `stmt-${Date.now()}`,
          party: /counterparty|đối\s*phương/i.test(rawStmt) ? 'counterparty' : (/other|witness|nhân\s*chứng/i.test(rawStmt) ? 'other' : 'insured'),
          title: rawStmt.length > 48 ? `${rawStmt.slice(0, 45).trim()}...` : rawStmt,
          statement: rawStmt,
          status: 'unknown',
          evidenceNote: 'Reference statement updated via AI Chat.',
        }];
      }
    }

    store.agentDraftBySession[activeSess.id] = nextDraft;

    if (!Object.keys(nextDraft.changes).length) {
      const makeUc51FieldQuestion = (selIdx) => {
        if (selIdx === 0) {
          return {
            mode: 'input',
            answerKey: 'policyNo',
            shortLabel: 'Policy',
            text: 'New policy number',
            placeholder: 'Enter policy number...',
            initialValue: targetCase.policyNo || '',
            valuePrefix: 'Update policy to ',
            validate: (ans) => {
              const raw = (ans?.customText || '').trim();
              if (!raw) return { error: 'Required.' };
              const code = ctx.fn.parsePolicyInText(raw);
              const dir = code ? POLICY_DIRECTORY[code] : null;
              if (!dir) return { error: 'Policy not found.' };
              if (code === targetCase.policyNo) return { error: `Already ${code}.` };
              return { error: '', okHint: `${dir.customerName} (${dir.plate})` };
            },
          };
        }
        if (selIdx === 2) {
          return {
            mode: 'input',
            answerKey: 'accidentTime',
            shortLabel: 'Time',
            text: 'New accident time',
            placeholder: '2026-12-06 09:30',
            initialValue: targetCase.accidentTime || '',
            valuePrefix: 'Accident time: ',
            validate: (ans) => {
              const raw = (ans?.customText || '').trim();
              if (!raw) return { error: 'Required.' };
              if (raw === targetCase.accidentTime) return { error: 'Matches current value.' };
              return { error: '' };
            },
          };
        }
        if (selIdx === 3) {
          return {
            mode: 'input',
            answerKey: 'summary',
            shortLabel: 'Summary',
            text: 'New summary',
            placeholder: 'Case summary...',
            initialValue: targetCase.summary || '',
            valuePrefix: 'Summary: ',
            validate: (ans) => {
              const raw = (ans?.customText || '').trim();
              if (raw.length < 4) return { error: 'Min 4 characters.' };
              if (raw === targetCase.summary) return { error: 'Matches current value.' };
              return { error: '' };
            },
          };
        }
        return {
          mode: 'input',
          answerKey: 'location',
          shortLabel: 'Location',
          text: 'New location',
          placeholder: 'Street, junction, or city...',
          initialValue: targetCase.location || '',
          valuePrefix: 'Location: ',
          validate: (ans) => {
            const raw = (ans?.customText || '').trim();
            if (raw.length < 3) return { error: 'Min 3 characters.' };
            if (raw === targetCase.location) return { error: 'Matches current value.' };
            return { error: '' };
          },
        };
      };
      return {
        text: '',
        questionPrompt: {
          questions: [
            {
              mode: 'options',
              multi: true,
              omitFromPrompt: true,
              shortLabel: 'Field',
              text: 'Field to edit',
              options: [
                { label: 'Policy number', value: 'Policy number' },
                { label: 'Location', value: 'Location' },
                { label: 'Accident time', value: 'Accident time' },
                { label: 'Summary', value: 'Summary' },
              ],
              expandFollowUps: (selectedIndices) => (selectedIndices || []).map(makeUc51FieldQuestion),
            },
          ],
        },
      };
    }

    ctx.fn.supersedePendingCardsInSession(activeSess);
    const card = ctx.fn.buildUc51Card(targetCase, nextDraft.changes);
    if (!card.rows.length) {
      return { text: `No changes for ${targetCase.id}.` };
    }
    return {
      text: '',
      card,
    };
  }

  if (activeUc === 'uc52') {
    const targetCase = ctx.fn.findCaseMentioned(trimmed, c);
    if (!targetCase) {
      const editable = store.cases.filter((x) => !x.archived && !x.isClosed);
      return {
        text: '',
        questionPrompt: {
          questions: [{
            mode: 'options-or-input',
            shortLabel: 'Case',
            text: 'Select case',
            placeholder: 'Or type Case ID / plate...',
            options: editable.map((x) => ({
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
    const codeM = trimmed.match(/\b(?:knia-?|scenario\s+|chart\s+)?(\d{3})\b/i);
    let matchedChart = null;
    const isChartEnabled = (code) => ctx.fn.isChartSelectionEnabled?.(code, targetCase.selectedChart) !== false;
    if (codeM) {
      const wantedCode = `KNIA-${codeM[1]}`;
      matchedChart = KNIA_CHART_CATALOG.find((x) => x.code === wantedCode) || null;
      if (matchedChart && !isChartEnabled(matchedChart.code)) {
        return { text: `${scenarioLabel(matchedChart)} is disabled in Ratio Config.` };
      }
      if (!matchedChart) {
        return {
          text: '',
          questionPrompt: {
            questions: [{
              mode: 'options-or-input',
              shortLabel: 'Scenario',
              text: 'KNIA scenario',
              placeholder: 'KNIA code, e.g. KNIA-203',
              valuePrefix: 'Switch to ',
              options: KNIA_CHART_CATALOG.filter((x) => isChartEnabled(x.code)).map((x) => ({
                label: `${scenarioLabel(x)} (${x.baseRatio})`,
                value: `Switch to ${x.code}`,
              })),
              validate: (ans) => {
                if (typeof ans?.selectedIdx === 'number') return { error: '' };
                const raw = (ans?.customText || '').trim();
                const codeM = raw.match(/\b(?:knia-?|scenario\s+|chart\s+)?(\d{3})\b/i);
                const ch = codeM ? KNIA_CHART_CATALOG.find((x) => x.code === `KNIA-${codeM[1]}`) : null;
                if (!ch) return { error: 'KNIA chart not found.' };
                if (ch.code === targetCase.selectedChart) return { error: `Already using ${scenarioLabel(ch)}.` };
                return { error: '', okHint: `${scenarioLabel(ch)} (${ch.baseRatio})` };
              },
            }],
          },
        };
      }
    } else {
      const words = lower.split(/\s+/).filter((w) => w.length >= 3 && !['select', 'switch', 'scenario', 'chart', 'change', 'chọn', 'đổi'].includes(w));
      const candidates = words.length
        ? KNIA_CHART_CATALOG.filter((x) => isChartEnabled(x.code) && words.some((w) => `${x.title} ${x.category} ${x.code}`.toLowerCase().includes(w)))
        : KNIA_CHART_CATALOG.filter((x) => x.code !== targetCase.selectedChart && isChartEnabled(x.code));
      if (candidates.length === 1) {
        matchedChart = candidates[0];
      } else {
        store.agentDraftBySession[activeSess.id] = { uc: 'uc52', caseId: targetCase.id };
        const chartChoices = (candidates.length ? candidates : KNIA_CHART_CATALOG)
          .filter((x) => x.code !== targetCase.selectedChart && isChartEnabled(x.code));
        return {
          text: '',
          questionPrompt: {
            questions: [{
              mode: 'options-or-input',
              shortLabel: 'Scenario',
              text: 'KNIA scenario',
              placeholder: 'KNIA code, e.g. KNIA-203',
              valuePrefix: 'Switch to ',
              options: chartChoices.map((x) => ({
                label: `${scenarioLabel(x)} (${x.baseRatio})`,
                value: `Switch to ${x.code}`,
              })),
              validate: (ans) => {
                if (typeof ans?.selectedIdx === 'number') return { error: '' };
                const raw = (ans?.customText || '').trim();
                const codeM = raw.match(/\b(?:knia-?|scenario\s+|chart\s+)?(\d{3})\b/i);
                const ch = codeM ? KNIA_CHART_CATALOG.find((x) => x.code === `KNIA-${codeM[1]}`) : null;
                if (!ch) return { error: 'KNIA chart not found.' };
                if (!isChartEnabled(ch.code)) return { error: `${scenarioLabel(ch)} is disabled in Ratio Config.` };
                if (ch.code === targetCase.selectedChart) return { error: `Already using ${scenarioLabel(ch)}.` };
                return { error: '', okHint: `${scenarioLabel(ch)} (${ch.baseRatio})` };
              },
            }],
          },
        };
      }
    }

    if (targetCase.selectedChart === matchedChart.code) {
      return { text: `${targetCase.id} already uses ${scenarioLabel(matchedChart)}.` };
    }
    store.agentDraftBySession[activeSess.id] = { uc: 'uc52', caseId: targetCase.id, chartCode: matchedChart.code };
    ctx.fn.supersedePendingCardsInSession(activeSess);
    return {
      text: '',
      card: ctx.fn.buildUc52Card(targetCase, matchedChart),
    };
  }

  return null;
}
