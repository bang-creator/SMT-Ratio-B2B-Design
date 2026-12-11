import { renderGridTimelineView } from './timeline-renderer.js';

export function initVideoTimeline({ detailView } = {}) {
  const MASTER_TOTAL_SEC = 30.0;
  const MASTER_IMPACT_SEC = 15.0;
  const CAM_SOURCES = {
    '1': { short: 'Front', label: 'Front', thumb: './assets/video-thumbs/cam-01.jpg', durationSec: 24.0, impactLocalSec: 12.4, masterStartSec: 2.6, masterEndSec: 26.6 },
    '2': { short: 'Rear', label: 'Rear', thumb: './assets/video-thumbs/cam-02.jpg', durationSec: 18.0, impactLocalSec: 8.4, masterStartSec: 6.6, masterEndSec: 24.6 },
    '3': { short: 'Other', label: 'Other', thumb: './assets/video-thumbs/cam-03.jpg', durationSec: 13.5, impactLocalSec: 4.5, masterStartSec: 10.5, masterEndSec: 24.0 },
    '4': { short: 'CCTV', label: 'CCTV', thumb: './assets/video-thumbs/cam-04.jpg', durationSec: 30.0, impactLocalSec: 15.0, masterStartSec: 0.0, masterEndSec: 30.0 }
  };

  const videoViewTabs = document.querySelector('[data-video-view-tabs]');
  const videoStageSection = document.querySelector('[data-video-stage-section]');
  const videoCanvasEl = document.querySelector('[data-video-canvas]');
  const gridTimelineEl = document.querySelector('[data-ux-grid-timeline]');
  const videoTimeCurrent = document.querySelector('[data-video-time-current]');
  const videoTimeTotal = document.querySelector('[data-video-time-total]');
  const videoPlayBtn = document.querySelector('[data-action="video-play-toggle"]');
  const videoJumpImpactBtn = document.querySelector('[data-action="video-jump-impact"]');
  const videoSpeedBtn = document.querySelector('[data-action="video-speed"]');
  const videoSpeedLabel = document.querySelector('[data-video-speed-label]');
  const videoGridCells = Array.from(document.querySelectorAll('[data-video-grid-cell]'));
  const video3dPane = document.querySelector('[data-video-3d-pane]');
  const video3dFrame = document.querySelector('[data-video-3d-frame]');

  const SPEED_STEPS = [1, 2, 0.5];
  let speedIndex = 0;
  let isVideoPlaying = false;
  let videoRafId = 0;
  let lastPlayFrameMs = 0;
  let lastScrubberEmitMs = 0;

  const state = {
    activeCamId: '1',
    viewMode: 'single',
    isGridMode: false,
    isTimelineDraftMode: false,
    currentMasterSec: MASTER_IMPACT_SEC,
    activeFocusRange: null,
    nlePlayheadEl: null,
    nlePlayheadTimeEl: null,
    nleStageEl: null,
    nleScrubSliderEl: null,
    nleRangeEl: null,
    nleCtxMarkersEl: null,
    videoTrackHeads: [],
    videoTrackLanes: [],
  };

  let activeContextMarkers = [];
  let activeStageAnims = [];
  let activeCanvasVt = null;
  let is3dFrameReady = false;

  const ensure3dFrameSrc = () => {
    if (!video3dFrame || video3dFrame.getAttribute('src')) return;
    const t = state.currentMasterSec.toFixed(2);
    video3dFrame.setAttribute(
      'src',
      `./assets/reconstruction-3d/index.html?embed=1&duration=${MASTER_TOTAL_SEC}&impact=${MASTER_IMPACT_SEC}&t=${t}`
    );
  };

  const post3dMessage = (payload) => {
    if (!video3dFrame?.contentWindow) return;
    video3dFrame.contentWindow.postMessage(payload, '*');
  };

  const sync3dFrame = () => {
    if (state.viewMode !== '3d') return;
    ensure3dFrameSrc();
    if (!is3dFrameReady) return;
    post3dMessage({
      type: 'timeline:sync',
      time: state.currentMasterSec,
      duration: MASTER_TOTAL_SEC,
      impactTime: MASTER_IMPACT_SEC,
    });
  };

  const isReducedMotionEnabled = () => (
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    || document.documentElement.dataset.reducedMotion === 'true'
  );

  const formatMasterTime = (sec) => {
    const clamped = Math.max(0, Math.min(MASTER_TOTAL_SEC, Number(sec) || 0));
    const totalCenti = Math.round(clamped * 100);
    const mins = Math.floor(totalCenti / 6000);
    const secs = Math.floor((totalCenti % 6000) / 100);
    const centi = totalCenti % 100;
    return `${mins}:${String(secs).padStart(2, '0')}.${String(centi).padStart(2, '0')}`;
  };

  const syncPlayheadNodeHighlight = () => {
    const hasImpact = gridTimelineEl?.dataset.hasImpact === 'true';
    const atImpact = Boolean(hasImpact && Math.abs(state.currentMasterSec - MASTER_IMPACT_SEC) <= 0.12);
    const atCtx = Boolean(
      !atImpact
      && activeContextMarkers.some((m) => m.mode !== 'range' && Math.abs(state.currentMasterSec - (Number(m.masterSec) || 0)) <= 0.18)
    );
    const atImpactStr = String(atImpact);
    const atCtxStr = String(atCtx);
    if (state.nleStageEl && state.nleStageEl.dataset.atImpact !== atImpactStr) {
      state.nleStageEl.dataset.atImpact = atImpactStr;
    }
    if (state.nlePlayheadEl && state.nlePlayheadEl.dataset.atImpact !== atImpactStr) {
      state.nlePlayheadEl.dataset.atImpact = atImpactStr;
    }
    if (state.nleStageEl && state.nleStageEl.dataset.atCtx !== atCtxStr) {
      state.nleStageEl.dataset.atCtx = atCtxStr;
    }
    if (state.nlePlayheadEl && state.nlePlayheadEl.dataset.atCtx !== atCtxStr) {
      state.nlePlayheadEl.dataset.atCtx = atCtxStr;
    }
  };

  const syncAllVideoDisplays = ({ emitEvent = true } = {}) => {
    const pct = Math.max(0, Math.min(100, (state.currentMasterSec / MASTER_TOTAL_SEC) * 100));
    if (gridTimelineEl) {
      gridTimelineEl.style.setProperty('--playhead-pct', `${pct.toFixed(3)}%`);
    }
    if (state.nlePlayheadEl) {
      state.nlePlayheadEl.style.setProperty('--playhead-pct', `${pct.toFixed(3)}%`);
    }
    syncPlayheadNodeHighlight();

    Object.entries(CAM_SOURCES).forEach(([camId, cam]) => {
      const inRangeStr = String(state.currentMasterSec >= cam.masterStartSec - 0.02 && state.currentMasterSec <= cam.masterEndSec + 0.02);
      const cellEl = videoGridCells.find((cell) => cell.dataset.videoGridCell === camId);
      if (cellEl && cellEl.dataset.inRange !== inRangeStr) cellEl.dataset.inRange = inRangeStr;
      const headEl = state.videoTrackHeads.find((head) => head.dataset.nleCam === camId);
      if (headEl && headEl.dataset.inRange !== inRangeStr) headEl.dataset.inRange = inRangeStr;
      const laneEl = state.videoTrackLanes.find((lane) => lane.dataset.nleLane === camId);
      if (laneEl && laneEl.dataset.inRange !== inRangeStr) laneEl.dataset.inRange = inRangeStr;
    });

    const formattedMaster = formatMasterTime(state.currentMasterSec);
    const formattedTotal = formatMasterTime(MASTER_TOTAL_SEC);
    if (state.nleScrubSliderEl) {
      state.nleScrubSliderEl.setAttribute('aria-valuenow', state.currentMasterSec.toFixed(2));
      state.nleScrubSliderEl.setAttribute('aria-valuetext', `${formattedMaster} of ${formattedTotal}`);
    }
    if (videoTimeCurrent) videoTimeCurrent.textContent = formattedMaster;
    if (state.nlePlayheadTimeEl) state.nlePlayheadTimeEl.textContent = formattedMaster;
    if (videoTimeTotal) videoTimeTotal.textContent = formattedTotal;
    sync3dFrame();

    if (emitEvent) {
      const cam1RefSec = state.currentMasterSec - CAM_SOURCES['1'].masterStartSec;
      document.dispatchEvent(new CustomEvent('ux-scrubber-change', {
        detail: {
          seconds: cam1RefSec,
          masterSeconds: state.currentMasterSec,
          activeCamId: state.activeCamId,
          isGridMode: state.isGridMode,
        }
      }));
    }
  };

  const requestSingleModeForCamera = (camId) => {
    if (camId) setActiveCamera(camId);
    if (state.viewMode !== 'single') {
      const singleTabBtn = videoViewTabs?.querySelector('button[data-value="single"]');
      if (singleTabBtn) {
        singleTabBtn.click();
      } else {
        setVideoViewMode('single');
      }
    }
  };

  const renderGridTimeline = () => renderGridTimelineView({
    gridTimelineEl,
    MASTER_TOTAL_SEC,
    MASTER_IMPACT_SEC,
    CAM_SOURCES,
    state,
    formatMasterTime,
    renderTimelineContextMarkers,
    setVideoPlaying,
    setMasterTime,
    setActiveCamera,
    emitTimelineDraftChange,
    setTimelineFocusRange,
    requestSingleModeForCamera,
  });

  const emitTimelineDraftChange = (kind = 'point') => {
    if (!state.isTimelineDraftMode) return;
    const cam1Sec = Math.max(0, Math.min(24, state.currentMasterSec - CAM_SOURCES['1'].masterStartSec));
    const startCam1Sec = state.activeFocusRange
      ? Math.max(0, Math.min(24, state.activeFocusRange.startMasterSec - CAM_SOURCES['1'].masterStartSec))
      : cam1Sec;
    const endCam1Sec = state.activeFocusRange
      ? Math.max(startCam1Sec + 0.4, Math.min(24, state.activeFocusRange.endMasterSec - CAM_SOURCES['1'].masterStartSec))
      : Math.min(24, cam1Sec + 1.2);
    document.dispatchEvent(new CustomEvent('ux-timeline-draft-change', {
      detail: {
        kind,
        camId: state.activeCamId,
        cam1Sec,
        masterSec: state.currentMasterSec,
        startCam1Sec,
        endCam1Sec,
        startMasterSec: state.activeFocusRange?.startMasterSec ?? state.currentMasterSec,
        endMasterSec: state.activeFocusRange?.endMasterSec ?? state.currentMasterSec,
      },
    }));
  };

  const renderTimelineContextMarkers = () => {
    if (!state.nleCtxMarkersEl) return;
    if (!activeContextMarkers.length) {
      state.nleCtxMarkersEl.innerHTML = '';
      syncPlayheadNodeHighlight();
      return;
    }
    const escAttr = (val) => String(val ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
    state.nleCtxMarkersEl.innerHTML = activeContextMarkers.map((m) => {
      const activeAttr = m.active ? ' data-active="true"' : '';
      const titleAttr = m.title ? ` title="${escAttr(m.title)}"` : '';
      if (m.mode === 'range') {
        const startPct = Math.max(0, Math.min(100, ((Number(m.startMasterSec) || 0) / MASTER_TOTAL_SEC) * 100));
        const spanPct = Math.max(1.2, Math.min(100 - startPct, (((Number(m.endMasterSec) || 0) - (Number(m.startMasterSec) || 0)) / MASTER_TOTAL_SEC) * 100));
        return `<button type="button" class="ux-nle-ctx-span" data-nle-ctx-id="${escAttr(m.id)}"${activeAttr}${titleAttr} aria-label="${escAttr(m.title || 'Context range')}" style="--ctx-start:${startPct.toFixed(2)}%;--ctx-span:${spanPct.toFixed(2)}%"></button>`;
      }
      const xPct = Math.max(0, Math.min(100, ((Number(m.masterSec) || 0) / MASTER_TOTAL_SEC) * 100));
      return `<button type="button" class="ux-nle-ctx-pin" data-nle-ctx-id="${escAttr(m.id)}"${activeAttr}${titleAttr} aria-label="${escAttr(m.title || 'Context moment')}" style="--ctx-x:${xPct.toFixed(2)}%"><span class="ux-nle-ctx-pin__dot" aria-hidden="true"></span></button>`;
    }).join('');
    state.nleCtxMarkersEl.querySelectorAll('[data-nle-ctx-id]').forEach((btn) => {
      btn.addEventListener('pointerdown', (event) => event.stopPropagation());
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        document.dispatchEvent(new CustomEvent('ux-timeline-context-marker-click', { detail: { id: btn.dataset.nleCtxId } }));
      });
    });
    syncPlayheadNodeHighlight();
  };

  const setTimelineContextMarkers = (markers = []) => {
    activeContextMarkers = Array.isArray(markers) ? markers : [];
    renderTimelineContextMarkers();
  };

  const getVideoPlayheadState = () => ({
      activeCamId: state.activeCamId,
    masterSec: state.currentMasterSec,
    cam1Sec: Math.max(0, Math.min(24, state.currentMasterSec - CAM_SOURCES['1'].masterStartSec)),
    activeFocusRange: state.activeFocusRange ? { ...activeFocusRange } : null,
  });

  const setMasterTime = (seconds, { emitDraft = false } = {}) => {
    state.currentMasterSec = Math.max(0, Math.min(MASTER_TOTAL_SEC, Number(seconds) || 0));
    syncAllVideoDisplays();
    if (emitDraft && state.isTimelineDraftMode) emitTimelineDraftChange('point');
  };

  const setScrubberValue = (cam1RefSec, opts) => {
    const masterSec = MASTER_IMPACT_SEC + ((Number(cam1RefSec) || 0) - 12.4);
    setMasterTime(masterSec, opts);
  };

  const setTimelineDraftMode = (enabled) => {
    state.isTimelineDraftMode = Boolean(enabled);
    if (gridTimelineEl) {
      if (state.isTimelineDraftMode) gridTimelineEl.dataset.draftPicking = 'true';
      else delete gridTimelineEl.dataset.draftPicking;
    }
  };

  const setTimelineFocusRange = (rangeSpec) => {
    state.activeFocusRange = rangeSpec ? { ...rangeSpec } : null;
    if (state.activeFocusRange && state.nleRangeEl && gridTimelineEl) {
      const startPct = Math.max(0, Math.min(100, (state.activeFocusRange.startMasterSec / MASTER_TOTAL_SEC) * 100));
      const spanPct = Math.max(1, Math.min(100 - startPct, ((state.activeFocusRange.endMasterSec - state.activeFocusRange.startMasterSec) / MASTER_TOTAL_SEC) * 100));
      state.nleRangeEl.hidden = false;
      state.nleRangeEl.style.setProperty('--range-start', `${startPct.toFixed(2)}%`);
      state.nleRangeEl.style.setProperty('--range-span', `${spanPct.toFixed(2)}%`);
      gridTimelineEl.dataset.rangeFocused = 'true';
    } else {
      if (state.nleRangeEl) state.nleRangeEl.hidden = true;
      if (gridTimelineEl) delete gridTimelineEl.dataset.rangeFocused;
    }
    syncAllVideoDisplays();
  };

  const setVideoPlaying = (playing) => {
    isVideoPlaying = Boolean(playing);
    if (videoPlayBtn) {
      videoPlayBtn.setAttribute('aria-pressed', String(isVideoPlaying));
      videoPlayBtn.setAttribute('aria-label', isVideoPlaying ? 'Pause video' : 'Play video');
    }
    if (videoRafId) {
      cancelAnimationFrame(videoRafId);
      videoRafId = 0;
    }
    lastPlayFrameMs = 0;
    if (isVideoPlaying) {
      const initCam = CAM_SOURCES[state.activeCamId] || CAM_SOURCES['1'];
      if (state.activeFocusRange) {
        const useFullSpan = state.isGridMode || state.viewMode === '3d';
        const initMin = useFullSpan ? state.activeFocusRange.startMasterSec : Math.max(initCam.masterStartSec, state.activeFocusRange.startMasterSec);
        const initMax = useFullSpan ? state.activeFocusRange.endMasterSec : Math.min(initCam.masterEndSec, state.activeFocusRange.endMasterSec);
        if (initMax > initMin + 0.05 && (state.currentMasterSec < initMin - 0.05 || state.currentMasterSec >= initMax - 0.02)) {
          setMasterTime(initMin);
        }
      } else if (!state.isGridMode && state.viewMode !== '3d' && (state.currentMasterSec < initCam.masterStartSec - 0.05 || state.currentMasterSec >= initCam.masterEndSec - 0.02)) {
        setMasterTime(initCam.masterStartSec);
      }
      lastPlayFrameMs = performance.now();
      lastScrubberEmitMs = lastPlayFrameMs;
      const tickPlayback = (now) => {
        if (!isVideoPlaying) {
          videoRafId = 0;
          return;
        }
        const dtSec = Math.min(0.1, Math.max(0, (now - lastPlayFrameMs) / 1000)) * SPEED_STEPS[speedIndex];
        lastPlayFrameMs = now;
        const cam = CAM_SOURCES[state.activeCamId] || CAM_SOURCES['1'];
        const useFullSpan = state.isGridMode || state.viewMode === '3d';
        let minBound = useFullSpan ? 0 : cam.masterStartSec;
        let maxBound = useFullSpan ? MASTER_TOTAL_SEC : cam.masterEndSec;
        if (state.activeFocusRange) {
          const rangeMin = useFullSpan ? state.activeFocusRange.startMasterSec : Math.max(cam.masterStartSec, state.activeFocusRange.startMasterSec);
          const rangeMax = useFullSpan ? state.activeFocusRange.endMasterSec : Math.min(cam.masterEndSec, state.activeFocusRange.endMasterSec);
          if (rangeMax > rangeMin + 0.05) {
            minBound = rangeMin;
            maxBound = rangeMax;
          }
        }
        let next = state.currentMasterSec + dtSec;
        if (next >= maxBound) {
          const span = Math.max(0.05, maxBound - minBound);
          next = minBound + ((next - minBound) % span);
        }
        state.currentMasterSec = Math.max(0, Math.min(MASTER_TOTAL_SEC, next));
        const shouldEmit = (now - lastScrubberEmitMs) >= 80;
        if (shouldEmit) lastScrubberEmitMs = now;
        syncAllVideoDisplays({ emitEvent: shouldEmit });
        videoRafId = requestAnimationFrame(tickPlayback);
      };
      videoRafId = requestAnimationFrame(tickPlayback);
    }
  };

  const syncTileAriaHidden = () => {
    videoGridCells.forEach((tile) => {
      const hideForSr = state.viewMode === '3d' || (!state.isGridMode && tile.dataset.camTile !== state.activeCamId);
      if (hideForSr) tile.setAttribute('aria-hidden', 'true');
      else tile.removeAttribute('aria-hidden');
    });
  };

  const setActiveCamera = (camId, { animateSingle = false } = {}) => {
    const meta = CAM_SOURCES[camId];
    if (!meta) return;
    const changed = state.activeCamId !== camId;
    state.activeCamId = camId;
    if (videoCanvasEl) videoCanvasEl.dataset.activeCam = camId;
    videoGridCells.forEach((tile) => {
      tile.dataset.active = String(tile.dataset.camTile === camId);
    });
    state.videoTrackHeads.forEach((head) => {
      const active = head.dataset.videoCard === camId;
      head.dataset.active = String(active);
      head.setAttribute('aria-selected', String(active));
    });
    state.videoTrackLanes.forEach((lane) => {
      lane.dataset.active = String(lane.dataset.nleLane === camId);
    });
    syncTileAriaHidden();

    if (animateSingle && changed && !state.isGridMode && !isReducedMotionEnabled()) {
      const nextTile = videoGridCells.find((tile) => tile.dataset.camTile === camId);
      nextTile?.animate(
        [
          { opacity: 0.45, transform: 'scale(0.985)' },
          { opacity: 1, transform: 'scale(1)' }
        ],
        { duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    }

    syncAllVideoDisplays();
    document.dispatchEvent(new CustomEvent('ux-camera-change', { detail: { camId, cam: meta } }));
  };

  const cancelStageAnims = () => {
    if (activeCanvasVt) {
      try { activeCanvasVt.skipTransition?.(); } catch (_) { /* noop */ }
      activeCanvasVt = null;
      videoGridCells.forEach((tile) => { tile.style.viewTransitionName = ''; });
    }
    activeStageAnims.forEach((anim) => {
      try { anim.cancel(); } catch (_) { /* noop */ }
    });
    activeStageAnims = [];
    videoGridCells.forEach((tile) => { delete tile.dataset.morphing; });
  };

  // Exact 9-point sample of cubic-bezier(0.16, 1, 0.3, 1) so tile scale & counter-scaled HUD pills stay 1:1 crisp
  const MORPH_CURVE_STEPS = Array.from({ length: 9 }, (_, i) => {
    const u = i / 8;
    const inv = 1 - u;
    const offset = 3 * inv * inv * u * 0.16 + 3 * inv * u * u * 0.3 + u * u * u;
    const progress = 1 - inv * inv * inv;
    return { offset, progress };
  });

  const morphVideoViewMode = (nextGrid) => {
    const targetGrid = Boolean(nextGrid);
    if (targetGrid === state.isGridMode) return;

    const applyModeState = () => {
      state.isGridMode = targetGrid;
      const modeName = state.isGridMode ? 'grid' : 'single';
      if (videoCanvasEl) {
        videoCanvasEl.dataset.viewMode = modeName;
        videoCanvasEl.setAttribute('aria-label', state.isGridMode ? 'Toggle 4-camera grid playback' : 'Toggle video playback');
      }
      if (gridTimelineEl) gridTimelineEl.dataset.viewMode = modeName;
      videoStageSection?.toggleAttribute('data-grid-mode', state.isGridMode);
      syncTileAriaHidden();
      syncAllVideoDisplays();
    };

    cancelStageAnims();

    const skipMotion = isReducedMotionEnabled() || !videoCanvasEl || Boolean(detailView?.hidden);
    if (skipMotion) {
      applyModeState();
      return;
    }

    // Feature-detect element-scoped View Transitions (never document.startViewTransition, which blocks fixed FAB/page)
    if ('startViewTransition' in Element.prototype) {
      videoGridCells.forEach((tile) => {
        tile.style.viewTransitionName = `cam-tile-${tile.dataset.camTile}`;
      });
      const vt = videoCanvasEl.startViewTransition(() => {
        applyModeState();
      });
      activeCanvasVt = vt;
      vt.updateCallbackDone?.catch(() => {});
      vt.ready?.catch(() => {});
      vt.finished?.catch(() => {});
      vt.finished?.finally(() => {
        if (activeCanvasVt !== vt) return;
        activeCanvasVt = null;
        videoGridCells.forEach((tile) => {
          tile.style.viewTransitionName = '';
        });
      });
      return;
    }

    const firstRects = new Map();
    const prevOpacities = new Map();
    videoGridCells.forEach((tile) => {
      firstRects.set(tile.dataset.camTile, tile.getBoundingClientRect());
      prevOpacities.set(tile.dataset.camTile, parseFloat(getComputedStyle(tile).opacity) || 0);
    });

    applyModeState();

    const lastRects = new Map();
    videoGridCells.forEach((tile) => {
      lastRects.set(tile.dataset.camTile, tile.getBoundingClientRect());
    });

    const activeTile = videoGridCells.find((tile) => tile.dataset.camTile === state.activeCamId);
    const activeFirst = firstRects.get(state.activeCamId);
    const activeLast = lastRects.get(state.activeCamId);

    if (activeTile && activeFirst && activeLast && activeFirst.width > 0 && activeLast.width > 0 && activeLast.height > 0) {
      const dx = activeFirst.left - activeLast.left;
      const dy = activeFirst.top - activeLast.top;
      const sx = activeFirst.width / activeLast.width;
      const sy = activeFirst.height / activeLast.height;

      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5 || Math.abs(sx - 1) > 0.01 || Math.abs(sy - 1) > 0.01) {
        activeTile.dataset.morphing = 'true';
        const tileFrames = [];
        const pillFrames = [];
        MORPH_CURVE_STEPS.forEach(({ offset, progress }) => {
          const curDx = dx * (1 - progress);
          const curDy = dy * (1 - progress);
          const curSx = sx + (1 - sx) * progress;
          const curSy = sy + (1 - sy) * progress;
          tileFrames.push({
            offset,
            transform: `translate3d(${curDx.toFixed(2)}px, ${curDy.toFixed(2)}px, 0) scale(${curSx.toFixed(4)}, ${curSy.toFixed(4)})`
          });
          pillFrames.push({
            offset,
            transform: `scale(${(1 / curSx).toFixed(4)}, ${(1 / curSy).toFixed(4)})`
          });
        });

        const tileAnim = activeTile.animate(tileFrames, {
          duration: 260,
          easing: 'linear',
          composite: 'replace'
        });
        activeStageAnims.push(tileAnim);
        const clearMorphFlag = () => {
          delete activeTile.dataset.morphing;
        };
        tileAnim.onfinish = clearMorphFlag;
        tileAnim.oncancel = clearMorphFlag;

        const labelEl = activeTile.querySelector('.ux-cam-tile__label');
        if (labelEl) {
          const hudAnim = labelEl.animate(pillFrames, {
            duration: 260,
            easing: 'linear',
            composite: 'replace'
          });
          activeStageAnims.push(hudAnim);
        }
      }
    }

    const anchorRect = targetGrid ? activeLast : activeFirst;
    const anchorCx = anchorRect ? anchorRect.left + anchorRect.width / 2 : 0;
    const anchorCy = anchorRect ? anchorRect.top + anchorRect.height / 2 : 0;

    let staggerIdx = 0;
    videoGridCells.forEach((tile) => {
      const camId = tile.dataset.camTile;
      if (camId === state.activeCamId) return;
      const rect = targetGrid ? lastRects.get(camId) : firstRects.get(camId);
      let nudgeX = 0;
      let nudgeY = 0;
      if (rect && anchorRect) {
        const vx = anchorCx - (rect.left + rect.width / 2);
        const vy = anchorCy - (rect.top + rect.height / 2);
        const mag = Math.hypot(vx, vy) || 1;
        nudgeX = (vx / mag) * 14;
        nudgeY = (vy / mag) * 10;
      }

      if (targetGrid) {
        const targetOpacity = (tile.dataset.inRange === 'false' || tile.dataset.missing === 'true') ? 0.48 : 1;
        const anim = tile.animate(
          [
            { opacity: 0, transform: `translate3d(${nudgeX.toFixed(1)}px, ${nudgeY.toFixed(1)}px, 0) scale(0.92)` },
            { opacity: targetOpacity, transform: 'translate3d(0, 0, 0) scale(1)' }
          ],
          {
            duration: 240,
            delay: 22 + staggerIdx * 18,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'backwards'
          }
        );
        activeStageAnims.push(anim);
        staggerIdx += 1;
      } else {
        const startOpacity = prevOpacities.get(camId) ?? 1;
        if (startOpacity > 0.01) {
          const anim = tile.animate(
            [
              { opacity: startOpacity, transform: 'translate3d(0, 0, 0) scale(1)' },
              { opacity: 0, transform: `translate3d(${nudgeX.toFixed(1)}px, ${nudgeY.toFixed(1)}px, 0) scale(0.93)` }
            ],
            {
              duration: 180,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
            }
          );
          activeStageAnims.push(anim);
        }
      }
    });
  };

  const setVideoViewMode = (mode) => {
    const nextMode = mode === '3d' ? '3d' : mode === 'grid' ? 'grid' : 'single';
    if (nextMode === state.viewMode) return;

    if (state.viewMode !== '3d' && nextMode !== '3d') {
      state.viewMode = nextMode;
      morphVideoViewMode(nextMode === 'grid');
      return;
    }

    cancelStageAnims();
    state.viewMode = nextMode;
    state.isGridMode = nextMode === 'grid';

    if (nextMode === '3d') {
      if (videoCanvasEl) {
        videoCanvasEl.dataset.viewMode = '3d';
        videoCanvasEl.setAttribute('aria-label', '3D accident reconstruction');
      }
      if (gridTimelineEl) gridTimelineEl.dataset.viewMode = 'grid';
      videoStageSection?.removeAttribute('data-grid-mode');
      if (video3dPane) video3dPane.hidden = false;
      syncTileAriaHidden();
      ensure3dFrameSrc();
      post3dMessage({ type: 'timeline:visibility', visible: true });
      syncAllVideoDisplays();
      return;
    }

    if (video3dPane) video3dPane.hidden = true;
    post3dMessage({ type: 'timeline:visibility', visible: false });
    if (videoCanvasEl) {
      videoCanvasEl.dataset.viewMode = nextMode;
      videoCanvasEl.setAttribute('aria-label', state.isGridMode ? 'Toggle 4-camera grid playback' : 'Toggle video playback');
    }
    if (gridTimelineEl) gridTimelineEl.dataset.viewMode = nextMode;
    videoStageSection?.toggleAttribute('data-grid-mode', state.isGridMode);
    syncTileAriaHidden();
    syncAllVideoDisplays();
  };

  const syncVideoTabsThumb = () => {
    videoViewTabs?.syncThumb?.();
  };

  window.addEventListener('message', (event) => {
    if (event.data?.type !== 'viewer:ready') return;
    is3dFrameReady = true;
    post3dMessage({ type: 'timeline:visibility', visible: state.viewMode === '3d' });
    sync3dFrame();
  });

  videoViewTabs?.addEventListener('ds-change', (event) => {
    const mode = event.detail?.value;
    setVideoViewMode(mode);
  });

  videoCanvasEl?.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="video-exit-full"]')) return;
    if (state.viewMode === '3d' || event.target.closest('[data-video-3d-pane]')) return;
    if (state.isGridMode) {
      const clickedTile = event.target.closest('[data-cam-tile]');
      const clickedCam = clickedTile?.dataset.camTile;
      if (clickedCam && clickedCam !== state.activeCamId) {
        setActiveCamera(clickedCam);
        return;
      }
    }
    setVideoPlaying(!isVideoPlaying);
  });

  videoCanvasEl?.addEventListener('dblclick', (event) => {
    if (state.viewMode === '3d' || !state.isGridMode || event.target.closest('[data-action="video-exit-full"]')) return;
    const clickedTile = event.target.closest('[data-cam-tile]');
    const clickedCam = clickedTile?.dataset.camTile;
    if (clickedCam) {
      event.preventDefault();
      requestSingleModeForCamera(clickedCam);
    }
  });

  videoCanvasEl?.addEventListener('keydown', (event) => {
    if (state.viewMode === '3d') return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setVideoPlaying(!isVideoPlaying);
    }
  });

  const videoPlayerEl = videoStageSection?.querySelector('.ds-video-player');
  const videoStepBackBtn = document.querySelector('[data-action="video-step-back"]');
  const videoStepForwardBtn = document.querySelector('[data-action="video-step-forward"]');
  const videoViewFullBtn = document.querySelector('[data-action="video-view-full"]');
  const videoExitFullBtn = document.querySelector('[data-action="video-exit-full"]');
  let isVideoFullView = false;

  const setVideoFullView = (nextFull) => {
    const next = Boolean(nextFull);
    isVideoFullView = next;
    if (videoPlayerEl) videoPlayerEl.dataset.fullscreen = String(next);
    if (videoExitFullBtn) videoExitFullBtn.hidden = !next;
    if (videoViewFullBtn) {
      const label = next ? 'Exit full view' : 'View full';
      videoViewFullBtn.setAttribute('aria-pressed', String(next));
      videoViewFullBtn.setAttribute('aria-label', label);
      videoViewFullBtn.setAttribute('title', label);
      const expandSvg = videoViewFullBtn.querySelector('[data-full-icon="expand"]');
      const shrinkSvg = videoViewFullBtn.querySelector('[data-full-icon="shrink"]');
      if (expandSvg) expandSvg.hidden = next;
      if (shrinkSvg) shrinkSvg.hidden = !next;
    }
    requestAnimationFrame(syncVideoTabsThumb);
  };

  videoPlayBtn?.addEventListener('click', () => {
    setVideoPlaying(!isVideoPlaying);
  });

  videoStepBackBtn?.addEventListener('click', () => {
    setVideoPlaying(false);
    setMasterTime(state.currentMasterSec - 1.0, { emitDraft: true });
  });

  videoStepForwardBtn?.addEventListener('click', () => {
    setVideoPlaying(false);
    setMasterTime(state.currentMasterSec + 1.0, { emitDraft: true });
  });

  videoViewFullBtn?.addEventListener('click', () => {
    setVideoFullView(!isVideoFullView);
  });

  videoExitFullBtn?.addEventListener('click', (event) => {
    event.stopPropagation();
    setVideoFullView(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isVideoFullView) {
      setVideoFullView(false);
    }
  });

  videoJumpImpactBtn?.addEventListener('click', () => {
    setVideoPlaying(false);
    if (state.isTimelineDraftMode) {
      setMasterTime(MASTER_IMPACT_SEC, { emitDraft: true });
      return;
    }
    setTimelineFocusRange(null);
    document.dispatchEvent(new CustomEvent('ux-range-clear'));
    setMasterTime(MASTER_IMPACT_SEC);
  });

  videoSpeedBtn?.addEventListener('click', () => {
    speedIndex = (speedIndex + 1) % SPEED_STEPS.length;
    if (videoSpeedLabel) videoSpeedLabel.textContent = `${SPEED_STEPS[speedIndex]}x`;
  });

  renderGridTimeline();
  syncTileAriaHidden();
  syncAllVideoDisplays();
  document.addEventListener('ux-timeline-meta-sync', syncAllVideoDisplays);

  return {
    syncVideoTabsThumb,
    setVideoPlaying,
    setActiveCamera,
    setVideoFullView,
    isVideoFullView: () => isVideoFullView,
    setScrubberValue,
    setTimelineFocusRange,
    setTimelineDraftMode,
    setTimelineContextMarkers,
    getVideoPlayheadState,
  };
}
