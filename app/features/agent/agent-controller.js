import { step1Questions } from '../workbench/step1-reanalyse.js';
import { computeNegotiatedRatio, getSelectedChart } from '../../shared/ratio-math.js';
import { scenarioLabel } from '../../data/knia-catalog.js';
import { ICON_CHECK, ICON_COPY_SM } from '../../data/icons.js';
import { esc } from '../../shared/formatters.js';
import { handleCopilotUc50To52 } from './copilot-uc50-52.js';
import { handleCopilotUc53To55 } from './copilot-uc53-55.js';

export function registerAgentController(ctx) {
  const { bridge, getCase, logActivity, store } = ctx;

  const handleCopilotTurn = (trimmed, lower, activeView, c, activeSess) => {
    const draft = store.agentDraftBySession[activeSess.id] || null;
    if (activeView === 'case-detail' && c && /\b(clarify|clarification|uncertain|uncertainty)\b/i.test(trimmed)) {
      if (c.isClosed || ctx.fn.runningStepState?.[1]) return { text: 'Re-analysis is unavailable for this case.' };
      const remaining = (c.step1Result?.clarifications || []).filter(q => q.answer == null && step1Questions[q.id]);
      if (!remaining.length) return { text: 'All details are clarified.' };
      return {
        text: 'Answer any details you know, then confirm re-analysis.',
        questionPrompt: {
          step1CaseId: c.id,
          questions: [
            ...remaining.map(q => {
              const [text, options] = step1Questions[q.id];
              return { id: q.id, text, optional: true, ...(options ? { mode: 'options', options: options.map(label => ({ label, value: label })) } : { mode: 'input', placeholder: 'Enter speed' }) };
            }),
            { id: 'confirm', text: 'Run re-analysis?', mode: 'options', options: [{ label: 'Re-analyse', value: 'yes' }, { label: 'Not now', value: 'no' }] },
          ],
        },
      };
    }


    const isCancelCmd = /^(cancel|abort|nevermind|hủy|huỷ|thôi|discard)\b/i.test(trimmed);

    const newUcIntent = (() => {
      if (/\b(create\s+(?:a\s+)?(?:new\s+)?case|tạo\s+(?:vụ\s*việc|case))\b/i.test(trimmed)) return 'uc50';
      if (/\b(edit\s+case|update\s+(?:case|location|policy|time|summary)|change\s+(?:policy|location)|replace\s+video|change\s+(?:customer|plate)|sửa\s+(?:thông\s*tin|tóm\s*tắt)|đổi\s+(?:hợp\s*đồng|địa\s*điểm|biển\s*số)|thay\s+video)\b/i.test(trimmed)) return 'uc51';
      if (/\b(switch\s+(?:to\s+)?(?:scenario|chart)|select\s+(?:scenario|chart)|add\s+scenario|change\s+chart|đổi\s+chart|chọn\s+chart)\b/i.test(trimmed) || (/\b(?:knia-?\d{3}|scenario\s+\d{3})\b/i.test(trimmed) && !/compare|why|explain/i.test(trimmed))) return 'uc52';
      if (/\b(add\s+evidence|edit\s+evidence|exclude\s+.*evidence|restore\s+.*evidence|manage\s+evidence|thêm\s+evidence|sửa\s+evidence|loại\s*trừ\s+evidence|khôi\s*phục\s+evidence)\b/i.test(trimmed)) return 'uc53';
      if (/\b(agree\s+all|add\s+(?:modifier|adjustment)|exclude\s+(?:modifier|adjustment)|restore\s+(?:modifier|adjustment)|agree\s+(?:modifier|adjustment)|manage\s+(?:modifier|adjustment)|đồng\s*thuận\s+tất\s*cả|thêm\s+yếu\s*tố|đồng\s*thuận\s+yếu\s*tố|loại\s*trừ\s+yếu\s*tố)\b/i.test(trimmed)) return 'uc54';
      return null;
    })();

    if (isCancelCmd && draft) {
      ctx.fn.supersedePendingCardsInSession(activeSess);
      delete store.agentDraftBySession[activeSess.id];
      return { text: 'Canceled.' };
    }

    const activeUc = newUcIntent || draft?.uc || null;

    const turnCtx = { trimmed, lower, activeView, c, activeSess, draft, newUcIntent, activeUc };
    return handleCopilotUc50To52(ctx, turnCtx)
      || handleCopilotUc53To55(ctx, turnCtx)
      || null;
  };
  ctx.fn.handleCopilotTurn = handleCopilotTurn;

  const resolveCopilotOrFallbackReply = (trimmed, activeView, c, activeSess) => {
    const isDetailView = activeView === 'case-detail';
    const copilotResult = handleCopilotTurn(trimmed, trimmed.toLowerCase(), activeView, c, activeSess);
    if (copilotResult) return copilotResult;

    let replyText = isDetailView
      ? `${c.id} (${c.selectedChart || 'No chart'} · ${c.baseRatio}) ready at impact 00:12.4.`
      : `${store.cases.filter((x) => !x.archived).length} active cases (${store.cases.filter((x) => x.archived).length} archived).`;
    const lower = trimmed.toLowerCase();
    if (lower.includes('summarize open cases') || lower.includes('needing attention')) {
      const paused = store.cases.filter((x) => !x.archived && x.stage === 'undetermined').map((x) => x.id);
      const pendingChart = store.cases.filter((x) => !x.archived && x.stage === 'pending_chart').map((x) => x.id);
      const nego = store.cases.filter((x) => !x.archived && x.stage === 'negotiating').map((x) => x.id);
      replyText = `Paused: ${paused.join(', ') || 'none'} · Chart: ${pendingChart.join(', ') || 'none'} · Negotiating: ${nego.join(', ') || 'none'}.`;
    } else if (lower.includes('list cases paused') || lower.includes('undetermined analysis')) {
      const pausedCases = store.cases.filter((x) => x.stage === 'undetermined');
      replyText = pausedCases.length
        ? pausedCases.map((x) => `${x.id} (${x.plate}): ${x.haltStage || 'Undetermined'}`).join(' · ')
        : 'No paused cases.';
    } else if (lower.includes('compare scenario 205') || lower.includes('compare knia 205') || lower.includes('baseline splits')) {
      replyText = 'Scenario 205: 20 : 80 (late red entry) · Scenario 203: 10 : 90 (>1.2s all-red breach).';
    } else if (lower.includes('explain why') || lower.includes('scenario fits')) {
      const ch = getSelectedChart(c);
      const basisList = ch ? (ch.conditions?.length ? ch.conditions : ch.criteria || []) : [];
      replyText = ch
        ? `${scenarioLabel(ch)} (${ch.baseRatio}): ${basisList.join(', ') || 'matches Cam 1 & Cam 4 telemetry'}.`
        : `No KNIA scenario selected on ${c.id}.`;
    } else if (lower.includes('final settled') || lower.includes('final fault ratio')) {
      const calc = computeNegotiatedRatio(c);
      replyText = `${c.id}: ${calc.text} (Base ${c.baseRatio}, ${calc.agreedCount} applied adjustment${calc.agreedCount === 1 ? '' : 's'}).`;
    } else if (lower.includes('audit trail')) {
      const entries = (store.activityLog || []).filter((l) => l.caseId === c.id).slice(0, 3);
      replyText = entries.length ? entries.map((l) => `${l.time} ${l.action}`).join(' · ') : `No audit logs for ${c.id}.`;
    } else if (lower.includes('ai vlm analysis logs') || lower.includes('report confirmations')) {
      const recent = (store.activityLog || []).slice(0, 3).map((l) => `${l.caseId}: ${l.action}`).join(' · ');
      replyText = recent || 'No activity logs yet.';
    } else if (lower.includes('archived cases') || lower.includes('settled fault ratios across archive')) {
      const archivedCases = store.cases.filter((x) => x.archived);
      replyText = archivedCases.length
        ? archivedCases.map((x) => `${x.id} (${x.baseRatio})`).join(', ')
        : 'No archived cases.';
    } else if (lower.includes('speed excess')) {
      replyText = '+20 km/h speed excess applies a +10% contributory fault adjustment.';
    } else if (lower.includes('ai halt') || lower.includes('simulate halt')) {
      if (c.isClosed) replyText = 'Case is closed. Reopen to edit.';
      else {
        c.stage = 'undetermined';
        c.analysisDone = false;
        c.lowMatchSimulation = false;
        c.haltStage = 'Unclear lane marking';
        c.haltReason = 'Glare occluded lane divider near 00:12.4.';
        ctx.fn.renderVideoTimeline(c);
        ctx.fn.renderBanners(c);
        ctx.fn.renderCaseQueueRows();
        ctx.fn.selectStep(1);
        replyText = 'Paused at 00:12.4 (lane marking glare).';
      }
    } else if (lower.includes('<20%') || lower.includes('low match') || lower.includes('restore match')) {
      if (c.isClosed) replyText = 'Case is closed. Reopen to edit.';
      else {
        c.lowMatchSimulation = !c.lowMatchSimulation;
        c.stage = c.lowMatchSimulation ? 'undetermined' : 'pending_chart';
        c.analysisDone = true;
        ctx.fn.renderBanners(c);
        ctx.fn.renderCaseQueueRows();
        ctx.fn.selectStep(1);
        replyText = c.lowMatchSimulation ? 'Simulated <20% match.' : 'Restored KNIA scenarios.';
      }
    } else if (lower.includes('00:12.4') || lower.includes('paused') || lower.includes('undetermined') || lower.includes('resolve')) {
      if (c.isClosed) replyText = 'Case is closed. Reopen to edit.';
      else if (c.stage !== 'undetermined') replyText = `${c.id} is not paused.`;
      else {
        c.stage = 'pending_chart';
        c.lowMatchSimulation = false;
        c.selectedChart = c.selectedChart || 'KNIA-205';
        c.analysisDone = true;
        ctx.fn.renderCaseQueueRows();
        ctx.fn.renderBanners(c);
        ctx.fn.selectStep(1);
        replyText = 'Resolved 00:12.4 pause · scenarios ready in Step 1.';
      }
    } else if (lower.includes('negotiation')) {
      ctx.fn.selectStep(c.versions.length ? 3 : 2);
      replyText = `${c.id}: cite counterparty late red entry & no braking at 00:11.6 (-10% insured).`;
    }
    return { text: replyText };
  };

  const appendCustomAgentMsg = (userText, c = getCase(), { regenerateMsg = null, skipUserBubble = false, qaSummaryMsgId = null } = {}) => {
    const trimmed = (userText || '').trim();
    if (!trimmed || !bridge.agentMessages || !bridge.agentWelcome) return;
    ctx.state.closeAgentHistoryMenu();
    ctx.fn.stopAgentStream({ silent: true });
    ctx.fn.dismissAgentQuestion();

    const isGlobalScope = Boolean(store.agentScopeDetached);
    const activeView = isGlobalScope ? 'global' : (store.activeNav || 'home');
    const isDetailView = activeView === 'case-detail';
    const effectiveCase = isDetailView ? c : null;
    const activeSess = ctx.fn.ensureActiveAgentSession(trimmed, activeView, effectiveCase);
    const prevDraft = store.agentDraftBySession[activeSess.id] ? { ...store.agentDraftBySession[activeSess.id] } : null;

    let assistantMsg = regenerateMsg;
    let existingTurnEl = null;

    if (!regenerateMsg) {
      if (!skipUserBubble) {
        const userMsg = { id: ctx.fn.makeAgentMsgId(), role: 'user', text: trimmed };
        activeSess.messages.push(userMsg);
        activeSess.updatedAt = Date.now();
        bridge.agentWelcome.hidden = true;
        bridge.agentMessages.hidden = false;
        bridge.agentMessages.appendChild(ctx.fn.renderUserTurnEl(userMsg, { enter: !ctx.fn.isAgentReducedMotion() }));
      } else {
        bridge.agentWelcome.hidden = true;
        bridge.agentMessages.hidden = false;
      }

      assistantMsg = {
        id: ctx.fn.makeAgentMsgId(),
        role: 'assistant',
        sourcePrompt: trimmed,
        text: '',
        versions: [],
        activeVersionIdx: 0,
      };
      activeSess.messages.push(assistantMsg);
      activeSess.updatedAt = Date.now();
    } else {
      existingTurnEl = bridge.agentMessages.querySelector(`.ux-agent-turn[data-msg-id="${regenerateMsg.id}"]`);
      if (!Array.isArray(assistantMsg.versions) || !assistantMsg.versions.length) {
        assistantMsg.versions = [{
          text: assistantMsg.text,
          card: assistantMsg.card,
          quickReplies: assistantMsg.quickReplies,
          questionPrompt: assistantMsg.questionPrompt,
          thoughtText: assistantMsg.thoughtText,
          thoughtSec: assistantMsg.thoughtSec,
          tool: assistantMsg.tool,
          stopped: assistantMsg.stopped,
          stoppedBeforeAnswer: assistantMsg.stoppedBeforeAnswer,
        }];
      }
    }

    const replyObj = resolveCopilotOrFallbackReply(trimmed, activeView, effectiveCase, activeSess);
    const meta = ctx.fn.buildAgentStreamMeta(trimmed, activeView, effectiveCase, replyObj, { omitThought: Boolean(skipUserBubble) });
    const qPrompt = ctx.fn.normalizeReplyQuestionPrompt(replyObj);

    const verSnapshot = {
      text: replyObj.text || '',
      card: replyObj.card,
      quickReplies: replyObj.quickReplies,
      questionPrompt: qPrompt || undefined,
      thoughtText: meta.reasoning,
      thoughtSec: meta.thoughtSec,
      tool: meta.tool ? { ...meta.tool } : null,
      stopped: false,
      stoppedBeforeAnswer: false,
    };
    assistantMsg.versions.push(verSnapshot);
    assistantMsg.activeVersionIdx = assistantMsg.versions.length - 1;

    ctx.fn.startAgentStreamTurn({
      sess: activeSess,
      msg: assistantMsg,
      replyObj,
      meta,
      existingTurnEl,
      draftRestored: prevDraft,
      qaSummaryMsgId,
    });

    if (ctx.fn.agentHistoryMenuEl && !ctx.fn.agentHistoryMenuEl.hidden) ctx.fn.renderAgentHistoryMenu();
    logActivity(isDetailView ? c.id : (activeSess.caseId || 'WORKSPACE'), 'CHAT', `SMT Case Agent: "${trimmed}"`, 'Adjuster');
  };

  const handleSharedCardClicks = (e, activeSess) => {
    const previewBtn = e.target.closest('[data-agent-preview-cue]');
    if (previewBtn) {
      const cardId = previewBtn.dataset.agentPreviewCue;
      const cueIdx = Number(previewBtn.dataset.cueIdx || 0);
      const card = ctx.fn.findAgentCardById(cardId);
      const cue = card?.cues?.[cueIdx];
      if (cue) {
        if (cue.cam) bridge.setActiveCamera?.(String(cue.cam));
        if (cue.kind === 'range') {
          bridge.setScrubberValue?.(cue.startMasterSec);
          bridge.setTimelineFocusRange?.({ cam: cue.cam, startMasterSec: cue.startMasterSec, endMasterSec: cue.endMasterSec });
        } else {
          bridge.setScrubberValue?.(cue.masterSec);
        }
      }
      return true;
    }

    const cardToggleBtn = e.target.closest('[data-agent-card-toggle]');
    if (cardToggleBtn) {
      const cardId = cardToggleBtn.dataset.agentCardToggle;
      const cardEl = cardToggleBtn.closest('[data-agent-card]');
      const card = ctx.fn.findAgentCardById(cardId);
      const nextCollapsed = !(card ? card.collapsed !== false : cardEl?.dataset.collapsed !== 'false');
      if (card) card.collapsed = nextCollapsed;
      if (cardEl) cardEl.dataset.collapsed = String(nextCollapsed);
      cardToggleBtn.setAttribute('aria-expanded', String(!nextCollapsed));
      return true;
    }

    const clipUploadBtn = e.target.closest('[data-card-clip-upload-btn]');
    if (clipUploadBtn) {
      clipUploadBtn.closest('[data-editable]')?.querySelector('[data-card-clip-file-input]')?.click();
      return true;
    }

    const reportUploadBtn = e.target.closest('[data-card-report-upload-btn]');
    if (reportUploadBtn) {
      reportUploadBtn.closest('[data-editable]')?.querySelector('[data-card-report-file-input]')?.click();
      return true;
    }

    const reportRemoveBtn = e.target.closest('[data-card-report-remove-btn]');
    if (reportRemoveBtn) {
      const cardEl = reportRemoveBtn.closest('[data-agent-card]');
      const card = cardEl ? ctx.fn.findAgentCardById(cardEl.dataset.agentCard) : null;
      if (card && card.status === 'pending' && card.uc === 'uc50') {
        card.payload.fieldReport = null;
        const valEl = cardEl.querySelector('[data-card-dyn="fieldReport"]');
        if (valEl) valEl.textContent = 'None attached';
        const uploadBtn = cardEl.querySelector('[data-card-report-upload-btn]');
        if (uploadBtn) uploadBtn.textContent = 'Upload report';
        reportRemoveBtn.remove();
        ctx.fn.updateAgentCardRowMeta(card, 'fieldReport', { value: 'None attached', provenance: 'Auto-filled' });
      }
      return true;
    }

    const clipRemoveBtn = e.target.closest('[data-card-clip-remove]');
    if (clipRemoveBtn) {
      const cardEl = clipRemoveBtn.closest('[data-agent-card]');
      const card = cardEl ? ctx.fn.findAgentCardById(cardEl.dataset.agentCard) : null;
      if (card && card.status === 'pending' && card.uc === 'uc50') {
        const idx = Number(clipRemoveBtn.dataset.cardClipRemove);
        const p = card.payload;
        p.clips = Array.isArray(p.clips) ? [...p.clips] : [];
        p.clips.splice(idx, 1);
        const listEl = cardEl.querySelector('[data-card-clip-list]');
        if (listEl) {
          listEl.innerHTML = p.clips.map((cl, i) => ctx.fn.renderAgentClipItemHtml(cl, { removeAttr: 'data-card-clip-remove', slotAttr: 'data-card-clip-slot', idx: i })).join('');
        }
        ctx.fn.updateAgentCardField(card, cardEl, 'clips', p.clips);
      }
      return true;
    }

    const cancelBtn = e.target.closest('[data-agent-card-cancel]');
    if (cancelBtn) {
      const cardId = cancelBtn.dataset.agentCardCancel;
      const card = ctx.fn.findAgentCardById(cardId);
      if (card?.status === 'pending') {
        card.status = 'canceled';
        delete store.agentDraftBySession[activeSess.id];
        ctx.fn.markAgentCardStatusInDom(cardId, 'canceled', { badgeText: 'Canceled', badgeTone: 'default', card });
        const echoMsg = { id: ctx.fn.makeAgentMsgId(), role: 'assistant', text: '', versions: [], activeVersionIdx: 0 };
        activeSess.messages.push(echoMsg);
        activeSess.updatedAt = Date.now();
        ctx.fn.startAgentStreamTurn({
          sess: activeSess,
          msg: echoMsg,
          replyObj: { text: 'Canceled.' },
          meta: ctx.fn.buildAgentStreamMeta('__confirm', store.activeNav || 'home', getCase(), null, { fast: true }),
          fast: true,
        });
      }
      return true;
    }

    const confirmBtn = e.target.closest('[data-agent-card-confirm]');
    if (confirmBtn) {
      const cardId = confirmBtn.dataset.agentCardConfirm;
      const card = ctx.fn.findAgentCardById(cardId);
      if (card?.status === 'pending') {
        const res = ctx.fn.applyConfirmedAgentCard(card, activeSess);
        ctx.fn.markAgentCardStatusInDom(
          cardId,
          card.status,
          card.status === 'applied'
            ? { badgeText: 'Applied', badgeTone: 'green', card }
            : { badgeText: 'Superseded', badgeTone: 'default', card }
        );
        const echoMsg = { id: ctx.fn.makeAgentMsgId(), role: 'assistant', text: '', versions: [], activeVersionIdx: 0 };
        activeSess.messages.push(echoMsg);
        activeSess.updatedAt = Date.now();
        ctx.fn.startAgentStreamTurn({
          sess: activeSess,
          msg: echoMsg,
          replyObj: {
            text: res.text,
            ...(res.quickReplies ? { quickReplies: res.quickReplies } : {}),
            ...(res.questionPrompt ? { questionPrompt: res.questionPrompt } : {}),
          },
          meta: ctx.fn.buildAgentStreamMeta('__confirm', store.activeNav || 'home', getCase(), null, { fast: true }),
          fast: true,
        });
        if (ctx.fn.agentHistoryMenuEl && !ctx.fn.agentHistoryMenuEl.hidden) ctx.fn.renderAgentHistoryMenu();
      }
      return true;
    }

    return false;
  };

  bridge.agentCardDockEl?.addEventListener('click', (e) => {
    const activeSess = ctx.fn.getScopedAgentSessions().find((s) => s.id === store.activeAgentSessionId);
    if (!activeSess) return;
    handleSharedCardClicks(e, activeSess);
  });

  bridge.agentMessages?.addEventListener('click', (e) => {
    const activeSess = ctx.fn.getScopedAgentSessions().find((s) => s.id === store.activeAgentSessionId);
    if (!activeSess) return;

    if (handleSharedCardClicks(e, activeSess)) return;

    const thoughtBtn = e.target.closest('[data-agent-thought-toggle]');
    if (thoughtBtn) {
      const msgId = thoughtBtn.dataset.agentThoughtToggle;
      const msg = activeSess.messages.find((m) => m.id === msgId);
      if (msg) {
        msg.thoughtOpen = !msg.thoughtOpen;
        thoughtBtn.setAttribute('aria-expanded', String(msg.thoughtOpen));
        const col = thoughtBtn.parentElement?.querySelector('.ux-agent-thought__collapse');
        if (col) col.dataset.open = String(msg.thoughtOpen);
        ctx.state.agentProgrammaticScrollUntil = performance.now() + 260;
        if (ctx.state.agentAutoFollow) window.setTimeout(() => { if (ctx.state.agentAutoFollow) ctx.fn.scrollAgentToBottom(); }, 180);
      }
      return;
    }

    const toolBtn = e.target.closest('[data-agent-tool-toggle]');
    if (toolBtn) {
      const msgId = toolBtn.dataset.agentToolToggle;
      const msg = activeSess.messages.find((m) => m.id === msgId);
      if (msg?.tool) {
        msg.tool.open = !msg.tool.open;
        toolBtn.setAttribute('aria-expanded', String(msg.tool.open));
        const col = toolBtn.parentElement?.querySelector('.ux-agent-tool__collapse');
        if (col) col.dataset.open = String(msg.tool.open);
        ctx.state.agentProgrammaticScrollUntil = performance.now() + 260;
        if (ctx.state.agentAutoFollow) window.setTimeout(() => { if (ctx.state.agentAutoFollow) ctx.fn.scrollAgentToBottom(); }, 180);
      }
      return;
    }

    const copyBtn = e.target.closest('[data-agent-copy-msg]');
    if (copyBtn) {
      const msgId = copyBtn.dataset.agentCopyMsg;
      const msg = activeSess.messages.find((m) => m.id === msgId);
      if (msg?.text) {
        navigator.clipboard?.writeText(msg.text).catch(() => {});
        copyBtn.dataset.copied = 'true';
        copyBtn.innerHTML = ICON_CHECK;
        window.setTimeout(() => {
          if (copyBtn.isConnected) {
            delete copyBtn.dataset.copied;
            copyBtn.innerHTML = ICON_COPY_SM;
          }
        }, 1600);
      }
      return;
    }

    const retryBtn = e.target.closest('[data-agent-retry-msg]');
    if (retryBtn) {
      const msgId = retryBtn.dataset.agentRetryMsg;
      const msgIdx = activeSess.messages.findIndex((m) => m.id === msgId);
      const targetMsg = msgIdx >= 0 ? activeSess.messages[msgIdx] : null;
      let prevUser = null;
      for (let i = msgIdx - 1; i >= 0; i -= 1) {
        if (activeSess.messages[i].role === 'user') {
          prevUser = activeSess.messages[i];
          break;
        }
      }
      const retrySource = targetMsg?.sourcePrompt || prevUser?.text;
      if (targetMsg && retrySource) {
        appendCustomAgentMsg(retrySource, getCase(), { regenerateMsg: targetMsg });
      }
      return;
    }

    const verPrev = e.target.closest('[data-agent-ver-prev]');
    const verNext = e.target.closest('[data-agent-ver-next]');
    if (verPrev || verNext) {
      const msgId = (verPrev || verNext).dataset[verPrev ? 'agentVerPrev' : 'agentVerNext'];
      const msg = activeSess.messages.find((m) => m.id === msgId);
      if (msg && Array.isArray(msg.versions) && msg.versions.length > 1) {
        const nextIdx = Math.max(0, Math.min(msg.versions.length - 1, (msg.activeVersionIdx || 0) + (verPrev ? -1 : 1)));
        if (nextIdx !== msg.activeVersionIdx) {
          msg.activeVersionIdx = nextIdx;
          const v = msg.versions[nextIdx];
          msg.text = v.text;
          msg.card = v.card;
          msg.quickReplies = v.quickReplies;
          msg.questionPrompt = v.questionPrompt;
          msg.thoughtText = v.thoughtText;
          msg.thoughtSec = v.thoughtSec;
          msg.tool = v.tool;
          msg.stopped = v.stopped;
          msg.stoppedBeforeAnswer = v.stoppedBeforeAnswer;
          const turnEl = bridge.agentMessages.querySelector(`.ux-agent-turn[data-msg-id="${msg.id}"]`);
          const isLatest = activeSess.messages[activeSess.messages.length - 1]?.id === msg.id;
          if (turnEl) {
            turnEl.replaceWith(ctx.fn.renderAssistantTurnEl(msg, { isLatest }));
            ctx.fn.syncCardRatioBars?.(bridge.agentMessages);
            ctx.fn.renderPendingCardDock?.(msg.card?.status === 'pending' ? msg.card : null);
            ctx.fn.syncTaskAssistantActions?.(activeSess);
          }
        }
      }
      return;
    }

    const editUserBtn = e.target.closest('[data-agent-edit-user]');
    if (editUserBtn) {
      const msgId = editUserBtn.dataset.agentEditUser;
      const msg = activeSess.messages.find((m) => m.id === msgId);
      const turnEl = bridge.agentMessages.querySelector(`.ux-agent-turn[data-msg-id="${msgId}"]`);
      if (msg && turnEl) {
        turnEl.innerHTML = `
          <div class="ux-agent-edit-box" data-agent-edit-box="${esc(msg.id)}">
            <ds-textarea rows="2" autogrow class="ux-agent-edit-box__input" aria-label="Edit message" value="${esc(msg.text)}"></ds-textarea>
            <div class="ux-agent-edit-box__foot">
              <ds-button variant="ghost" size="sm" data-agent-edit-cancel="${esc(msg.id)}">Cancel</ds-button>
              <ds-button variant="primary" size="sm" data-agent-edit-submit="${esc(msg.id)}">Send</ds-button>
            </div>
          </div>
        `;
        const ta = turnEl.querySelector('.ux-agent-edit-box__input');
        ta?.updateComplete?.then(() => {
          const inner = ta.shadowRoot?.querySelector('textarea');
          inner?.focus();
          if (inner) inner.setSelectionRange(inner.value.length, inner.value.length);
        });
      }
      return;
    }

    const editCancelBtn = e.target.closest('[data-agent-edit-cancel]');
    if (editCancelBtn) {
      const msgId = editCancelBtn.dataset.agentEditCancel;
      const msg = activeSess.messages.find((m) => m.id === msgId);
      const turnEl = bridge.agentMessages.querySelector(`.ux-agent-turn[data-msg-id="${msgId}"]`);
      if (msg && turnEl) turnEl.replaceWith(ctx.fn.renderUserTurnEl(msg));
      return;
    }

    const editSubmitBtn = e.target.closest('[data-agent-edit-submit]');
    if (editSubmitBtn) {
      const msgId = editSubmitBtn.dataset.agentEditSubmit;
      const box = bridge.agentMessages.querySelector(`[data-agent-edit-box="${msgId}"]`);
      const nextText = box?.querySelector('.ux-agent-edit-box__input')?.value.trim();
      const idx = activeSess.messages.findIndex((m) => m.id === msgId);
      if (idx >= 0 && nextText) {
        ctx.fn.stopAgentStream({ silent: true });
        activeSess.messages = activeSess.messages.slice(0, idx);
        delete store.agentDraftBySession[activeSess.id];
        ctx.fn.renderAgentMessagesList(activeSess.messages);
        appendCustomAgentMsg(nextText);
      }
      return;
    }

    const replyBtn = e.target.closest('[data-agent-quick-reply]');
    if (replyBtn) {
      const action = replyBtn.dataset.replyAction;
      if (action === 'rerun-step1') {
        const target = getCase(replyBtn.dataset.replyCase);
        if (target && !target.isClosed) {
          if (store.activeNav !== 'case-detail' || store.activeCaseId !== target.id) {
            ctx.fn.openCaseWorkbench(target.id, false);
          }
          ctx.fn.selectStep(1);
          ctx.fn.renderStep1(target, true);
          const echoMsg = { id: ctx.fn.makeAgentMsgId(), role: 'assistant', text: '', versions: [], activeVersionIdx: 0 };
          activeSess.messages.push(echoMsg);
          activeSess.updatedAt = Date.now();
          ctx.fn.startAgentStreamTurn({
            sess: activeSess,
            msg: echoMsg,
            replyObj: { text: `Re-running analysis for ${target.id}.` },
            meta: ctx.fn.buildAgentStreamMeta('__confirm', store.activeNav || 'home', target, null, { fast: true }),
            fast: true,
          });
        }
        return;
      }
      if (action === 'dismiss-rerun') {
        const echoMsg = { id: ctx.fn.makeAgentMsgId(), role: 'assistant', text: '', versions: [], activeVersionIdx: 0 };
        activeSess.messages.push(echoMsg);
        activeSess.updatedAt = Date.now();
        ctx.fn.startAgentStreamTurn({
          sess: activeSess,
          msg: echoMsg,
          replyObj: { text: 'Kept without re-running.' },
          meta: ctx.fn.buildAgentStreamMeta('__confirm', store.activeNav || 'home', getCase(), null, { fast: true }),
          fast: true,
        });
        return;
      }
      appendCustomAgentMsg(replyBtn.dataset.agentQuickReply || replyBtn.textContent?.trim());
    }
  });

  const handleCardDsChange = (e) => {
    const target = e.target;
    const cardEl = target?.closest?.('[data-agent-card]');
    if (!cardEl) return;
    const card = ctx.fn.findAgentCardById(cardEl.dataset.agentCard);
    if (!card || card.status !== 'pending') return;
    const val = e.detail?.value;
    if (target.matches?.('[data-card-field-select]')) {
      ctx.fn.updateAgentCardField(card, cardEl, target.dataset.cardFieldSelect, val);
    } else if (target.matches?.('[data-card-ev-cam-select]')) {
      ctx.fn.updateAgentCardField(card, cardEl, 'ev-cam', val, { opIdx: target.dataset.cardEvCamSelect });
    } else if (target.matches?.('[data-card-mod-seg]')) {
      ctx.fn.updateAgentCardField(card, cardEl, target.dataset.cardModSeg, val, { opIdx: target.dataset.opIdx });
    }
  };

  [bridge.agentMessages, bridge.agentCardDockEl].forEach((containerEl) => {
    if (!containerEl) return;
    containerEl.addEventListener('input', ctx.fn.handleAgentCardControlEvent);
    containerEl.addEventListener('ds-input', ctx.fn.handleAgentCardControlEvent);
    containerEl.addEventListener('change', ctx.fn.handleAgentCardControlEvent);
    containerEl.addEventListener('ds-change', handleCardDsChange);
  });

  bridge.agentMessages?.addEventListener('keydown', (e) => {
    const editBox = e.target.closest?.('[data-agent-edit-box]');
    if (!editBox) return;
    const msgId = editBox.dataset.agentEditBox;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      editBox.querySelector(`[data-agent-edit-cancel="${msgId}"]`)?.click();
    } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      editBox.querySelector(`[data-agent-edit-submit="${msgId}"]`)?.click();
    }
  });

  bridge.agentWelcome?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-agent-prompt]');
    if (!btn) return;
    e.stopImmediatePropagation();
    appendCustomAgentMsg(btn.dataset.agentPrompt || btn.textContent?.trim());
  });

  const agentForm = document.querySelector('[data-agent-composer]');

  agentForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (ctx.state.activeAgentStream) {
      ctx.fn.stopAgentStream();
      return;
    }
    const rawText = bridge.agentInput?.value.trim() || '';
    const attached = bridge.consumeAgentAttachments?.() || [];
    if (!rawText && !attached.length) return;
    const msgText = attached.length
      ? `${rawText}${rawText ? ' ' : ''}[Attached: ${attached.join(', ')}]`
      : rawText;
    appendCustomAgentMsg(msgText);
    if (bridge.agentInput) bridge.agentInput.value = '';
    bridge.syncAgentComposerState?.();
  }, true);

  bridge.agentInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.isComposing) {
      e.stopPropagation();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      agentForm?.requestSubmit();
    }
  }, true);

  ctx.fn.appendCustomAgentMsg = appendCustomAgentMsg;
}
