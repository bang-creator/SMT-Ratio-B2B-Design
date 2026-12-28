import {
  ICON_ARROW_RIGHT,
  ICON_CHAT_ALIGN,
  ICON_MORE_HORIZ,
  ICON_STOP_SM,
} from '../../data/icons.js';
import { esc } from '../../shared/formatters.js';

export function registerAgentStream(ctx) {
  const { bridge, store } = ctx;

  const buildAgentStreamMeta = (trimmed, activeView, c, replyObj, { fast = false, omitThought = false } = {}) => {
    const reduced = ctx.fn.isAgentReducedMotion();
    const card = replyObj?.card;
    if (fast || card?.uc === undefined && (trimmed || '').startsWith('__confirm')) {
      return {
        thinkMs: reduced ? 50 : 180,
        thoughtSec: 1,
        reasoning: (fast || omitThought) ? '' : `Synced ${c?.id || activeView}.`,
        tool: null,
        toolMs: 0,
      };
    }
    if (omitThought) {
      return {
        thinkMs: reduced ? 40 : 120,
        thoughtSec: 1,
        reasoning: '',
        tool: null,
        toolMs: 0,
      };
    }
    if (card?.uc === 'uc50') {
      return {
        thinkMs: reduced ? 50 : 650,
        thoughtSec: 1,
        reasoning: `Checked ${card.payload?.policyNo || 'policy'} and ${card.payload?.clips?.length || 1} clip(s).`,
        tool: null,
        toolMs: 0,
      };
    }
    if (card?.uc === 'uc51') {
      return {
        thinkMs: reduced ? 50 : 600,
        thoughtSec: 1,
        reasoning: `Prepared ${card.payload?.caseId || c?.id || 'case'} field updates.`,
        tool: null,
        toolMs: 0,
      };
    }
    if (card?.uc === 'uc52') {
      return {
        thinkMs: reduced ? 50 : 650,
        thoughtSec: 1,
        reasoning: `Matched ${card.payload?.chartCode || 'KNIA'} baseline rules.`,
        tool: null,
        toolMs: 0,
      };
    }
    if (card?.uc === 'uc53') {
      return {
        thinkMs: reduced ? 50 : 600,
        thoughtSec: 1,
        reasoning: `Mapped ${c?.id || 'case'} timeline cues.`,
        tool: null,
        toolMs: 0,
      };
    }
    if (card?.uc === 'uc54') {
      return {
        thinkMs: reduced ? 50 : 650,
        thoughtSec: 1,
        reasoning: `Calculated Step 3 split for ${c?.id || 'case'}.`,
        tool: null,
        toolMs: 0,
      };
    }
    return {
      thinkMs: reduced ? 50 : 600,
      thoughtSec: 1,
      reasoning: activeView === 'case-detail' && c?.id
        ? `Checked ${c.id} telemetry and ${c.selectedChart || 'baseline'}.`
        : `Checked ${store.cases.filter((x) => !x.archived).length} active cases.`,
      tool: null,
      toolMs: 0,
    };
  };

  const refreshLatestAssistantClass = () => {
    if (!bridge.agentMessages) return;
    const turns = bridge.agentMessages.querySelectorAll('.ux-agent-turn--assistant');
    turns.forEach((el, idx) => {
      el.classList.toggle('ux-agent-turn--latest', idx === turns.length - 1);
    });
  };

  const dismissPendingCardDock = () => {
    const dock = bridge.agentCardDockEl;
    if (!dock) return;
    dock.innerHTML = '';
    dock.hidden = true;
  };

  const renderPendingCardDock = (card) => {
    const dock = bridge.agentCardDockEl;
    if (!dock) return;
    if (!card || card.status !== 'pending') {
      dismissPendingCardDock();
      return;
    }
    ctx.fn.dismissAgentQuestion?.();
    dock.innerHTML = ctx.fn.renderAgentCardHtml(card);
    ctx.fn.syncCardRatioBars?.(dock);
    dock.hidden = false;
    dock.scrollTop = 0;
  };

  const stopAgentStream = ({ silent = false } = {}) => {
    const st = ctx.state.activeAgentStream;
    if (!st) {
      ctx.fn.setAgentStreamingUi(false);
      return;
    }
    ctx.state.activeAgentStream = null;
    st.aborted = true;
    (st.timers || []).forEach((tid) => clearTimeout(tid));
    if (st.rafId) cancelAnimationFrame(st.rafId);

    const { sess, msg, turnEl, cardShown, draftRestored } = st;
    if (!cardShown && draftRestored !== undefined && sess) {
      if (draftRestored) store.agentDraftBySession[sess.id] = draftRestored;
      else delete store.agentDraftBySession[sess.id];
    }

    if (!silent && msg) {
      const streamedText = (st.revealedText || '').trim();
      msg.text = streamedText;
      msg.stopped = true;
      msg.stoppedBeforeAnswer = !streamedText;
      if (!cardShown) {
        delete msg.card;
        delete msg.quickReplies;
      }
      if (msg.versions && msg.versions[msg.activeVersionIdx]) {
        const curV = msg.versions[msg.activeVersionIdx];
        curV.text = msg.text;
        curV.stopped = true;
        curV.stoppedBeforeAnswer = msg.stoppedBeforeAnswer;
        if (!cardShown) {
          delete curV.card;
          delete curV.quickReplies;
        }
      }
      if (msg.tool && msg.tool.status === 'running') {
        msg.tool.status = 'done';
      }
      if (turnEl && turnEl.isConnected) {
        turnEl.removeAttribute('aria-busy');
        const thoughtSlot = turnEl.querySelector('[data-agent-slot="thought"]');
        if (thoughtSlot && msg.thoughtText) ctx.fn.settleThoughtElementInPlace(thoughtSlot, msg);
        const toolSlot = turnEl.querySelector('[data-agent-slot="tool"]');
        if (toolSlot && msg.tool) toolSlot.innerHTML = ctx.fn.renderToolHtml(msg.tool, msg.id);
        const proseEl = turnEl.querySelector('[data-agent-slot="prose"]');
        if (proseEl) proseEl.innerHTML = streamedText ? ctx.fn.formatAgentInlineHtml(streamedText) : '';
        const stoppedSlot = turnEl.querySelector('[data-agent-slot="stopped"]');
        if (stoppedSlot) {
          stoppedSlot.innerHTML = `<div class="ux-agent-stopped">${ICON_STOP_SM}<span>${msg.stoppedBeforeAnswer ? 'Stopped before answering' : 'Stopped'}</span></div>`;
        }
        ctx.fn.syncTaskAssistantActions?.(sess);
      }
    }

    ctx.fn.setAgentStreamingUi(false);
    ctx.fn.scrollAgentToBottom();
  };

  const renderAgentMessagesList = (msgs = []) => {
    stopAgentStream({ silent: true });
    ctx.fn.dismissAgentQuestion();
    dismissPendingCardDock();
    if (!bridge.agentMessages || !bridge.agentWelcome) return;
    bridge.agentMessages.innerHTML = '';
    ctx.fn.cleanupDetachedAgentOrbs();
    if (!msgs.length) {
      bridge.agentMessages.hidden = true;
      bridge.agentWelcome.hidden = false;
      ctx.fn.updateJumpToBottomState();
      return;
    }
    bridge.agentWelcome.hidden = true;
    bridge.agentMessages.hidden = false;
    msgs.forEach((m, idx) => {
      const isLatest = idx === msgs.length - 1;
      const el = m.role === 'user'
        ? ctx.fn.renderUserTurnEl(m)
        : m.role === 'qa-summary'
          ? ctx.fn.renderQaSummaryTurnEl(m)
          : ctx.fn.renderAssistantTurnEl(m, { isLatest });
      bridge.agentMessages.appendChild(el);
    });
    ctx.fn.syncCardRatioBars?.(bridge.agentMessages);
    let pendingCard = null;
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      const m = msgs[i];
      if (m.role === 'assistant' && m.card?.status === 'pending') {
        pendingCard = m.card;
        break;
      }
    }
    if (pendingCard) renderPendingCardDock(pendingCard);
    ctx.fn.syncTaskAssistantActions?.({ messages: msgs });
    ctx.state.agentAutoFollow = true;
    ctx.fn.scrollAgentToBottom({ immediate: true });
  };

  const startAgentStreamTurn = ({ sess, msg, replyObj, meta, existingTurnEl = null, draftRestored = undefined, fast = false, qaSummaryMsgId = null }) => {
    stopAgentStream({ silent: true });
    ctx.fn.dismissAgentQuestion();
    if (!bridge.agentMessages || !bridge.agentWelcome) return;
    bridge.agentWelcome.hidden = true;
    bridge.agentMessages.hidden = false;

    const fullText = String(replyObj?.text || '');
    const questionPrompt = ctx.fn.normalizeReplyQuestionPrompt(replyObj);
    msg.thoughtText = meta.reasoning;
    msg.thoughtSec = meta.thoughtSec || 1;
    msg.thoughtOpen = false;
    msg.tool = meta.tool ? { ...meta.tool } : null;
    msg.text = fullText;
    msg.stopped = false;
    msg.stoppedBeforeAnswer = false;
    msg.card = replyObj?.card || undefined;
    msg.quickReplies = replyObj?.quickReplies || undefined;
    msg.questionPrompt = questionPrompt || undefined;

    let turnEl = existingTurnEl;
    const freshTurn = ctx.fn.renderAssistantTurnEl(msg, { isLatest: true, enter: !existingTurnEl, streaming: true });
    if (turnEl && turnEl.isConnected) {
      turnEl.replaceWith(freshTurn);
    } else {
      bridge.agentMessages.appendChild(freshTurn);
    }
    turnEl = freshTurn;
    refreshLatestAssistantClass();

    const thoughtSlot = turnEl.querySelector('[data-agent-slot="thought"]');
    const toolSlot = turnEl.querySelector('[data-agent-slot="tool"]');
    const proseEl = turnEl.querySelector('[data-agent-slot="prose"]');
    const cardSlot = turnEl.querySelector('[data-agent-slot="card"]');
    const repliesSlot = turnEl.querySelector('[data-agent-slot="replies"]');
    const actionsSlot = turnEl.querySelector('[data-agent-slot="actions"]');

    const st = {
      aborted: false,
      sess,
      msg,
      turnEl,
      timers: [],
      rafId: 0,
      revealedText: '',
      cardShown: false,
      draftRestored,
      qaSummaryMsgId,
    };
    ctx.state.activeAgentStream = st;
    ctx.fn.setAgentStreamingUi(true);
    ctx.state.agentAutoFollow = true;

    const schedule = (fn, ms) => {
      const id = window.setTimeout(() => {
        if (!st.aborted && ctx.state.activeAgentStream === st) fn();
      }, ms);
      st.timers.push(id);
    };

    const hasThought = Boolean(msg.thoughtText);
    if (thoughtSlot && hasThought) {
      thoughtSlot.innerHTML = ctx.fn.renderThoughtHtml(msg, true);
      ctx.fn.mountThoughtOrb(thoughtSlot, { running: true });
    }
    ctx.fn.syncTaskAssistantActions?.(sess);
    ctx.fn.scrollAgentToBottom();

    const beginProsePhase = () => {
      if (st.aborted) return;
      const tokens = fullText.match(/\S+\s*/g) || [];
      if (!tokens.length || ctx.fn.isAgentReducedMotion() || fast) {
        st.revealedText = fullText;
        if (proseEl && fullText) proseEl.innerHTML = ctx.fn.formatAgentInlineHtml(fullText);
        finishStreamTurn();
        return;
      }

      if (proseEl) proseEl.innerHTML = '';
      let cursor = 0;
      let lastTick = performance.now();

      const pump = (now) => {
        if (st.aborted || ctx.state.activeAgentStream !== st) return;
        if (now - lastTick >= 36) {
          lastTick = now;
          const step = Math.min(tokens.length, cursor + (tokens.length > 32 ? 3 : 2));
          const slice = tokens.slice(cursor, step).join('');
          cursor = step;
          st.revealedText += slice;
          if (proseEl && slice) {
            const span = document.createElement('span');
            span.className = 'ux-agent-chunk';
            span.textContent = slice;
            proseEl.appendChild(span);
          }
          ctx.fn.scrollAgentToBottom();
        }
        if (cursor < tokens.length) {
          st.rafId = requestAnimationFrame(pump);
        } else {
          st.rafId = 0;
          schedule(() => {
            if (proseEl) proseEl.innerHTML = ctx.fn.formatAgentInlineHtml(fullText);
            finishStreamTurn();
          }, 240);
        }
      };
      st.rafId = requestAnimationFrame(pump);
    };

    const finishStreamTurn = () => {
      if (st.aborted) return;
      if (st.qaSummaryMsgId) {
        const qaIdx = (sess.messages || []).findIndex((m) => m.id === st.qaSummaryMsgId);
        if (qaIdx >= 0) sess.messages.splice(qaIdx, 1);
        bridge.agentMessages?.querySelector(`.ux-agent-turn[data-msg-id="${CSS.escape(st.qaSummaryMsgId)}"]`)?.remove();
        st.qaSummaryMsgId = null;
      }
      if (msg.card) {
        st.cardShown = true;
        if (msg.card.status === 'pending') {
          renderPendingCardDock(msg.card);
        } else if (cardSlot) {
          cardSlot.innerHTML = ctx.fn.renderAgentCardHtml(msg.card);
          ctx.fn.syncCardRatioBars?.(cardSlot);
          const cardNode = cardSlot.querySelector('.ux-agent-card') || cardSlot.firstElementChild;
          if (cardNode && !ctx.fn.isAgentReducedMotion()) cardNode.classList.add('ux-agent-card--enter');
          ctx.fn.scrollAgentToBottom();
        }
      }
      const finalizeFooter = () => {
        if (st.aborted) return;
        turnEl.removeAttribute('aria-busy');
        if (ctx.state.activeAgentStream === st) ctx.state.activeAgentStream = null;
        ctx.fn.setAgentStreamingUi(false);
        ctx.fn.syncTaskAssistantActions?.(sess);
        if (questionPrompt) {
          ctx.fn.openAgentQuestionPopover(sess, msg, questionPrompt);
        }
        ctx.fn.scrollAgentToBottom();
      };
      if (msg.card && questionPrompt && !ctx.fn.isAgentReducedMotion()) {
        schedule(finalizeFooter, 90);
      } else {
        finalizeFooter();
      }
    };

    const beginToolOrProse = () => {
      if (st.aborted) return;
      if (thoughtSlot && hasThought) ctx.fn.settleThoughtElementInPlace(thoughtSlot, msg);
      if (msg.tool && toolSlot) {
        toolSlot.innerHTML = ctx.fn.renderToolHtml(msg.tool, msg.id);
        ctx.fn.scrollAgentToBottom();
        schedule(() => {
          msg.tool.status = 'done';
          if (toolSlot) toolSlot.innerHTML = ctx.fn.renderToolHtml(msg.tool, msg.id);
          ctx.fn.scrollAgentToBottom();
          beginProsePhase();
        }, meta.toolMs || 360);
      } else {
        beginProsePhase();
      }
    };

    schedule(beginToolOrProse, hasThought ? (meta.thinkMs || 380) : 80);
  };

  const getScopedAgentSessions = (navId = store.activeNav || 'home', caseId = store.activeCaseId) => {
    const sessions = store.agentSessions || [];
    if (store.agentScopeDetached) {
      return sessions.filter((s) => s.navId === 'global' || (navId === 'case-detail' ? s.navId === 'case-detail' && s.caseId === caseId : s.navId === navId && !s.caseId));
    }
    if (navId === 'case-detail') {
      return sessions.filter((s) => s.navId === 'case-detail' && s.caseId === caseId);
    }
    return sessions.filter((s) => s.navId === navId && !s.caseId);
  };

  ctx.state.syncAgentContextForView = () => {
    const scoped = getScopedAgentSessions();
    const stillValid = scoped.some((s) => s.id === store.activeAgentSessionId);
    if (!stillValid) {
      store.activeAgentSessionId = null;
      ctx.fn.syncAgentHeaderTitle('SMT Case Agent');
      renderAgentMessagesList([]);
    }
    if (ctx.fn.agentHistoryMenuEl && !ctx.fn.agentHistoryMenuEl.hidden) {
      renderAgentHistoryMenu();
    }
  };

  const formatAgentRelativeTime = (timestampMs) => {
    if (!timestampMs || !Number.isFinite(Number(timestampMs))) return '';
    const diffMs = Math.max(0, Date.now() - Number(timestampMs));
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  };

  const renderAgentHistoryMenu = () => {
    if (!ctx.fn.agentHistoryMenuEl) return;
    const expanded = Boolean(store.agentHistoryExpanded);
    const sessions = getScopedAgentSessions();
    const visibleSessions = expanded ? sessions : sessions.slice(0, 5);
    const hasMore = !expanded && sessions.length > 5;
    const emptyScopeLabel = (store.activeNav === 'case-detail' && store.activeCaseId)
      ? store.activeCaseId
      : (store.activeNav === 'history'
        ? 'History'
        : store.activeNav === 'archived'
          ? 'Archived'
          : store.activeNav === 'rule-management'
            ? 'Ratio Config'
            : 'Case analysis');

    ctx.fn.agentHistoryMenuEl.innerHTML = `
      <div class="ux-agent-history-list ds-scrollbar" role="none">
        ${visibleSessions.length ? visibleSessions.map((s) => {
          const relTime = formatAgentRelativeTime(s.updatedAt);
          return `
          <button type="button" class="ux-agent-history-item" role="menuitemradio" aria-checked="${s.id === store.activeAgentSessionId}" data-active="${s.id === store.activeAgentSessionId}" data-agent-session-id="${esc(s.id)}">
            <span class="ux-agent-history-item__icon" aria-hidden="true">${ICON_CHAT_ALIGN}</span>
            <span class="ux-agent-history-item__title">${esc((s.title || '').replace(/^Home · /, 'Case analysis · '))}</span>
            ${relTime ? `<span class="ux-agent-history-item__time">${esc(relTime)}</span>` : ''}
          </button>
        `;
        }).join('') : `<div class="ux-agent-history-empty">No chat history for ${esc(emptyScopeLabel)} yet</div>`}
      </div>
      ${hasMore ? `
        <div class="ux-agent-history-sep" role="separator"></div>
        <button type="button" class="ux-agent-history-item ux-agent-history-more" role="menuitem" data-agent-history-more>
          <span class="ux-agent-history-item__icon" aria-hidden="true">${ICON_MORE_HORIZ}</span>
          <span class="ux-agent-history-item__title">More chats</span>
          <span class="ux-agent-history-more__chev" aria-hidden="true">${ICON_ARROW_RIGHT}</span>
        </button>
      ` : ''}
    `;
  };

  ctx.state.closeAgentHistoryMenu = ({ returnFocus = false } = {}) => {
    if (!ctx.fn.agentHistoryMenuEl || ctx.fn.agentHistoryMenuEl.hidden) {
      ctx.fn.agentHistoryBtnEl?.setAttribute('aria-expanded', 'false');
      return;
    }
    ctx.fn.agentHistoryMenuEl.hidden = true;
    store.agentHistoryExpanded = false;
    ctx.fn.agentHistoryBtnEl?.setAttribute('aria-expanded', 'false');
    if (returnFocus) ctx.fn.agentHistoryBtnEl?.focus({ preventScroll: true });
  };

  const openAgentHistoryMenu = () => {
    if (!ctx.fn.agentHistoryMenuEl) return;
    renderAgentHistoryMenu();
    ctx.fn.agentHistoryMenuEl.hidden = false;
    ctx.fn.agentHistoryBtnEl?.setAttribute('aria-expanded', 'true');
  };

  const loadAgentSession = (sessionId) => {
    stopAgentStream({ silent: true });
    const sess = (store.agentSessions || []).find((s) => s.id === sessionId);
    if (!sess) return;
    store.activeAgentSessionId = sess.id;
    ctx.fn.syncAgentHeaderTitle(sess.title);
    renderAgentMessagesList(sess.messages);
    ctx.state.closeAgentHistoryMenu();
  };

  ctx.fn.agentHistoryBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!ctx.fn.agentHistoryMenuEl || ctx.fn.agentHistoryMenuEl.hidden) openAgentHistoryMenu();
    else ctx.state.closeAgentHistoryMenu();
  });

  ctx.fn.agentHistoryMenuEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    const sessBtn = e.target.closest('[data-agent-session-id]');
    if (sessBtn) {
      loadAgentSession(sessBtn.dataset.agentSessionId);
      return;
    }
    if (e.target.closest('[data-agent-history-more]')) {
      store.agentHistoryExpanded = true;
      renderAgentHistoryMenu();
      return;
    }
    if (e.target.closest('[data-agent-history-back]')) {
      store.agentHistoryExpanded = false;
      renderAgentHistoryMenu();
    }
  });

  document.addEventListener('click', (e) => {
    if (!ctx.fn.agentHistoryMenuEl || ctx.fn.agentHistoryMenuEl.hidden) return;
    if (ctx.fn.agentHistoryMenuEl.contains(e.target) || ctx.fn.agentHistoryBtnEl?.contains(e.target)) return;
    ctx.state.closeAgentHistoryMenu();
  });

  document.addEventListener('ux-agent-panel-closed', () => ctx.state.closeAgentHistoryMenu());

  document.addEventListener('ux-agent-chat-reset', () => {
    stopAgentStream({ silent: true });
    ctx.fn.dismissAgentQuestion();
    ctx.fn.cleanupDetachedAgentOrbs();
    dismissPendingCardDock();
    store.agentScopeDetached = false;
    if (store.activeAgentSessionId) delete store.agentDraftBySession[store.activeAgentSessionId];
    store.activeAgentSessionId = null;
    ctx.fn.syncAgentHeaderTitle('SMT Case Agent');
    ctx.state.closeAgentHistoryMenu();
    ctx.fn.syncAgentWelcomePrompts(store.activeNav);
    ctx.fn.updateJumpToBottomState();
  });

  const findAgentCardById = (cardId) => {
    for (const s of (store.agentSessions || [])) {
      for (const m of (s.messages || [])) {
        if (m.card?.id === cardId) return m.card;
        if (Array.isArray(m.versions)) {
          for (const v of m.versions) {
            if (v.card?.id === cardId) return v.card;
          }
        }
      }
    }
    return null;
  };

  const findMsgByCardId = (cardId) => {
    for (const s of (store.agentSessions || [])) {
      for (const m of (s.messages || [])) {
        if (m.card?.id === cardId) return m;
        if (Array.isArray(m.versions) && m.versions.some((v) => v.card?.id === cardId)) return m;
      }
    }
    return null;
  };

  const markAgentCardStatusInDom = (cardId, nextStatus, { badgeText, badgeTone, card: cardObj } = {}) => {
    const card = cardObj || findAgentCardById(cardId);
    const dockCardEl = bridge.agentCardDockEl?.querySelector(`[data-agent-card="${cardId}"]`);
    const inlineCardEl = bridge.agentMessages?.querySelector(`[data-agent-card="${cardId}"]`);
    if (card) {
      card.status = nextStatus;
      card.collapsed = true;
    }
    if (dockCardEl) {
      dismissPendingCardDock();
      const ownerMsg = findMsgByCardId(cardId);
      const cardSlot = ownerMsg
        ? bridge.agentMessages?.querySelector(`.ux-agent-turn[data-msg-id="${CSS.escape(ownerMsg.id)}"] [data-agent-slot="card"]`)
        : null;
      if (cardSlot && card) {
        cardSlot.innerHTML = ctx.fn.renderAgentCardHtml(card);
        ctx.fn.syncCardRatioBars?.(cardSlot);
      }
      return;
    }
    if (!inlineCardEl) return;
    if (card) {
      const wrap = inlineCardEl.closest('.ux-agent-card-wrap') || inlineCardEl;
      wrap.outerHTML = ctx.fn.renderAgentCardHtml(card);
      ctx.fn.syncCardRatioBars?.(bridge.agentMessages);
      return;
    }
    inlineCardEl.dataset.status = nextStatus;
    inlineCardEl.dataset.collapsed = 'true';
    const badge = inlineCardEl.querySelector('.ux-agent-card__head ds-badge, .ux-agent-card__head .ds-badge');
    if (badge) {
      if ('tone' in badge) badge.tone = badgeTone || 'default';
      badge.textContent = badgeText;
    }
    inlineCardEl.querySelector('.ux-agent-card__foot')?.remove();
  };

  const supersedePendingCardsInSession = (sess) => {
    if (!sess) return;
    (sess.messages || []).forEach((m) => {
      if (m.card && m.card.status === 'pending') {
        m.card.status = 'superseded';
        markAgentCardStatusInDom(m.card.id, 'superseded', { badgeText: 'Superseded', badgeTone: 'default' });
      }
      if (Array.isArray(m.versions)) {
        m.versions.forEach((v) => {
          if (v.card && v.card.status === 'pending') {
            v.card.status = 'superseded';
            markAgentCardStatusInDom(v.card.id, 'superseded', { badgeText: 'Superseded', badgeTone: 'default' });
          }
        });
      }
    });
  };

  const ensureActiveAgentSession = (snippetText, activeView, c) => {
    let activeSess = getScopedAgentSessions(activeView, c?.id).find((s) => s.id === store.activeAgentSessionId);
    if (!activeSess) {
      const cleanSnippet = snippetText.length > 26 ? `${snippetText.slice(0, 26).trimEnd()}…` : snippetText;
      const viewPrefixMap = {
        global: 'System · ',
        home: 'Case analysis · ',
        history: 'History · ',
        archived: 'Archived · ',
        'rule-management': 'Rules · ',
      };
      const isDetailView = activeView === 'case-detail';
      const prefix = isDetailView && c?.id ? `${c.id} · ` : (viewPrefixMap[activeView] || '');
      activeSess = {
        id: `chat-${Date.now()}`,
        navId: activeView,
        caseId: isDetailView ? c?.id || null : null,
        title: `${prefix}${cleanSnippet}`,
        updatedAt: Date.now(),
        messages: [],
      };
      store.agentSessions.unshift(activeSess);
      store.activeAgentSessionId = activeSess.id;
      ctx.fn.syncAgentHeaderTitle(activeSess.title);
    } else {
      activeSess.updatedAt = Date.now();
      const curIdx = store.agentSessions.indexOf(activeSess);
      if (curIdx > 0) {
        store.agentSessions.splice(curIdx, 1);
        store.agentSessions.unshift(activeSess);
      }
    }
    return activeSess;
  };

  ctx.fn.dismissPendingCardDock = dismissPendingCardDock;
  ctx.fn.renderPendingCardDock = renderPendingCardDock;
  ctx.fn.buildAgentStreamMeta = buildAgentStreamMeta;
  ctx.fn.stopAgentStream = stopAgentStream;
  ctx.fn.renderAgentMessagesList = renderAgentMessagesList;
  ctx.fn.startAgentStreamTurn = startAgentStreamTurn;
  ctx.fn.getScopedAgentSessions = getScopedAgentSessions;
  ctx.fn.renderAgentHistoryMenu = renderAgentHistoryMenu;
  ctx.fn.findAgentCardById = findAgentCardById;
  ctx.fn.markAgentCardStatusInDom = markAgentCardStatusInDom;
  ctx.fn.supersedePendingCardsInSession = supersedePendingCardsInSession;
  ctx.fn.ensureActiveAgentSession = ensureActiveAgentSession;
}
