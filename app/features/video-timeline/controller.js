import { previewTime } from '../analysing/step1-media.js';
import { renderGridTimelineView } from './timeline-renderer.js';
import { init3dGizmo } from './gizmo-3d.js';

export function initVideoTimeline({ detailView } = {}) {
  const CAM_SOURCES = {
    '1': { short: 'Front', label: 'Front', thumb: './assets/video-thumbs/cam-01.jpg', durationSec: 24.0, impactLocalSec: 12.4, masterStartSec: 2.6, masterEndSec: 26.6 },
    '2': { short: 'Rear', label: 'Rear', thumb: './assets/video-thumbs/cam-02.jpg', durationSec: 18.0, impactLocalSec: 8.4, masterStartSec: 6.6, masterEndSec: 24.6 },
    '3': { short: 'Other', label: 'Other', thumb: './assets/video-thumbs/cam-03.jpg', durationSec: 13.5, impactLocalSec: 4.5, masterStartSec: 10.5, masterEndSec: 24.0 },
    '4': { short: 'CCTV', label: 'CCTV', thumb: './assets/video-thumbs/cam-04.jpg', durationSec: 30.0, impactLocalSec: 15.0, masterStartSec: 0.0, masterEndSec: 30.0 }
  };

  const syncedFront = CAM_SOURCES['1'];
  const angleTabs = document.querySelector('[data-vu-angles]');
  let frontProfile = null;
  const timing = {
    durationSec: CAM_SOURCES['4'].durationSec,
    impactSec: CAM_SOURCES['4'].impactLocalSec,
    get frontStartSec() { return CAM_SOURCES['1'].masterStartSec; },
    get frontDurationSec() { return CAM_SOURCES['1'].durationSec; },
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
  const video3dMedia = document.querySelector('[data-video-3d-media]');
  const reconTimelineEl = document.querySelector('[data-recon-timeline]');
  const reconGizmoEl = document.querySelector('[data-3d-gizmo]');
  const RECON_IMPACT_SEC = 3.90;
  const RECON_DEFAULT_DURATION_SEC = 10.0;
  let reconStageEl = null;
  let reconScrubberEl = null;
  let reconImpactNodeEl = null;
  let reconPlayheadTimeEl = null;
  let renderedReconDur = null;

  const SPEED_STEPS = [1, 2, 0.5];
  let speedIndex = 0;
  let isVideoPlaying = false;
  let videoRafId = 0;
  let lastPlayFrameMs = 0;
  let lastScrubberEmitMs = 0;
  let reconBlobState = 'idle';

  const state = {
    activeCamId: '1',
    viewMode: 'single',
    isGridMode: false,
    isTimelineDraftMode: false,
    currentMasterSec: timing.impactSec,
    reconTimeSec: 0.0,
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

  // Preload the 3D clip as an in-memory Blob URL so seeking and playback work
  // even on static servers without HTTP 206 byte-range support (e.g., python3 http.server).
  const ensureReconBlobLoaded = () => {
    if (!video3dMedia || reconBlobState !== 'idle') return;
    const rawSrc = video3dMedia.getAttribute('src');
    if (!rawSrc || rawSrc.startsWith('blob:')) {
      reconBlobState = 'ready';
      return;
    }
    reconBlobState = 'loading';
    fetch(rawSrc)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || !video3dMedia) {
          reconBlobState = 'idle';
          return;
        }
        const wasPlaying = isVideoPlaying && state.viewMode === '3d';
        const resumeSec = state.reconTimeSec;
        const blobUrl = URL.createObjectURL(blob);
        reconBlobState = 'ready';
        video3dMedia.loop = true;
        video3dMedia.src = blobUrl;
        video3dMedia.load();
        if (state.viewMode === '3d') {
          video3dMedia.addEventListener('loadeddata', () => {
            if (state.viewMode !== '3d') return;
            const dur = getReconDuration();
            video3dMedia.currentTime = Math.max(0, Math.min(dur, resumeSec));
            syncReconTimelineDisplay();
            if (isVideoPlaying || wasPlaying) {
              void video3dMedia.play().catch(() => {});
            }
          }, { once: true });
        }
      })
      .catch(() => {
        reconBlobState = 'idle';
      });
  };

  const getReconDuration = () => (
    Number.isFinite(video3dMedia?.duration) && video3dMedia.duration > 0
      ? video3dMedia.duration
      : RECON_DEFAULT_DURATION_SEC
  );

  const formatClockTime = (sec, maxSec = timing.durationSec) => {
    const clamped = Math.max(0, Math.min(maxSec, Number(sec) || 0));
    const totalCenti = Math.round(clamped * 100);
    const mins = Math.floor(totalCenti / 6000);
    const secs = Math.floor((totalCenti % 6000) / 100);
    const centi = totalCenti % 100;
    return `${mins}:${String(secs).padStart(2, '0')}.${String(centi).padStart(2, '0')}`;
  };

  const formatMasterTime = (sec) => formatClockTime(sec, timing.durationSec);

  const syncReconTimelineDisplay = () => {
    const dur = getReconDuration();
    state.reconTimeSec = Math.max(0, Math.min(dur, Number(state.reconTimeSec) || 0));
    const impactSec = Math.min(dur, RECON_IMPACT_SEC);
    const pct = dur > 0 ? Math.max(0, Math.min(100, (state.reconTimeSec / dur) * 100)) : 0;
    const impactPct = dur > 0 ? Math.max(0, Math.min(100, (impactSec / dur) * 100)) : 0;
    const atImpact = Math.abs(state.reconTimeSec - impactSec) <= 0.12;
    const formattedNow = formatClockTime(state.reconTimeSec, dur);
    const formattedTotal = formatClockTime(dur, dur);
    const formattedImpact = formatClockTime(impactSec, dur);

    if (reconStageEl) {
      reconStageEl.style.setProperty('--playhead-pct', `${pct.toFixed(3)}%`);
      reconStageEl.style.setProperty('--impact-pct', `${impactPct.toFixed(3)}%`);
      reconStageEl.dataset.atImpact = String(atImpact);
    }
    if (reconTimelineEl) {
      reconTimelineEl.dataset.atImpact = String(atImpact);
    }
    if (reconPlayheadTimeEl) {
      reconPlayheadTimeEl.textContent = formattedNow;
    }
    if (reconScrubberEl) {
      reconScrubberEl.setAttribute('aria-valuemax', dur.toFixed(2));
      reconScrubberEl.setAttribute('aria-valuenow', state.reconTimeSec.toFixed(2));
      reconScrubberEl.setAttribute('aria-valuetext', `${formattedNow} of ${formattedTotal}`);
    }
    if (reconImpactNodeEl) {
      reconImpactNodeEl.title = `Impact · ${formattedImpact}`;
      reconImpactNodeEl.setAttribute('aria-label', `Jump to 3D impact frame at ${formattedImpact}`);
    }

    if (state.viewMode === '3d') {
      if (videoTimeCurrent) videoTimeCurrent.textContent = formattedNow;
      if (videoTimeTotal) videoTimeTotal.textContent = formattedTotal;
    }
  };

  const renderReconTimelineView = () => {
    if (!reconTimelineEl) return;
    const dur = getReconDuration();
    renderedReconDur = dur;
    const step = dur <= 12 ? 2 : 5;
    const majorTicks = [];
    for (let s = step; s < dur - step * 0.25; s += step) {
      majorTicks.push(s);
    }
    const tickCount = dur <= 12 ? 21 : 31;
    const majorMod = dur <= 12 ? 4 : 5;
    const tickNodes = Array.from({ length: tickCount }, (_, i) => (
      `<span class="ux-nle-tick ${i % majorMod === 0 ? 'ux-nle-tick--major' : ''}" aria-hidden="true"></span>`
    )).join('');
    const formattedImpact = formatClockTime(Math.min(dur, RECON_IMPACT_SEC), dur);

    reconTimelineEl.innerHTML = `
      <div class="ux-nle-layout">
        <div class="ux-nle-stage ux-nle-stage--recon" data-recon-stage>
          <div class="ux-nle-ruler">
            <div class="ux-nle-ruler__track" data-recon-scrubber role="slider" tabindex="0" aria-label="3D reconstruction playback timeline" aria-valuemin="0" aria-valuemax="${dur.toFixed(2)}" aria-valuenow="${state.reconTimeSec.toFixed(2)}" aria-valuetext="${formatClockTime(state.reconTimeSec, dur)} of ${formatClockTime(dur, dur)}"></div>
            <div class="ux-nle-ruler__labels" aria-hidden="true">
              ${majorTicks.map((s) => `<span class="ux-nle-ruler__label" data-recon-tick="${s}">${s}s</span>`).join('')}
            </div>
            <div class="ux-nle-ruler__ticks" aria-hidden="true">${tickNodes}</div>
            <button type="button" class="ux-nle-impact-node" data-recon-impact-node aria-label="Jump to 3D impact frame at ${formattedImpact}" title="Impact · ${formattedImpact}">
              <span class="ux-nle-impact-node__dot" aria-hidden="true"></span>
            </button>
          </div>
          <div class="ux-nle-playhead-rail" data-recon-playhead aria-hidden="true">
            <div class="ux-nle-playhead__head">
              <span class="ux-nle-playhead__arrow ux-nle-playhead__arrow--left"></span>
              <span class="ux-nle-playhead__pill ux-num" data-recon-playhead-time>${formatClockTime(state.reconTimeSec, dur)}</span>
              <span class="ux-nle-playhead__arrow ux-nle-playhead__arrow--right"></span>
            </div>
            <span class="ux-nle-playhead__line"></span>
          </div>
        </div>
      </div>
    `;

    reconStageEl = reconTimelineEl.querySelector('[data-recon-stage]');
    reconScrubberEl = reconTimelineEl.querySelector('[data-recon-scrubber]');
    reconImpactNodeEl = reconTimelineEl.querySelector('[data-recon-impact-node]');
    reconPlayheadTimeEl = reconTimelineEl.querySelector('[data-recon-playhead-time]');

    majorTicks.forEach((s) => {
      const labelEl = reconTimelineEl.querySelector(`[data-recon-tick="${s}"]`);
      if (labelEl) labelEl.style.setProperty('--tick-x', `${((s / dur) * 100).toFixed(2)}%`);
    });

    if (reconStageEl) {
      let scrubPointerId = null;
      const seekFromClientX = (clientX) => {
        const rect = reconStageEl.getBoundingClientRect();
        const ratio = rect.width > 0 ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0;
        setReconTime(ratio * getReconDuration(), { forceSeek: true });
      };

      reconStageEl.addEventListener('pointerdown', (event) => {
        if (event.button && event.button !== 0) return;
        if (event.target.closest('[data-recon-impact-node]')) return;
        event.preventDefault();
        scrubPointerId = event.pointerId;
        reconStageEl.setPointerCapture?.(event.pointerId);
        reconStageEl.classList.add('is-scrubbing');
        setVideoPlaying(false);
        seekFromClientX(event.clientX);
      });

      reconStageEl.addEventListener('pointermove', (event) => {
        if (scrubPointerId === null || event.pointerId !== scrubPointerId) return;
        seekFromClientX(event.clientX);
      });

      const endScrub = (event) => {
        if (scrubPointerId === null || event.pointerId !== scrubPointerId) return;
        scrubPointerId = null;
        reconStageEl.classList.remove('is-scrubbing');
        reconStageEl.releasePointerCapture?.(event.pointerId);
      };
      reconStageEl.addEventListener('pointerup', endScrub);
      reconStageEl.addEventListener('pointercancel', endScrub);
    }

    reconScrubberEl?.addEventListener('keydown', (event) => {
      const stepSec = event.shiftKey ? 1.0 : 0.25;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setVideoPlaying(false);
        setReconTime(state.reconTimeSec - stepSec, { forceSeek: true });
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setVideoPlaying(false);
        setReconTime(state.reconTimeSec + stepSec, { forceSeek: true });
      } else if (event.key === 'Home') {
        event.preventDefault();
        setVideoPlaying(false);
        setReconTime(0, { forceSeek: true });
      } else if (event.key === 'End') {
        event.preventDefault();
        setVideoPlaying(false);
        setReconTime(getReconDuration(), { forceSeek: true });
      } else if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        setVideoPlaying(!isVideoPlaying);
      }
    });

    reconImpactNodeEl?.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    reconImpactNodeEl?.addEventListener('click', (event) => {
      event.stopPropagation();
      setVideoPlaying(false);
      setReconTime(Math.min(getReconDuration(), RECON_IMPACT_SEC), { forceSeek: true });
    });

    syncReconTimelineDisplay();
  };

  const sync3dMedia = ({ forceSeek = false } = {}) => {
    if (!video3dMedia || state.viewMode !== '3d') return;
    ensureReconBlobLoaded();
    video3dMedia.loop = true;
    const desiredRate = SPEED_STEPS[speedIndex];
    if (Math.abs(video3dMedia.playbackRate - desiredRate) > 0.01) {
      video3dMedia.playbackRate = desiredRate;
    }
    if (forceSeek && video3dMedia.readyState >= 1) {
      const targetSec = Math.max(0, Math.min(getReconDuration(), state.reconTimeSec));
      video3dMedia.currentTime = targetSec;
    }
    if (isVideoPlaying && video3dMedia.paused) {
      void video3dMedia.play().catch(() => {});
    } else if (!isVideoPlaying && !video3dMedia.paused) {
      video3dMedia.pause();
    }
  };

  const setReconTime = (seconds, { forceSeek = true } = {}) => {
    const dur = getReconDuration();
    state.reconTimeSec = Math.max(0, Math.min(dur, Number(seconds) || 0));
    syncReconTimelineDisplay();
    sync3dMedia({ forceSeek });
  };

  const isReducedMotionEnabled = () => (
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    || document.documentElement.dataset.reducedMotion === 'true'
  );

  const reconGizmoCtrl = init3dGizmo({
    rootEl: reconGizmoEl,
    isReducedMotion: isReducedMotionEnabled,
  });

  const syncPlayheadNodeHighlight = () => {
    const hasImpact = gridTimelineEl?.dataset.hasImpact === 'true';
    const atImpact = Boolean(hasImpact && Math.abs(state.currentMasterSec - timing.impactSec) <= 0.12);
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
    if (state.viewMode === '3d') {
      syncReconTimelineDisplay();
      sync3dMedia();
      return;
    }
    const pct = Math.max(0, Math.min(100, (state.currentMasterSec / timing.durationSec) * 100));
    if (gridTimelineEl) {
      gridTimelineEl.style.setProperty('--playhead-pct', `${pct.toFixed(3)}%`);
    }
    if (state.nlePlayheadEl) {
      state.nlePlayheadEl.style.setProperty('--playhead-pct', `${pct.toFixed(3)}%`);
    }
    syncPlayheadNodeHighlight();

    Object.entries(CAM_SOURCES).forEach(([camId, cam]) => {
      const cellEl = videoGridCells.find((cell) => cell.dataset.videoGridCell === camId);
      const inRangeStr = String(cellEl?.hasAttribute('data-still') ||
        (state.currentMasterSec >= cam.masterStartSec - 0.02 && state.currentMasterSec <= cam.masterEndSec + 0.02));
      if (cellEl && cellEl.dataset.inRange !== inRangeStr) cellEl.dataset.inRange = inRangeStr;
      const clip = cellEl?.querySelector('video.ux-ai-camera-preview');
      if (clip && clip.readyState >= 1) {
        const localTime = previewTime(clip, Math.max(0, state.currentMasterSec - cam.masterStartSec), cam, SPEED_STEPS[speedIndex]);
        const visible = state.isGridMode || camId === state.activeCamId;
        const playing = visible && isVideoPlaying && inRangeStr === 'true' && localTime < clip.duration;
        if (!playing && !clip.paused) clip.pause();
        if (visible) {
          const target = Math.min(localTime, Math.max(0, clip.duration - 0.04));
          if ((!playing || !clip.seeking) && Math.abs(clip.currentTime - target) > (playing ? 0.18 : 0.025)) {
            clip.currentTime = target;
          }
          if (playing && clip.paused && !clip.error) clip.play().catch(() => {});
        }
      }
      const headEl = state.videoTrackHeads.find((head) => head.dataset.nleCam === camId);
      if (headEl && headEl.dataset.inRange !== inRangeStr) headEl.dataset.inRange = inRangeStr;
      const laneEl = state.videoTrackLanes.find((lane) => lane.dataset.nleLane === camId);
      if (laneEl && laneEl.dataset.inRange !== inRangeStr) laneEl.dataset.inRange = inRangeStr;
    });

    const formattedMaster = formatMasterTime(state.currentMasterSec);
    const formattedTotal = formatMasterTime(timing.durationSec);
    if (state.nleScrubSliderEl) {
      state.nleScrubSliderEl.setAttribute('aria-valuenow', state.currentMasterSec.toFixed(2));
      state.nleScrubSliderEl.setAttribute('aria-valuetext', `${formattedMaster} of ${formattedTotal}`);
    }
    if (videoTimeCurrent) videoTimeCurrent.textContent = formattedMaster;
    if (state.nlePlayheadTimeEl) state.nlePlayheadTimeEl.textContent = formattedMaster;
    if (videoTimeTotal) videoTimeTotal.textContent = formattedTotal;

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
      setVideoViewMode('single');
      if (videoViewTabs) videoViewTabs.value = 'single';
    }
  };

  const renderGridTimeline = () => renderGridTimelineView({
    gridTimelineEl,
    MASTER_TOTAL_SEC: timing.durationSec,
    MASTER_IMPACT_SEC: timing.impactSec,
    CAM_SOURCES,
    state,
    formatMasterTime,
    renderTimelineContextMarkers,
    setVideoPlaying,
    setMasterTime,
    setActiveCamera,
    emitTimelineDraftChange,
    requestSingleModeForCamera,
  });

  const emitTimelineDraftChange = (kind = 'point') => {
    if (!state.isTimelineDraftMode) return;
    const cam1Sec = Math.max(0, Math.min(timing.frontDurationSec, state.currentMasterSec - CAM_SOURCES['1'].masterStartSec));
    const startCam1Sec = state.activeFocusRange
      ? Math.max(0, Math.min(timing.frontDurationSec, state.activeFocusRange.startMasterSec - CAM_SOURCES['1'].masterStartSec))
      : cam1Sec;
    const endCam1Sec = state.activeFocusRange
      ? Math.max(startCam1Sec + 0.4, Math.min(timing.frontDurationSec, state.activeFocusRange.endMasterSec - CAM_SOURCES['1'].masterStartSec))
      : Math.min(timing.frontDurationSec, cam1Sec + 1.2);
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
    const markerPositions = new Map();
    state.nleCtxMarkersEl.innerHTML = activeContextMarkers.map((m) => {
      const activeAttr = m.active ? ' data-active="true"' : '';
      const titleAttr = m.title ? ` title="${escAttr(m.title)}"` : '';
      if (m.mode === 'range') {
        const startPct = Math.max(0, Math.min(100, ((Number(m.startMasterSec) || 0) / timing.durationSec) * 100));
        const spanPct = Math.max(1.2, Math.min(100 - startPct, (((Number(m.endMasterSec) || 0) - (Number(m.startMasterSec) || 0)) / timing.durationSec) * 100));
        markerPositions.set(String(m.id), { startPct, spanPct });
        return `<button type="button" class="ux-nle-ctx-span" data-nle-ctx-id="${escAttr(m.id)}"${activeAttr}${titleAttr} aria-label="${escAttr(m.title || 'Context range')}"></button>`;
      }
      const xPct = Math.max(0, Math.min(100, ((Number(m.masterSec) || 0) / timing.durationSec) * 100));
      markerPositions.set(String(m.id), { xPct });
      return `<button type="button" class="ux-nle-ctx-pin" data-nle-ctx-id="${escAttr(m.id)}"${activeAttr}${titleAttr} aria-label="${escAttr(m.title || 'Context moment')}"><span class="ux-nle-ctx-pin__dot" aria-hidden="true"></span></button>`;
    }).join('');
    state.nleCtxMarkersEl.querySelectorAll('[data-nle-ctx-id]').forEach((btn) => {
      const pos = markerPositions.get(String(btn.dataset.nleCtxId));
      if (pos) {
        if (pos.spanPct !== undefined) {
          btn.style.setProperty('--ctx-start', `${pos.startPct.toFixed(2)}%`);
          btn.style.setProperty('--ctx-span', `${pos.spanPct.toFixed(2)}%`);
        } else if (pos.xPct !== undefined) {
          btn.style.setProperty('--ctx-x', `${pos.xPct.toFixed(2)}%`);
        }
      }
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
    isPlaying: isVideoPlaying,
    masterSec: state.currentMasterSec,
    cam1Sec: Math.max(0, Math.min(timing.frontDurationSec, state.currentMasterSec - CAM_SOURCES['1'].masterStartSec)),
    activeFocusRange: state.activeFocusRange ? { ...state.activeFocusRange } : null,
  });

  const setMasterTime = (seconds, { emitDraft = false } = {}) => {
    state.currentMasterSec = Math.max(0, Math.min(timing.durationSec, Number(seconds) || 0));
    syncAllVideoDisplays();
    if (emitDraft && state.isTimelineDraftMode) emitTimelineDraftChange('point');
  };

  const setScrubberValue = (cam1RefSec, opts) => {
    const masterSec = timing.frontStartSec + (Number(cam1RefSec) || 0);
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
      const startPct = Math.max(0, Math.min(100, (state.activeFocusRange.startMasterSec / timing.durationSec) * 100));
      const spanPct = Math.max(1, Math.min(100 - startPct, ((state.activeFocusRange.endMasterSec - state.activeFocusRange.startMasterSec) / timing.durationSec) * 100));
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

  const isStill = id => videoGridCells.some(tile => tile.dataset.camTile === id && tile.hasAttribute('data-still'));
  const setVideoPlaying = (playing) => {
    if (playing && !state.isGridMode && isStill(state.activeCamId)) setActiveCamera('1');
    isVideoPlaying = Boolean(playing);
    if (!isVideoPlaying) videoCanvasEl?.querySelectorAll('video.ux-ai-camera-preview').forEach((clip) => clip.pause());
    if (videoPlayBtn) {
      videoPlayBtn.setAttribute('aria-pressed', String(isVideoPlaying));
      videoPlayBtn.setAttribute('aria-label', isVideoPlaying ? 'Pause video' : 'Play video');
    }
    if (videoRafId) {
      cancelAnimationFrame(videoRafId);
      videoRafId = 0;
    }
    lastPlayFrameMs = 0;

    if (state.viewMode === '3d') {
      if (!isVideoPlaying) {
        if (video3dMedia && !video3dMedia.paused) video3dMedia.pause();
        if (video3dMedia && video3dMedia.readyState >= 1) {
          state.reconTimeSec = video3dMedia.currentTime;
        }
        syncReconTimelineDisplay();
        return;
      }
      const dur = getReconDuration();
      if (state.reconTimeSec >= dur - 0.05) {
        state.reconTimeSec = 0;
      }
      syncReconTimelineDisplay();
      sync3dMedia({ forceSeek: true });
      const tickReconPlayback = () => {
        if (!isVideoPlaying || state.viewMode !== '3d') {
          videoRafId = 0;
          return;
        }
        if (video3dMedia && !video3dMedia.paused && video3dMedia.readyState >= 2) {
          state.reconTimeSec = video3dMedia.currentTime;
          syncReconTimelineDisplay();
        }
        videoRafId = requestAnimationFrame(tickReconPlayback);
      };
      videoRafId = requestAnimationFrame(tickReconPlayback);
      return;
    }

    if (!isVideoPlaying && video3dMedia && !video3dMedia.paused) {
      video3dMedia.pause();
    }
    if (isVideoPlaying) {
      const initCam = CAM_SOURCES[state.activeCamId] || CAM_SOURCES['1'];
      if (state.activeFocusRange) {
        const initMin = state.isGridMode ? state.activeFocusRange.startMasterSec : Math.max(initCam.masterStartSec, state.activeFocusRange.startMasterSec);
        const initMax = state.isGridMode ? state.activeFocusRange.endMasterSec : Math.min(initCam.masterEndSec, state.activeFocusRange.endMasterSec);
        if (initMax > initMin + 0.05 && (state.currentMasterSec < initMin - 0.05 || state.currentMasterSec >= initMax - 0.02)) {
          setMasterTime(initMin);
        }
      } else if (!state.isGridMode && (state.currentMasterSec < initCam.masterStartSec - 0.05 || state.currentMasterSec >= initCam.masterEndSec - 0.02)) {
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
        let minBound = state.isGridMode ? 0 : cam.masterStartSec;
        let maxBound = state.isGridMode ? timing.durationSec : cam.masterEndSec;
        const activeClip = videoGridCells.find((tile) => tile.dataset.camTile === state.activeCamId)
          ?.querySelector('video.ux-ai-camera-preview');
        if (!state.isGridMode && Number.isFinite(activeClip?.duration) && activeClip.duration > 0) {
          maxBound = Math.min(maxBound, cam.masterStartSec + activeClip.duration);
        }
        if (state.activeFocusRange) {
          const rangeMin = state.isGridMode ? state.activeFocusRange.startMasterSec : Math.max(cam.masterStartSec, state.activeFocusRange.startMasterSec);
          const rangeMax = state.isGridMode ? state.activeFocusRange.endMasterSec : Math.min(cam.masterEndSec, state.activeFocusRange.endMasterSec);
          if (rangeMax > rangeMin + 0.05) {
            minBound = rangeMin;
            maxBound = rangeMax;
          }
        }
        let next = state.currentMasterSec + dtSec;
        // During the analysis overlay, hold the close approach before the lens is obscured.
        if (frontProfile && videoCanvasEl?.dataset.aiOverlayActive === 'true'
            && state.currentMasterSec < frontProfile.holdSec && next >= frontProfile.holdSec) {
          setVideoPlaying(false);
          setMasterTime(frontProfile.holdSec);
          return;
        }
        if (next >= maxBound) {
          const span = Math.max(0.05, maxBound - minBound);
          next = minBound + ((next - minBound) % span);
        }
        state.currentMasterSec = Math.max(0, Math.min(timing.durationSec, next));
        const shouldEmit = (now - lastScrubberEmitMs) >= 80;
        if (shouldEmit) lastScrubberEmitMs = now;
        syncAllVideoDisplays({ emitEvent: shouldEmit });
        videoRafId = requestAnimationFrame(tickPlayback);
      };
      videoRafId = requestAnimationFrame(tickPlayback);
    }
  };

  videoCanvasEl?.addEventListener('ux-step1-video-play', () => {
    if (isVideoPlaying || document.hidden) return;
    const clip = videoGridCells.find((tile) => tile.dataset.camTile === state.activeCamId)
      ?.querySelector('video.ux-ai-camera-preview');
    if (clip && clip.readyState >= 1) {
      const cam = CAM_SOURCES[state.activeCamId] || CAM_SOURCES['1'];
      setMasterTime(cam.masterStartSec + clip.currentTime);
    }
    setVideoPlaying(true);
  });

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
    if (!state.isGridMode && isStill(camId)) setVideoPlaying(false);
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
    if (nextMode === 'single' && isStill(state.activeCamId)) setVideoPlaying(false);
    if (angleTabs) angleTabs.value = nextMode;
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
      setVideoPlaying(false);
      if (videoCanvasEl) {
        videoCanvasEl.dataset.viewMode = '3d';
        videoCanvasEl.setAttribute('aria-label', 'Toggle 3D reconstruction playback');
      }
      if (gridTimelineEl) gridTimelineEl.hidden = true;
      if (reconTimelineEl) reconTimelineEl.hidden = false;
      videoStageSection?.removeAttribute('data-grid-mode');
      if (video3dPane) video3dPane.hidden = false;
      syncTileAriaHidden();
      syncAllVideoDisplays();
      sync3dMedia({ forceSeek: true });
      return;
    }

    setVideoPlaying(false);
    if (video3dPane) video3dPane.hidden = true;
    if (reconTimelineEl) reconTimelineEl.hidden = true;
    if (gridTimelineEl) {
      gridTimelineEl.hidden = false;
      gridTimelineEl.dataset.viewMode = nextMode;
    }
    if (videoCanvasEl) {
      videoCanvasEl.dataset.viewMode = nextMode;
      videoCanvasEl.setAttribute('aria-label', state.isGridMode ? 'Toggle 4-camera grid playback' : 'Toggle video playback');
    }
    videoStageSection?.toggleAttribute('data-grid-mode', state.isGridMode);
    syncTileAriaHidden();
    syncAllVideoDisplays();
  };

  const syncVideoTabsThumb = () => {
    videoViewTabs?.syncThumb?.();
    if (!angleTabs?.hidden) angleTabs?.syncThumb?.();
  };

  videoViewTabs?.addEventListener('pointerenter', () => {
    ensureReconBlobLoaded();
  }, { once: true });

  ['loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough'].forEach((evt) => {
    video3dMedia?.addEventListener(evt, () => {
      const dur = getReconDuration();
      if (renderedReconDur === null || Math.abs(dur - renderedReconDur) > 0.5) {
        renderReconTimelineView();
      }
      if (state.viewMode !== '3d') return;
      syncReconTimelineDisplay();
      sync3dMedia({ forceSeek: !isVideoPlaying });
    });
  });

  angleTabs?.addEventListener('ds-change', e => setVideoViewMode(e.detail.value));
  videoViewTabs?.addEventListener('ds-change', (event) => {
    const mode = event.detail?.value;
    setVideoViewMode(mode);
  });

  videoCanvasEl?.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="video-exit-full"], [data-3d-gizmo]')) return;
    if (state.isGridMode) {
      const clickedTile = event.target.closest('[data-cam-tile]');
      if (clickedTile?.hasAttribute('data-still')) {
        setActiveCamera(clickedTile.dataset.camTile);
        return;
      }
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
    if (event.target.closest('[data-3d-gizmo]')) return;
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
    if (state.viewMode === '3d') {
      setReconTime(state.reconTimeSec - 1.0, { forceSeek: true });
      return;
    }
    setMasterTime(state.currentMasterSec - 1.0, { emitDraft: true });
  });

  videoStepForwardBtn?.addEventListener('click', () => {
    setVideoPlaying(false);
    if (state.viewMode === '3d') {
      setReconTime(state.reconTimeSec + 1.0, { forceSeek: true });
      return;
    }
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
    if (state.viewMode === '3d') {
      setReconTime(Math.min(getReconDuration(), RECON_IMPACT_SEC), { forceSeek: true });
      return;
    }
    if (state.isTimelineDraftMode) {
      setMasterTime(timing.impactSec, { emitDraft: true });
      return;
    }
    if (isStill(state.activeCamId)) setActiveCamera('1');
    setTimelineFocusRange(null);
    document.dispatchEvent(new CustomEvent('ux-range-clear'));
    setMasterTime(timing.impactSec);
  });

  videoSpeedBtn?.addEventListener('click', () => {
    speedIndex = (speedIndex + 1) % SPEED_STEPS.length;
    if (videoSpeedLabel) videoSpeedLabel.textContent = `${SPEED_STEPS[speedIndex]}x`;
    if (state.viewMode === '3d' && video3dMedia) {
      video3dMedia.playbackRate = SPEED_STEPS[speedIndex];
    }
  });

  renderGridTimeline();
  renderReconTimelineView();
  syncTileAriaHidden();
  syncAllVideoDisplays();
  document.addEventListener('ux-timeline-meta-sync', syncAllVideoDisplays);

  // Single-feed reviews use clip time. Restore the synchronized clock on exit.
  const setFrontTimeline = profile => {
    if (profile === frontProfile) return;
    frontProfile = profile;
    setVideoPlaying(false);
    CAM_SOURCES['1'] = profile ? {
      ...syncedFront, masterStartSec: 0, masterEndSec: profile.durationSec,
      durationSec: profile.durationSec, impactLocalSec: profile.impactSec,
    } : syncedFront;
    timing.durationSec = profile?.durationSec ?? CAM_SOURCES['4'].durationSec;
    timing.impactSec = profile?.impactSec ?? CAM_SOURCES['4'].impactLocalSec;
    state.currentMasterSec = timing.impactSec;
    state.activeFocusRange = null;
    videoJumpImpactBtn?.setAttribute('aria-label', `Jump to impact at ${formatMasterTime(timing.impactSec)}`);
    renderGridTimeline();
    syncAllVideoDisplays({ emitEvent: false });
  };

  return {
    timing,
    setFrontTimeline,
    setVideoViewMode,
    syncVideoTabsThumb,
    setVideoPlaying,
    setActiveCamera,
    setVideoFullView,
    isVideoFullView: () => isVideoFullView,
    setScrubberValue,
    getCameraStart: camId => CAM_SOURCES[camId]?.masterStartSec ?? 0,
    seekCamera(camId, masterSec) {
      setVideoPlaying(false);
      setMasterTime(masterSec);
      requestSingleModeForCamera(String(camId));
    },
    setTimelineFocusRange,
    setTimelineDraftMode,
    setTimelineContextMarkers,
    getVideoPlayheadState,
  };
}
