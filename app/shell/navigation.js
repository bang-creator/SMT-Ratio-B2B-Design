import { ICON_SETTINGS } from '../data/icons.js';
import { mountSettings } from '../features/settings.js';

export function registerNavigation(ctx) {
  const { bridge, store } = ctx;

  const viewSections = {
    'video-understanding': document.querySelector('[data-view="video-understanding"]'),
    cases: document.querySelector('[data-view="cases"]'),
    'case-detail': document.querySelector('[data-view="case-detail"]'),
    history: document.querySelector('[data-view="history"]'),
    archived: document.querySelector('[data-view="archived"]'),
    'rule-management': document.querySelector('[data-view="rule-management"]'),
    settings: document.querySelector('[data-view="settings"]'),
    administration: document.querySelector('[data-view="administration"]'),
  };

  const sidebarEl = document.querySelector('[data-ds-sidebar]');

  const sidebarCollapseBtn = sidebarEl?.querySelector('[data-ds-sidebar-collapse]');

  const sidebarBrandBtn = sidebarEl?.querySelector('.ds-sidebar__brand');

  let sidebarAutoCollapsed = false;

  let sidebarAnimToken = 0;

  let sidebarAnimTimer = 0;

  const closeSidebarPopups = () => {
    sidebarEl?.querySelectorAll('ds-menu').forEach((menuRoot) => {
      menuRoot.hide?.();
    });
  };

  const syncSidebarCollapsedState = (collapsed, { animate = true } = {}) => {
    if (!sidebarEl) return;
    const next = Boolean(collapsed);
    const current = sidebarEl.dataset.collapsed === 'true';
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      || document.documentElement.dataset.reducedMotion === 'true';

    closeSidebarPopups();

    if (animate && !reduced && next !== current) {
      sidebarAnimToken += 1;
      const token = sidebarAnimToken;
      clearTimeout(sidebarAnimTimer);
      sidebarEl.dataset.animating = 'true';
      sidebarAnimTimer = window.setTimeout(() => {
        if (sidebarAnimToken === token) delete sidebarEl.dataset.animating;
      }, 280);
    } else if (!animate || reduced) {
      sidebarAnimToken += 1;
      clearTimeout(sidebarAnimTimer);
      delete sidebarEl.dataset.animating;
    }

    sidebarEl.dataset.collapsed = String(next);

    if (sidebarCollapseBtn) {
      const label = next ? 'Expand sidebar' : 'Collapse sidebar';
      sidebarCollapseBtn.setAttribute('aria-expanded', String(!next));
      sidebarCollapseBtn.setAttribute('aria-label', label);
      sidebarCollapseBtn.setAttribute('title', label);
    }

    if (sidebarBrandBtn) {
      sidebarBrandBtn.inert = next;
      sidebarBrandBtn.setAttribute('aria-hidden', String(next));
    }

    sidebarEl.querySelectorAll('.ds-nav__item, .ds-search-trigger, .ds-sidebar__account').forEach((item) => {
      if (next) {
        const tooltip = item.classList.contains('ds-search-trigger')
          ? 'Search (⌘K)'
          : item.querySelector('.ds-nav__label')?.textContent?.trim()
            || item.querySelector('.ds-sidebar__account-title')?.textContent?.trim()
            || item.getAttribute('aria-label')
            || '';
        if (tooltip) item.setAttribute('title', tooltip);
      } else {
        item.removeAttribute('title');
      }
    });
  };

  sidebarEl?.addEventListener('transitionend', (e) => {
    if (e.target === sidebarEl && e.propertyName === 'width') {
      clearTimeout(sidebarAnimTimer);
      delete sidebarEl.dataset.animating;
    }
  });

  const setSidebarCollapsed = (collapsed) => {
    syncSidebarCollapsedState(collapsed, { animate: true });
  };

  sidebarEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ds-sidebar-collapse]');
    if (!btn) return;
    e.stopPropagation();
    sidebarAutoCollapsed = false;
    setSidebarCollapsed(sidebarEl.dataset.collapsed !== 'true');
  }, true);

  syncSidebarCollapsedState(sidebarEl?.dataset.collapsed === 'true', { animate: false });

  const detailWorkspacesEl = document.querySelector('.ds-detail-workspaces');

  const splitResizerEl = document.querySelector('[data-ux-split-resizer]');

  const agentPanelEl = document.querySelector('[data-agent-panel]');

  const VIDEO_SPLIT_KEY = 'smt_ratio_video_panel_pct';

  const DEFAULT_VIDEO_PANEL_PCT = 48;

  const secondaryPanelEl = detailWorkspacesEl?.querySelector('.ds-detail-workspace--secondary');

  const getSplitBoundsPx = () => {
    const totalW = detailWorkspacesEl?.getBoundingClientRect().width || 0;
    if (!totalW) return { totalW: 0, minPx: 280, maxPx: 760 };
    const agentW = detailWorkspacesEl?.dataset.agentOpen === 'true'
      ? (agentPanelEl?.getBoundingClientRect().width || 340)
      : 0;
    const minPx = Math.min(totalW * 0.4, Math.max(280, totalW * 0.25));
    const maxPx = Math.max(minPx, Math.min(totalW * 0.65, totalW - agentW - 360));
    return { totalW, minPx, maxPx };
  };

  const applyVideoPanelPct = (rawPct, persist = false) => {
    if (!detailWorkspacesEl) return;
    const { totalW, minPx, maxPx } = getSplitBoundsPx();
    const minPct = totalW > 0 ? Math.max(25, (minPx / totalW) * 100) : 25;
    const maxPct = totalW > 0 ? Math.min(65, Math.max(minPct, (maxPx / totalW) * 100)) : 65;
    const pct = Math.max(minPct, Math.min(maxPct, Number(rawPct) || DEFAULT_VIDEO_PANEL_PCT));
    detailWorkspacesEl.style.setProperty('--video-panel-w', `${pct.toFixed(2)}%`);
    if (splitResizerEl) {
      splitResizerEl.setAttribute('aria-valuenow', String(Math.round(pct)));
    }
    if (typeof ctx.fn.syncReanalyseSheetPosition === 'function') {
      requestAnimationFrame(ctx.fn.syncReanalyseSheetPosition);
    }
    if (persist) {
      try { window.localStorage?.setItem(VIDEO_SPLIT_KEY, pct.toFixed(2)); } catch {}
    }
  };

  const resetVideoPanelWidth = () => {
    if (!detailWorkspacesEl) return;
    detailWorkspacesEl.style.removeProperty('--video-panel-w');
    try { window.localStorage?.removeItem(VIDEO_SPLIT_KEY); } catch {}
    const totalW = detailWorkspacesEl.getBoundingClientRect().width || 0;
    if (splitResizerEl && secondaryPanelEl && totalW > 0) {
      const resetPct = Math.round((secondaryPanelEl.getBoundingClientRect().width / totalW) * 100);
      splitResizerEl.setAttribute('aria-valuenow', String(resetPct));
    }
    if (typeof ctx.fn.syncReanalyseSheetPosition === 'function') {
      requestAnimationFrame(ctx.fn.syncReanalyseSheetPosition);
    }
  };

  try {
    const savedPct = parseFloat(window.localStorage?.getItem(VIDEO_SPLIT_KEY) || '');
    if (Number.isFinite(savedPct)) applyVideoPanelPct(savedPct, false);
  } catch {}

  if (splitResizerEl && detailWorkspacesEl) {
    let draggingSplit = false;
    let splitMoveRaf = 0;
    let pendingClientX = 0;

    const updateFromClientX = (clientX, persist = false) => {
      const rect = detailWorkspacesEl.getBoundingClientRect();
      if (rect.width) applyVideoPanelPct(((clientX - rect.left) / rect.width) * 100, persist);
    };

    splitResizerEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      draggingSplit = true;
      detailWorkspacesEl.dataset.resizing = 'true';
      splitResizerEl.dataset.dragging = 'true';
      splitResizerEl.setPointerCapture?.(e.pointerId);
      updateFromClientX(e.clientX, false);
    });

    splitResizerEl.addEventListener('pointermove', (e) => {
      if (!draggingSplit) return;
      pendingClientX = e.clientX;
      if (!splitMoveRaf) {
        splitMoveRaf = requestAnimationFrame(() => {
          splitMoveRaf = 0;
          if (draggingSplit) updateFromClientX(pendingClientX, false);
        });
      }
    });

    const stopSplitDrag = (e, commit = true) => {
      if (!draggingSplit) return;
      draggingSplit = false;
      if (splitMoveRaf) {
        cancelAnimationFrame(splitMoveRaf);
        splitMoveRaf = 0;
      }
      delete detailWorkspacesEl.dataset.resizing;
      delete splitResizerEl.dataset.dragging;
      try {
        if (splitResizerEl.hasPointerCapture?.(e.pointerId)) {
          splitResizerEl.releasePointerCapture(e.pointerId);
        }
      } catch {}
      if (commit) updateFromClientX(e.clientX, true);
    };

    splitResizerEl.addEventListener('pointerup', (e) => stopSplitDrag(e, true));
    splitResizerEl.addEventListener('pointercancel', (e) => stopSplitDrag(e, false));

    splitResizerEl.addEventListener('dblclick', () => {
      resetVideoPanelWidth();
    });

    splitResizerEl.addEventListener('keydown', (e) => {
      const inlineW = detailWorkspacesEl.style.getPropertyValue('--video-panel-w').trim();
      const totalW = detailWorkspacesEl.getBoundingClientRect().width || 0;
      const measuredPct = (secondaryPanelEl && totalW > 0)
        ? (secondaryPanelEl.getBoundingClientRect().width / totalW) * 100
        : DEFAULT_VIDEO_PANEL_PCT;
      const curPct = inlineW.endsWith('%') ? (parseFloat(inlineW) || measuredPct) : measuredPct;
      const step = e.shiftKey ? 5 : 2;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        applyVideoPanelPct(curPct - step, true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        applyVideoPanelPct(curPct + step, true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        resetVideoPanelWidth();
      }
    });
  }

  const setActiveNavView = (navId) => {
    if (navId === 'administration' && store.demoRole === 'staff') {
      navId = 'home';
    }
    const prevNav = store.activeNav;
    store.activeNav = navId;
    window.SMT_RATIO_APP.activeNav = navId;
    const videoDetail = navId === 'video-detail';
    const isDetail = videoDetail || navId === 'case-detail';
    if (isDetail && !['video-detail', 'case-detail'].includes(prevNav)) {
      sidebarAutoCollapsed = sidebarEl?.dataset.collapsed !== 'true';
      if (sidebarAutoCollapsed) setSidebarCollapsed(true);
    } else if (!isDetail && sidebarAutoCollapsed) {
      sidebarAutoCollapsed = false;
      setSidebarCollapsed(false);
    }
    bridge.setVideoPlaying(false);
    if (navId !== 'case-detail') {
      ctx.fn.stopAutoRun?.(null, { silent: true });
      ctx.fn.hideCondThumbTip();
      ctx.fn.closeStep1ReanalyseSheet({ discardDraft: true });
      store.evidenceDraft = null;
      bridge.setTimelineDraftMode?.(false);
      bridge.setVideoFullView?.(false);
      bridge.stopCaseAnalysis();
      bridge.stopStep2Analysis?.();
      bridge.stopStep3Analysis?.();
    }

    if (videoDetail || prevNav === 'video-detail') ctx.fn.toggleVideoWorkbench(videoDetail);
    const view = videoDetail ? 'case-detail' : navId === 'home' ? 'cases' : navId;
    Object.entries(viewSections).forEach(([key, sec]) => {
      if (sec) sec.hidden = key !== view;
    });

    const activeNavTarget = videoDetail ? 'video-understanding' : navId === 'case-detail' ? 'home' : navId;
    sidebarEl?.querySelectorAll('a[data-nav-id]').forEach((link) => {
      const isCurrent = link.dataset.navId === activeNavTarget;
      link.classList.toggle('is-active', isCurrent);
      if (isCurrent) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    if (navId === 'settings' && prevNav !== 'settings') settings.refresh();
    if (navId === 'history') ctx.fn.renderGlobalHistoryView();
    if (navId === 'archived') ctx.fn.renderArchivedView();
    if (navId === 'rule-management') ctx.fn.renderRuleManagementView();
    if (navId === 'administration') ctx.fn.renderAdministrationView();
    store.agentScopeDetached = false;
    ctx.state.closeAgentHistoryMenu();
    if (videoDetail || navId === 'video-understanding') {
      bridge.setAgentPanelOpen(false);
      if (!videoDetail) ctx.fn.renderVideoUnderstandingList();
      return;
    }
    ctx.fn.syncAgentContextBar();
    ctx.state.syncAgentContextForView();
    ctx.fn.syncAgentWelcomePrompts(navId);
    bridge.syncAgentTriggers?.();
  };

  sidebarEl?.addEventListener('click', (e) => {
    const link = e.target.closest('a.ds-nav__item');
    if (!link) return;
    e.preventDefault();
    const navId = link.dataset.navId || 'home';
    setActiveNavView(navId);
  });

  document.querySelector('[data-action="back-to-cases"]')?.addEventListener('click', (e) => {
    e.preventDefault();
    setActiveNavView('home');
    ctx.fn.renderCaseQueueRows();
  });

  const settings = mountSettings(viewSections.settings, ctx, sidebarEl);
  sidebarEl.querySelector('[data-nav-id="settings"] .ds-nav__icon').innerHTML = ICON_SETTINGS;

  ctx.fn.viewSections = viewSections;
  ctx.fn.detailWorkspacesEl = detailWorkspacesEl;
  ctx.fn.setActiveNavView = setActiveNavView;
}
