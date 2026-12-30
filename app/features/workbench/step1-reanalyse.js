import { warnIfBusy } from './analysis-presence.js';
import { esc, formatSecMMSS } from '../../shared/formatters.js';
import { DEFAULT_QUESTION_LIMIT } from '../../data/constants.js';
import { ICON_CHEVRON_DOWN_SM, ICON_CHECK, ICON_ARROW_RIGHT, ICON_CLOCK_SM, ICON_EDIT_SM, ICON_TRASH_SM } from '../../data/icons.js';

export const step1Questions = {
    approach: ['How did the vehicles approach?', ['Crossing', 'Same direction', 'Opposite directions']],
    movement: ['How were the vehicles moving?', ['Straight', 'Turning', 'Changing lanes']],
    entry: ['Which vehicle entered first?', ['Insured', 'Counterparty', 'Same time']],
    centreLine: ['Was a center line marked on the bend?', ['Solid', 'Dashed', 'Double', 'None']],
    crossing: ['Who crossed the road midpoint?', ['Camera vehicle', 'Red car', 'Neither']],
    response: ['How did the camera vehicle respond?', ['Slowed down', 'Steady speed', 'Sped up', 'Stopped']],
    surface: ['What was the road surface like?', ['Dry', 'Wet', 'Snow or ice']],
    contact: ['Was there contact between the vehicles?', ['Yes', 'No']],
    obstacle: ['Was there an obstacle in the road?', ['Yes', 'No', 'Unclear']],
    speed: ['Vehicle speed (km/h)', null],
    signal: ['What was the traffic signal?', ['Red', 'Amber', 'Green', 'Unclear']],
    markings: ['Were lane arrows visible?', ['Yes', 'No', 'Unclear']],
    indicator: ['Was the other vehicle indicating?', ['Yes', 'No', 'Unclear']],
    braking: ['Was braking visible?', ['Yes', 'No', 'Unclear']],
  };

function clarificationField(q, index, draft) {
  const [title, options] = step1Questions[q.id] || ['Additional details', null];
  return `<div class="ux-reanalyse-question">
    <label class="ds-label" id="clarify-label-${esc(q.id)}" for="clarify-${esc(q.id)}">${index == null ? '' : (index + 1) + '. '}${title}</label>
    ${options ? `<div class="ux-toolbar-group" role="group" data-clarify="${esc(q.id)}" aria-labelledby="clarify-label-${esc(q.id)}">
      ${(q.required && !options.includes('Unclear') ? [...options, 'Unclear'] : options).map(option => {
        const selected = draft.answers[q.id] === option;
        return `<ds-button pill variant="${selected ? 'accent' : 'secondary'}" data-answer="${esc(option)}" aria-pressed="${selected}">${esc(option)}</ds-button>`;
      }).join('')}
    </div>` : `<ds-input id="clarify-${esc(q.id)}" data-clarify="${esc(q.id)}" type="number" min="0" placeholder="Enter value" value="${esc(draft.answers[q.id] || '')}" aria-labelledby="clarify-label-${esc(q.id)}"></ds-input>`}
  </div>`;
}

export function clarificationQuestions(c, draft, defaultLimit = DEFAULT_QUESTION_LIMIT) {
  const panelId = c.videoChart ? 'vu-clarify-extra' : 'clarify-extra';
  const clarifications = c.step1Result?.clarifications || [];
  const pending = clarifications.filter(q => q.answer == null);
  const questions = pending.map((q, i) => clarificationField(q, i, draft));
  const limit = c.videoChart ? pending.filter(q => q.required).length : defaultLimit;
  const extra = questions.slice(limit);
  const expanded = Boolean(draft.showMoreQuestions);
  const moreLabel = `${extra.length} ${c.videoChart ? 'optional' : 'more'} question${extra.length === 1 ? '' : 's'}`;

  const html = `
        ${questions.slice(0, limit).join('')}
        ${extra.length ? `<div class="ux-clarify-more">
          <ds-button variant="secondary" data-more-questions aria-expanded="${expanded}" aria-controls="${panelId}">
            <span>${expanded ? 'Show fewer' : moreLabel}</span> ${ICON_CHEVRON_DOWN_SM}
          </ds-button>
          <div id="${panelId}" class="ux-compare-collapse" data-open="${expanded}" ${expanded ? '' : 'inert'}>
            <div class="ux-compare-collapse__inner"><div class="ux-reanalyse-questions">${extra.join('')}</div></div>
          </div>
        </div>` : ''}
        ${questions.length ? '' : '<p class="ux-subtitle">All details clarified.</p>'}
  `;
  function bind(root, onChange) {
    root.querySelector('[data-more-questions]')?.addEventListener('click', event => {
      const panel = root.querySelector('.ux-compare-collapse');
      const open = !draft.showMoreQuestions;
      draft.showMoreQuestions = open;
      event.currentTarget.setAttribute('aria-expanded', String(open));
      event.currentTarget.querySelector('span').textContent = open ? 'Show fewer' : moreLabel;
      panel.inert = !open;
      panel.dataset.open = String(open);
      if (open) {
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || panel.closest('[data-reduced-motion="true"]');
        Promise.allSettled(panel.getAnimations().map(animation => animation.finished)).then(() => {
          if (!panel.inert && panel.isConnected) {
            panel.querySelector('.ux-reanalyse-question')?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
          }
        });
      }
    });
    root.querySelectorAll('[data-clarify]').forEach(control => {
      if (control.matches('[role="group"]')) {
        control.addEventListener('click', event => {
          const chip = event.target.closest('[data-answer]');
          if (!chip) return;
          const id = control.dataset.clarify;
          const value = draft.answers[id] === chip.dataset.answer ? '' : chip.dataset.answer;
          draft.answers[id] = value;
          control.querySelectorAll('[data-answer]').forEach(button => {
            const selected = value === button.dataset.answer;
            button.variant = selected ? 'accent' : 'secondary';
            button.setAttribute('aria-pressed', String(selected));
          });
          onChange();
        });
        return;
      }
      const sync = e => {
        draft.answers[control.dataset.clarify] = String(e.detail?.value ?? control.value ?? '').trim();
        onChange();
      };
      control.addEventListener('ds-change', sync);
      control.addEventListener('ds-input', sync);
      control.addEventListener("focusin", () => {
        control.closest(".ux-reanalyse-question").scrollIntoView({ block: "nearest" });
      });
    });

  }
  return { html, bind };
}

export function registerStep1Reanalyse(ctx) {
  const { bridge, getCase, logActivity, store } = ctx;
  const { timing } = bridge;

  const reanalyseLayerEl = document.querySelector('[data-ux-reanalyse-layer]');

  const reanalyseScrimEl = document.querySelector('[data-ux-reanalyse-scrim]');

  const reanalyseSheetEl = document.querySelector('[data-ux-reanalyse-sheet]');

  const videoPanelScrollEl = document.querySelector('[data-video-panel]');

  ctx.state.reanalyseCloseTimer = 0;

  ctx.state.silentReanalyseVideoSync = false;

  const formatMasterShort = (sec) => {
    const clamped = Math.max(0, Math.min(timing.durationSec, Number(sec) || 0));
    const mins = Math.floor(clamped / 60);
    const secs = (clamped % 60).toFixed(1).padStart(4, '0');
    return `${mins}:${secs}`;
  };

  const formatStep1ContextCue = (cue) => {
    if (!cue || cue.mode === 'none') return '';
    const camName = ctx.fn.getCamShortName(cue.cam || 1);
    if (cue.mode === 'range') {
      return `${camName} · ${formatMasterShort(cue.startMasterSec)}–${formatMasterShort(cue.endMasterSec)}`;
    }
    return `${camName} · ${formatMasterShort(cue.masterSec)}`;
  };

  const renderStep2ContextBadgeHtml = (cue, { interactive = true, active = false } = {}) => {
    if (!cue) return '';
    const camName = ctx.fn.getCamShortName(cue.cam || 1);
    if (cue.mode === 'none') {
      return '<ds-badge pill tone="default">General</ds-badge>';
    }
    if (cue.mode === 'range') {
      const sSec = Math.max(0, Math.min(timing.durationSec - 0.5, Number(cue.startMasterSec) || 0));
      const eSec = Math.max(sSec + 0.5, Math.min(timing.durationSec, Number(cue.endMasterSec) || sSec + 1));
      const mapX = (sec) => Math.max(4, Math.min(156, Math.round((Math.max(0, Math.min(timing.durationSec, sec)) / timing.durationSec) * 152) + 4));
      const x1 = Math.min(138, mapX(sSec));
      const segW = Math.max(18, Math.min(156 - x1, mapX(eSec) - x1));
      const sLabel = formatMasterShort(sSec);
      const eLabel = formatMasterShort(eSec);
      const inner = `
        <span class="ux-cue-track__cam">${esc(camName)}</span>
        <span class="ux-cue-track__time ux-num">${esc(sLabel)}</span>
        <svg class="ux-cue-track__svg" viewBox="0 0 160 14" width="156" height="14" fill="none" aria-hidden="true">
          <rect class="ux-cue-track__bg" x="2" y="5" width="156" height="4" rx="2" />
          <rect class="ux-cue-track__seg" x="${x1}" y="5" width="${segW}" height="4" rx="2" />
        </svg>
        <span class="ux-cue-track__time ux-num">${esc(eLabel)}</span>
      `;
      if (!interactive) {
        return `<span class="ux-cue-track" data-active="${active}">${inner}</span>`;
      }
      return `<button type="button" class="ux-cue-track" data-ux-reanalyse-cue-jump="${esc(cue.id)}" data-active="${active}" aria-label="Jump to ${esc(camName)} ${esc(sLabel)} to ${esc(eLabel)}">${inner}</button>`;
    }
    const tLabel = formatMasterShort(cue.masterSec);
    if (!interactive) {
      return `<span class="ux-ev-tag" data-active="${active}">${ICON_CLOCK_SM}<span>${esc(camName)} · ${esc(tLabel)}</span></span>`;
    }
    return `<button type="button" class="ux-ev-tag" data-ux-reanalyse-cue-jump="${esc(cue.id)}" data-active="${active}" aria-label="Jump to ${esc(camName)} at ${esc(tLabel)}">${ICON_CLOCK_SM}<span>${esc(camName)} · ${esc(tLabel)}</span></button>`;
  };

  const getStep1RerunTriggerBtn = () => (store.activeNav === 'video-detail'
    ? document.querySelector('[data-vu-workbench]') : ctx.fn.step1WrapEl)?.querySelector('[data-ux-tool-rerun]') || null;

  const isStep1ReanalyseOpen = () => Boolean(
    store.step1ReanalyseDraft?.open
    && reanalyseLayerEl
    && !reanalyseLayerEl.hidden
  );

  const isStep2EvidenceSheetOpen = () => Boolean(
    store.evidenceDraft?.open
    && reanalyseLayerEl
    && !reanalyseLayerEl.hidden
  );

  const isTimelineSpotlightOpen = () => isStep1ReanalyseOpen() || isStep2EvidenceSheetOpen();

  function syncReanalyseSheetPosition() {
    if (!reanalyseSheetEl || !ctx.fn.detailWorkspacesEl || !isTimelineSpotlightOpen()) return;
    if (window.innerWidth <= 900) {
      reanalyseSheetEl.style.removeProperty('--reanalyse-top');
      reanalyseSheetEl.style.removeProperty('--reanalyse-caret-y');
      return;
    }
    const wsRect = ctx.fn.detailWorkspacesEl.getBoundingClientRect();
    const tlRect = document.querySelector('.ds-video-timeline')?.getBoundingClientRect();
    const sheetH = reanalyseSheetEl.offsetHeight || 480;
    const pad = 16;
    if (tlRect && wsRect.height > 0) {
      const maxTop = Math.max(pad, wsRect.height - sheetH - pad);
      const idealTop = tlRect.top - wsRect.top;
      const clampedTop = Math.max(pad, Math.min(maxTop, idealTop));
      const tlAnchorY = tlRect.top + Math.min(96, Math.max(40, tlRect.height * 0.28));
      const caretY = Math.max(40, Math.min(Math.max(40, sheetH - 40), tlAnchorY - (wsRect.top + clampedTop)));
      reanalyseSheetEl.style.setProperty('--reanalyse-top', `${Math.round(clampedTop)}px`);
      reanalyseSheetEl.style.setProperty('--reanalyse-caret-y', `${Math.round(caretY)}px`);
    }
  }

  const silentJumpVideoForReanalyse = (camId, masterSec) => {
    ctx.state.silentReanalyseVideoSync = true;
    try {
      bridge.setVideoPlaying(false);
      if (camId) bridge.setActiveCamera(String(camId));
      if (Number.isFinite(masterSec)) bridge.setScrubberValue(masterSec - timing.frontStartSec);
    } finally {
      ctx.state.silentReanalyseVideoSync = false;
    }
  };

  const syncReanalyseDraftToTimeline = (draft, { jumpVideo = false } = {}) => {
    if (!draft?.open) {
      bridge.setTimelineDraftMode?.(false);
      bridge.setTimelineFocusRange?.(null);
      bridge.setTimelineContextMarkers?.([]);
      return;
    }
    bridge.setTimelineDraftMode?.(true);
    const activeJumpId = draft.editingId || draft.focusedItemId || null;
    const markers = (draft.items || [])
      .filter((item) => item.mode === 'moment' || item.mode === 'range')
      .map((item) => ({
        id: item.id,
        mode: item.mode,
        masterSec: item.masterSec,
        startMasterSec: item.startMasterSec,
        endMasterSec: item.endMasterSec,
        active: activeJumpId === item.id,
        title: `${formatStep1ContextCue(item)}: ${item.text}`,
      }));
    bridge.setTimelineContextMarkers?.(markers);

    if (draft.mode === 'range') {
      const sMaster = Math.max(0, Math.min(timing.durationSec - 0.6, Number(draft.startMasterSec ?? timing.impactSec - 1.5)));
      const eMaster = Math.max(sMaster + 0.5, Math.min(timing.durationSec, Number(draft.endMasterSec) || sMaster + 3.0));
      draft.startMasterSec = sMaster;
      draft.endMasterSec = eMaster;
      bridge.setTimelineFocusRange?.({
        key: 'step1-draft:range',
        startTime: formatSecMMSS(Math.max(0, sMaster - timing.frontStartSec)),
        endTime: formatSecMMSS(Math.max(0.4, eMaster - timing.frontStartSec)),
        startSec: sMaster - timing.frontStartSec,
        endSec: eMaster - timing.frontStartSec,
        startMasterSec: sMaster,
        endMasterSec: eMaster,
        cam: draft.cam,
      });
      if (jumpVideo) silentJumpVideoForReanalyse(draft.cam, sMaster);
    } else {
      bridge.setTimelineFocusRange?.(null);
      if (jumpVideo) silentJumpVideoForReanalyse(draft.cam, draft.masterSec);
    }
  };

  const syncReanalyseCueBadgeDom = (draft) => {
    if (!reanalyseSheetEl || !draft) return;
    const liveWrapEl = reanalyseSheetEl.querySelector('[data-ux-reanalyse-live-wrap]');
    if (!liveWrapEl) return;
    liveWrapEl.hidden = false;
    liveWrapEl.innerHTML = renderStep2ContextBadgeHtml(draft, { interactive: false, active: draft.mode !== 'none' });
  };

  const hideSpotlightLayer = () => {
    clearTimeout(ctx.state.reanalyseCloseTimer);
    ctx.state.reanalyseCloseTimer = 0;
    if (ctx.fn.detailWorkspacesEl) delete ctx.fn.detailWorkspacesEl.dataset.reanalyseOpen;
    bridge.setTimelineDraftMode?.(false);
    bridge.setTimelineFocusRange?.(null);
    bridge.setTimelineContextMarkers?.([]);
    const triggerBtn = getStep1RerunTriggerBtn();
    if (triggerBtn) triggerBtn.setAttribute('aria-expanded', 'false');
    if (reanalyseLayerEl && !reanalyseLayerEl.hidden) {
      reanalyseLayerEl.dataset.open = 'false';
      const skipAnim = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reducedMotion === 'true');
      if (skipAnim) {
        reanalyseLayerEl.hidden = true;
      } else {
        ctx.state.reanalyseCloseTimer = window.setTimeout(() => {
          ctx.state.reanalyseCloseTimer = 0;
          if (!isTimelineSpotlightOpen() && reanalyseLayerEl) {
            reanalyseLayerEl.hidden = true;
          }
        }, 190);
      }
    }
  };

  const closeStep1ReanalyseSheet = ({ discardDraft = false } = {}) => {
    if (store.step1ReanalyseDraft) {
      if (discardDraft) store.step1ReanalyseDraft = null;
      else store.step1ReanalyseDraft.open = false;
    }
    if (store.evidenceDraft) {
      store.evidenceDraft = null;
      const curCase = store.activeNav === 'video-detail' ? ctx.fn.currentVideoCase() : getCase(store.activeCaseId);
      if (curCase && (store.activeStep === 2 || store.activeNav === 'video-detail')) ctx.fn.renderVideoTimeline(curCase);
    }
    hideSpotlightLayer();
  };

  const normalizeContextItem = (source, fallbackId) => {
    const mode = source?.mode === 'range' || source?.mode === 'none' ? source.mode : 'moment';
    const cam = Math.max(1, Math.min(4, Number(source?.cam) || 1));
    const masterSec = Math.max(0, Math.min(timing.durationSec, Number(source?.masterSec ?? timing.impactSec)));
    const startMasterSec = Math.max(0, Math.min(timing.durationSec - 0.6, Number(source?.startMasterSec ?? Math.max(0, masterSec - 1.5))));
    const endMasterSec = Math.max(startMasterSec + 0.5, Math.min(timing.durationSec, Number(source?.endMasterSec ?? Math.min(timing.durationSec, startMasterSec + 3.0))));
    const item = {
      id: source?.id || fallbackId || `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: String(source?.text || '').trim(),
      mode,
      cam,
      masterSec,
      startMasterSec,
      endMasterSec,
    };
    item.cueLabel = formatStep1ContextCue(item);
    return item;
  };

  const commitComposerContextToDraft = (c, draft) => {
    const cleanText = String(draft?.text || '').trim() || 'Adjuster context note';
    let savedId = null;
    if (draft.editingId) {
      const idx = draft.items.findIndex((x) => x.id === draft.editingId);
      if (idx >= 0) {
        draft.items[idx] = normalizeContextItem({ ...draft, id: draft.editingId, text: cleanText }, draft.editingId);
        savedId = draft.editingId;
      } else {
        const created = normalizeContextItem({ ...draft, text: cleanText });
        draft.items.push(created);
        savedId = created.id;
      }
      draft.editingId = null;
    } else {
      const created = normalizeContextItem({ ...draft, text: cleanText });
      draft.items.push(created);
      savedId = created.id;
    }
    draft.focusedItemId = savedId;
    draft.text = '';
    const ph = bridge.getVideoPlayheadState?.() || {};
    draft.masterSec = Number.isFinite(ph.masterSec) ? ph.masterSec : draft.masterSec;
    draft.startMasterSec = Math.max(0, Math.min(timing.durationSec - 3.0, draft.masterSec - 1.5));
    draft.endMasterSec = Math.min(timing.durationSec, draft.startMasterSec + 3.0);
    return true;
  };

  const syncReanalyseSteps = (draft) => {
    const step = draft.page || 'clarify';
    reanalyseSheetEl.querySelectorAll('[data-reanalyse-page]').forEach((el) => {
      el.hidden = el.dataset.reanalysePage !== step;
    });
    const nav = reanalyseSheetEl.querySelector('[data-reanalyse-nav]');
    if (!nav) return;
    const completed = {
      clarify: Object.values(draft.answers).some(value => value && value !== 'Unclear'),
      context: Boolean(draft.items.length || draft.text?.trim()),
    };
    nav.querySelectorAll('[data-step-mark]').forEach(mark => {
      const done = completed[mark.dataset.stepMark];
      mark.dataset.complete = String(done);
      mark.firstElementChild.hidden = done;
      mark.lastElementChild.hidden = !done;
    });
  };

  const renderStep1ReanalyseSheet = (c) => {
    if (!reanalyseSheetEl || !c) return;
    const draft = store.step1ReanalyseDraft;
    if (!draft) return;

    const items = draft.items || [];

    const questions = c.videoChart ? null : clarificationQuestions(c, draft, store.questionLimit);
    reanalyseSheetEl.innerHTML = `
      <div class="ux-dialog__header">
        <div class="ux-dialog__title-wrap">
          <h3 class="ux-dialog__title">Re-analyse</h3>

        </div>
      </div>

      ${c.videoChart ? '' : `<ds-tabs class="ux-s4-tabs" data-reanalyse-nav value="${draft.page}" label="Re-analysis steps">
        <ds-tab slot="tab" value="clarify"><span class="ux-s4-tab-step ux-num" data-step-mark="clarify"><span>1</span><span hidden>${ICON_CHECK}</span></span>Clarify</ds-tab>
        <span slot="tab" class="ux-s4-tab-sep" aria-hidden="true">${ICON_ARROW_RIGHT}</span>
        <ds-tab slot="tab" value="context"><span class="ux-s4-tab-step ux-num" data-step-mark="context"><span>2</span><span hidden>${ICON_CHECK}</span></span>Add context</ds-tab>
      </ds-tabs>`}
      <div class="ux-dialog__body ux-reanalyse-sheet__body ds-scrollbar" data-ux-reanalyse-body>
        ${questions ? `<div data-reanalyse-page="clarify" class="ux-reanalyse-questions">${questions.html}</div>` : ''}
        <div data-reanalyse-page="context">
        <form class="ux-reanalyse-composer" data-ux-reanalyse-form>
          <label class="ds-label" for="ux-reanalyse-input">Context</label>
          <div class="ux-reanalyse-composer-card">
            <ds-textarea id="ux-reanalyse-input" class="ux-reanalyse-input" data-ux-reanalyse-input rows="2" placeholder="Describe what AI missed..." value="${esc(draft.text || '')}"></ds-textarea>
            <div class="ux-reanalyse-composer-card__foot">
              <div class="ux-reanalyse-composer-card__bar">
                <span class="ds-label">Evidence</span>
                <ds-segmented size="sm" class="ux-reanalyse-mode" data-ux-reanalyse-mode value="${esc(draft.mode)}" aria-label="Timestamp attachment">
                  <button value="none">None</button>
                  <button value="moment">Moment</button>
                  <button value="range">Range</button>
                </ds-segmented>
              </div>
              <div class="ux-reanalyse-composer-card__bar">
                <div class="ux-reanalyse-anchor-box__live" data-ux-reanalyse-live-wrap>
                  ${renderStep2ContextBadgeHtml(draft, { interactive: false, active: draft.mode !== 'none' })}
                </div>
                <div class="ux-reanalyse-composer__actions">
                  ${draft.editingId ? `<ds-button variant="ghost" size="sm" data-ux-reanalyse-cancel-edit>Cancel</ds-button>` : ''}
                  <ds-button type="button" variant="outline" size="sm" data-ux-reanalyse-add>
                    <span>${draft.editingId ? 'Update' : 'Save'}</span>
                  </ds-button>
                </div>
              </div>
            </div>
          </div>
        </form>

        <div class="ux-reanalyse-added">
          <div class="ux-reanalyse-added__head">
            <span class="ds-label">Saved contexts</span>
            <ds-badge pill tone="default" class="ux-num" data-ux-reanalyse-saved-count>${items.length}</ds-badge>
          </div>
          <div class="ux-reanalyse-added__list" data-ux-reanalyse-list>
            ${items.map((item) => {
              const isEditing = draft.editingId === item.id;
              const isFocused = (draft.editingId || draft.focusedItemId) === item.id;
              return `
                <div class="ux-reanalyse-card" data-ux-reanalyse-item="${esc(item.id)}"${isEditing ? ' data-editing="true"' : ''}${isFocused ? ' data-active="true"' : ''}>
                  <div class="ux-reanalyse-card__head">
                    <p class="ux-reanalyse-card__text">${esc(item.text)}</p>
                    <div class="ux-reanalyse-card__actions">
                      <ds-button variant="ghost" size="sm" icon-only data-ux-reanalyse-edit="${esc(item.id)}" aria-label="Edit context" title="Edit">
                        ${ICON_EDIT_SM}
                      </ds-button>
                      <ds-button variant="ghost" size="sm" icon-only data-ux-reanalyse-del="${esc(item.id)}" aria-label="Remove context" title="Remove">
                        ${ICON_TRASH_SM}
                      </ds-button>
                    </div>
                  </div>
                  <div class="ux-reanalyse-card__meta">
                    ${renderStep2ContextBadgeHtml(item, { interactive: true, active: isFocused })}
                  </div>
                </div>
              `;
             }).join('')}
          </div>
        </div>
        </div>
      </div>

      <div class="ux-dialog__footer">
        <ds-button variant="secondary" data-ux-reanalyse-close>Cancel</ds-button>
        <ds-button variant="primary" data-ux-reanalyse-run>
          <span>Re-analyse</span>
        </ds-button>
      </div>
    `;

    syncReanalyseSteps(draft);
    const switchPage = (page) => {
      draft.page = page;
      reanalyseSheetEl.querySelector('[data-reanalyse-nav]').value = page;
      syncReanalyseSteps(draft);
      if (page === 'context') requestAnimationFrame(() => modeSeg?.syncThumb?.());
      reanalyseSheetEl.querySelector('[data-ux-reanalyse-body]').scrollTop = 0;
    };
    reanalyseSheetEl.querySelector('[data-reanalyse-nav]')?.addEventListener('ds-change', e => switchPage(e.detail.value));
    if (!c.videoChart) questions.bind(reanalyseSheetEl, () => syncReanalyseSteps(draft));

    const modeSeg = reanalyseSheetEl.querySelector('[data-ux-reanalyse-mode]');
    const textareaEl = reanalyseSheetEl.querySelector('[data-ux-reanalyse-input]');
    if (textareaEl) textareaEl.value = draft.text || '';
    const addBtnEl = reanalyseSheetEl.querySelector('[data-ux-reanalyse-add]');
    const runBtnEl = reanalyseSheetEl.querySelector('[data-ux-reanalyse-run]');

    if (modeSeg) {
      requestAnimationFrame(() => modeSeg.syncThumb?.());
      modeSeg.addEventListener('ds-change', (e) => {
        const nextMode = e.detail?.value || 'moment';
        if (draft.mode === nextMode) return;
        draft.mode = nextMode;
        const ph = bridge.getVideoPlayheadState?.() || {};
        if (nextMode === 'moment') {
          draft.masterSec = Number.isFinite(ph.masterSec) ? ph.masterSec : draft.masterSec;
          draft.cam = Number(ph.activeCamId || draft.cam || 1);
        } else if (nextMode === 'range') {
          const center = Number.isFinite(ph.masterSec) ? ph.masterSec : draft.masterSec;
          draft.startMasterSec = Math.max(0, Math.min(timing.durationSec - 3.0, center - 1.5));
          draft.endMasterSec = Math.min(timing.durationSec, draft.startMasterSec + 3.0);
          draft.cam = Number(ph.activeCamId || draft.cam || 1);
        }
        syncReanalyseCueBadgeDom(draft);
        syncReanalyseDraftToTimeline(draft, { jumpVideo: false });
        textareaEl?.focus({ preventScroll: true });
      });
    }

    const syncDraftText = (nextVal) => {
      draft.text = String(nextVal ?? '');
      syncReanalyseSteps(draft);
    };

    textareaEl?.addEventListener('input', () => syncDraftText(textareaEl.value));
    textareaEl?.addEventListener('ds-input', (e) => syncDraftText(e.detail?.value ?? textareaEl.value));

    const handleCommitDraft = () => {
      if (textareaEl && typeof textareaEl.value === 'string') {
        draft.text = textareaEl.value;
      }
      if (!commitComposerContextToDraft(c, draft)) {
        textareaEl?.focus({ preventScroll: true });
        return;
      }
      syncReanalyseDraftToTimeline(draft, { jumpVideo: false });
      renderStep1ReanalyseSheet(c);
      requestAnimationFrame(() => {
        reanalyseSheetEl.querySelector('[data-ux-reanalyse-body]').scrollTop = 0;
        reanalyseSheetEl.querySelector('[data-ux-reanalyse-input]').focus({ preventScroll: true });
      });
    };

    addBtnEl?.addEventListener('click', (e) => {
      e.preventDefault();
      if (!addBtnEl.disabled) handleCommitDraft();
    });

    textareaEl?.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        runBtnEl?.click();
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (draft.text?.trim()) handleCommitDraft();
      }
    });

    reanalyseSheetEl.querySelector('[data-ux-reanalyse-form]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      handleCommitDraft();
    });

    reanalyseSheetEl.querySelectorAll('[data-ux-reanalyse-cue-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.uxReanalyseCueJump;
        const item = draft.items.find((x) => x.id === id);
        if (!item || item.mode === 'none') return;
        draft.focusedItemId = item.id;
        if (item.mode === 'range') {
          silentJumpVideoForReanalyse(item.cam, item.startMasterSec);
        } else {
          silentJumpVideoForReanalyse(item.cam, item.masterSec);
        }
        syncReanalyseDraftToTimeline(draft, { jumpVideo: false });
        reanalyseSheetEl.querySelectorAll('[data-ux-reanalyse-item]').forEach((cardEl) => {
          cardEl.dataset.active = String(cardEl.dataset.uxReanalyseItem === id);
        });
        reanalyseSheetEl.querySelectorAll('[data-ux-reanalyse-cue-jump]').forEach((el) => {
          el.dataset.active = String(el.dataset.uxReanalyseCueJump === id);
        });
      });
    });

    reanalyseSheetEl.querySelectorAll('[data-ux-reanalyse-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.uxReanalyseEdit;
        const item = draft.items.find((x) => x.id === id);
        if (!item) return;
        draft.editingId = item.id;
        draft.focusedItemId = item.id;
        draft.text = item.text;
        draft.mode = item.mode;
        draft.cam = item.cam;
        draft.masterSec = item.masterSec;
        draft.startMasterSec = item.startMasterSec;
        draft.endMasterSec = item.endMasterSec;
        syncReanalyseDraftToTimeline(draft, { jumpVideo: item.mode !== 'none' });
        renderStep1ReanalyseSheet(c);
        requestAnimationFrame(() => {
          const inp = reanalyseSheetEl.querySelector('[data-ux-reanalyse-input]');
          if (inp) {
            inp.focus({ preventScroll: true });
            inp.setSelectionRange?.(inp.value.length, inp.value.length);
          }
        });
      });
    });

    reanalyseSheetEl.querySelectorAll('[data-ux-reanalyse-del]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.uxReanalyseDel;
        draft.items = draft.items.filter((x) => x.id !== id);
        if (draft.editingId === id) {
          draft.editingId = null;
          draft.text = '';
        }
        if (draft.focusedItemId === id) draft.focusedItemId = null;
        syncReanalyseDraftToTimeline(draft, { jumpVideo: false });
        renderStep1ReanalyseSheet(c);
      });
    });

    reanalyseSheetEl.querySelector('[data-ux-reanalyse-cancel-edit]')?.addEventListener('click', () => {
      draft.editingId = null;
      draft.text = '';
      syncReanalyseDraftToTimeline(draft, { jumpVideo: false });
      renderStep1ReanalyseSheet(c);
    });

    reanalyseSheetEl.querySelectorAll('[data-ux-reanalyse-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeStep1ReanalyseSheet({ discardDraft: false }));
    });

    runBtnEl?.addEventListener('click', () => {
      if (!c.videoChart && warnIfBusy(ctx, c, { reanalyseStep: 1 })) return;
      if (draft.text?.trim()) commitComposerContextToDraft(c, draft);
      const finalContexts = (draft.items || []).map((item) => normalizeContextItem(item, item.id));
      if (ctx.fn.runningStepState?.[1]) return;
      ctx.state.pendingStep1Answers = { caseId: c.id, answers: { ...draft.answers } };
      closeStep1ReanalyseSheet({ discardDraft: false });
      rerunStep1(c, finalContexts);
    });
  };

  ctx.fn.runStep1Clarifications = (c, answers) => {
    if (!c || c.isClosed || ctx.fn.runningStepState?.[1]) return false;
    if (!c.videoChart && warnIfBusy(ctx, c, { reanalyseStep: 1 })) return false;
    const draft = store.step1ReanalyseDraft?.caseId === c.id ? store.step1ReanalyseDraft : null;
    if (draft?.text?.trim()) commitComposerContextToDraft(c, draft);
    ctx.state.pendingStep1Answers = { caseId: c.id, answers: { ...(draft?.answers || {}), ...answers } };
    rerunStep1(c, draft?.items || c.step1Contexts || []);
    return true;
  };

  const openStep1ReanalyseSheet = (c, page = null) => {
    if (!c || c.isClosed || ctx.fn.runningStepState?.[1] || !reanalyseLayerEl || !reanalyseSheetEl) return;
    clearTimeout(ctx.state.reanalyseCloseTimer);
    ctx.state.reanalyseCloseTimer = 0;
    store.evidenceDraft = null;
    delete reanalyseSheetEl.dataset.sheetMode;
    bridge.setAgentPanelOpen?.(false);

    const ph = bridge.getVideoPlayheadState?.() || {};
    const curCam = Math.max(1, Math.min(4, Number(ph.activeCamId || ctx.fn.videoCanvasEl?.dataset.activeCam || 1)));
    const curMaster = Number.isFinite(ph.masterSec) ? ph.masterSec : timing.impactSec;

    if (c.videoChart) page = 'context';
    if (!store.step1ReanalyseDraft || store.step1ReanalyseDraft.caseId !== c.id) {
      store.step1ReanalyseDraft = {
        caseId: c.id,
        answers: {},
        page: page || ((c.step1Result?.clarifications || []).some(q => q.answer == null) ? 'clarify' : 'context'),
        open: true,
        items: (c.step1Contexts || []).map((item) => normalizeContextItem(item, item.id)),
        editingId: null,
        focusedItemId: null,
        text: '',
        mode: 'moment',
        cam: curCam,
        masterSec: curMaster,
        startMasterSec: Math.max(0, Math.min(timing.durationSec - 3.0, curMaster - 1.5)),
        endMasterSec: Math.min(timing.durationSec, Math.max(0, Math.min(timing.durationSec - 3.0, curMaster - 1.5)) + 3.0),
      };
    } else {
      store.step1ReanalyseDraft.open = true;
      if (page) store.step1ReanalyseDraft.page = page;
    }

    const triggerBtn = getStep1RerunTriggerBtn();
    if (triggerBtn) triggerBtn.setAttribute('aria-expanded', 'true');
    if (ctx.fn.detailWorkspacesEl) ctx.fn.detailWorkspacesEl.dataset.reanalyseOpen = 'true';

    renderStep1ReanalyseSheet(c);
    syncReanalyseDraftToTimeline(store.step1ReanalyseDraft, { jumpVideo: false });

    reanalyseLayerEl.hidden = false;
    syncReanalyseSheetPosition();
    requestAnimationFrame(() => {
      if (store.step1ReanalyseDraft?.open && reanalyseLayerEl) {
        syncReanalyseSheetPosition();
        reanalyseLayerEl.dataset.open = 'true';
        reanalyseSheetEl.focus({ preventScroll: true });
      }
    });
  };

  reanalyseScrimEl?.addEventListener('click', () => {
    if (isTimelineSpotlightOpen()) closeStep1ReanalyseSheet({ discardDraft: false });
  });

  window.addEventListener('resize', () => {
    if (isTimelineSpotlightOpen()) syncReanalyseSheetPosition();
  });

  videoPanelScrollEl?.addEventListener('scroll', () => {
    if (isTimelineSpotlightOpen()) syncReanalyseSheetPosition();
  }, { passive: true });

  document.addEventListener('ux-agent-panel-opened', () => {
    if (isTimelineSpotlightOpen()) closeStep1ReanalyseSheet({ discardDraft: false });
  });

  document.addEventListener('ux-camera-change', (e) => {
    if (ctx.state.silentReanalyseVideoSync) return;
    const step1Draft = store.step1ReanalyseDraft;
    if (step1Draft?.open && (store.activeStep === 1 || store.activeNav === 'video-detail')) {
      const nextCam = Math.max(1, Math.min(4, Number(e.detail?.camId) || step1Draft.cam));
      if (step1Draft.cam === nextCam) return;
      step1Draft.cam = nextCam;
      syncReanalyseCueBadgeDom(step1Draft);
      return;
    }
    const evDraft = store.evidenceDraft;
    if (evDraft?.open && (store.activeStep === 2 || evDraft.videoEditor)) {
      const nextCam = Math.max(1, Math.min(4, Number(e.detail?.camId) || evDraft.cam));
      if (evDraft.cam === nextCam) return;
      evDraft.cam = nextCam;
      ctx.fn.syncStep2EvidenceBadgeDom(evDraft);
    }
  });

  document.addEventListener('ux-timeline-context-marker-click', (e) => {
    if ((store.activeStep === 2 || store.evidenceDraft?.videoEditor) && store.evidenceDraft?.open && store.evidenceDraft.type !== 'range') {
      const evDraft = store.evidenceDraft;
      const item = (evDraft.momentItems || []).find((x) => String(x.id) === String(e.detail?.id));
      if (!item) return;
      evDraft.activeMomentId = item.id;
      evDraft.cam = item.cam;
      evDraft.masterSec = item.masterSec;
      silentJumpVideoForReanalyse(item.cam, item.masterSec);
      ctx.fn.syncStep2EvidenceBadgeDom(evDraft);
      ctx.fn.syncStep2EvidenceDraftToTimeline(evDraft, { jumpVideo: false });
      return;
    }
    const draft = store.step1ReanalyseDraft;
    if (!draft?.open || (store.activeStep !== 1 && store.activeNav !== 'video-detail')) return;
    const item = draft.items.find((x) => x.id === e.detail?.id);
    if (!item) return;
    draft.focusedItemId = item.id;
    if (item.mode === 'range') {
      silentJumpVideoForReanalyse(item.cam, item.startMasterSec);
    } else if (item.mode === 'moment') {
      silentJumpVideoForReanalyse(item.cam, item.masterSec);
    }
    syncReanalyseDraftToTimeline(draft, { jumpVideo: false });
    reanalyseSheetEl?.querySelectorAll('[data-ux-reanalyse-item]').forEach((cardEl) => {
      cardEl.dataset.active = String(cardEl.dataset.uxReanalyseItem === item.id);
    });
    reanalyseSheetEl?.querySelectorAll('[data-ux-reanalyse-cue-jump]').forEach((el) => {
      el.dataset.active = String(el.dataset.uxReanalyseCueJump === item.id);
    });
    reanalyseSheetEl?.querySelector(`[data-ux-reanalyse-item="${item.id}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  });

  const rerunStep1 = (c, contextsInput = []) => {
    if (!c || c.isClosed) return;
    if (!c.videoChart && ctx.fn.prepareBranchForReanalyse?.(c, 1)?.blocked) return;
    let normalizedContexts = [];
    if (Array.isArray(contextsInput)) {
      normalizedContexts = contextsInput
        .map((item) => normalizeContextItem(item, item?.id))
        .filter((item) => item.text);
    } else if (typeof contextsInput === 'string' && contextsInput.trim()) {
      normalizedContexts = [normalizeContextItem({ text: contextsInput.trim(), mode: 'none', cam: 1 })];
    }
    c.step1Contexts = normalizedContexts;
    if (normalizedContexts.length) {
      c.rerunGuidance = {
        ...(c.rerunGuidance || {}),
        1: normalizedContexts.map((x) => (x.cueLabel ? `${x.cueLabel}: ${x.text}` : x.text)).join(' | '),
      };
      c.guidanceBoostByStep = {
        ...(c.guidanceBoostByStep || {}),
        1: normalizedContexts.reduce((sum, item) => sum + (item.mode === 'none' ? 2 : 4), 0),
      };
    } else {
      if (c.rerunGuidance) delete c.rerunGuidance[1];
      if (c.guidanceBoostByStep) delete c.guidanceBoostByStep[1];
    }
    const pending = ctx.state.pendingStep1Answers;
    if (pending?.caseId === c.id) {
      const answers = Object.entries(pending.answers).filter(([, value]) => value)
        .map(([id, value]) => `${step1Questions[id]?.[0] || id}: ${value}`).join(' | ');
      if (answers) c.rerunGuidance = { ...c.rerunGuidance, 1: [c.rerunGuidance?.[1], answers].filter(Boolean).join(' | ') };
    }
    if (c.videoChart) {
      ctx.fn.reanalyseVideoCase(c, pending?.caseId === c.id ? pending.answers : {});
      if (pending?.caseId === c.id) delete ctx.state.pendingStep1Answers;
      return;
    }
    ctx.fn.hideCondThumbTip();
    c.analysisDone = false;
    c.lowMatchSimulation = false;
    if (c.stage === 'undetermined') c.stage = 'pending_chart';
    delete store.expandedScenarioByCase[c.id];
    store.activeConditionTarget = null;
    ctx.fn.clearTimelineRangeFocus(c, false);
    ctx.fn.renderStageOverlay(null);
    bridge.setVideoPlaying(false);
    ctx.state.lastCam1RefSec = 0;
    bridge.setScrubberValue(0);
    ctx.fn.renderVideoTimeline(c);
    if (ctx.fn.analysingEl) delete ctx.fn.analysingEl.dataset.renderedKey;
    logActivity(
      c.id,
      'ANALYSIS',
      normalizedContexts.length
        ? `Re-ran Step 1 analysis (${normalizedContexts.length} context${normalizedContexts.length === 1 ? '' : 's'})`
        : 'Re-ran 4-cam AI reasoning pipeline',
      'Adjuster'
    );
    ctx.fn.renderBanners(c);
    ctx.fn.renderCaseQueueRows();
    ctx.fn.renderStep1(c, true);
  };

  ctx.fn.reanalyseLayerEl = reanalyseLayerEl;
  ctx.fn.reanalyseSheetEl = reanalyseSheetEl;
  ctx.fn.formatMasterShort = formatMasterShort;
  ctx.fn.renderStep2ContextBadgeHtml = renderStep2ContextBadgeHtml;
  ctx.fn.isStep1ReanalyseOpen = isStep1ReanalyseOpen;
  ctx.fn.isStep2EvidenceSheetOpen = isStep2EvidenceSheetOpen;
  ctx.fn.syncReanalyseSheetPosition = syncReanalyseSheetPosition;
  ctx.fn.silentJumpVideoForReanalyse = silentJumpVideoForReanalyse;
  ctx.fn.syncReanalyseCueBadgeDom = syncReanalyseCueBadgeDom;
  ctx.fn.hideSpotlightLayer = hideSpotlightLayer;
  ctx.fn.closeStep1ReanalyseSheet = closeStep1ReanalyseSheet;
  ctx.fn.openStep1ReanalyseSheet = openStep1ReanalyseSheet;
}
