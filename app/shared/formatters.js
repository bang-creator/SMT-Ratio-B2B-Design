import { ACTIVITY_CATEGORY_BADGES } from '../data/constants.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../data/knia-catalog.js';
import { ICON_FILE_VIDEO } from '../data/icons.js';

export const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

export const nowStamp = () => {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `Today ${hh}:${mm}:${ss}`;
};

export const getActivityCategoryBadge = (type) => ACTIVITY_CATEGORY_BADGES[String(type || '').toUpperCase()] || 'default';

export const formatKniaScenarioPill = (c) => {
  if (c?.videoChart) return scenarioLabel(c.videoChart);
  const ch = c?.selectedChart
    ? KNIA_CHART_CATALOG.find((x) => x.code === c.selectedChart)
    : null;
  if (!ch) return 'Pending';
  return scenarioLabel(ch);
};

export const renderScenarioPillHtml = (c) => {
  const kniaPill = formatKniaScenarioPill(c);
  return `<ds-badge pill tone="default" class="ux-case-knia-pill"><span class="ux-case-knia-pill__text">${esc(kniaPill)}</span></ds-badge>`;
};

export const renderCaseScenarioCellHtml = (c, { title = '', kniaBadge = null } = {}) => `
  <div class="ux-case-scenario-cell">
    ${renderScenarioPillHtml(c)}
    <ds-tooltip class="ux-case-scenario-title-tooltip" when-truncated text="${esc(title)}" tabindex="0" aria-label="${esc(title)}">
      <span class="ux-case-scenario-cell__title">${esc(title)}</span>
    </ds-tooltip>
    ${kniaBadge ? `<ds-badge class="ux-case-knia-status-badge" pill tone="${esc(kniaBadge.tone)}">${esc(kniaBadge.label)}</ds-badge>` : ''}
  </div>
`;

export const renderBaseRatioCellHtml = (c, { cellClass = '', barClass = '', attrs = '' } = {}) => {
  const rawPct = c?.baseInsuredPct ?? c?.insuredPct;
  const ratioPct = Number.isFinite(Number(rawPct)) ? clampRatioUnit(rawPct) * 100 : 50;
  const ratio = c?.baseRatio || '';
  return `
    <div class="ds-ratio-cell${cellClass ? ` ${esc(cellClass)}` : ''}">
      ${renderSplitBarHtml({
        cls: `ds-progress-bar ux-ratio-bar--sm ux-as-split-track${barClass ? ` ${barClass}` : ''}`,
        role: 'progressbar',
        ariaLabel: `Base ratio ${ratio}`,
        valuenow: ratioPct,
        attrs,
      })}
      <span class="ds-ratio-cell__value">${esc(ratio)}</span>
    </div>
  `;
};

export const ASK_AI_BUTTON_HTML = '<ds-button variant="ai" pill class="ux-ask-ai-btn" data-action="open-agent-panel" aria-haspopup="dialog" aria-expanded="false" aria-controls="smt-agent-panel"><span>Ask AI</span></ds-button>';

export const renderVideoSlotMetaHtml = ({ hasFile, error, name, durationSec, sizeMb, showSize = true }) => {
    if (error) return `<span class="ux-video-slot__meta ux-video-slot__meta--error">${esc(error)}</span>`;
    if (!hasFile) return '';
    const metaText = showSize ? `${durationSec}s · ${sizeMb}MB` : `${durationSec}s`;
    return `
      <div class="ux-video-slot__file">
        <span class="ux-video-slot__file-icon" aria-hidden="true">${ICON_FILE_VIDEO}</span>
        <span class="ux-video-slot__file-name">${esc(name)}</span>
        <span class="ux-video-slot__file-size ux-num">${metaText}</span>
      </div>
    `;
  };

export const isReducedMotionPreferred = () => (
    document.documentElement.dataset.reducedMotion === 'true'
    || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );

export const bindZeroJumpTabStage = ({ tabsEl, stageEl, scrollEl }) => {
    if (!tabsEl || !stageEl || !scrollEl || tabsEl.dataset.uxZeroJumpBound === 'true') return;
    tabsEl.dataset.uxZeroJumpBound = 'true';
    let lockedScrollTop = null;

    const computeMinStageHeight = (targetScrollTop) => {
      if (targetScrollTop <= 0) return 0;
      const scrollRect = scrollEl.getBoundingClientRect();
      const stageRect = stageEl.getBoundingClientRect();
      const stageTopInContent = targetScrollTop + (stageRect.top - scrollRect.top);
      const stageBottomInContent = targetScrollTop + (stageRect.bottom - scrollRect.top);
      const tailBelowStage = Math.max(0, scrollEl.scrollHeight - stageBottomInContent);
      return Math.max(0, Math.ceil((targetScrollTop + scrollEl.clientHeight) - stageTopInContent - tailBelowStage));
    };

    const lockForCurrentScroll = () => {
      const curTop = scrollEl.scrollTop;
      if (curTop <= 0) {
        lockedScrollTop = null;
        stageEl.style.removeProperty('--ux-stage-min-h');
        return;
      }
      lockedScrollTop = curTop;
      const minH = computeMinStageHeight(curTop);
      if (minH > 0) stageEl.style.setProperty('--ux-stage-min-h', `${minH}px`);
      else stageEl.style.removeProperty('--ux-stage-min-h');
    };

    tabsEl.addEventListener('click', (e) => {
      if (e.target.closest('[role="tab"], ds-tab, ds-segmented')) lockForCurrentScroll();
    }, { capture: true });

    tabsEl.addEventListener('keydown', (e) => {
      if (!e.target.closest('[role="tab"]')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        lockForCurrentScroll();
      }
    }, { capture: true });

    const restoreLockedScroll = () => {
      if (lockedScrollTop === null) return;
      const target = lockedScrollTop;
      if (Math.abs(scrollEl.scrollTop - target) > 0.5) scrollEl.scrollTop = target;
      requestAnimationFrame(() => {
        if (!stageEl.isConnected || lockedScrollTop !== target) return;
        if (Math.abs(scrollEl.scrollTop - target) > 0.5) scrollEl.scrollTop = target;
      });
    };

    tabsEl.addEventListener('ds-tab-change', restoreLockedScroll);
    tabsEl.addEventListener('ds-change', restoreLockedScroll);

    const onScroll = () => {
      if (!stageEl.isConnected) {
        scrollEl.removeEventListener('scroll', onScroll);
        return;
      }
      if (lockedScrollTop === null) return;
      const curTop = scrollEl.scrollTop;
      if (curTop <= 0) {
        lockedScrollTop = null;
        stageEl.style.removeProperty('--ux-stage-min-h');
        return;
      }
      if (curTop < lockedScrollTop) {
        lockedScrollTop = curTop;
        const nextMin = computeMinStageHeight(curTop);
        if (nextMin > 0) stageEl.style.setProperty('--ux-stage-min-h', `${nextMin}px`);
        else stageEl.style.removeProperty('--ux-stage-min-h');
      }
    };

    scrollEl.addEventListener('scroll', onScroll, { passive: true });
  };

export const renderRingMeterHtml = (pct, { tone = 'success', size = 'sm' } = {}) => {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    return `
      <span class="ux-ring-meter ux-ring-meter--${esc(size)}" data-tone="${esc(tone)}"${clamped <= 0 ? ' data-empty="true"' : ''} aria-hidden="true">
        <svg class="ux-ring-meter__svg" viewBox="0 0 20 20" width="18" height="18" fill="none">
          <circle class="ux-ring-meter__track" cx="10" cy="10" r="7.5" />
          <circle class="ux-ring-meter__arc" cx="10" cy="10" r="7.5" pathLength="100" stroke-dasharray="${clamped} 100" transform="rotate(-90 10 10)" />
        </svg>
      </span>
    `;
  };

export const clampRatioUnit = (pct) => Math.max(0, Math.min(100, Number(pct) || 0)) / 100;

export const renderScenarioSplitHtml = (chart, {
  a = chart.insuredFault, b = chart.counterpartyFault, barOptions, parties = 'roles',
} = {}) => `
  <div class="ux-split-header">
    <div class="ux-split-side">
      <span class="ux-split-side__num">${esc(a)}%</span>
    </div>
    <div class="ux-split-side ux-split-side--right">
      <span class="ux-split-side__num">${esc(b)}%</span>
    </div>
  </div>
  ${renderSplitBarHtml(barOptions)}
  ${parties === 'none' ? '' : `<div class="ux-heading-block__parties">
    <span class="ux-heading-block__party">
      <span class="ux-as-dot ux-as-dot--a" aria-hidden="true"></span>
      <span class="ux-heading-block__party-key">A</span>
      ${parties === 'roles' ? `<span>${esc(chart.partyARole || 'Insured')}</span>` : ''}
    </span>
    <span class="ux-heading-block__party">
      <span class="ux-heading-block__party-key">B</span>
      ${parties === 'roles' ? `<span>${esc(chart.partyBRole || 'Counterparty')}</span>` : ''}
      <span class="ux-as-dot ux-as-dot--b" aria-hidden="true"></span>
    </span>
  </div>`}
`;

export const renderSplitBarHtml = ({
    cls = 'ux-as-split-track',
    attrs = '',
    baseTick = false,
    baseShifted = false,
    deltaHighlight = false,
    deltaDir = 'none',
    role = '',
    ariaLabel = '',
    valuenow = null,
  } = {}) => {
    const ariaAttrs = role
      ? ` role="${role}" aria-label="${esc(ariaLabel)}" aria-valuenow="${esc(valuenow)}" aria-valuemin="0" aria-valuemax="100"`
      : ' aria-hidden="true"';
    return `
      <div class="ux-ratio-bar ${cls}"${ariaAttrs}${attrs ? ` ${attrs}` : ''}>
        <span class="ux-ratio-bar__clip" aria-hidden="true">
          <span class="ux-ratio-bar__seg ux-ratio-bar__seg--a"></span>
          <span class="ux-ratio-bar__seg ux-ratio-bar__seg--b"></span>
        </span>
        ${deltaHighlight ? `<span class="ux-split-bar__delta" data-ux-s4-delta data-dir="${esc(deltaDir)}" aria-hidden="true"></span>` : ''}
        ${baseTick ? `<span class="ux-split-bar__base" data-ux-tug-base data-shifted="${baseShifted}" aria-hidden="true"></span>` : ''}
      </div>
    `;
  };

export const renderMiniSplitSvg = (ourPct) => {
    const aPct = Math.max(0, Math.min(100, Number(ourPct) || 0));
    const bPct = 100 - aPct;
    const gap = aPct > 0 && bPct > 0 ? 3 : 0;
    const minSeg = 8;
    let splitX = aPct;
    if (aPct > 0 && bPct > 0) {
      splitX = Math.max(minSeg + gap / 2, Math.min(100 - minSeg - gap / 2, splitX));
    }
    const aW = aPct > 0 ? +Math.max(0, splitX - gap / 2).toFixed(2) : 0;
    const bX = +Math.min(100, splitX + gap / 2).toFixed(2);
    const bW = bPct > 0 ? +Math.max(0, 100 - bX).toFixed(2) : 0;
    return `
      <svg class="ux-mini-split" viewBox="0 0 100 10" width="50" height="8" fill="none" aria-hidden="true">
        ${aW > 0 ? `<rect class="ux-mini-split__a" x="0" y="1" width="${aW}" height="8" rx="4" />` : ''}
        ${bW > 0 ? `<rect class="ux-mini-split__b" x="${bX}" y="1" width="${bW}" height="8" rx="4" />` : ''}
      </svg>
    `;
  };

export const isCounterpartyMod = (f) => f?.side === 'counterparty' || f?.side === 'our';

export const formatAddPct = (delta) => `+${Math.abs(Number(delta) || 0)}%`;

export const modifierPartyLabel = (f, withCode = false) => (
    isCounterpartyMod(f)
      ? (withCode ? 'Counterparty (B)' : 'Counterparty')
      : (withCode ? 'Insured (A)' : 'Insured')
  );

export const renderDeltaBarSvg = (delta, isOppAdd) => {
    const oppAdd = typeof isOppAdd === 'boolean' ? isOppAdd : isOppAdd === 'counterparty' || isOppAdd === 'our';
    const weight = Math.abs(Number(delta) || 0);
    const len = weight > 0 ? Math.max(8, Math.round((Math.min(40, weight) / 40) * 56)) : 0;
    return `
      <svg class="ux-delta-bar" viewBox="0 0 60 8" width="52" height="8" fill="none" aria-hidden="true">
        <rect class="ux-delta-bar__track" x="2" y="2" width="56" height="4" rx="2" />
        ${len > 0 ? `<rect class="${oppAdd ? 'ux-delta-bar__fill--counterparty' : 'ux-delta-bar__fill--insured'}" x="2" y="2" width="${len}" height="4" rx="2" />` : ''}
      </svg>
    `;
  };

export const isSituationalFactor = (f) => f?.group === 'Situational' || f?.group === 'Scenario';

export const formatSecMMSS = (sec) => {
    const clamped = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(clamped / 60);
    const rem = clamped - mins * 60;
    const whole = Math.floor(rem);
    const tenths = Math.round((rem - whole) * 10);
    const adjWhole = tenths === 10 ? whole + 1 : whole;
    const adjTenths = tenths === 10 ? 0 : tenths;
    return `${String(mins).padStart(2, '0')}:${String(adjWhole).padStart(2, '0')}.${adjTenths}`;
  };

export const formatSecShort = (sec) => formatSecMMSS(sec).replace(/^00:/, '0:');

export const animatePushDrawer = ({
  workspaceEl,
  panelEl,
  open,
  immediate = false,
  animState,
  focusOnOpen = null,
  restoreFocusOnClose = null,
  onAfterClose = null,
}) => {
  if (!panelEl) return;
  const nextOpen = Boolean(open);
  const token = animState ? ++animState.token : 0;
  const isCompact = window.innerWidth <= 900;
  const reduced = immediate || isReducedMotionPreferred() || isCompact || !workspaceEl;

  if (animState?.panelAnim) {
    animState.panelAnim.cancel();
    animState.panelAnim = null;
  }

  if (reduced) {
    if (workspaceEl) {
      delete workspaceEl.dataset.panelAnimating;
      workspaceEl.dataset.panelOpen = String(nextOpen);
      workspaceEl.dataset.detailOpen = String(nextOpen);
    }
    panelEl.dataset.open = String(nextOpen);
    panelEl.hidden = !nextOpen;
    if (nextOpen) {
      focusOnOpen?.focus?.({ preventScroll: true });
    } else {
      onAfterClose?.();
      if (document.activeElement && panelEl.contains(document.activeElement)) {
        restoreFocusOnClose?.()?.focus?.({ preventScroll: true });
      }
    }
    return;
  }

  const prevPanelRect = !panelEl.hidden ? panelEl.getBoundingClientRect() : null;
  panelEl.hidden = false;
  panelEl.dataset.open = String(nextOpen);

  if (workspaceEl) {
    workspaceEl.dataset.panelOpen = String(nextOpen);
    workspaceEl.dataset.detailOpen = String(nextOpen);
    workspaceEl.dataset.panelAnimating = nextOpen ? 'open' : 'close';
  }

  const wsRect = workspaceEl ? workspaceEl.getBoundingClientRect() : { right: window.innerWidth };
  const finalPanelRect = panelEl.getBoundingClientRect();
  const edgeGap = Math.max(0, wsRect.right - finalPanelRect.right);
  const panelWidth = (finalPanelRect.width || 492) + edgeGap;

  const fromPanelX = nextOpen
    ? (prevPanelRect ? Math.max(0, prevPanelRect.left - finalPanelRect.left) : panelWidth)
    : (prevPanelRect ? Math.max(0, prevPanelRect.left - finalPanelRect.left) : 0);
  const toPanelX = nextOpen ? 0 : panelWidth;

  const duration = nextOpen ? 220 : 190;
  const easing = 'cubic-bezier(0.16, 1, 0.3, 1)';

  if (typeof panelEl.animate !== 'function') {
    if (workspaceEl) delete workspaceEl.dataset.panelAnimating;
    if (!nextOpen) {
      panelEl.hidden = true;
      onAfterClose?.();
    }
    return;
  }

  const anim = panelEl.animate([
    { transform: `translate3d(${fromPanelX}px, 0, 0)`, opacity: nextOpen && !prevPanelRect ? 0.94 : 1 },
    { transform: `translate3d(${toPanelX}px, 0, 0)`, opacity: nextOpen ? 1 : 0.96 },
  ], { duration, easing });

  if (animState) animState.panelAnim = anim;

  anim.finished.then(() => {
    if (animState && token !== animState.token) return;
    if (animState) animState.panelAnim = null;
    if (workspaceEl) delete workspaceEl.dataset.panelAnimating;
    if (!nextOpen) {
      panelEl.hidden = true;
      onAfterClose?.();
      if (document.activeElement && panelEl.contains(document.activeElement)) {
        restoreFocusOnClose?.()?.focus?.({ preventScroll: true });
      }
    } else {
      focusOnOpen?.focus?.({ preventScroll: true });
    }
  }).catch(() => {});
};
