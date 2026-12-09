export function initAgentPanelShell({ detailView } = {}) {
  const mainEl = document.getElementById('smt-ratio-main');
  const detailWorkspacesEl = document.querySelector('.ds-detail-workspaces');
  const primaryShellEl = document.querySelector('[data-ux-primary-shell]');
  const agentPanel = document.querySelector('[data-agent-panel]');
  const agentTitleEl = document.querySelector('[data-agent-title]');
  const agentHistoryBtn = document.querySelector('[data-action="toggle-agent-history"]');
  const agentHistoryMenu = document.querySelector('[data-agent-history-menu]');
  const agentCloseBtn = document.querySelector('[data-action="close-agent-panel"]');
  const agentNewChatBtn = document.querySelector('[data-action="new-agent-chat"]');
  const agentWelcome = document.querySelector('[data-agent-welcome]');
  const agentMessages = document.querySelector('[data-agent-messages]');
  const agentScroll = document.querySelector('[data-agent-scroll]');
  const agentComposer = document.querySelector('[data-agent-composer]');
  const agentInput = document.querySelector('[data-agent-input]');
  const agentSendBtn = document.querySelector('[data-agent-send]');
  const agentAttachBtn = document.querySelector('[data-agent-attach]');
  const agentFileInput = document.querySelector('[data-agent-file]');
  const agentAttachmentsEl = document.querySelector('[data-agent-attachments]');
  let agentAttachments = [];
  let lastAgentTriggerBtn = null;

  const syncAgentComposerState = () => {
    if (agentInput) {
      agentInput.style.height = 'auto';
      if (agentInput.value.length > 0) {
        agentInput.style.height = `${Math.min(agentInput.scrollHeight, 120)}px`;
      } else {
        agentInput.style.height = '';
      }
    }
    if (agentSendBtn) {
      const isStreaming = agentSendBtn.dataset.streaming === 'true';
      const hasText = Boolean(agentInput?.value.trim().length);
      agentSendBtn.disabled = isStreaming ? false : !(hasText || agentAttachments.length > 0);
    }
  };

  const renderAgentAttachments = () => {
    if (!agentAttachmentsEl) return;
    agentAttachmentsEl.replaceChildren();
    agentAttachments.forEach((fileName, idx) => {
      const chip = document.createElement('span');
      chip.className = 'ds-agent-panel__chip';
      const nameEl = document.createElement('span');
      nameEl.className = 'ds-agent-panel__chip-name';
      nameEl.textContent = fileName;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'ds-agent-panel__chip-remove';
      removeBtn.setAttribute('aria-label', `Remove ${fileName}`);
      removeBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 5L5 19M5 5L19 19" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/></svg>';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        agentAttachments.splice(idx, 1);
        renderAgentAttachments();
        syncAgentComposerState();
      });
      chip.append(nameEl, removeBtn);
      agentAttachmentsEl.appendChild(chip);
    });
  };

  const consumeAgentAttachments = () => {
    if (!agentAttachments.length) return [];
    const taken = agentAttachments.slice();
    agentAttachments = [];
    renderAgentAttachments();
    syncAgentComposerState();
    return taken;
  };

  let isAgentOpen = false;
  let agentPanelAnim = null;
  let primaryShellAnim = null;
  let agentAnimToken = 0;
  let agentRevealTimer = 0;
  let agentSettleTimer = 0;
  let savedAgentScrollTop = null;

  const runAgentReveal = (instant) => {
    clearTimeout(agentRevealTimer);
    clearTimeout(agentSettleTimer);
    if (instant) {
      agentPanel.dataset.agentReveal = 'settled';
      return;
    }
    agentPanel.dataset.agentReveal = 'loading';
    agentRevealTimer = window.setTimeout(() => {
      if (!isAgentOpen) return;
      agentPanel.dataset.agentReveal = 'ready';
      agentSettleTimer = window.setTimeout(() => {
        if (isAgentOpen && agentPanel.dataset.agentReveal === 'ready') {
          agentPanel.dataset.agentReveal = 'settled';
        }
      }, 1560);
    }, 420);
  };

  const syncAgentTriggers = () => {
    document.querySelectorAll('[data-action="open-agent-panel"]').forEach((btn) => {
      btn.dataset.active = String(isAgentOpen);
      btn.setAttribute('aria-expanded', String(isAgentOpen));
    });
  };

  const resolveVisibleAgentTrigger = () => {
    if (lastAgentTriggerBtn && lastAgentTriggerBtn.isConnected && lastAgentTriggerBtn.offsetParent !== null) {
      return lastAgentTriggerBtn;
    }
    return document.querySelector('.ds-workspace-view:not([hidden]) [data-action="open-agent-panel"]')
      || document.querySelector('[data-action="open-agent-panel"]');
  };

  const setAgentPanelOpen = (open) => {
    const nextOpen = Boolean(open);
    if (!agentPanel || nextOpen === isAgentOpen) return;
    if (nextOpen) document.dispatchEvent(new CustomEvent('ux-agent-panel-opened'));
    else document.dispatchEvent(new CustomEvent('ux-agent-panel-closed'));
    isAgentOpen = nextOpen;
    const token = ++agentAnimToken;

    syncAgentTriggers();

    const isCompact = window.innerWidth <= 900;
    const isDetailVisible = Boolean(detailView && !detailView.hidden && detailWorkspacesEl && primaryShellEl);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      || document.documentElement.dataset.reducedMotion === 'true'
      || isCompact
      || !mainEl;

    if (reduced) {
      agentPanelAnim?.cancel();
      primaryShellAnim?.cancel();
      agentPanelAnim = null;
      primaryShellAnim = null;
      delete mainEl?.dataset.agentAnimating;
      delete detailWorkspacesEl?.dataset.agentAnimating;
      if (nextOpen && isCompact && detailWorkspacesEl) {
        savedAgentScrollTop = detailWorkspacesEl.scrollTop;
      }
      if (mainEl) mainEl.dataset.agentOpen = String(nextOpen);
      if (detailWorkspacesEl) detailWorkspacesEl.dataset.agentOpen = String(nextOpen);
      agentPanel.hidden = !nextOpen;
      if (nextOpen) {
        runAgentReveal(true);
        if (isCompact) agentPanel.scrollIntoView({ block: 'nearest' });
        agentInput?.focus({ preventScroll: true });
      } else {
        clearTimeout(agentRevealTimer);
        clearTimeout(agentSettleTimer);
        delete agentPanel.dataset.agentReveal;
        if (document.activeElement && agentPanel.contains(document.activeElement)) {
          resolveVisibleAgentTrigger()?.focus({ preventScroll: true });
        }
        if (isCompact && savedAgentScrollTop !== null && detailWorkspacesEl) {
          detailWorkspacesEl.scrollTop = savedAgentScrollTop;
        }
        savedAgentScrollTop = null;
      }
      return;
    }

    const targetEl = isDetailVisible
      ? (primaryShellEl.querySelector('.ux-step-panel:not([hidden])') || primaryShellEl)
      : null;
    const firstTargetRect = targetEl ? targetEl.getBoundingClientRect() : null;
    const prevPanelRect = !agentPanel.hidden ? agentPanel.getBoundingClientRect() : null;

    agentPanelAnim?.cancel();
    primaryShellAnim?.cancel();
    agentPanelAnim = null;
    primaryShellAnim = null;

    agentPanel.hidden = false;
    if (nextOpen && !prevPanelRect) runAgentReveal(false);
    mainEl.dataset.agentOpen = String(nextOpen);
    mainEl.dataset.agentAnimating = nextOpen ? 'open' : 'close';
    if (detailWorkspacesEl) {
      detailWorkspacesEl.dataset.agentOpen = String(nextOpen);
      detailWorkspacesEl.dataset.agentAnimating = nextOpen ? 'open' : 'close';
    }

    const lastTargetRect = targetEl ? targetEl.getBoundingClientRect() : null;
    const finalPanelRect = agentPanel.getBoundingClientRect();
    const edgeGap = Math.max(0, mainEl.getBoundingClientRect().right - finalPanelRect.right);
    const panelWidth = (finalPanelRect.width || 380) + edgeGap;
    const dx = (firstTargetRect && lastTargetRect) ? (firstTargetRect.left - lastTargetRect.left) : 0;
    const fromPanelX = nextOpen
      ? (prevPanelRect ? Math.max(0, prevPanelRect.left - finalPanelRect.left) : panelWidth)
      : (prevPanelRect ? Math.max(0, prevPanelRect.left - finalPanelRect.left) : 0);
    const toPanelX = nextOpen ? 0 : panelWidth;

    const duration = nextOpen ? 220 : 190;
    const easing = 'cubic-bezier(0.16, 1, 0.3, 1)';

    agentPanelAnim = agentPanel.animate([
      { transform: `translate3d(${fromPanelX}px, 0, 0)`, opacity: nextOpen && !prevPanelRect ? 0.94 : 1 },
      { transform: `translate3d(${toPanelX}px, 0, 0)`, opacity: nextOpen ? 1 : 0.96 },
    ], { duration, easing });

    if (targetEl && primaryShellEl && Math.abs(dx) > 0.5) {
      primaryShellAnim = primaryShellEl.animate([
        { transform: `translate3d(${dx}px, 0, 0)` },
        { transform: 'translate3d(0, 0, 0)' },
      ], { duration, easing });
    }

    agentPanelAnim.finished.then(() => {
      if (token !== agentAnimToken) return;
      agentPanelAnim = null;
      primaryShellAnim = null;
      delete mainEl.dataset.agentAnimating;
      if (detailWorkspacesEl) delete detailWorkspacesEl.dataset.agentAnimating;
      if (!isAgentOpen) {
        agentPanel.hidden = true;
        clearTimeout(agentRevealTimer);
        clearTimeout(agentSettleTimer);
        delete agentPanel.dataset.agentReveal;
        savedAgentScrollTop = null;
        if (document.activeElement && agentPanel.contains(document.activeElement)) {
          resolveVisibleAgentTrigger()?.focus({ preventScroll: true });
        }
      } else {
        agentInput?.focus({ preventScroll: true });
      }
    }).catch(() => {});
  };

  const resetAgentChat = () => {
    if (agentMessages) {
      agentMessages.innerHTML = '';
      agentMessages.hidden = true;
    }
    if (agentWelcome) agentWelcome.hidden = false;
    if (agentTitleEl) agentTitleEl.textContent = 'SMT Case Agent';
    agentAttachments = [];
    renderAgentAttachments();
    if (agentInput) {
      agentInput.value = '';
      syncAgentComposerState();
      agentInput.focus();
    } else {
      syncAgentComposerState();
    }
    document.dispatchEvent(new CustomEvent('ux-agent-chat-reset'));
  };

  agentInput?.addEventListener('input', syncAgentComposerState);
  agentComposer?.addEventListener('click', (e) => {
    if (!e.target.closest('button, ds-button')) agentInput?.focus();
  });
  agentAttachBtn?.addEventListener('click', () => agentFileInput?.click());
  agentFileInput?.addEventListener('change', () => {
    const files = Array.from(agentFileInput.files || []);
    if (files.length) {
      agentAttachments.push(...files.map((f) => f.name));
      renderAgentAttachments();
      syncAgentComposerState();
    }
    agentFileInput.value = '';
  });
  syncAgentComposerState();

  document.addEventListener('click', (event) => {
    const triggerBtn = event.target.closest('[data-action="open-agent-panel"]');
    if (!triggerBtn) return;
    lastAgentTriggerBtn = triggerBtn;
    setAgentPanelOpen(!isAgentOpen);
  });
  agentCloseBtn?.addEventListener('click', () => setAgentPanelOpen(false));
  agentNewChatBtn?.addEventListener('click', resetAgentChat);

  return {
    isAgentOpen: () => isAgentOpen,
    setAgentPanelOpen,
    resetAgentChat,
    syncAgentTriggers,
    syncAgentComposerState,
    consumeAgentAttachments,
    agentTitleEl,
    agentHistoryBtn,
    agentHistoryMenu,
    agentWelcome,
    agentMessages,
    agentScroll,
    agentInput,
    agentSendBtn,
  };
}
