import { isAnalysing, analysisPresence, warnIfBusy } from './analysis-presence.js';
import { KNIA_CHART_CATALOG, getSimilarResolvedCases, scenarioLabel } from '../../data/knia-catalog.js';
import {
  clampRatioUnit,
  esc,
  nowStamp,
  renderScenarioSplitHtml,
} from '../../shared/formatters.js';
import {
  ICON_ARROW_RIGHT,
  ICON_CLOCK_SM,
  ICON_EDIT_SM,
  ICON_INFO_CIRCLE,
  ICON_PLUS,
  ICON_REFERENCE_STMT,
  ICON_TRASH_SM,
} from '../../data/icons.js';
import { renderFactConfidenceHtml } from '../../shared/ui-patterns.js';
import { PARTY_STATEMENT_ROLES } from '../../data/constants.js';
import { getPartyRoleLabel, normalizePartyStatements } from '../../shared/party-statements.js';
import {
  buildCaseFacts,
  caseHasVideo,
  getFactActiveOption,
  getFactResolution,
  getManualFactsList,
  getSelectedFacts,
  getSelectedStatementsFromFacts,
  getSelectedVideoEvidenceFromFacts,
  getVideoEvidenceList,
  isFactResolved,
  isFactSelected,
  setFactResolution,
} from '../../shared/case-facts.js';
import { buildStep2OverlayPlan } from '../analysing/video-overlay.js';

export function scenarioHeadingHtml(ctx, chart, actionHtml = '', negotiationHtml = '') {
  return `
    <section class="ux-heading-block ux-heading-block--s2${negotiationHtml ? ' ux-tug-card' : ''}" aria-label="${negotiationHtml ? 'Negotiated fault split' : 'Scenario conclusion to corroborate'}">
      <div class="ux-heading-block__head">
        <span class="ux-heading-block__kicker ux-num"><span class="ux-heading-block__scenario">${esc(scenarioLabel(chart))}</span> · ${esc(chart.title)}</span>
        ${actionHtml}
      </div>
      <div class="ux-heading-block__hero">
        <div class="ux-heading-block__thumb${negotiationHtml ? ' ux-s4-ratio-hero__thumb' : ''}" data-ux-s2-sim-stage>
          ${ctx.fn.buildScenarioSimulationSvg(chart, { animated: true })}
          <ds-button variant="ghost" size="xs" icon-only class="ux-heading-block__replay" data-ux-s2-replay-sim aria-label="Replay simulation" title="Replay">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
            </svg>
          </ds-button>
        </div>
        <div class="ux-heading-block__summary">
          ${negotiationHtml || renderScenarioSplitHtml(chart)}
        </div>
      </div>
    </section>
  `;
}

export function bindScenarioHeading(ctx, root, chart) {
  root.querySelector('.ux-heading-block--s2 .ux-as-split-track')?.style.setProperty('--ratio-a', String(clampRatioUnit(chart.insuredFault)));
  ctx.fn.mountScenarioSimulations(root);

  root.querySelector('[data-ux-s2-replay-sim]')?.addEventListener('click', () => {
    const svg = root.querySelector('[data-ux-s2-sim-stage] svg');
    if (svg) ctx.fn.playScenarioSimulation(svg, { force: true });
  });

  root.querySelector('[data-ux-s2-sim-stage]')?.addEventListener('click', (e) => {
    if (e.target.closest('[data-ux-s2-replay-sim]')) return;
    const svg = root.querySelector('[data-ux-s2-sim-stage] svg');
    if (svg) ctx.fn.playScenarioSimulation(svg, { force: true });
  });
}

export function bindEvidenceExpansion(supportingPanel, chart, uiState) {
  const toggleFactCardInPlace = (cardEl) => {
    if (!cardEl) return;
    const factId = cardEl.dataset.uxFactId;
    if (!factId) return;
    const factKey = `${chart.code}:${factId}`;
    const collapseEl = cardEl.querySelector(':scope > .ux-collapse');
    const expandBtn = cardEl.querySelector('[data-ux-fact-expand]');
    const nextExpanded = !(cardEl.dataset.expanded === 'true');
    uiState.expandedOverrideByFact.set(factKey, nextExpanded);
    cardEl.dataset.expanded = String(nextExpanded);
    expandBtn?.setAttribute('aria-expanded', String(nextExpanded));
    if (collapseEl) {
      collapseEl.dataset.open = String(nextExpanded);
      collapseEl.inert = !nextExpanded;
    }
  };

  supportingPanel.querySelectorAll('.ux-fact-card > .ux-ev-item__head').forEach((headEl) => {
    headEl.addEventListener('click', (e) => {
      if (e.target.closest('.ux-ev-item__check, ds-checkbox, ds-button')) return;
      toggleFactCardInPlace(headEl.closest('.ux-fact-card'));
    });
  });
}

export function createEvidenceCards(ctx, c, chart, uiState, videoEvList) {
  const { store } = ctx;
  const isReadOnly = ctx.fn.isViewOnly(c);
  const hasVid = caseHasVideo(c);
  const renderVideoMediaHtml = (ev, idx) => {
    if (!ev || ev.type === 'text' || !hasVid) return '';
    const evId = ev.id || idx;
    const evKey = ctx.fn.getEvidenceTagKey(chart, ev, idx);
    const hasMultiMoments = (ev.type === 'range' && Array.isArray(ev.keyframes) && ev.keyframes.length > 0)
      || (ev.type !== 'range' && ev.time);
    return `
      ${ev.type === 'range' ? `
        <div class="ux-ev-item__tags">
          ${ctx.fn.renderCueTrackHtml(chart, ev, idx)}
        </div>
      ` : (Array.isArray(ev.moments) && ev.moments.length > 0 ? `
        <div class="ux-ev-item__tags">
          ${ev.moments.map((m, mIdx) => {
            const mMaster = Number.isFinite(m.masterSec) ? m.masterSec : (ctx.fn.parseTimeSec(m.time || ev.time) + ctx.bridge.timing.frontStartSec);
            const mCam = ctx.fn.getCamShortName(m.cam || ev.cam || 1);
            const mLabel = `${mCam} · ${ctx.fn.formatMasterShort(mMaster)}`;
            const pillKey = `${evKey}:m${mIdx}`;
            const isPillActive = !store.activeTimelineRange && store.activeConditionTarget?.key === pillKey;
            return `<button type="button" class="ux-ev-tag" data-ux-ev-moment-jump="${esc(evId)}" data-ux-ev-moment-idx="${mIdx}" data-ux-ev-tag-key="${esc(pillKey)}" data-active="${isPillActive}" aria-label="Jump to ${esc(mLabel)}">${ICON_CLOCK_SM}<span class="ux-num">${esc(mLabel)}</span></button>`;
          }).join('')}
        </div>
      ` : '')}
      ${hasMultiMoments && !ev.hideFrames ? ctx.fn.renderEvidenceKeyframeStackHtml(c, chart, ev, idx) : ''}
    `;
  };

  const renderSourceRowHtml = (src, evIdx = 0, { hideVideoConf = false, fact = null } = {}) => {
    if (src.kind === 'video') {
      const showConf = !hideVideoConf && typeof src.conf === 'number';
      const canEditVideo = Boolean(!ctx.fn.isViewOnly(c) && src.videoEv);
      return `
        <div class="ux-fact-source ux-fact-source--video" data-video-id="${esc(src.videoEv?.id || '')}">
          <div class="ux-fact-source__head">
            <span class="ux-fact-source__kicker">
              <span class="ux-fact-source__dot" data-kind="video" aria-hidden="true"></span>
              <span class="ux-fact-source__title">${esc(src.title || 'Video observation')}</span>
              <ds-badge pill tone="default" class="ux-fact-source__party-badge">Video</ds-badge>
            </span>
            ${(showConf || canEditVideo) ? `
              <span class="ux-fact-source__aside">
                ${showConf ? `<span class="ux-fact-source__conf ux-num">${esc(src.conf)}% AI conf</span>` : ''}
                ${canEditVideo ? `<ds-button variant="ghost" size="sm" icon-only class="ux-ev-item__edit-btn" data-ux-fact-edit="${esc(fact?.id || '')}" data-ux-ev-id="${esc(src.videoEv.id)}" aria-label="Edit video evidence" title="Edit">${ICON_EDIT_SM}</ds-button>` : ''}
              </span>
            ` : ''}
          </div>
          <p class="ux-fact-source__text">${esc(src.text)}</p>
          ${src.videoEv ? renderVideoMediaHtml(src.videoEv, evIdx) : ''}
        </div>
      `;
    }
    if (src.kind === 'manual') {
      const canModifyManual = Boolean(!ctx.fn.isViewOnly(c) && (fact?.manual || src.entry));
      return `
        <div class="ux-fact-source ux-fact-source--manual" data-manual-id="${esc(src.entry?.id || '')}">
          <div class="ux-fact-source__head">
            <span class="ux-fact-source__kicker">
              <span class="ux-fact-source__dot" data-party="adjuster" aria-hidden="true"></span>
              <span class="ux-fact-source__title">${esc(src.title || 'Manual note')}</span>
              ${src.sourceLabel ? `<ds-badge pill tone="default" class="ux-fact-source__party-badge">${esc(src.sourceLabel)}</ds-badge>` : ''}
            </span>
            ${canModifyManual ? `
              <span class="ux-fact-source__aside">
                <ds-button variant="ghost" size="sm" icon-only class="ux-ev-item__edit-btn" data-ux-fact-edit="${esc(fact.id)}" aria-label="Edit ${esc(fact.title)}" title="Edit">${ICON_EDIT_SM}</ds-button>
                <ds-button variant="ghost" size="sm" icon-only class="ux-ev-item__edit-btn" data-ux-fact-delete="${esc(fact.id)}" aria-label="Remove ${esc(fact.title)}" title="Remove">${ICON_TRASH_SM}</ds-button>
              </span>
            ` : ''}
          </div>
          ${src.text ? `<p class="ux-fact-source__text">${esc(src.text)}</p>` : ''}
          ${src.videoEv ? renderVideoMediaHtml(src.videoEv, evIdx) : ''}
        </div>
      `;
    }
    if (src.kind === 'report') {
      return `
        <div class="ux-fact-source ux-fact-source--report">
          <div class="ux-fact-source__head">
            <span class="ux-fact-source__kicker">
              <span class="ux-fact-source__dot" data-kind="report" aria-hidden="true"></span>
              <span class="ux-fact-source__title">${esc(src.title || src.section || 'Field report')}</span>
              <ds-badge pill tone="default" class="ux-fact-source__party-badge">Field report</ds-badge>
            </span>
          </div>
          <p class="ux-fact-source__text">${esc(src.text)}</p>
        </div>
      `;
    }
    return `
      <div class="ux-fact-source ux-fact-source--statement" data-party="${esc(src.party || 'insured')}">
        <div class="ux-fact-source__head">
          <span class="ux-fact-source__kicker">
            <span class="ux-fact-source__dot" data-party="${esc(src.party || 'insured')}" aria-hidden="true"></span>
            <span class="ux-fact-source__title">${esc(src.title || src.roleLabel)}</span>
            <ds-badge pill tone="default" class="ux-fact-source__party-badge">${esc(src.sourceLabel || src.roleLabel)}</ds-badge>
          </span>
          ${!ctx.fn.isViewOnly(c) ? `
            <span class="ux-fact-source__aside">
              <ds-button variant="ghost" size="sm" icon-only class="ux-ev-item__edit-btn" data-ux-stmt-edit="${esc(src.id)}" data-ux-fact-id="${esc(fact?.id || '')}" aria-label="Edit ${esc(src.roleLabel)} statement" title="Edit">${ICON_EDIT_SM}</ds-button>
            </span>
          ` : ''}
        </div>
        <p class="ux-fact-source__text">${esc(src.text)}</p>
      </div>
    `;
  };

  const renderOptionExtraHtml = (fact, opt, { isEditingOverride, isSavedOverride, draftReason, resolution }) => {
    if (isEditingOverride) {
      return `
        <div class="ux-fact-override-box" data-ux-fact-override-box="${esc(fact.id)}">
          <span class="ux-fact-override-box__kicker">${ICON_INFO_CIRCLE}<span>Basis required to override video</span></span>
          <ds-textarea rows="2" autogrow placeholder="Record source and reason..." data-ux-fact-override-reason="${esc(fact.id)}" value="${esc(draftReason || '')}"></ds-textarea>
          <div class="ux-fact-override-box__foot">
            <div class="ux-fact-override-box__actions">
              <ds-button variant="secondary" data-ux-fact-override-cancel="${esc(fact.id)}">Cancel</ds-button>
              <ds-button variant="primary" data-ux-fact-override-confirm="${esc(fact.id)}" data-opt-id="${esc(opt.id)}" ${String(draftReason || '').trim() ? '' : 'disabled'}>Confirm choice</ds-button>
            </div>
          </div>
        </div>
      `;
    }
    if (isSavedOverride) {
      return `
        <div class="ux-fact-basis-strip">
          <div class="ux-fact-basis-strip__head">
            <span class="ux-fact-basis-strip__label">Adjuster basis</span>
            ${isReadOnly ? '' : `<ds-button variant="ghost" data-ux-fact-edit-basis="${esc(fact.id)}" data-opt-id="${esc(opt.id)}">Edit</ds-button>`}
          </div>
          <p class="ux-fact-basis-strip__text">${esc(resolution.reason)}</p>
        </div>
      `;
    }
    return '';
  };

  const getOptionExtraState = (fact, opt, pending, resolution) => {
    const isEditingOverride = Boolean(opt.overridesVideo && pending && pending.optionId === opt.id);
    const isSavedOverride = Boolean(opt.overridesVideo && !isEditingOverride && resolution?.optionId === opt.id && resolution?.reason);
    const draftReason = pending && pending.optionId === opt.id
      ? pending.reason
      : (resolution?.optionId === opt.id ? resolution.reason : '');
    const extraMode = isEditingOverride ? 'edit' : (isSavedOverride ? 'saved' : 'none');
    const extraKey = isSavedOverride ? String(resolution.reason || '') : (isEditingOverride ? String(draftReason || '') : '');
    return { isEditingOverride, isSavedOverride, draftReason, resolution, extraMode, extraKey };
  };

  const renderFactCardHtml = (fact, factIdx) => {
    const factKey = `${chart.code}:${fact.id}`;
    const isResolved = isFactResolved(c, chart.code, fact);
    const pending = isReadOnly ? null : (uiState.pendingOverrideByFact.get(factKey) || null);
    const resolution = getFactResolution(c, chart.code, fact.id);
    const activeOption = getFactActiveOption(c, chart.code, fact);
    const isSelected = fact.hasConflict ? Boolean(c.selectedFactMap?.[factKey]) : isFactSelected(c, chart.code, fact);
    const needsResolve = fact.hasConflict;
    const gated = fact.hasConflict && !isResolved;
    const evIdx = fact.rawVideoEv
      ? Math.max(0, videoEvList.findIndex((x) => x.id === fact.rawVideoEv.id))
      : factIdx;

    // Header status badge: Matched (green), Unmatched (yellow — stays Unmatched regardless of chosen option), Unknown (default)
    let statusBadgeHtml = '';
    if (fact.needsReview) {
      statusBadgeHtml = '<ds-badge pill tone="yellow">Need review</ds-badge>';
    } else if (fact.hasConflict || fact.status === 'unmatched') {
      statusBadgeHtml = '<ds-badge pill tone="yellow">Unmatched</ds-badge>';
    } else if (fact.status === 'matched') {
      statusBadgeHtml = '<ds-badge pill tone="green">Matched</ds-badge>';
    } else if (fact.readingLabel) {
      statusBadgeHtml = `<ds-badge pill tone="default">${esc(fact.readingLabel)}</ds-badge>`;
    } else if (fact.status === 'unknown') {
      statusBadgeHtml = '<ds-badge pill tone="default">Unknown</ds-badge>';
    }

    // Header AI confidence ring: shown on AI-extracted facts (matched, unmatched, or unknown), ordered before status badge
    const headerConf = !fact.manual
      ? (typeof fact.conf === 'number' ? fact.conf : (typeof activeOption?.conf === 'number' ? activeOption.conf : null))
      : null;
    const showHeaderConf = typeof headerConf === 'number';
    const headerConfHtml = showHeaderConf ? renderFactConfidenceHtml(headerConf) : '';

    let bodyHtml = '';
    if (fact.hasConflict) {
      const currentPickId = pending?.optionId || resolution?.optionId || '';
      bodyHtml = `
        <div class="ux-fact-resolve">
          <div class="ux-fact-resolve__bar" data-ux-fact-prompt-bar ${!isSelected || isResolved || pending || isReadOnly ? 'hidden' : ''}>
            <span class="ux-fact-card__prompt" data-ux-fact-prompt>Select an option to include this fact</span>
          </div>
          <div class="ux-fact-options" role="radiogroup" aria-label="Conflicting options for ${esc(fact.title)}">
            ${fact.options.map((opt) => {
              const isPicked = currentPickId === opt.id;
              const extraState = getOptionExtraState(fact, opt, pending, resolution);
              return `
                <div class="ux-fact-option" data-ux-fact-option="${esc(opt.id)}" data-ux-fact-id="${esc(fact.id)}" data-selected="${isPicked}">
                  <div class="ux-fact-option__head">
                    <span class="ux-fact-option__pick">
                      <ds-radio value="${esc(opt.id)}" data-ux-fact-radio="${esc(fact.id)}" data-opt-id="${esc(opt.id)}" ${isPicked ? 'checked' : ''} ${isReadOnly ? 'disabled' : ''} aria-label="${esc(opt.label)}"></ds-radio>
                      <span class="ux-fact-option__label">${esc(opt.label)}</span>
                    </span>
                  </div>
                  <div class="ux-fact-option__sources">
                    ${opt.sources.map((src) => renderSourceRowHtml(src, evIdx, { fact, hideVideoConf: showHeaderConf })).join('')}
                  </div>
                  <div class="ux-fact-option__extra" data-ux-fact-opt-extra="${esc(opt.id)}" data-mode="${extraState.extraMode}" data-key="${esc(extraState.extraKey)}">${renderOptionExtraHtml(fact, opt, extraState)}</div>
                </div>
              `;
            }).join('')}
          </div>
          ${fact.extraSources?.length ? `<div class="ux-fact-source-list">${fact.extraSources.map(src => renderSourceRowHtml(src, evIdx, { fact })).join('')}</div>` : ''}
        </div>
      `;
    } else {
      const chosen = activeOption || fact.options[0];
      const sources = chosen?.sources || [];
      const allSources = [...sources.filter(s => s.kind === 'video'), ...sources.filter(s => s.kind !== 'video')];

      bodyHtml = `
        <div class="ux-fact-body">
          ${allSources.length ? `
            <div class="ux-fact-source-list">
              ${allSources.map((src) => renderSourceRowHtml(src, evIdx, { fact, hideVideoConf: showHeaderConf })).join('')}
            </div>
          ` : ''}
          ${fact.unknownNote && (fact.status === 'unknown' || c.videoChart) ? `
            <p class="ux-fact-unknown-note">${ICON_INFO_CIRCLE}<span>${esc(fact.unknownNote)}</span></p>
          ` : ''}
          ${fact.empty && !isReadOnly ? `<ds-button variant="secondary" data-add-to-fact>${ICON_PLUS}<span>Add evidence</span></ds-button>` : ''}
          ${fact.manual && fact.crossCheckNote ? `
            <p class="ux-fact-crosscheck-note">${ICON_INFO_CIRCLE}<span>${esc(fact.crossCheckNote)}</span></p>
          ` : ''}
        </div>
      `;
    }

    const defaultExpanded = fact.defaultExpanded ?? Boolean(fact.hasConflict);
    const isExpanded = uiState.expandedOverrideByFact.has(factKey)
      ? Boolean(uiState.expandedOverrideByFact.get(factKey))
      : defaultExpanded;

    // Source tag badge on single-source facts (Field report only; Video is redundant with the title context)
    const methodTones = { CV: 'blue', VLM: 'purple', Manual: 'orange' };
    const methodBadges = fact.methods?.map(method =>
      `<ds-badge tone="${methodTones[method]}">${esc(method)}</ds-badge>`).join('');
    const singleSourceBadge = !fact.hasConflict && fact.sourceTag && fact.sourceTag !== 'Both' && fact.sourceTag !== 'Manual' && fact.sourceTag !== 'Video'
      ? `<ds-badge pill tone="default">${esc(fact.sourceTag)}</ds-badge>`
      : '';

    return `
      <div class="ux-ev-item ux-fact-card ux-pattern-card-base" data-ux-fact-id="${esc(fact.id)}" data-empty="${Boolean(fact.empty)}" data-ux-ev-item-key="${fact.rawVideoEv ? esc(ctx.fn.getEvidenceTagKey(chart, fact.rawVideoEv, evIdx)) : ''}" data-selected="${isSelected}" data-gated="${gated}" data-needs-resolve="${needsResolve}" data-expanded="${isExpanded}">
        <div class="ux-ev-item__head">
          <span class="ux-ev-item__main">
            <ds-checkbox class="ux-ev-item__check" data-ux-fact-toggle="${esc(fact.id)}" data-gated="${gated}" ${isSelected ? 'checked' : ''} ${isReadOnly || fact.empty ? 'disabled' : ''} aria-label="Include ${esc(fact.title)}"></ds-checkbox>
            <span class="ux-ev-item__title">${esc(fact.title)}</span>
            ${methodBadges ? methodBadges : fact.manual ? '<ds-badge pill tone="default">Manual</ds-badge>' : singleSourceBadge}
          </span>
          <span class="ux-ev-item__actions">
            ${statusBadgeHtml}
            ${headerConfHtml}
            <button type="button" class="ux-fact-card__chevron-btn" data-ux-fact-expand="${esc(fact.id)}" aria-expanded="${isExpanded}" aria-label="Toggle details for ${esc(fact.title)}">
              <svg class="ux-fact-card__chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M6 8.99993L12 14.9999L18 8.99988" stroke="currentColor" stroke-width="1.5" stroke-miterlimit="16"/>
              </svg>
            </button>
          </span>
        </div>
        <div class="ux-collapse" data-open="${isExpanded}" ${isExpanded ? '' : 'inert'}>
          <div class="ux-collapse__inner">
            ${bodyHtml}
          </div>
        </div>
      </div>
    `;
  };
  function bindFactSelection(supportingPanel, facts, renderStep2Body) {
    const { logActivity } = ctx;
    const clearFactVideoHighlight = (fact) => {
      if (!fact?.rawVideoEv) return;
      const evKey = `ev:${chart.code}:${fact.rawVideoEv.id}`;
      if (store.activeTimelineRange?.key === evKey) {
        store.activeConditionTarget = null;
        ctx.fn.renderStageOverlay(null);
        ctx.fn.clearTimelineRangeFocus(c, false);
      } else if (store.activeConditionTarget?.key === evKey || store.activeStep2EvidenceTag?.key === evKey) {
        store.activeConditionTarget = null;
        store.activeStep2EvidenceTag = null;
        ctx.fn.renderStageOverlay(null);
      }
    };

    const bindOptionExtraEvents = (scopeEl, fact) => {
      if (!scopeEl) return;
      scopeEl.querySelectorAll('[data-ux-fact-override-reason]').forEach((taEl) => {
        const factId = taEl.dataset.uxFactOverrideReason;
        const factKey = `${chart.code}:${factId}`;
        const confirmBtn = scopeEl.querySelector(`[data-ux-fact-override-confirm="${CSS.escape(factId)}"]`);
        const syncReason = (val) => {
          const text = String(val ?? '');
          const entry = uiState.pendingOverrideByFact.get(factKey);
          if (entry) entry.reason = text;
          if (confirmBtn) confirmBtn.disabled = !text.trim();
        };
        if (confirmBtn) confirmBtn.disabled = !String(taEl.value ?? '').trim();
        taEl.addEventListener('input', () => syncReason(taEl.value));
        taEl.addEventListener('ds-input', (e) => syncReason(e.detail?.value ?? taEl.value));
      });

      scopeEl.querySelectorAll('[data-ux-fact-override-cancel]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const factId = btn.dataset.uxFactOverrideCancel;
          const factKey = `${chart.code}:${factId}`;
          uiState.pendingOverrideByFact.delete(factKey);
          const targetFact = fact || facts.find((f) => String(f.id) === String(factId));
          if (targetFact) syncConflictCardInPlace(targetFact);
        });
      });

      scopeEl.querySelectorAll('[data-ux-fact-override-confirm]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (isReadOnly) return;
          const factId = btn.dataset.uxFactOverrideConfirm;
          const optId = btn.dataset.optId;
          const targetFact = fact || facts.find((f) => String(f.id) === String(factId));
          const opt = targetFact?.options?.find((o) => String(o.id) === String(optId));
          if (!targetFact || !opt) return;
          const taEl = scopeEl.querySelector(`[data-ux-fact-override-reason="${CSS.escape(factId)}"]`);
          const reason = String(taEl?.value ?? uiState.pendingOverrideByFact.get(`${chart.code}:${factId}`)?.reason ?? '').trim();
          if (!reason) {
            btn.disabled = true;
            taEl?.focus?.({ preventScroll: true });
            return;
          }
          resolveAndSelectFactOption(targetFact, opt, reason);
        });
      });

      scopeEl.querySelectorAll('[data-ux-fact-edit-basis]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (isReadOnly) return;
          const factId = btn.dataset.uxFactEditBasis;
          const optId = btn.dataset.optId;
          const factKey = `${chart.code}:${factId}`;
          const prevRes = getFactResolution(c, chart.code, factId);
          uiState.pendingOverrideByFact.set(factKey, {
            optionId: optId,
            reason: prevRes?.reason || '',
          });
          const targetFact = fact || facts.find((f) => String(f.id) === String(factId));
          if (targetFact) syncConflictCardInPlace(targetFact, { focusOverride: true });
        });
      });
    };

    const syncConflictCardInPlace = (fact, { focusOverride = false } = {}) => {
      const cardEl = supportingPanel?.querySelector(`.ux-fact-card[data-ux-fact-id="${CSS.escape(String(fact.id))}"]`);
      if (!cardEl) {
        renderStep2Body(c, chart, false);
        return;
      }
      const factKey = `${chart.code}:${fact.id}`;
      const isResolved = isFactResolved(c, chart.code, fact);
      const pending = isReadOnly ? null : (uiState.pendingOverrideByFact.get(factKey) || null);
      const resolution = getFactResolution(c, chart.code, fact.id);
      const isSelected = fact.hasConflict ? Boolean(c.selectedFactMap?.[factKey]) : isFactSelected(c, chart.code, fact);
      const gated = fact.hasConflict && !isResolved;
      const currentPickId = pending?.optionId || resolution?.optionId || '';

      cardEl.dataset.selected = String(isSelected);
      cardEl.dataset.gated = String(gated);
      const chkEl = cardEl.querySelector(`[data-ux-fact-toggle="${CSS.escape(String(fact.id))}"]`);
      if (chkEl) {
        chkEl.checked = isSelected;
        chkEl.dataset.gated = String(gated);
      }
      delete cardEl.dataset.gateWarn;
      const promptBar = cardEl.querySelector('[data-ux-fact-prompt-bar]');
      if (promptBar) promptBar.hidden = !isSelected || isResolved || Boolean(pending) || isReadOnly;

      for (const opt of fact.options || []) {
        const isPicked = currentPickId === opt.id;
        const optEl = cardEl.querySelector(`.ux-fact-option[data-ux-fact-option="${CSS.escape(String(opt.id))}"]`);
        if (optEl) {
          optEl.dataset.selected = String(isPicked);
          const radioEl = optEl.querySelector('[data-ux-fact-radio]');
          if (radioEl) {
            if (Boolean(radioEl.checked) !== isPicked) radioEl.checked = isPicked;
            radioEl.toggleAttribute('checked', isPicked);
          }
          const extraEl = optEl.querySelector('[data-ux-fact-opt-extra]');
          if (extraEl) {
            const extraState = getOptionExtraState(fact, opt, pending, resolution);
            if (extraEl.dataset.mode !== extraState.extraMode || extraEl.dataset.key !== extraState.extraKey) {
              extraEl.dataset.mode = extraState.extraMode;
              extraEl.dataset.key = extraState.extraKey;
              extraEl.innerHTML = renderOptionExtraHtml(fact, opt, extraState);
              bindOptionExtraEvents(extraEl, fact);
            }
          }
        }
      }

      const nextSelectedCount = facts.filter((f) => isFactSelected(c, chart.code, f)).length;
      const tabCountBadge = ctx.fn.step2BodyEl.querySelector('[data-ux-s2-ev-count]');
      if (tabCountBadge) tabCountBadge.textContent = String(nextSelectedCount);

      ctx.fn.renderVideoTimeline(c);
      ctx.fn.renderFloatBar(c);
      ctx.fn.syncStepperUI?.(c);

      if (focusOverride) {
        requestAnimationFrame(() => {
          cardEl.querySelector(`[data-ux-fact-override-reason="${CSS.escape(String(fact.id))}"]`)?.focus?.({ preventScroll: true });
        });
      }
    };

    const resolveAndSelectFactOption = (fact, opt, reasonText = '') => {
      if (isReadOnly) return;
      if (ctx.fn.forkDraftIfConfirmed?.(c, 'Manual edit · Step 2', { invalidateFromStep: 2 }) === false) return;
      const factKey = `${chart.code}:${fact.id}`;
      setFactResolution(c, chart.code, fact.id, {
        optionId: opt.id,
        reason: reasonText,
        overridesVideo: Boolean(opt.overridesVideo),
        resolvedAt: nowStamp(),
      });
      if (!c.selectedFactMap) c.selectedFactMap = {};
      c.selectedFactMap[factKey] = true;
      uiState.pendingOverrideByFact.delete(factKey);
      c.step3AnalysedKey = null;
      if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;

      const logMsg = opt.overridesVideo
        ? `Resolved "${fact.title}" (${opt.label}, overriding video: ${reasonText})`
        : `Resolved "${fact.title}" (${opt.label})`;
      logActivity(c.id, 'ANALYSIS', logMsg, 'Adjuster');
      syncConflictCardInPlace(fact);
    };
    if (supportingPanel) {
      supportingPanel.querySelectorAll('.ux-ev-item__check').forEach((lbl) => {
        lbl.addEventListener('click', (e) => e.stopPropagation());
      });

      supportingPanel.querySelectorAll('[data-ux-fact-toggle]').forEach((inp) => {
        const cardEl = inp.closest('.ux-fact-card');
        inp.addEventListener('change', () => {
          if (ctx.fn.isViewOnly(c)) return;
          const factId = inp.dataset.uxFactToggle;
          const fact = facts.find((f) => String(f.id) === String(factId));
          if (!fact) return;
          const nextSelected = Boolean(inp.checked);
          const factKey = `${chart.code}:${fact.id}`;
          if (ctx.fn.forkDraftIfConfirmed?.(c, 'Manual edit · Step 2', { invalidateFromStep: 2 }) === false) return;
          c.selectedFactMap ??= {};
          c.selectedFactMap[factKey] = nextSelected;
          if (!nextSelected) uiState.pendingOverrideByFact.delete(factKey);
          if (fact.hasConflict && !isFactResolved(c, chart.code, fact)) {
            syncConflictCardInPlace(fact);
            if (!nextSelected) return;
            if (cardEl) {
              const promptBar = cardEl.querySelector('[data-ux-fact-prompt-bar]');
              if (promptBar) promptBar.hidden = false;
              if (cardEl.dataset.expanded !== 'true') {
                const factKey = `${chart.code}:${fact.id}`;
                const collapseEl = cardEl.querySelector(':scope > .ux-collapse');
                const expandBtn = cardEl.querySelector('[data-ux-fact-expand]');
                uiState.expandedOverrideByFact.set(factKey, true);
                cardEl.dataset.expanded = 'true';
                expandBtn?.setAttribute('aria-expanded', 'true');
                if (collapseEl) {
                  collapseEl.dataset.open = 'true';
                  collapseEl.inert = false;
                }
              }
              delete cardEl.dataset.gateWarn;
              void cardEl.offsetWidth;
              cardEl.dataset.gateWarn = 'true';
              cardEl.querySelector('ds-radio')?.focus?.();
            }
            return;
          }

          c.step3AnalysedKey = null;
          if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;

          if (!nextSelected) {
            clearFactVideoHighlight(fact);
            logActivity(c.id, 'ANALYSIS', `Excluded case fact: ${fact.title}`, 'Adjuster');
          } else {
            logActivity(c.id, 'ANALYSIS', `Included case fact: ${fact.title}`, 'Adjuster');
          }

          if (fact.hasConflict) {
            syncConflictCardInPlace(fact);
            return;
          }
          if (cardEl) cardEl.dataset.selected = String(nextSelected);
          const nextSelectedCount = facts.filter((f) => isFactSelected(c, chart.code, f)).length;
          const tabCountBadge = ctx.fn.step2BodyEl.querySelector('[data-ux-s2-ev-count]');
          if (tabCountBadge) tabCountBadge.textContent = String(nextSelectedCount);
          ctx.fn.renderVideoTimeline(c);
          ctx.fn.renderFloatBar(c);
        });
      });

      bindEvidenceExpansion(supportingPanel, chart, uiState);

      const pickOption = (factId, optId) => {
        if (isReadOnly) {
          const f = facts.find((x) => String(x.id) === String(factId));
          if (f) syncConflictCardInPlace(f);
          return;
        }
        const fact = facts.find((f) => String(f.id) === String(factId));
        const opt = fact?.options?.find((o) => String(o.id) === String(optId));
        if (!fact || !opt) return;
        const factKey = `${chart.code}:${fact.id}`;
        const prevPending = uiState.pendingOverrideByFact.get(factKey);
        const prevRes = getFactResolution(c, chart.code, fact.id);

        if (opt.overridesVideo) {
          if (prevPending?.optionId === opt.id) {
            syncConflictCardInPlace(fact);
            return;
          }
          c.selectedFactMap ??= {};
          c.selectedFactMap[factKey] = true;
          const seedReason = prevRes?.optionId === opt.id ? prevRes.reason : '';
          uiState.pendingOverrideByFact.set(factKey, { optionId: opt.id, reason: seedReason });
          syncConflictCardInPlace(fact, { focusOverride: true });
          return;
        }

        if (prevRes?.optionId === opt.id) {
          if (prevPending) {
            uiState.pendingOverrideByFact.delete(factKey);
          }
          syncConflictCardInPlace(fact);
          return;
        }
        resolveAndSelectFactOption(fact, opt, '');
      };

      supportingPanel.querySelectorAll('[data-ux-fact-radio]').forEach((radioEl) => {
        radioEl.addEventListener('change', () => {
          pickOption(radioEl.dataset.uxFactRadio, radioEl.dataset.optId);
        });
      });

      supportingPanel.querySelectorAll('[data-ux-fact-option]').forEach((optEl) => {
        optEl.addEventListener('click', (e) => {
          if (e.target.closest('ds-radio, ds-button, button, ds-textarea, textarea, .ux-ev-tag, [data-ux-ev-kf-open], .ux-fact-override-box, .ux-fact-basis-strip')) return;
          pickOption(optEl.dataset.uxFactId, optEl.dataset.uxFactOption);
        });
      });

      supportingPanel.querySelectorAll('[data-ux-fact-opt-extra]').forEach((extraEl) => {
        const factId = extraEl.closest('[data-ux-fact-id]')?.dataset.uxFactId;
        const fact = facts.find((f) => String(f.id) === String(factId)) || null;
        bindOptionExtraEvents(extraEl, fact);
      });
    }
  }
  return { renderFactCardHtml, bindFactSelection };
}

export function registerStep2Evidence(ctx) {
  const { bridge, closeDialogSmooth, dialogs, hideUxToast, logActivity, openDialogSmooth, showUxToast, store } = ctx;
  let uiState = {
    caseId: null,
    versionNodeId: null,
    activeTab: 'facts',
    editingRefStmtId: null,
    addingRefStmt: false,
    refStmtSavedNotice: '',
    pendingOverrideByFact: new Map(),
    expandedOverrideByFact: new Map(),
  };

  const resetUiStateIfCaseChanged = (caseId, versionNodeId = '') => {
    if (uiState.caseId !== caseId) {
      uiState = {
        caseId,
        versionNodeId,
        activeTab: 'facts',
        editingRefStmtId: null,
        addingRefStmt: false,
        refStmtSavedNotice: '',
        pendingOverrideByFact: new Map(),
        expandedOverrideByFact: new Map(),
      };
    } else if (uiState.versionNodeId !== versionNodeId) {
      uiState.pendingOverrideByFact.clear();
      uiState.versionNodeId = versionNodeId;
    }
  };

  const hasStep2PendingOverride = (c, chartCode) => {
    if (!c || uiState.caseId !== c.id || !chartCode) return false;
    const prefix = `${chartCode}:`;
    for (const key of uiState.pendingOverrideByFact.keys()) {
      if (key.startsWith(prefix) && c.selectedFactMap?.[key]) return true;
    }
    return false;
  };

  const formatEvidenceCue = (ev) => {
    if (!ev) return '0:12.4';
    if (ev.type === 'range') {
      const s = String(ev.startTime || '00:10.0').replace(/^00:/, '');
      const e = String(ev.endTime || '00:12.0').replace(/^00:/, '');
      return `0:${s}–0:${e}`;
    }
    return `0:${String(ev.time || '00:12.4').replace(/^00:/, '')}`;
  };

  const buildStep2AnalysisRecord = (c, chart) => {
    const label = scenarioLabel(chart);
    const hasVid = caseHasVideo(c);
    const evList = getVideoEvidenceList(c, chart);
    const facts = buildCaseFacts(c, chart);
    const guidance = String(c?.rerunGuidance?.[2] || '').trim();

    if (!hasVid) {
      const reportName = c?.fieldReport?.fileName || 'field report';
      const excerptCount = facts.length;
      const conflictCount = facts.filter((f) => f.hasConflict).length;
      const criteriaList = (chart.criteria && chart.criteria.length)
        ? chart.criteria
        : (chart.kniaBasis || []).map((b) => b.highlight).filter(Boolean);
      const criteriaCount = criteriaList.length || 3;
      const criteriaPreview = criteriaList.slice(0, 3).join(', ') || chart.title;
      return {
        caseId: c.id,
        scenario: chart.title,
        guidance,
        hasVideo: false,
        pendingOutputLabel: 'Analyzing field report',
        doneGroupLabel: `Validated ${excerptCount} case fact${excerptCount === 1 ? '' : 's'} from field report · ${label}`,
        runningPrefix: 'Validating step',
        liveAnnouncement: `${label} field report evidence validated`,
        steps: [
          {
            id: 's2-stmt-criteria',
            tool: 'knia-criteria',
            title: `Identified ${criteriaCount} criteria for ${label}`,
            runningTitle: 'Identifying criteria',
            durationMs: 1700,
            summary: `${criteriaCount} criteria`,
            proseOnly: true,
            thinkingSteps: [
              `Mapping applicability criteria required for ${label} (${chart.category})...`,
              `Key accident case criteria identified: ${criteriaPreview}.`,
            ],
            output: {
              type: 'prose',
              text: `Identified ${criteriaCount} applicability criteria under ${label}: ${criteriaPreview}.${guidance ? ` Adjuster guidance applied: ${guidance}.` : ''}`,
            },
          },
          {
            id: 's2-stmt-review',
            tool: 'report-review',
            title: `Reviewed field report (${reportName})`,
            runningTitle: 'Reviewing field report',
            durationMs: 1800,
            summary: 'Field report',
            proseOnly: true,
            thinkingSteps: [
              `Reviewing field report "${reportName}" against ${label} criteria...`,
              'Aligned documented scene notes and measurements to each criterion.',
            ],
            output: {
              type: 'prose',
              text: `Reviewed field report "${reportName}" to verify primary facts against ${label} criteria.`,
            },
          },
          {
            id: 's2-stmt-quotes',
            tool: 'quote-extract',
            title: `Extracted ${excerptCount} report finding${excerptCount === 1 ? '' : 's'}`,
            runningTitle: 'Extracting report findings',
            durationMs: 1800,
            summary: `${excerptCount} fact${excerptCount === 1 ? '' : 's'}`,
            proseOnly: true,
            thinkingSteps: [
              `Extracting verifiable excerpts from "${reportName}" for ${label}...`,
              `Grouped ${excerptCount} atomic case fact(s) anchored to field report sections.`,
            ],
            output: {
              type: 'prose',
              text: `Extracted ${excerptCount} field-report case fact${excerptCount === 1 ? '' : 's'} under ${label}.`,
            },
          },
          {
            id: 's2-stmt-validate',
            tool: 'knia-engine',
            title: conflictCount > 0
              ? `Validated evidence (${conflictCount} conflict${conflictCount === 1 ? '' : 's'})`
              : 'Validated evidence',
            runningTitle: 'Validating evidence',
            durationMs: 1800,
            summary: conflictCount > 0 ? `${conflictCount} conflict${conflictCount === 1 ? '' : 's'}` : 'Consistent',
            proseOnly: true,
            thinkingSteps: [
              'Validating consistency across field report sections...',
              conflictCount > 0
                ? `Flagged ${conflictCount} disputed fact(s) requiring adjuster selection before Step 3.`
                : 'Field report evidence validated with no internal contradiction.',
            ],
            output: {
              type: 'prose',
              text: conflictCount > 0
                ? `Validated field report under ${label}: flagged ${conflictCount} disputed point(s) requiring adjuster selection prior to Step 3.`
                : `Validated ${excerptCount} field-report case fact(s) for ${label} (${chart.baseRatio}).`,
            },
          },
        ],
      };
    }

    const ev0 = evList[0] || { title: 'Approach check', supportText: chart.title, conf: 92, cam: 1, type: 'keyframe', time: '00:10.4' };
    const ev1 = evList[1] || ev0;
    const ev2 = evList[2] || ev1;
    const avgConf = evList.length
      ? Math.round(evList.reduce((sum, item) => sum + (item.conf || 90), 0) / evList.length)
      : 92;

    return {
      caseId: c.id,
      scenario: chart.title,
      guidance,
      doneGroupLabel: `Corroborated ${facts.length} case facts · ${label}`,
      runningPrefix: 'Corroborating fact step',
      liveAnnouncement: `${label} supporting facts corroborated`,
      steps: [
        {
          id: 's2-entry-check',
          tool: 'frame-detection',
          title: `Verified ${ev0.title} (${formatEvidenceCue(ev0)})`,
          runningTitle: `Checking proof for ${ev0.title.toLowerCase()}`,
          durationMs: 2200,
          summary: `${ev0.conf}% conf`,
          proseOnly: true,
          thinkingSteps: [
            guidance
              ? `Re-checking Cam ${ev0.cam} (${formatEvidenceCue(ev0)}) against ${label} with adjuster context "${guidance}"...`
              : `Inspecting Cam ${ev0.cam} to corroborate ${label} (${chart.category}) at ${formatEvidenceCue(ev0)}...`,
            `${ev0.supportText} Proof confidence verified at ${ev0.conf}%.`,
          ],
          output: {
            type: 'prose',
            text: `Verified ${ev0.title} on Cam ${ev0.cam} at ${formatEvidenceCue(ev0)} (${ev0.conf}% confidence). ${ev0.supportText}${guidance ? ` Adjuster guidance applied: ${guidance}.` : ''}`,
          },
        },
        {
          id: 's2-conflict-window',
          tool: 'kinematics-eval',
          title: `Cross-checked ${ev1.title} against party statements`,
          runningTitle: `Cross-checking ${ev1.title.toLowerCase()}`,
          durationMs: 2400,
          summary: `${ev1.conf}% conf`,
          proseOnly: true,
          thinkingSteps: [
            `Cross-checking trajectory continuity across Cam ${ev1.cam} (${formatEvidenceCue(ev1)}) and party statements...`,
            `${ev1.supportText} Fact cross-verification completed.`,
          ],
          output: {
            type: 'prose',
            text: `Cross-checked ${ev1.title} on Cam ${ev1.cam} at ${formatEvidenceCue(ev1)} (${ev1.conf}% confidence) against available party statements. ${ev1.supportText}`,
          },
        },
        {
          id: 's2-impact-corroboration',
          tool: 'knia-engine',
          title: `Grouped ${facts.length} case facts for ${label} (${chart.baseRatio})`,
          runningTitle: `Consolidating ${label} facts & legal precedents`,
          durationMs: 2200,
          summary: `${avgConf}% avg`,
          proseOnly: true,
          thinkingSteps: [
            `Aligning ${facts.length} case fact(s), matching cases, and rulings with ${label} (${chart.baseRatio})...`,
            `${ev2.supportText} Case facts bundle ready (${avgConf}% mean confidence).`,
          ],
          output: {
            type: 'prose',
            text: `Consolidated ${facts.length} case facts supporting ${label} (${chart.baseRatio}) at ${avgConf}% mean visual confidence. ${ev2.supportText}`,
          },
        },
      ],
    };
  };

  const getCaseFacts = (c, chart) => buildCaseFacts(c, chart);

  const getSelectedFactsList = (c, chart) => getSelectedFacts(c, chart);

  const getEvidenceList = (c, chart) => [
    ...getVideoEvidenceList(c, chart),
    ...getManualFactsList(c, chart),
  ];

  const isEvidenceSelected = (c, chartCode, evId) => {
    const ch = KNIA_CHART_CATALOG.find((x) => x.code === chartCode);
    const fact = buildCaseFacts(c, ch).find((f) => f.id === String(evId) || f.videoIds.includes(String(evId)));
    return fact ? isFactSelected(c, chartCode, fact) : true;
  };

  const getSelectedEvidenceList = (c, chart) => getSelectedVideoEvidenceFromFacts(c, chart);

  const isStatementSelected = (c, stmtId) => {
    const ch = KNIA_CHART_CATALOG.find((x) => x.code === (c?.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
    return getSelectedStatementsFromFacts(c, ch).some((s) => String(s.id) === String(stmtId));
  };

  const getSelectedStatementsList = (c) => {
    const ch = KNIA_CHART_CATALOG.find((x) => x.code === (c?.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
    return getSelectedStatementsFromFacts(c, ch);
  };

  const renderStep2Body = (c, chart, animateReveal = false) => {
    if (!ctx.fn.step2BodyEl) return;
    const primaryScrollEl = document.querySelector('.ds-detail-workspace--primary');
    const prevScrollTop = (!animateReveal && primaryScrollEl && ctx.fn.step2BodyEl.children.length > 0)
      ? primaryScrollEl.scrollTop
      : null;
    ctx.fn.step2BodyEl.hidden = false;
    resetUiStateIfCaseChanged(c.id, c.caseVersioning?.activeNodeId || '');
    const isReadOnly = ctx.fn.isViewOnly(c);

    const hasReport = c.versions.length > 0;
    const latest = hasReport ? c.versions[c.versions.length - 1] : null;
    const nextVer = `v${c.versions.length + 1}`;
    const chartChanged = Boolean(latest && latest.chartCode !== chart.code);

    const facts = buildCaseFacts(c, chart);
    const selectedFacts = facts.filter((f) => isFactSelected(c, chart.code, f));
    const unmatchedCount = facts.filter((f) => f.hasConflict || f.status === 'unmatched').length;
    const videoEvList = getVideoEvidenceList(c, chart);

    const { renderFactCardHtml, bindFactSelection } =
      createEvidenceCards(ctx, c, chart, uiState, videoEvList);

    const renderCaseFactsListHtml = () => {
      if (facts.length === 0) {
        return '<p class="ux-subtitle">No case facts extracted yet. Upload a field report, add a video clip, or add evidence manually.</p>';
      }
      return `
        <div class="ux-ev-list">
          ${facts.map((fact, idx) => renderFactCardHtml(fact, idx)).join('')}
        </div>
      `;
    };

    const refStatements = normalizePartyStatements(c.partyStatements);
    const renderRefStmtFormHtml = (draft = null) => {
      const party = draft?.party || 'insured';
      const title = draft?.title || '';
      const body = draft?.statement || '';
      const formId = draft?.id || '__new__';
      return `
        <div class="ux-s2-ref-form" data-ux-s2-ref-form="${esc(formId)}">
          <div class="ux-s2-ref-form__grid">
            <div class="ux-field">
              <label class="ux-label">Party</label>
              <ds-select data-ux-s2-ref-party value="${esc(party)}" aria-label="Party"></ds-select>
            </div>
            <div class="ux-field">
              <label class="ux-label">Title</label>
              <ds-input type="text" data-ux-s2-ref-title value="${esc(title)}" placeholder="Short summary..." aria-label="Statement title"></ds-input>
            </div>
          </div>
          <div class="ux-field">
            <label class="ux-label">Statement</label>
            <ds-textarea rows="2" autogrow data-ux-s2-ref-body value="${esc(body)}" placeholder="Enter party statement details..." aria-label="Statement details"></ds-textarea>
          </div>
          <div class="ux-s2-ref-form__actions">
            <ds-button variant="secondary" data-ux-s2-ref-cancel>Cancel</ds-button>
            <ds-button variant="primary" data-ux-s2-ref-save="${esc(formId)}">Save statement</ds-button>
          </div>
        </div>
      `;
    };

    const renderReferenceTabHtml = () => `
      <div class="ux-s2-ref-panel" data-ux-s2-ref-panel>
        <div class="ux-s2-ev-toolbar">
          <div class="ux-s2-stmt-head__actions">
            ${!isReadOnly ? `<ds-button variant="secondary" data-ux-s2-add-ref-stmt>${ICON_PLUS}<span>Add statement</span></ds-button>` : ''}
          </div>
        </div>
        ${uiState.refStmtSavedNotice ? `
          <div class="ux-s2-ref-notice" role="status">
            <span>${esc(uiState.refStmtSavedNotice)}</span>
          </div>
        ` : ''}
        ${uiState.addingRefStmt ? renderRefStmtFormHtml(null) : ''}
        ${refStatements.length === 0 && !uiState.addingRefStmt
          ? '<p class="ux-subtitle">No reference party statements recorded yet.</p>'
          : `<div class="ux-ref-stmt-list">${refStatements.map((stmt) => (
              uiState.editingRefStmtId === stmt.id
                ? renderRefStmtFormHtml(stmt)
                : `
                  <div class="ux-ref-stmt-card" data-party="${esc(stmt.party || 'insured')}">
                    <div class="ux-ref-stmt-card__head">
                      <div class="ux-ref-stmt-card__lead">
                        <ds-badge pill tone="default">${esc(getPartyRoleLabel(stmt.party))}</ds-badge>
                        <span class="ux-ref-stmt-card__title">${esc(stmt.title || 'Party statement')}</span>
                      </div>
                      ${!isReadOnly ? `<ds-button variant="secondary" data-ux-s2-edit-ref-stmt="${esc(stmt.id)}">Edit</ds-button>` : ''}
                    </div>
                    <p class="ux-ref-stmt-card__body">${esc(stmt.statement || '')}</p>
                  </div>
                `
            )).join('')}</div>`}
      </div>
    `;

    if (chartChanged) {
      const toastKey = `${c.id}:${latest.chartCode}->${chart.code}:${nextVer}`;
      if (toastKey !== ctx.state.lastScenarioToastKey) {
        ctx.state.lastScenarioToastKey = toastKey;
        showUxToast(`${esc(scenarioLabel(latest.chartCode))} ${ICON_ARROW_RIGHT} ${esc(scenarioLabel(chart))} · Corroborating creates ${esc(nextVer)}`);
      }
    } else {
      ctx.state.lastScenarioToastKey = '';
      hideUxToast();
    }

    ctx.fn.step2BodyEl.innerHTML = `
      <div class="ux-section${animateReveal ? ' ux-reveal' : ''}">
        ${scenarioHeadingHtml(ctx, chart)}

        <section class="ux-info-canvas" aria-label="Evidence validation">
          <ds-tabs id="ux-s2-tabs" class="ux-s2-tabs" value="${uiState.activeTab}">
            <ds-tab slot="tab" value="facts">
              <span>Accident</span>
              <ds-badge pill tone="default" class="ux-num" data-ux-s2-ev-count>${selectedFacts.length}</ds-badge>
            </ds-tab>
            <ds-tab slot="tab" value="statements">
              <span>Party statements</span>
              <ds-badge pill tone="default" class="ux-num" data-ux-s2-stmt-count>${refStatements.length}</ds-badge>
            </ds-tab>
            <ds-tab-panel value="facts">
              <div id="ux-s2-panel-supporting" class="ux-s2-ev-section">
                <div class="ux-s2-ev-toolbar">
                  ${unmatchedCount > 0 ? `<div class="ux-s2-facts-head"><ds-badge pill tone="yellow" class="ux-num">${unmatchedCount} unmatch</ds-badge></div>` : ''}
                  <div class="ux-s2-stmt-head__actions">
                    <ds-button variant="secondary" data-ux-s2-add-evidence ${isReadOnly ? 'disabled' : ''}>${ICON_PLUS}<span>Add evidence</span></ds-button>
                  </div>
                </div>
                ${renderCaseFactsListHtml()}
              </div>
            </ds-tab-panel>
            <ds-tab-panel value="statements">
              ${renderReferenceTabHtml()}
            </ds-tab-panel>
          </ds-tabs>
        </section>
      </div>
    `;

    bindScenarioHeading(ctx, ctx.fn.step2BodyEl, chart);

    ctx.fn.step2BodyEl.querySelector('[data-ux-s2-add-evidence]')?.addEventListener('click', () => {
      if (isReadOnly) return;
      ctx.fn.openEvidenceEditor(c, chart, null);
    });

    const s2TabsEl = ctx.fn.step2BodyEl.querySelector('#ux-s2-tabs');
    s2TabsEl?.addEventListener('ds-change', (e) => {
      const nextTab = e.detail?.value;
      if (nextTab === 'facts' || nextTab === 'statements') {
        uiState.activeTab = nextTab;
      }
    });

    const refPanelEl = ctx.fn.step2BodyEl.querySelector('[data-ux-s2-ref-panel]');
    if (refPanelEl) {
      refPanelEl.querySelector('[data-ux-s2-add-ref-stmt]')?.addEventListener('click', () => {
        uiState.addingRefStmt = true;
        uiState.editingRefStmtId = null;
        uiState.refStmtSavedNotice = '';
        renderStep2Body(c, chart, false);
      });
      refPanelEl.querySelectorAll('[data-ux-s2-edit-ref-stmt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          uiState.editingRefStmtId = btn.dataset.uxS2EditRefStmt || null;
          uiState.addingRefStmt = false;
          uiState.refStmtSavedNotice = '';
          renderStep2Body(c, chart, false);
        });
      });
      refPanelEl.querySelectorAll('[data-ux-s2-ref-form]').forEach((formEl) => {
        const partySel = formEl.querySelector('[data-ux-s2-ref-party]');
        if (partySel) {
          partySel.options = PARTY_STATEMENT_ROLES.map((r) => ({ value: r.value, label: r.label }));
          const curId = formEl.dataset.uxS2RefForm;
          const existing = refStatements.find((x) => x.id === curId);
          partySel.value = existing?.party || 'insured';
        }
        formEl.querySelector('[data-ux-s2-ref-cancel]')?.addEventListener('click', () => {
          uiState.addingRefStmt = false;
          uiState.editingRefStmtId = null;
          renderStep2Body(c, chart, false);
        });
        formEl.querySelector('[data-ux-s2-ref-save]')?.addEventListener('click', (e) => {
          const saveId = e.currentTarget.dataset.uxS2RefSave;
          const party = formEl.querySelector('[data-ux-s2-ref-party]')?.value || 'insured';
          const title = String(formEl.querySelector('[data-ux-s2-ref-title]')?.value || '').trim();
          const statement = String(formEl.querySelector('[data-ux-s2-ref-body]')?.value || '').trim();
          const finalTitle = title || 'Party statement';
          const finalStatement = statement || title || 'Recorded during review.';
          const nextList = normalizePartyStatements(c.partyStatements);
          if (saveId === '__new__') {
            nextList.push({
              id: `stmt-${Date.now()}`,
              party,
              title: finalTitle,
              statement: finalStatement,
              status: 'unknown',
              evidenceNote: 'Reference statement.',
            });
          } else {
            const idx = nextList.findIndex((x) => x.id === saveId);
            if (idx >= 0) nextList[idx] = { ...nextList[idx], party, title: finalTitle, statement: finalStatement };
          }
          c.partyStatements = nextList;
          if (c.exportState?.reportStatus === 'draft') {
            c.step4StatementsUpdated = true;
          }
          uiState.addingRefStmt = false;
          uiState.editingRefStmtId = null;
          uiState.refStmtSavedNotice = 'Saved for reference · Used on next Step 1 analysis.';
          logActivity(c.id, 'OTHER', 'Updated reference party statement in Step 2', 'Adjuster');
          renderStep2Body(c, chart, false);
        });
      });
    }

    const supportingPanel = ctx.fn.step2BodyEl.querySelector('#ux-s2-panel-supporting');
    bindFactSelection(supportingPanel, facts, renderStep2Body);
    if (supportingPanel) {
      supportingPanel.querySelectorAll('[data-ux-fact-edit]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const fact = facts.find((f) => String(f.id) === String(btn.dataset.uxFactEdit));
          const evId = btn.dataset.uxEvId;
          const targetEv = (evId && videoEvList.find((x) => String(x.id) === String(evId)))
            || fact?.rawVideoEv
            || fact?.rawManualEv;
          if (targetEv) ctx.fn.openEvidenceEditor(c, chart, targetEv);
        });
      });

      supportingPanel.querySelectorAll('[data-ux-stmt-edit]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (isReadOnly) return;
          const stmtId = String(btn.dataset.uxStmtEdit || '');
          const stmt = (c.partyStatements || []).find((s) => String(s.id) === stmtId);
          if (!stmt) return;
          ctx.fn.openEvidenceEditor(c, chart, {
            id: stmt.id,
            title: stmt.title,
            supportText: stmt.statement,
            type: 'text',
            isStatementEdit: true,
            party: stmt.party,
          });
        });
      });

      supportingPanel.querySelectorAll('[data-ux-fact-delete]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (ctx.fn.isViewOnly(c)) return;
          if (ctx.fn.forkDraftIfConfirmed?.(c, 'Manual edit · Step 2', { invalidateFromStep: 2 }) === false) return;
          const factId = String(btn.dataset.uxFactDelete || '');
          const list = c.customEvidenceByChart?.[chart.code];
          if (!Array.isArray(list)) return;
          const idx = list.findIndex((x) => String(x.id) === factId);
          if (idx < 0) return;
          const [removed] = list.splice(idx, 1);
          if (c.selectedFactMap) delete c.selectedFactMap[`${chart.code}:${factId}`];
          if (c.factResolutionMap) delete c.factResolutionMap[`${chart.code}:${factId}`];
          c.step3AnalysedKey = null;
          if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
          logActivity(c.id, 'ANALYSIS', `Removed manual fact: ${removed?.title || factId}`, 'Adjuster');
          showUxToast?.(`Removed "${esc(removed?.title || 'manual fact')}"`);
          renderStep2Body(c, chart, false);
          ctx.fn.renderVideoTimeline(c);
          ctx.fn.renderFloatBar(c);
        });
      });

      const clickableEvList = [
        ...videoEvList,
        ...getManualFactsList(c, chart).filter((ev) => ev.type && ev.type !== 'text'),
      ];
      ctx.fn.bindEvidenceTagClicks(supportingPanel, c, chart, clickableEvList);
      supportingPanel.querySelectorAll('[data-ux-ev-kf-open]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const ev = clickableEvList.find((x, i) => String(x.id ?? i) === String(btn.dataset.uxEvKfOpen));
          if (!ev) return;
          const mIdx = Number(btn.dataset.uxEvKfMoment);
          const cam = Number(btn.dataset.uxEvKfCam);
          const viewMode = btn.dataset.uxEvKfView === 'grid' ? 'grid' : 'single';
          ctx.fn.openKeyframeEvidenceModal(c, chart, ev, { momentIdx: mIdx, cam, viewMode });
        });
      });
    }

    if (prevScrollTop !== null && prevScrollTop > 0 && primaryScrollEl) {
      primaryScrollEl.scrollTop = prevScrollTop;
      requestAnimationFrame(() => {
        primaryScrollEl.scrollTop = prevScrollTop;
        requestAnimationFrame(() => {
          primaryScrollEl.scrollTop = prevScrollTop;
        });
      });
    }
  };

  const renderStep2 = (c, forceRun = false) => {
    if (!forceRun && ctx.fn.stoppedStepState?.[2] === c.id) {
      ctx.fn.renderFloatBar(c);
      return;
    }
    if (ctx.fn.stoppedStepState) ctx.fn.stoppedStepState[2] = null;

    const chart = KNIA_CHART_CATALOG.find((x) => x.code === (c.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
    if (ctx.fn.step2WrapEl) ctx.fn.step2WrapEl.hidden = false;

    if (!ctx.fn.inactiveDraft(c) && (c.evidenceAnalysedChart !== chart.code || forceRun || isAnalysing(c, 2))) {
      const targetKey = `${c.id}:${c.versioning.activeNodeId}:step2:live`;
      if (ctx.fn.step2AnalysingEl?.dataset.renderedKey === targetKey && isAnalysing(c, 2)) return;
      if (ctx.fn.step2AnalysingEl) ctx.fn.step2AnalysingEl.dataset.renderedKey = targetKey;
      if (ctx.fn.step2BodyEl) {
        ctx.fn.step2BodyEl.innerHTML = '';
        ctx.fn.step2BodyEl.hidden = true;
      }
      ctx.fn.runningStepState[2] = true;
      if (ctx.fn.step2AnalysingEl) ctx.fn.step2AnalysingEl.dataset.runDraft = c.versioning?.activeNodeId;
      ctx.fn.renderFloatBar(c);
      ctx.fn.renderVideoTimeline(c);
      bridge.startStep2Analysis?.(buildStep2AnalysisRecord(c, chart), {
        presence: analysisPresence(ctx, c, 2, forceRun, target => {
          target.evidenceAnalysedChart = chart.code;
        }),
        overlayPlan: caseHasVideo(c)
          ? buildStep2OverlayPlan(c, chart, getVideoEvidenceList(c, chart), getSimilarResolvedCases(chart))
          : null,
        onRerun: (guidance) => warnIfBusy(ctx, c, { reanalyseStep: 2 }) || ctx.fn.openRerunConfirmModal({
          title: 'Re-analyse corroboration?',
          description: ctx.fn.hasNextStepDataForCase?.(c, 2)
            ? 'Step 3 already has data. A new Draft branch will be created and your previous work will be preserved.'
            : 'Step 3 is still locked. Re-analysing updates the current Draft in place without creating a new branch.',
          onConfirm: () => ctx.fn.rerunStep2(c, chart, guidance),
        }),
        rerunDisabled: ctx.fn.isViewOnly(c),
        onComplete: () => {
          ctx.fn.runningStepState[2] = false;
          if (c.versioning?.activeNodeId !== ctx.fn.step2AnalysingEl?.dataset.runDraft) return;
          if (ctx.fn.step2AnalysingEl) ctx.fn.step2AnalysingEl.dataset.renderedKey = `${c.id}:${chart.code}:done`;
          if (ctx.store.activeStep !== 2) {
            ctx.fn.syncStepperUI(c);
            ctx.fn.syncActiveDraftFromCase?.(c);
            return;
          }
          renderStep2Body(c, chart, true);
          ctx.fn.renderVideoTimeline(c);
          ctx.fn.renderFloatBar(c);
          ctx.fn.syncActiveDraftFromCase?.(c);
          ctx.fn.renderCaseHistoryDock?.(c);
          ctx.fn.onAutoStepReady?.(c, 2);
        },
      });
      return;
    }

    ctx.fn.runningStepState[2] = false;
    const doneKey = `${c.id}:${c.versioning.activeNodeId}:${Boolean(ctx.fn.inactiveDraft(c))}:${chart.code}:done`;
    if (ctx.fn.step2AnalysingEl && ctx.fn.step2AnalysingEl.dataset.renderedKey !== doneKey) {
      ctx.fn.step2AnalysingEl.dataset.renderedKey = doneKey;
      bridge.startStep2Analysis?.(buildStep2AnalysisRecord(c, chart), {
        instantCollapsed: true,
        onRerun: (guidance) => warnIfBusy(ctx, c, { reanalyseStep: 2 }) || ctx.fn.openRerunConfirmModal({
          title: 'Re-analyse corroboration?',
          description: ctx.fn.hasNextStepDataForCase?.(c, 2)
            ? 'Step 3 already has data. A new Draft branch will be created and your previous work will be preserved.'
            : 'Step 3 is still locked. Re-analysing updates the current Draft in place without creating a new branch.',
          onConfirm: () => ctx.fn.rerunStep2(c, chart, guidance),
        }),
        rerunDisabled: ctx.fn.isViewOnly(c),
      });
    }
    renderStep2Body(c, chart, false);
    ctx.fn.renderFloatBar(c);
    if (ctx.fn.isAutoRunningForCase?.(c)) ctx.fn.onAutoStepReady?.(c, 2);
  };

  const commitNewReportVersion = (c, resetNegotiation = false) => {
    const chart = KNIA_CHART_CATALOG.find((x) => x.code === (c.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
    const selectedFacts = getSelectedFactsList(c, chart);
    const selectedEvCount = getSelectedEvidenceList(c, chart).length;
    const selectedStmtCount = getSelectedStatementsList(c).length;
    const ver = `v${c.versions.length + 1}`;
    c.versions.push({
      ver,
      chartCode: chart.code,
      baseRatio: chart.baseRatio,
      interpretation: c.interpretation,
      createdAt: nowStamp(),
      eventsCount: selectedFacts.length,
      statementsCount: selectedStmtCount,
    });
    if (resetNegotiation) {
      c.factors.forEach((f) => {
        if (!f.archivedUnder) f.archivedUnder = `v${c.versions.length - 1}`;
      });
    }
    if (c.stage === 'pending_chart' || c.stage === 'pending_report' || c.stage === 'analyzing') {
      c.stage = 'negotiating';
    }
    logActivity(
      c.id,
      'REPORT',
      `Confirmed ${ver} (${scenarioLabel(chart)} · ${chart.baseRatio} · ${selectedFacts.length} case facts, ${selectedEvCount} video cues)`,
      'Adjuster'
    );
    ctx.fn.renderCaseQueueRows();
    ctx.fn.selectStep(3);
  };

  ctx.fn.formatEvidenceCue = formatEvidenceCue;
  ctx.fn.hasStep2PendingOverride = hasStep2PendingOverride;
  ctx.fn.getCaseFacts = getCaseFacts;
  ctx.fn.getSelectedFacts = getSelectedFactsList;
  ctx.fn.getEvidenceList = getEvidenceList;
  ctx.fn.isEvidenceSelected = isEvidenceSelected;
  ctx.fn.getSelectedEvidenceList = getSelectedEvidenceList;
  ctx.fn.isStatementSelected = isStatementSelected;
  ctx.fn.getSelectedStatementsList = getSelectedStatementsList;
  ctx.fn.renderStep2Body = renderStep2Body;
  ctx.fn.renderStep2 = renderStep2;
  ctx.fn.commitNewReportVersion = commitNewReportVersion;
}
