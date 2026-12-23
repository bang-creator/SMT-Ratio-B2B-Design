import { esc, formatSecMMSS } from '../../shared/formatters.js';

export function registerFrameLightbox(ctx) {
  const { bridge, dialogs, isDialogOpen, openDialogSmooth, store } = ctx;

  const LB_ARROW_LEFT_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 6L9 12L15 18" stroke="currentColor" stroke-width="1.8" stroke-miterlimit="16"/></svg>';

  const LB_ARROW_RIGHT_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9.00005 6L15 12L9 18" stroke="currentColor" stroke-width="1.8" stroke-miterlimit="16"/></svg>';

  ctx.state.activeLightboxState = null;

  const setImgSrcIfChanged = (imgEl, src, alt) => {
    if (!imgEl) return;
    if (imgEl.getAttribute('src') !== src) imgEl.setAttribute('src', src);
    if (alt !== undefined && imgEl.getAttribute('alt') !== alt) imgEl.setAttribute('alt', alt);
  };

  const setReticleIfChanged = (el) => {
    if (!el) return;
    el.dataset.reticleKey = '';
    el.innerHTML = '';
    el.hidden = true;
  };

  const syncKeyframeModalInPlace = () => {
    const st = ctx.state.activeLightboxState;
    const dlg = dialogs.frameLightbox;
    if (!st || !dlg) return;
    const titleEl = dlg.querySelector('[data-ux-lightbox-title]');
    const bodyEl = dlg.querySelector('[data-ux-lightbox-body]');
    if (!bodyEl) return;

    const isRangeGallery = st.ev?.type === 'range';
    const activeMoment = st.moments[st.momentIdx] || st.moments[0];
    const activeFrame = activeMoment.frames.find((f) => f.cam === st.activeCam) || activeMoment.frames[0];

    if (titleEl) titleEl.textContent = st.ev.title || 'Keyframe inspection';

    const kfMetaEl = bodyEl.querySelector('[data-ux-lb-kf-meta]');
    if (kfMetaEl) {
      kfMetaEl.textContent = `Keyframe ${st.momentIdx + 1} of ${st.moments.length} · ${activeMoment.shortTime}`;
    }

    bodyEl.querySelectorAll('[data-ux-lb-moment]').forEach((btn) => {
      const mIdx = Number(btn.dataset.uxLbMoment);
      btn.setAttribute('aria-selected', String(mIdx === st.momentIdx));
    });

    const prevBtn = bodyEl.querySelector('[data-ux-lb-prev-moment]');
    const nextBtn = bodyEl.querySelector('[data-ux-lb-next-moment]');
    const stagePrevBtn = bodyEl.querySelector('[data-ux-lb-stage-prev]');
    const stageNextBtn = bodyEl.querySelector('[data-ux-lb-stage-next]');
    const posEl = bodyEl.querySelector('[data-ux-lb-pos]');
    if (prevBtn) prevBtn.disabled = st.momentIdx <= 0;
    if (nextBtn) nextBtn.disabled = st.momentIdx >= st.moments.length - 1;
    const totalNavItems = isRangeGallery
      ? st.moments.length
      : st.moments.reduce((sum, m) => sum + (m.frames?.length || 0), 0);
    if (stagePrevBtn) stagePrevBtn.disabled = totalNavItems <= 1;
    if (stageNextBtn) stageNextBtn.disabled = totalNavItems <= 1;
    if (posEl) posEl.textContent = `${st.momentIdx + 1}/${st.moments.length}`;

    const viewSeg = bodyEl.querySelector('[data-ux-lb-view-seg]');
    if (viewSeg) {
      viewSeg.value = st.viewMode;
      requestAnimationFrame(() => viewSeg.syncThumb?.());
    }

    const singlePane = bodyEl.querySelector('[data-ux-lb-single-pane]');
    const gridPane = bodyEl.querySelector('[data-ux-lb-grid-pane]');
    if (singlePane) singlePane.hidden = st.viewMode === 'grid';
    if (gridPane) {
      gridPane.hidden = st.viewMode !== 'grid';
      gridPane.setAttribute('aria-label', `4 synchronized cameras at ${activeMoment.shortTime}`);
    }

    const mainImg = bodyEl.querySelector('[data-ux-lb-main-img]');
    const mainReticle = bodyEl.querySelector('[data-ux-lb-main-reticle]');
    const hudCam = bodyEl.querySelector('[data-ux-lb-hud-cam]');
    const hudTime = bodyEl.querySelector('[data-ux-lb-hud-time]');
    setImgSrcIfChanged(mainImg, activeFrame.imgSrc, `${activeMoment.label} · ${activeFrame.camLabel}`);
    setReticleIfChanged(mainReticle, activeFrame.reticle);
    if (hudCam) hudCam.textContent = activeFrame.camLabel;
    if (hudTime) hudTime.textContent = isRangeGallery ? activeMoment.shortTime : activeFrame.localTime;

    const camGroup = bodyEl.querySelector('.ux-lb-cam-group');
    const camStrip = bodyEl.querySelector('.ux-lb-cam-strip');
    if (isRangeGallery) {
      if (camGroup) camGroup.setAttribute('aria-label', `Range keyframes (${st.moments.length})`);
      if (camStrip) camStrip.setAttribute('aria-label', 'Keyframes in range');
      st.moments.forEach((m, mIdx) => {
        const kfFrame = m.frames.find((f) => f.cam === st.activeCam) || m.frames[0];
        const card = bodyEl.querySelector(`.ux-lb-cam-card[data-ux-lb-kf-idx="${mIdx}"]`);
        if (card && kfFrame) {
          const isActive = mIdx === st.momentIdx;
          card.setAttribute('aria-selected', String(isActive));
          card.dataset.active = String(isActive);
          setImgSrcIfChanged(card.querySelector('.ux-lb-cam-card__img'), kfFrame.imgSrc, '');
          const nameEl = card.querySelector('[data-ux-lb-cam-name]');
          const timeEl = card.querySelector('[data-ux-lb-cam-time]');
          if (nameEl) nameEl.textContent = mIdx === st.primaryMomentIdx ? 'Main' : `Frame ${mIdx + 1}`;
          if (timeEl) timeEl.textContent = m.shortTime;
        }
      });
    } else {
      if (camGroup) camGroup.setAttribute('aria-label', `4 camera angles at ${activeMoment.shortTime}`);
      if (camStrip) camStrip.setAttribute('aria-label', `Camera angles for ${activeMoment.shortTime}`);
      activeMoment.frames.forEach((fr) => {
        const card = bodyEl.querySelector(`.ux-lb-cam-card[data-ux-lb-cam="${fr.cam}"]`);
        if (card) {
          const isActive = fr.cam === st.activeCam;
          card.setAttribute('aria-selected', String(isActive));
          card.dataset.active = String(isActive);
          setImgSrcIfChanged(card.querySelector('.ux-lb-cam-card__img'), fr.imgSrc, '');
          const nameEl = card.querySelector('[data-ux-lb-cam-name]');
          const timeEl = card.querySelector('[data-ux-lb-cam-time]');
          if (nameEl) nameEl.textContent = fr.camShort;
          if (timeEl) timeEl.textContent = fr.localTime;
        }
      });
    }

    activeMoment.frames.forEach((fr) => {
      const cell = bodyEl.querySelector(`.ux-lb-grid-cell[data-ux-lb-grid-cam="${fr.cam}"]`);
      if (cell) {
        const isActive = fr.cam === st.activeCam;
        cell.dataset.active = String(isActive);
        cell.setAttribute('aria-label', `Focus ${fr.camLabel} at ${fr.localTime}`);
        setImgSrcIfChanged(cell.querySelector('.ux-lb-stage__img'), fr.imgSrc, `${activeMoment.label} · ${fr.camLabel}`);
        const cellReticle = cell.querySelector('[data-ux-lb-grid-reticle]');
        if (cellReticle) {
          setReticleIfChanged(cellReticle, '');
        }
        const camLabelEl = cell.querySelector('[data-ux-lb-grid-camlabel]');
        const cellTimeEl = cell.querySelector('[data-ux-lb-grid-time]');
        if (camLabelEl) camLabelEl.textContent = fr.camLabel;
        if (cellTimeEl) cellTimeEl.textContent = fr.localTime;
      }
    });

    if (st.previewOnly) return;
    store.activeStep2EvidenceTag = { chartCode: st.chart.code, evId: st.ev.id, key: st.evKey };
    store.activeConditionTarget = {
      key: st.evKey,
      sec: activeMoment.cam1Sec,
      cam: activeFrame.cam,
      frame: activeMoment.shortTime,
      highlight: activeMoment.label,
      hud: activeMoment.hud,
      reticle: activeFrame.reticle,
    };
    bridge.setVideoPlaying(false);
    bridge.setScrubberValue(activeMoment.cam1Sec);
    bridge.setActiveCamera(String(activeFrame.cam));
    ctx.fn.renderStageOverlay(store.activeConditionTarget);
    ctx.fn.syncLinkedEvidenceHighlight();
  };

  const mountKeyframeModalSkeleton = (bodyEl, st) => {
    if (!bodyEl || !st) return;
    const isRangeGallery = st.ev?.type === 'range';
    const isGrid = st.viewMode === 'grid';
    const baseFrames = (st.moments[0] && st.moments[0].frames) || [];
    bodyEl.innerHTML = `
      <div class="ux-lb-shell" data-lb-kind="${isRangeGallery ? 'range' : 'moment'}">
        <div class="ux-lb-moments-bar">
          ${isRangeGallery ? `
            <span class="ux-lb-kf-meta ux-num" data-ux-lb-kf-meta>Keyframe 1 of ${st.moments.length}</span>
          ` : `
            <div class="ux-lb-moments-rail ds-scrollbar" role="tablist" aria-label="Moments">
              ${st.moments.map((m, mIdx) => `
                <button type="button" class="ux-lb-moment-tab" role="tab" aria-selected="false" data-ux-lb-moment="${mIdx}">
                  ${m.isPrimary ? '<span class="ux-lb-moment-tab__dot" aria-hidden="true"></span>' : ''}
                  <span class="ux-lb-moment-tab__time ux-num">${esc(m.shortTime)}</span>
                  <span class="ux-lb-moment-tab__label">${esc(m.label)}</span>
                </button>
              `).join('')}
            </div>
          `}
          <div class="ux-lb-bar-actions">
            <div class="ux-lb-step-btns" role="group" aria-label="Navigate keyframes">
              <ds-button variant="secondary" icon-only data-ux-lb-prev-moment aria-label="Previous keyframe">
                ${LB_ARROW_LEFT_SVG}
              </ds-button>
              <span class="ux-lb-step-pos ux-num" data-ux-lb-pos>1/${st.moments.length}</span>
              <ds-button variant="secondary" icon-only data-ux-lb-next-moment aria-label="Next keyframe">
                ${LB_ARROW_RIGHT_SVG}
              </ds-button>
            </div>
            ${st.previewOnly ? '' : `<ds-segmented size="sm" class="ux-lb-view-toggle" data-ux-lb-view-seg value="${isGrid ? 'grid' : 'single'}" aria-label="Camera layout">
              <button value="single" data-icon="image">1 cam</button>
              <button value="grid" data-icon="grid-view">4 cams</button>
            </ds-segmented>`}
          </div>
        </div>

        <div class="ux-lb-viewport">
          <div class="ux-lb-single-pane" data-ux-lb-single-pane>
            <div class="ux-lb-stage">
              <img class="ux-lb-stage__img" data-ux-lb-main-img src="" alt="" decoding="async" />
              <ds-button variant="ghost" icon-only class="ux-lb-stage__nav ux-lb-stage__nav--prev" data-ux-lb-stage-prev aria-label="${isRangeGallery ? 'Previous keyframe' : 'Previous camera frame'}">
                ${LB_ARROW_LEFT_SVG}
              </ds-button>
              <ds-button variant="ghost" icon-only class="ux-lb-stage__nav ux-lb-stage__nav--next" data-ux-lb-stage-next aria-label="${isRangeGallery ? 'Next keyframe' : 'Next camera frame'}">
                ${LB_ARROW_RIGHT_SVG}
              </ds-button>
              <div class="ux-lb-stage__hud-top">
                <span class="ux-lb-pill" data-ux-lb-hud-cam></span>
                <span class="ux-lb-pill ux-num" data-ux-lb-hud-time></span>
              </div>
            </div>

            <div class="ux-lb-cam-group" role="region" aria-label="${isRangeGallery ? 'Keyframes in range' : '4 camera angles'}">
              <div class="ux-lb-cam-strip" role="listbox" aria-label="${isRangeGallery ? 'Keyframes' : 'Camera angles'}">
                ${isRangeGallery ? st.moments.map((m, mIdx) => {
                  const kfFrame = m.frames.find((f) => f.cam === st.activeCam) || m.frames[0];
                  return `
                    <button type="button" class="ux-lb-cam-card" role="option" aria-selected="false" data-active="false" data-ux-lb-kf-idx="${mIdx}">
                      <div class="ux-lb-cam-card__media">
                        <img class="ux-lb-cam-card__img" src="${esc(kfFrame?.imgSrc || '')}" alt="" decoding="async" />
                      </div>
                      <div class="ux-lb-cam-card__foot">
                        <span class="ux-lb-cam-card__name" data-ux-lb-cam-name></span>
                        <span class="ux-lb-cam-card__time ux-num" data-ux-lb-cam-time></span>
                      </div>
                    </button>
                  `;
                }).join('') : baseFrames.map((fr) => `
                  <button type="button" class="ux-lb-cam-card" role="option" aria-selected="false" data-active="false" data-ux-lb-cam="${fr.cam}">
                    <div class="ux-lb-cam-card__media">
                      <img class="ux-lb-cam-card__img" src="${fr.imgSrc}" alt="" decoding="async" />
                    </div>
                    <div class="ux-lb-cam-card__foot">
                      <span class="ux-lb-cam-card__name" data-ux-lb-cam-name></span>
                      <span class="ux-lb-cam-card__time ux-num" data-ux-lb-cam-time></span>
                    </div>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="ux-lb-grid-4" data-ux-lb-grid-pane role="group" aria-label="4 synchronized cameras" hidden>
            ${st.previewOnly ? '' : baseFrames.map((fr) => `
              <button type="button" class="ux-lb-grid-cell" data-ux-lb-grid-cam="${fr.cam}" data-active="false" aria-label="">
                <img class="ux-lb-stage__img" src="${fr.imgSrc}" alt="" decoding="async" />
                <div class="ux-lb-stage__hud-top">
                  <span class="ux-lb-pill" data-ux-lb-grid-camlabel></span>
                </div>
                <div class="ux-lb-stage__hud-bottom">
                  <span class="ux-lb-pill ux-num" data-ux-lb-grid-time></span>
                </div>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    const stepLightboxKeyframe = (dir) => {
      if (!ctx.state.activeLightboxState) return;
      const mLen = ctx.state.activeLightboxState.moments.length;
      if (!mLen) return;
      if (ctx.state.activeLightboxState.ev?.type === 'range') {
        ctx.state.activeLightboxState.momentIdx = ((ctx.state.activeLightboxState.momentIdx + dir) % mLen + mLen) % mLen;
        syncKeyframeModalInPlace();
        return;
      }
      const curMoment = ctx.state.activeLightboxState.moments[ctx.state.activeLightboxState.momentIdx] || ctx.state.activeLightboxState.moments[0];
      if (!curMoment || !curMoment.frames.length) return;
      const camIdx = Math.max(0, curMoment.frames.findIndex((f) => f.cam === ctx.state.activeLightboxState.activeCam));
      const nextCamIdx = camIdx + dir;
      if (nextCamIdx >= 0 && nextCamIdx < curMoment.frames.length) {
        ctx.state.activeLightboxState.activeCam = curMoment.frames[nextCamIdx].cam;
        syncKeyframeModalInPlace();
        return;
      }
      const nextMomentIdx = ((ctx.state.activeLightboxState.momentIdx + dir) % mLen + mLen) % mLen;
      const nextMoment = ctx.state.activeLightboxState.moments[nextMomentIdx];
      const edgeFrame = dir > 0 ? nextMoment.frames[0] : nextMoment.frames[nextMoment.frames.length - 1];
      ctx.state.activeLightboxState.momentIdx = nextMomentIdx;
      if (edgeFrame) ctx.state.activeLightboxState.activeCam = edgeFrame.cam;
      syncKeyframeModalInPlace();
    };

    bodyEl.querySelector('[data-ux-lb-stage-prev]')?.addEventListener('click', () => stepLightboxKeyframe(-1));
    bodyEl.querySelector('[data-ux-lb-stage-next]')?.addEventListener('click', () => stepLightboxKeyframe(1));

    bodyEl.querySelectorAll('[data-ux-lb-kf-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!ctx.state.activeLightboxState) return;
        const mLen = ctx.state.activeLightboxState.moments.length;
        const nextIdx = Math.max(0, Math.min(mLen - 1, Number(btn.dataset.uxLbKfIdx) || 0));
        ctx.state.activeLightboxState.momentIdx = nextIdx;
        syncKeyframeModalInPlace();
      });
    });

    bodyEl.querySelectorAll('[data-ux-lb-moment]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!ctx.state.activeLightboxState) return;
        ctx.state.activeLightboxState.momentIdx = Number(btn.dataset.uxLbMoment) || 0;
        const nextM = ctx.state.activeLightboxState.moments[ctx.state.activeLightboxState.momentIdx];
        if (nextM?.cam && ctx.state.activeLightboxState.ev?.type !== 'range') ctx.state.activeLightboxState.activeCam = nextM.cam;
        syncKeyframeModalInPlace();
      });
    });
    bodyEl.querySelector('[data-ux-lb-prev-moment]')?.addEventListener('click', () => {
      if (ctx.state.activeLightboxState && ctx.state.activeLightboxState.momentIdx > 0) {
        ctx.state.activeLightboxState.momentIdx -= 1;
        const nextM = ctx.state.activeLightboxState.moments[ctx.state.activeLightboxState.momentIdx];
        if (nextM?.cam && ctx.state.activeLightboxState.ev?.type !== 'range') ctx.state.activeLightboxState.activeCam = nextM.cam;
        syncKeyframeModalInPlace();
      }
    });
    bodyEl.querySelector('[data-ux-lb-next-moment]')?.addEventListener('click', () => {
      if (ctx.state.activeLightboxState && ctx.state.activeLightboxState.momentIdx + 1 < ctx.state.activeLightboxState.moments.length) {
        ctx.state.activeLightboxState.momentIdx += 1;
        const nextM = ctx.state.activeLightboxState.moments[ctx.state.activeLightboxState.momentIdx];
        if (nextM?.cam && ctx.state.activeLightboxState.ev?.type !== 'range') ctx.state.activeLightboxState.activeCam = nextM.cam;
        syncKeyframeModalInPlace();
      }
    });
    const viewSegEl = bodyEl.querySelector('[data-ux-lb-view-seg]');
    if (viewSegEl) {
      requestAnimationFrame(() => viewSegEl.syncThumb?.());
      viewSegEl.addEventListener('ds-change', (e) => {
        if (!ctx.state.activeLightboxState) return;
        ctx.state.activeLightboxState.viewMode = e.detail?.value === 'grid' ? 'grid' : 'single';
        syncKeyframeModalInPlace();
      });
    }
    bodyEl.querySelectorAll('[data-ux-lb-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!ctx.state.activeLightboxState) return;
        ctx.state.activeLightboxState.activeCam = Number(btn.dataset.uxLbCam) || 1;
        syncKeyframeModalInPlace();
      });
    });
    bodyEl.querySelectorAll('[data-ux-lb-grid-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!ctx.state.activeLightboxState) return;
        const nextCam = Number(btn.dataset.uxLbGridCam) || 1;
        ctx.state.activeLightboxState.activeCam = nextCam;
        ctx.state.activeLightboxState.viewMode = 'single';
        syncKeyframeModalInPlace();
        const targetFocus = bodyEl.querySelector(`.ux-lb-cam-card[data-ux-lb-cam="${nextCam}"]`)
          || bodyEl.querySelector(`.ux-lb-cam-card[data-ux-lb-kf-idx="${ctx.state.activeLightboxState.momentIdx}"]`)
          || bodyEl.querySelector('[data-ux-lb-view-seg]');
        targetFocus?.focus({ preventScroll: true });
      });
    });
  };

  dialogs.frameLightbox?.addEventListener('keydown', (e) => {
    if (!isDialogOpen(dialogs.frameLightbox) || !ctx.state.activeLightboxState) return;
    if (e.target.closest('input, textarea, select, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, [contenteditable]')) return;

    const camCard = e.target.closest('.ux-lb-cam-card[data-ux-lb-cam], .ux-lb-cam-card[data-ux-lb-kf-idx]');
    if (camCard && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      if (camCard.hasAttribute('data-ux-lb-kf-idx')) {
        const cards = Array.from(dialogs.frameLightbox.querySelectorAll('.ux-lb-cam-card[data-ux-lb-kf-idx]'));
        const curIdx = ctx.state.activeLightboxState.momentIdx;
        let nextIdx = curIdx >= 0 ? curIdx : 0;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (nextIdx - 1 + cards.length) % cards.length;
        else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (nextIdx + 1) % cards.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = cards.length - 1;
        const targetCard = cards[nextIdx];
        if (targetCard) {
          ctx.state.activeLightboxState.momentIdx = nextIdx;
          syncKeyframeModalInPlace();
          targetCard.focus({ preventScroll: true });
        }
        return;
      }
      const cards = Array.from(dialogs.frameLightbox.querySelectorAll('.ux-lb-cam-card[data-ux-lb-cam]'));
      const curIdx = cards.findIndex((cEl) => Number(cEl.dataset.uxLbCam) === ctx.state.activeLightboxState.activeCam);
      let nextIdx = curIdx >= 0 ? curIdx : 0;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (nextIdx - 1 + cards.length) % cards.length;
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (nextIdx + 1) % cards.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = cards.length - 1;
      const targetCard = cards[nextIdx];
      if (targetCard) {
        ctx.state.activeLightboxState.activeCam = Number(targetCard.dataset.uxLbCam) || 1;
        syncKeyframeModalInPlace();
        targetCard.focus({ preventScroll: true });
      }
      return;
    }

    const momentTab = e.target.closest('[data-ux-lb-moment]');
    if (momentTab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const maxIdx = ctx.state.activeLightboxState.moments.length - 1;
      let nextIdx = ctx.state.activeLightboxState.momentIdx;
      if (e.key === 'ArrowLeft') nextIdx = Math.max(0, nextIdx - 1);
      else if (e.key === 'ArrowRight') nextIdx = Math.min(maxIdx, nextIdx + 1);
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = maxIdx;
      if (nextIdx !== ctx.state.activeLightboxState.momentIdx) {
        ctx.state.activeLightboxState.momentIdx = nextIdx;
        syncKeyframeModalInPlace();
      }
      dialogs.frameLightbox.querySelector(`[data-ux-lb-moment="${nextIdx}"]`)?.focus({ preventScroll: true });
      return;
    }

    const inChromeControls = Boolean(e.target.closest('[slot="header"], .ux-dialog__header, .ux-dialog__footer, .ux-lb-view-toggle'));
    if (!inChromeControls && e.key === 'ArrowLeft') {
      if (ctx.state.activeLightboxState.momentIdx > 0) {
        e.preventDefault();
        ctx.state.activeLightboxState.momentIdx -= 1;
        syncKeyframeModalInPlace();
      }
    } else if (!inChromeControls && e.key === 'ArrowRight') {
      if (ctx.state.activeLightboxState.momentIdx + 1 < ctx.state.activeLightboxState.moments.length) {
        e.preventDefault();
        ctx.state.activeLightboxState.momentIdx += 1;
        syncKeyframeModalInPlace();
      }
    } else if (ctx.state.activeLightboxState.previewOnly) {
      return;
    } else if (e.key >= '1' && e.key <= '4') {
      e.preventDefault();
      ctx.state.activeLightboxState.activeCam = Number(e.key);
      syncKeyframeModalInPlace();
    } else if (e.key === 'g' || e.key === 'G') {
      e.preventDefault();
      ctx.state.activeLightboxState.viewMode = ctx.state.activeLightboxState.viewMode === 'grid' ? 'single' : 'grid';
      syncKeyframeModalInPlace();
    }
  });

  const showGallery = (state) => {
    const dlg = dialogs.frameLightbox;
    if (!dlg || !state.moments.length) return;
    ctx.state.activeLightboxState = state;
    mountKeyframeModalSkeleton(dlg.querySelector('[data-ux-lightbox-body]'), state);
    syncKeyframeModalInPlace();
    if (!isDialogOpen(dlg)) openDialogSmooth(dlg);
  };

  ctx.fn.openFactFrames = (fact, momentIdx) => {
    const { cam, camLabel } = fact.timeRange;
    bridge.setVideoPlaying(false);
    showGallery({
      previewOnly: true,
      ev: { type: 'range', title: fact.shortName },
      moments: fact.keyframes.map(({ imgSrc, masterSec }) => ({
        label: fact.shortName,
        shortTime: formatSecMMSS(masterSec),
        frames: [{ cam, camLabel, imgSrc }],
      })),
      momentIdx,
      activeCam: cam,
      viewMode: 'single',
    });
  };

  const openKeyframeEvidenceModal = (c, chart, ev, { momentIdx = null, cam = null, viewMode = 'single' } = {}) => {
    const dlg = dialogs.frameLightbox;
    if (!dlg || !c || !chart || !ev) return;
    if (store.activeTimelineRange) ctx.fn.clearTimelineRangeFocus(c, false);
    const { moments, primaryMomentIdx, primaryCam, totalCount } = ctx.fn.buildEvidenceKeyframeMoments(c, ev);
    const clampedMoment = typeof momentIdx === 'number' && !Number.isNaN(momentIdx)
      ? Math.max(0, Math.min(moments.length - 1, momentIdx))
      : primaryMomentIdx;
    const activeCam = typeof cam === 'number' && cam >= 1 && cam <= 4 ? cam : primaryCam;

    showGallery({
      c,
      chart,
      ev,
      evKey: ctx.fn.getEvidenceTagKey(chart, ev),
      moments,
      totalCount,
      momentIdx: clampedMoment,
      activeCam,
      viewMode: viewMode === 'grid' ? 'grid' : 'single',
    });
  };

  ctx.fn.openKeyframeEvidenceModal = openKeyframeEvidenceModal;
}
