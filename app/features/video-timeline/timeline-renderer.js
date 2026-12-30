export function renderGridTimelineView(ctx) {
  const {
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
    requestSingleModeForCamera,
  } = ctx;

  if (!gridTimelineEl) return;
  const interval = MASTER_TOTAL_SEC <= 15 ? 2 : 5;
  const majorTicks = [];
  for (let tick = interval; tick < MASTER_TOTAL_SEC; tick += interval) majorTicks.push(tick);
  const tickNodes = Array.from({ length: Math.floor(MASTER_TOTAL_SEC) + 1 }, (_, s) => (
    `<span class="ux-nle-tick ${s % interval === 0 ? 'ux-nle-tick--major' : ''}" aria-hidden="true"></span>`
  )).join('');

  const lanesMarkup = Object.entries(CAM_SOURCES).map(([camId, cam]) => {
    const isActive = camId === state.activeCamId;
    return `
      <button type="button" class="ux-nle-lane-row" data-nle-lane="${camId}" data-video-card="${camId}" data-nle-cam="${camId}" data-active="${isActive}" data-in-range="true" role="option" aria-selected="${isActive}">
        <span class="ux-nle-head">
          <span class="ux-nle-head__left">
            <span class="ux-nle-head__title">${cam.short}</span>
          </span>
          <span class="ux-nle-head__dur ux-num" data-video-card-dur="${camId}">${cam.durationSec.toFixed(1)}s</span>
        </span>
        <span class="ux-nle-track__lane" data-nle-scrub-lane="${camId}">
          <span class="ux-nle-clip" data-nle-clip="${camId}"></span>
        </span>
      </button>
    `;
  }).join('');

  gridTimelineEl.innerHTML = `
    <div class="ux-nle-layout">
      <div class="ux-nle-stage" data-nle-stage>
        <div class="ux-nle-ruler">
          <div class="ux-nle-ruler__track" data-nle-scrub-slider role="slider" tabindex="0" aria-label="Video timeline" aria-valuemin="0" aria-valuemax="${MASTER_TOTAL_SEC}" aria-valuenow="${state.currentMasterSec.toFixed(2)}" aria-valuetext="${formatMasterTime(state.currentMasterSec)} of ${formatMasterTime(MASTER_TOTAL_SEC)}"></div>
          <div class="ux-nle-ruler__labels" aria-hidden="true">
            ${majorTicks.map((s) => `<span class="ux-nle-ruler__label" data-nle-tick="${s}">${s}s</span>`).join('')}
          </div>
          <div class="ux-nle-ruler__ticks" aria-hidden="true">${tickNodes}</div>
          <button type="button" class="ux-nle-impact-node" data-nle-impact-node hidden aria-label="Jump to impact at ${formatMasterTime(MASTER_IMPACT_SEC)}" title="Impact · ${formatMasterTime(MASTER_IMPACT_SEC)}">
            <span class="ux-nle-impact-node__dot" aria-hidden="true"></span>
          </button>
        </div>
        <div class="ux-nle-ctx-markers" data-nle-ctx-markers></div>
        <div class="ux-nle-range-band" data-nle-range hidden>
          <span class="ux-nle-range-band__fill"></span>
          <span class="ux-nle-range-band__handle ux-nle-range-band__handle--start" data-nle-range-handle="start" role="slider" aria-label="Range start" tabindex="0"></span>
          <span class="ux-nle-range-band__handle ux-nle-range-band__handle--end" data-nle-range-handle="end" role="slider" aria-label="Range end" tabindex="0"></span>
        </div>
        <div class="ux-nle-lanes" data-video-cards-list role="listbox" aria-label="Camera angles">
          ${lanesMarkup}
        </div>
        <div class="ux-nle-playhead-rail" data-nle-playhead aria-hidden="true">
          <div class="ux-nle-playhead__head">
            <span class="ux-nle-playhead__arrow ux-nle-playhead__arrow--left"></span>
            <span class="ux-nle-playhead__pill ux-num" data-nle-playhead-time>${formatMasterTime(state.currentMasterSec)}</span>
            <span class="ux-nle-playhead__arrow ux-nle-playhead__arrow--right"></span>
          </div>
          <span class="ux-nle-playhead__line"></span>
        </div>
      </div>
    </div>
  `;

  state.nleStageEl = gridTimelineEl.querySelector('[data-nle-stage]');
  state.nleScrubSliderEl = gridTimelineEl.querySelector('[data-nle-scrub-slider]');
  state.nlePlayheadEl = gridTimelineEl.querySelector('[data-nle-playhead]');
  state.nlePlayheadTimeEl = gridTimelineEl.querySelector('[data-nle-playhead-time]');
  state.nleRangeEl = gridTimelineEl.querySelector('[data-nle-range]');
  state.nleCtxMarkersEl = gridTimelineEl.querySelector('[data-nle-ctx-markers]');
  renderTimelineContextMarkers();
  const nleImpactNodeEl = gridTimelineEl.querySelector('[data-nle-impact-node]');
  if (state.nleStageEl) {
    state.nleStageEl.style.setProperty('--impact-pct', `${((MASTER_IMPACT_SEC / MASTER_TOTAL_SEC) * 100).toFixed(3)}%`);
  }
  nleImpactNodeEl?.addEventListener('pointerdown', (event) => {
    event.stopPropagation();
  });
  nleImpactNodeEl?.addEventListener('click', (event) => {
    event.stopPropagation();
    setVideoPlaying(false);
    setMasterTime(MASTER_IMPACT_SEC, { emitDraft: true });
  });
  state.videoTrackHeads = Array.from(gridTimelineEl.querySelectorAll('[data-video-card]'));
  state.videoTrackLanes = Array.from(gridTimelineEl.querySelectorAll('[data-nle-lane]'));

  majorTicks.forEach((s) => {
    const labelEl = gridTimelineEl.querySelector(`[data-nle-tick="${s}"]`);
    if (labelEl) labelEl.style.setProperty('--tick-x', `${((s / MASTER_TOTAL_SEC) * 100).toFixed(2)}%`);
  });

  Object.entries(CAM_SOURCES).forEach(([camId, cam]) => {
    const clipEl = gridTimelineEl.querySelector(`[data-nle-clip="${camId}"]`);
    if (!clipEl) return;
    clipEl.style.setProperty('--clip-start', `${((cam.masterStartSec / MASTER_TOTAL_SEC) * 100).toFixed(3)}%`);
    clipEl.style.setProperty('--clip-span', `${((cam.durationSec / MASTER_TOTAL_SEC) * 100).toFixed(3)}%`);
  });

  const getCamAtClientY = (clientY) => {
    if (!Number.isFinite(clientY)) return null;
    for (const lane of state.videoTrackLanes) {
      const r = lane.getBoundingClientRect();
      if (clientY >= r.top && clientY <= r.bottom && lane.dataset.missing !== 'true') {
        return lane.dataset.nleLane;
      }
    }
    return null;
  };

  const syncRangeBandCss = () => {
    if (state.activeFocusRange && state.nleRangeEl && gridTimelineEl) {
      const startPct = Math.max(0, Math.min(100, (state.activeFocusRange.startMasterSec / MASTER_TOTAL_SEC) * 100));
      const spanPct = Math.max(1, Math.min(100 - startPct, ((state.activeFocusRange.endMasterSec - state.activeFocusRange.startMasterSec) / MASTER_TOTAL_SEC) * 100));
      state.nleRangeEl.hidden = false;
      state.nleRangeEl.style.setProperty('--range-start', `${startPct.toFixed(2)}%`);
      state.nleRangeEl.style.setProperty('--range-span', `${spanPct.toFixed(2)}%`);
      gridTimelineEl.dataset.rangeFocused = 'true';
    }
  };

  if (state.nleRangeEl) {
    let rangeMode = '';
    let rangeStartX = 0;
    let origStartSec = 0;
    let origEndSec = 0;
    let rangeRafId = 0;
    let lastRangeX = 0;

    const applyRangeDrag = (clientX, clientY) => {
      if (!state.nleStageEl || !state.activeFocusRange) return;
      const rect = state.nleStageEl.getBoundingClientRect();
      if (!rect.width) return;
      const deltaSec = ((clientX - rangeStartX) / rect.width) * MASTER_TOTAL_SEC;
      const minSpan = 0.4;
      if (rangeMode === 'start') {
        const nextStart = Math.max(0, Math.min(origEndSec - minSpan, origStartSec + deltaSec));
        state.activeFocusRange.startMasterSec = nextStart;
        state.activeFocusRange.startSec = nextStart - CAM_SOURCES['1'].masterStartSec;
        setMasterTime(nextStart);
      } else if (rangeMode === 'end') {
        const nextEnd = Math.min(MASTER_TOTAL_SEC, Math.max(origStartSec + minSpan, origEndSec + deltaSec));
        state.activeFocusRange.endMasterSec = nextEnd;
        state.activeFocusRange.endSec = nextEnd - CAM_SOURCES['1'].masterStartSec;
        setMasterTime(nextEnd);
      } else {
        const span = Math.max(minSpan, origEndSec - origStartSec);
        const nextStart = Math.max(0, Math.min(MASTER_TOTAL_SEC - span, origStartSec + deltaSec));
        state.activeFocusRange.startMasterSec = nextStart;
        state.activeFocusRange.endMasterSec = nextStart + span;
        state.activeFocusRange.startSec = nextStart - CAM_SOURCES['1'].masterStartSec;
        state.activeFocusRange.endSec = nextStart + span - CAM_SOURCES['1'].masterStartSec;
        setMasterTime(nextStart);
      }
      const hitCam = getCamAtClientY(clientY);
      if (hitCam && hitCam !== state.activeCamId) setActiveCamera(hitCam);
      syncRangeBandCss();
      emitTimelineDraftChange('range');
    };

    state.nleRangeEl.addEventListener('pointerdown', (event) => {
      if (!state.isTimelineDraftMode || !state.activeFocusRange || event.button !== 0) return;
      event.stopPropagation();
      const handleEl = event.target.closest('[data-nle-range-handle]');
      rangeMode = handleEl?.dataset.nleRangeHandle || 'move';
      rangeStartX = event.clientX;
      lastRangeX = event.clientX;
      origStartSec = Number(state.activeFocusRange.startMasterSec ?? MASTER_IMPACT_SEC - 3);
      origEndSec = Number(state.activeFocusRange.endMasterSec ?? MASTER_IMPACT_SEC);
      setVideoPlaying(false);
      if (state.nleStageEl) {
        state.nleStageEl.dataset.dragging = 'true';
        state.nleStageEl.classList.add('is-scrubbing');
      }
      state.nleRangeEl.setPointerCapture?.(event.pointerId);
    });

    state.nleRangeEl.addEventListener('pointermove', (event) => {
      if (!rangeMode) return;
      lastRangeX = event.clientX;
      const lastY = event.clientY;
      if (!rangeRafId) {
        rangeRafId = requestAnimationFrame(() => {
          rangeRafId = 0;
          if (rangeMode) applyRangeDrag(lastRangeX, lastY);
        });
      }
    });

    const endRangeDrag = (event) => {
      if (!rangeMode) return;
      if (rangeRafId) {
        cancelAnimationFrame(rangeRafId);
        rangeRafId = 0;
      }
      applyRangeDrag(event.clientX ?? lastRangeX, event.clientY);
      rangeMode = '';
      if (state.nleStageEl) {
        delete state.nleStageEl.dataset.dragging;
        state.nleStageEl.classList.remove('is-scrubbing');
      }
      try {
        if (state.nleRangeEl.hasPointerCapture?.(event.pointerId)) {
          state.nleRangeEl.releasePointerCapture(event.pointerId);
        }
      } catch (_) {}
    };
    state.nleRangeEl.addEventListener('pointerup', endRangeDrag);
    state.nleRangeEl.addEventListener('pointercancel', endRangeDrag);
  }

  state.videoTrackLanes.forEach((laneRow) => {
    const camId = laneRow.dataset.nleLane;
    let startX = 0;
    let startY = 0;
    let pendingLaneX = 0;
    let pendingLaneY = 0;
    let laneRafId = 0;
    let dragged = false;
    let activeDrag = false;
    let suppressClick = false;
    let suppressTimer = 0;

    const scrubLane = (clientX, clientY) => {
      const rect = laneRow.getBoundingClientRect();
      if (!rect.width) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      if (state.isTimelineDraftMode) {
        const hitCam = getCamAtClientY(clientY);
        if (hitCam && hitCam !== state.activeCamId) setActiveCamera(hitCam);
      }
      setMasterTime(ratio * MASTER_TOTAL_SEC);
      emitTimelineDraftChange('point');
    };

    laneRow.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      activeDrag = true;
      dragged = false;
      startX = event.clientX;
      startY = event.clientY;
      pendingLaneX = event.clientX;
      pendingLaneY = event.clientY;
      laneRow.setPointerCapture?.(event.pointerId);
      if (state.isTimelineDraftMode) {
        scrubLane(event.clientX, event.clientY);
      }
    });

    laneRow.addEventListener('pointermove', (event) => {
      if (!activeDrag) return;
      pendingLaneX = event.clientX;
      pendingLaneY = event.clientY;
      if (!dragged && (Math.abs(event.clientX - startX) > 4 || (state.isTimelineDraftMode && Math.abs(event.clientY - startY) > 4))) {
        dragged = true;
        setVideoPlaying(false);
        if (state.nleStageEl) {
          state.nleStageEl.dataset.dragging = 'true';
          state.nleStageEl.classList.add('is-scrubbing');
        }
      }
      if (dragged && !laneRafId) {
        laneRafId = requestAnimationFrame(() => {
          laneRafId = 0;
          if (activeDrag) scrubLane(pendingLaneX, pendingLaneY);
        });
      }
    });

    const finishLane = (event) => {
      if (!activeDrag) return;
      const shouldFlush = dragged && laneRafId;
      if (laneRafId) {
        cancelAnimationFrame(laneRafId);
        laneRafId = 0;
      }
      if (shouldFlush) scrubLane(pendingLaneX, pendingLaneY);
      activeDrag = false;
      if (state.nleStageEl) {
        delete state.nleStageEl.dataset.dragging;
        state.nleStageEl.classList.remove('is-scrubbing');
      }
      try {
        if (laneRow.hasPointerCapture?.(event.pointerId)) {
          laneRow.releasePointerCapture(event.pointerId);
        }
      } catch (_) {}
      if (dragged) {
        dragged = false;
        suppressClick = true;
        clearTimeout(suppressTimer);
        suppressTimer = window.setTimeout(() => { suppressClick = false; }, 0);
      }
    };

    laneRow.addEventListener('pointerup', finishLane);
    laneRow.addEventListener('pointercancel', finishLane);

    laneRow.addEventListener('click', () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      if (camId) setActiveCamera(camId, { animateSingle: !state.isGridMode });
      if (state.isTimelineDraftMode) emitTimelineDraftChange('point');
    });

    laneRow.addEventListener('dblclick', () => {
      if (camId && state.isGridMode) requestSingleModeForCamera(camId);
    });
  });

  let dragging = false;
  let pendingStageX = 0;
  let pendingStageY = 0;
  let stageRafId = 0;
  const scrubFromPointer = (clientX, clientY) => {
    if (!state.nleStageEl) return;
    const rect = state.nleStageEl.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    if (state.isTimelineDraftMode) {
      const hitCam = getCamAtClientY(clientY);
      if (hitCam && hitCam !== state.activeCamId) setActiveCamera(hitCam);
    }
    setMasterTime(ratio * MASTER_TOTAL_SEC);
    emitTimelineDraftChange('point');
  };

  state.nleStageEl?.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('.ux-nle-lane-row, [data-nle-impact-node], [data-nle-range], [data-nle-ctx-markers]')) return;
    dragging = true;
    pendingStageX = event.clientX;
    pendingStageY = event.clientY;
    state.nleStageEl.dataset.dragging = 'true';
    state.nleStageEl.classList.add('is-scrubbing');
    setVideoPlaying(false);
    state.nleStageEl.setPointerCapture?.(event.pointerId);
    scrubFromPointer(event.clientX, event.clientY);
  });

  state.nleStageEl?.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    pendingStageX = event.clientX;
    pendingStageY = event.clientY;
    if (!stageRafId) {
      stageRafId = requestAnimationFrame(() => {
        stageRafId = 0;
        if (dragging) scrubFromPointer(pendingStageX, pendingStageY);
      });
    }
  });

  const stopDrag = (event) => {
    if (!dragging) return;
    const shouldFlush = Boolean(stageRafId);
    if (stageRafId) {
      cancelAnimationFrame(stageRafId);
      stageRafId = 0;
    }
    if (shouldFlush) scrubFromPointer(pendingStageX, pendingStageY);
    dragging = false;
    if (state.nleStageEl) {
      delete state.nleStageEl.dataset.dragging;
      state.nleStageEl.classList.remove('is-scrubbing');
    }
    state.nleStageEl?.releasePointerCapture?.(event.pointerId);
  };
  state.nleStageEl?.addEventListener('pointerup', stopDrag);
  state.nleStageEl?.addEventListener('pointercancel', stopDrag);

  state.nleScrubSliderEl?.addEventListener('keydown', (event) => {
    if (event.key === 'Home') {
      event.preventDefault();
      setVideoPlaying(false);
      setMasterTime(0, { emitDraft: true });
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      setVideoPlaying(false);
      setMasterTime(MASTER_TOTAL_SEC, { emitDraft: true });
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setVideoPlaying(false);
    const step = event.shiftKey ? 1.0 : 0.2;
    setMasterTime(state.currentMasterSec + (event.key === 'ArrowRight' ? step : -step), { emitDraft: true });
  });
}
