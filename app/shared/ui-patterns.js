import { esc, renderRingMeterHtml } from './formatters.js';

export const renderFactConfidenceHtml = (confidence) => {
  const tone = confidence >= 90 ? 'success' : confidence >= 75 ? 'warning' : 'danger';
  return `<span class="ux-metric-meter">${renderRingMeterHtml(confidence, { tone, size: 'sm' })}<span class="ux-metric-meter__val ux-num">${esc(confidence)}%</span></span>`;
};

/** Shared empty-state anatomy. Callers own contextual copy and actions. */
export const renderEmptyStateHtml = ({
  className = 'ux-empty-card',
  icon = '',
  title = '',
  body = '',
  action = '',
  role = 'status',
} = {}) => `
  <div class="${esc(className)}"${role ? ` role="${esc(role)}"` : ''}>
    <div class="ds-platform-empty">
      ${icon ? `<div class="ds-platform-empty__icon" aria-hidden="true">${icon}</div>` : ''}
      ${title ? `<strong>${esc(title)}</strong>` : ''}
      ${body ? `<p>${esc(body)}</p>` : ''}
      ${action}
    </div>
  </div>
`;

/** Shared upload dropzone shell. Product copy and file handling remain caller-owned. */
export const renderUploadZoneHtml = ({
  className = 'ux-upload-zone',
  action = '',
  ariaLabel = 'Upload file',
  icon = '',
  title = 'Upload file',
  subtitle = '',
} = {}) => `
  <button type="button" class="${esc(className)}"${action ? ` data-ux-upload-action="${esc(action)}"` : ''} aria-label="${esc(ariaLabel)}">
    <span class="ux-upload-zone__title">${icon}<span>${esc(title)}</span></span>
    ${subtitle ? `<span class="ux-upload-zone__sub">${esc(subtitle)}</span>` : ''}
  </button>
`;

export const renderApplicabilityCriteriaHtml = (contentHtml, legendHtml = '') => `
  <div class="ux-as-basis">
    <div class="ux-as-basis__head">
      <span class="ux-as-detail__kicker">Applicability criteria</span>
      ${legendHtml}
    </div>
    <p class="ux-as-basis__prose">${contentHtml}</p>
  </div>
`;

/** Shared adjustment-card shell with explicit interactive/read-only variants. */
export const renderModifierCardHtml = ({
  factor,
  sideKey,
  partyLabel,
  signedLabel,
  badgesHtml = '',
  detailText = '',
  noteOpen = false,
  isClosed = false,
  readonly = false,
  statusBadge = '',
  detailsIcon = '',
} = {}) => {
  const id = esc(factor?.id || '');
  const title = esc(factor?.title || '');
  const status = esc(factor?.status || 'negotiating');
  const common = `class="ux-mcard ux-pattern-card-base" role="listitem" data-ux-factor="${id}" data-status="${status}" data-side="${esc(sideKey || '')}"`;
  if (readonly) {
    return `
      <div ${common} data-readonly="true">
        <div class="ux-mcard__top">
          <div class="ux-mcard__meta">
            <span class="ux-mcard__dot" aria-hidden="true"></span>
            <span class="ux-mcard__party">${esc(partyLabel || '')}</span>
            ${statusBadge}
          </div>
          <span class="ux-mcard__weight ux-num">${esc(signedLabel || '')}</span>
        </div>
        <div class="ux-mcard__title">${title}</div>
        <div class="ux-mcard__badges">${badgesHtml}</div>
        ${detailText ? `<p class="ux-s4-mcard-note">${esc(detailText)}</p>` : ''}
      </div>
    `;
  }
  return `
    <div ${common} tabindex="${isClosed ? '-1' : '0'}" data-nature="all">
      <div class="ux-mcard__top">
        <div class="ux-mcard__meta">
          <span class="ux-mcard__dot" aria-hidden="true"></span>
          <span class="ux-mcard__party">${esc(partyLabel || '')}</span>
          ${statusBadge}
        </div>
        <span class="ux-mcard__weight ux-num" data-ux-fdelta="${id}">${esc(signedLabel || '')}</span>
      </div>
      <div class="ux-mcard__title">${title}</div>
      <div class="ux-mcard__badges">${badgesHtml}</div>
      <div class="ux-mcard__foot">
        <ds-button variant="ghost" size="sm" class="ux-mcard__note-btn" data-ux-toggle-note="${id}" aria-expanded="${Boolean(noteOpen)}">${detailsIcon}<span class="ux-mcard__note-label">Details</span></ds-button>
      </div>
      <div class="ux-collapse ux-mcard__note-wrap" data-open="${Boolean(noteOpen)}" ${noteOpen ? '' : 'inert'}>
        <div class="ux-collapse__inner">
          <div class="ux-mcard__note-inner">
            <ds-textarea class="ux-mcard__note-input" autogrow rows="1" placeholder="Enter adjustment details..." aria-label="Adjustment details" data-ux-factor-note="${id}" value="${esc(detailText)}" ${isClosed ? 'disabled' : ''}></ds-textarea>
          </div>
        </div>
      </div>
    </div>
  `;
};


export const renderSuggestedScenariosHtml = (contentHtml) => `
  <div class="ux-scenario-featured" data-ux-scenario-featured="true">
    <div class="ux-scenario-featured__bar">
      <span class="ux-scenario-featured__label">
        <svg class="ux-scenario-featured__icon" width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 2l.539 2.392a5.39 5.39 0 0 0 4.07 4.07L22 9l-2.392.539a5.39 5.39 0 0 0-4.07 4.07L15 16l-.539-2.392a5.39 5.39 0 0 0-4.07-4.07L8 9l2.392-.539a5.39 5.39 0 0 0 4.07-4.07zM7 12l.385 1.708a3.85 3.85 0 0 0 2.907 2.907L12 17l-1.708.385a3.85 3.85 0 0 0-2.907 2.907L7 22l-.385-1.708a3.85 3.85 0 0 0-2.907-2.907L2 17l1.708-.385a3.85 3.85 0 0 0 2.907-2.907z" fill="currentColor"/></svg>
        <span>Suggested</span>
      </span>
    </div>
    ${contentHtml}
  </div>
`;

/** Shared single-choice control for Step 3 and Ratio Config. */
export const mountAdjustmentTypes = (group, { value = '', otherLabel = 'Other', onSelect } = {}) => {
  if (!group.childElementCount) group.innerHTML = `
    <button type="button" class="ux-mod-cat-btn" role="radio" aria-checked="false" data-ux-mod-cat="substantial"><span class="ux-mod-cat-dot ux-mod-cat-dot--substantial" aria-hidden="true"></span><span>Substantial</span></button>
    <button type="button" class="ux-mod-cat-btn" role="radio" aria-checked="false" data-ux-mod-cat="severe"><span class="ux-mod-cat-dot ux-mod-cat-dot--severe" aria-hidden="true"></span><span>Severe</span></button>
    <button type="button" class="ux-mod-cat-btn" role="radio" aria-checked="false" data-ux-mod-cat="independent"><span class="ux-mod-cat-dot ux-mod-cat-dot--independent" aria-hidden="true"></span><span>${esc(otherLabel)}</span></button>
  `;
  const buttons = [...group.querySelectorAll('[data-ux-mod-cat]')];
  const select = (key) => {
    buttons.forEach((button) => {
      const checked = button.dataset.uxModCat === key;
      button.setAttribute('aria-checked', String(checked));
      button.tabIndex = checked || (!key && button === buttons[0]) ? 0 : -1;
    });
  };
  select(value);
  buttons.forEach((button, index) => {
    button.onclick = () => {
      select(button.dataset.uxModCat);
      onSelect(button.dataset.uxModCat);
    };
    button.onkeydown = (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = buttons[(index + step + buttons.length) % buttons.length];
      next.click();
      next.focus();
    };
  });
  return () => select('');
};
