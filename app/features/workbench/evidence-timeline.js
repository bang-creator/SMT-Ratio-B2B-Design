import { clearCameraPreviews, syncCameraPreviews } from '../analysing/step1-media.js';
import { ICON_FILE_VIDEO } from '../../data/icons.js';
import { esc, formatSecMMSS, formatSecShort } from '../../shared/formatters.js';
import { renderEmptyStateHtml } from '../../shared/ui-patterns.js';
import { caseHasVideo } from '../../shared/case-facts.js';
import { ICON_FIELD_REPORT, ICON_FIELD_REPORT_LG } from '../../data/icons.js';
import {
  caseHasFieldReportError,
  caseHasReadableFieldReport,
  formatFieldReportMeta,
  getFieldReportExcerpts,
} from '../../shared/field-report.js';

// Illustrative coverage windows on the 14s demo timeline, all spanning impact.
const sampleCoverage = {
  2: { masterStartSec: 0.8, durationSec: 12.4 },
  3: { masterStartSec: 4.2, durationSec: 7.6 },
  4: { masterStartSec: 1.5, durationSec: 10.8 },
};

export function registerEvidenceTimeline(ctx) {
  const { bridge, getCase, store } = ctx;
  const { timing } = bridge;

  const videoJumpImpactBtn = document.querySelector('[data-action="video-jump-impact"]');

  const gridTimelineEl = document.querySelector('[data-ux-grid-timeline]');

  const videoCanvasEl = document.querySelector('[data-video-canvas]');
  const videoPlayerEl = document.querySelector('.ds-video-player');
  const videoPanelTitleEl = document.querySelector('.ds-video-panel__title');
  const manageVideoBtnLabelEl = document.querySelector('[data-action="manage-videos"] span');
  const noVideoPanelEl = document.querySelector('[data-ux-novideo-panel]');

  let stageJumpTimer = 0;

  const isRawVideoState = (c) => Boolean(!c || (!c.analysisDone && c.stage !== 'undetermined'));

  const parseTimeSec = (mmss) => {
    const parts = String(mmss).split(':');
    if (parts.length !== 2) return timing.impactSec - timing.frontStartSec;
    return (parseInt(parts[0], 10) || 0) * 60 + (parseFloat(parts[1]) || 0);
  };

  const renderStageOverlay = () => {
    videoCanvasEl?.querySelectorAll('[data-video-grid-cell][data-cond-focus]').forEach((cell) => {
      delete cell.dataset.condFocus;
    });
    videoCanvasEl?.querySelectorAll('[data-ux-grid-cond-tag]').forEach((tag) => tag.remove());
  };

  const flashActiveVideoStage = () => {
    if (!videoCanvasEl) return;
    delete videoCanvasEl.dataset.jumpFlash;
    void videoCanvasEl.offsetWidth;
    videoCanvasEl.dataset.jumpFlash = 'true';
    clearTimeout(stageJumpTimer);
    stageJumpTimer = window.setTimeout(() => {
      delete videoCanvasEl.dataset.jumpFlash;
    }, 260);
  };

  const clearTimelineRangeFocus = (c, refreshTimeline = true) => {
    store.activeTimelineRange = null;
    store.activeStep2EvidenceTag = null;
    bridge.setTimelineFocusRange?.(null);
    document.querySelectorAll('[data-ux-ev-tag-key][data-active="true"]').forEach((el) => {
      el.dataset.active = 'false';
    });
    if (refreshTimeline && c) renderVideoTimeline(c);
  };

  const jumpToScenarioCondition = (c, ch, cond) => {
    if (!c || !ch || !cond) return;
    if (store.activeTimelineRange) clearTimelineRangeFocus(c, false);
    if (store.activeStep2EvidenceTag) {
      store.activeStep2EvidenceTag = null;
    }
    const sec = parseTimeSec(cond.time);
    store.activeConditionTarget = {
      key: `${ch.code}:${cond.id}`,
      sec,
      cam: cond.cam,
      frame: cond.frame,
      highlight: cond.highlight,
      hud: cond.hud,
      reticle: cond.reticle || 'impact',
    };
    bridge.setVideoPlaying(false);
    bridge.setScrubberValue(sec);
    bridge.setActiveCamera(String(cond.cam));
    flashActiveVideoStage();
    renderStageOverlay(store.activeConditionTarget);
  };

  const syncLinkedEvidenceHighlight = () => {
    const activeEvKey = store.activeTimelineRange?.key || store.activeStep2EvidenceTag?.key || '';
    const activePillKey = store.activeTimelineRange?.key || store.activeStep2EvidenceTag?.pillKey || activeEvKey;
    document.querySelectorAll('[data-ux-ev-tag-key]').forEach((el) => {
      el.dataset.active = String(Boolean(activePillKey) && el.dataset.uxEvTagKey === activePillKey);
    });
    document.querySelectorAll('[data-ux-ev-item-key]').forEach((el) => {
      el.dataset.active = String(Boolean(activeEvKey) && el.dataset.uxEvItemKey === activeEvKey);
    });
  };

  const jumpToStep2Keyframe = (c, chart, ev, momentIdx = -1) => {
    if (!c || !chart || !ev) return;
    if (store.activeTimelineRange) clearTimelineRangeFocus(c, false);
    const moments = Array.isArray(ev.moments) ? ev.moments : [];
    const targetM = momentIdx >= 0 && moments[momentIdx] ? moments[momentIdx] : null;
    const sec = targetM
      ? (Number.isFinite(targetM.cam1Sec) ? targetM.cam1Sec : (Number.isFinite(targetM.masterSec) ? Math.max(0, Math.min(timing.frontDurationSec, targetM.masterSec - timing.frontStartSec)) : parseTimeSec(targetM.time || ev.time)))
      : parseTimeSec(ev.time);
    const cam = Number(targetM?.cam || ev.cam || 1);
    const evKey = getEvidenceTagKey(chart, ev);
    const pillKey = targetM ? `${evKey}:m${momentIdx}` : evKey;
    store.activeStep2EvidenceTag = { chartCode: chart.code, evId: ev.id, key: evKey, pillKey };
    store.activeConditionTarget = {
      key: pillKey,
      sec,
      cam,
      frame: targetM && Number.isFinite(targetM.masterSec)
        ? ctx.fn.formatMasterShort(targetM.masterSec)
        : `0:${String(targetM?.time || ev.time || '').replace(/^00:/, '')}`,
      highlight: ev.title,
      hud: targetM?.hud || ev.hud || ev.title,
      reticle: targetM?.reticle || ev.reticle || 'impact',
    };
    bridge.setVideoPlaying(false);
    bridge.setScrubberValue(sec);
    bridge.setActiveCamera(String(cam));
    flashActiveVideoStage();
    renderStageOverlay(store.activeConditionTarget);
    renderVideoTimeline(c);
    syncLinkedEvidenceHighlight();
  };

  const jumpToRangeKeyframe = (c, kf) => {
    if (!c || !kf) return;
    store.activeConditionTarget = {
      key: kf.id,
      sec: kf.cam1Sec,
      cam: kf.cam,
      frame: `0:${String(kf.time || '').replace(/^00:/, '')}`,
      highlight: kf.label,
      hud: kf.hud || kf.label,
      reticle: kf.reticle || 'impact',
    };
    bridge.setVideoPlaying(false);
    bridge.setScrubberValue(kf.cam1Sec);
    bridge.setActiveCamera(String(kf.cam));
    flashActiveVideoStage();
    renderStageOverlay(store.activeConditionTarget);
    syncLinkedEvidenceHighlight();
  };

  const focusStep2TimelineRange = (c, chart, ev, { preserveSec = false } = {}) => {
    if (!c || !chart || !ev) return;
    const startSec = parseTimeSec(ev.startTime);
    const endSec = parseTimeSec(ev.endTime);
    const keyframes = (ev.keyframes || []).map((kf) => {
      const cam1Sec = parseTimeSec(kf.time);
      return {
        ...kf,
        cam1Sec,
        masterSec: timing.frontStartSec + cam1Sec,
      };
    });
    const evKey = getEvidenceTagKey(chart, ev);
    const rangeObj = {
      key: evKey,
      startTime: ev.startTime,
      endTime: ev.endTime,
      startSec,
      endSec,
      startMasterSec: timing.frontStartSec + startSec,
      endMasterSec: timing.frontStartSec + endSec,
      cam: ev.cam,
      hud: ev.hud || ev.title,
      reticle: ev.reticle || 'lane',
      keyframes,
    };
    store.activeTimelineRange = rangeObj;
    store.activeStep2EvidenceTag = { chartCode: chart.code, evId: ev.id, key: evKey };
    if (!preserveSec) store.activeConditionTarget = null;
    bridge.setVideoPlaying(false);
    bridge.setTimelineFocusRange?.(rangeObj);
    if (!preserveSec) {
      bridge.setScrubberValue(startSec);
      bridge.setActiveCamera(String(ev.cam));
      flashActiveVideoStage();
      renderStageOverlay(rangeObj);
    }
    renderVideoTimeline(c);
    syncLinkedEvidenceHighlight();
  };

  const getEvidenceTagKey = (chart, ev, idx = 0) => `ev:${chart.code}:${ev.id ?? idx}`;

  const isEvidenceTagActive = (evKey, isRange) => (
    isRange
      ? store.activeTimelineRange?.key === evKey
      : (!store.activeTimelineRange && store.activeConditionTarget?.key === evKey)
  );

  const getCamShortName = (camSlot) => (
    ({ 1: 'Front', 2: 'Rear', 3: 'Other', 4: 'CCTV' })[Number(camSlot)] || `Cam ${camSlot}`
  );

  const renderCueTrackHtml = (chart, ev, idx = 0) => {
    const evId = ev.id ?? idx;
    const evKey = getEvidenceTagKey(chart, ev, idx);
    const isActive = isEvidenceTagActive(evKey, true);
    const startSec = parseTimeSec(ev.startTime || '00:10.0');
    const endSec = Math.max(startSec + 0.5, parseTimeSec(ev.endTime || '00:12.4'));
    const camName = getCamShortName(ev.cam);
    const cueLabel = `${camName} · ${ctx.fn.formatEvidenceCue(ev)}`;
    const mapX = (sec) => Math.max(4, Math.min(156, Math.round((Math.max(0, Math.min(timing.durationSec, sec)) / timing.durationSec) * 152) + 4));
    const x1 = Math.min(138, mapX(startSec));
    const segW = Math.max(18, Math.min(156 - x1, mapX(endSec) - x1));
    return `
      <button type="button" class="ux-cue-track" data-ux-ev-jump="${esc(evId)}" data-ux-ev-tag-key="${esc(evKey)}" data-active="${isActive}" aria-label="${esc(ev.title)} · ${esc(cueLabel)}">
        <span class="ux-cue-track__cam">${esc(camName)}</span>
        <span class="ux-cue-track__time ux-num">${esc(formatSecMMSS(startSec))}</span>
        <svg class="ux-cue-track__svg" viewBox="0 0 160 14" width="156" height="14" fill="none" aria-hidden="true">
          <rect class="ux-cue-track__bg" x="2" y="5" width="156" height="4" rx="2" />
          <rect class="ux-cue-track__seg" x="${x1}" y="5" width="${segW}" height="4" rx="2" />
        </svg>
        <span class="ux-cue-track__time ux-num">${esc(formatSecMMSS(endSec))}</span>
      </button>
    `;
  };

  const selectEvidenceTag = (c, chart, ev, momentIdx = -1) => {
    if (!c || !chart || !ev) return;
    const evKey = getEvidenceTagKey(chart, ev);
    if (ev.type === 'range') {
      if (store.activeTimelineRange?.key === evKey) {
        store.activeConditionTarget = null;
        renderStageOverlay(null);
        clearTimelineRangeFocus(c, true);
        syncLinkedEvidenceHighlight();
        return;
      }
      focusStep2TimelineRange(c, chart, ev);
    } else {
      const targetKey = momentIdx >= 0 ? `${evKey}:m${momentIdx}` : evKey;
      if (!store.activeTimelineRange && store.activeConditionTarget?.key === targetKey) {
        store.activeConditionTarget = null;
        store.activeStep2EvidenceTag = null;
        renderStageOverlay(null);
        syncLinkedEvidenceHighlight();
        return;
      }
      jumpToStep2Keyframe(c, chart, ev, momentIdx);
    }
  };

  const bindEvidenceTagClicks = (containerEl, c, chart, list) => {
    if (!containerEl) return;
    containerEl.querySelectorAll('[data-ux-ev-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ev = list.find((x, i) => String(x.id ?? i) === String(btn.dataset.uxEvJump));
        if (ev) selectEvidenceTag(c, chart, ev);
      });
    });
    containerEl.querySelectorAll('[data-ux-ev-moment-jump]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const ev = list.find((x, i) => String(x.id ?? i) === String(btn.dataset.uxEvMomentJump));
        const mIdx = Number(btn.dataset.uxEvMomentIdx);
        if (ev) selectEvidenceTag(c, chart, ev, Number.isFinite(mIdx) ? mIdx : 0);
      });
    });
  };

  const CAM_META_FALLBACK = [
    { slot: 1, short: 'Front', label: 'Front', masterStartSec: 2.6, durationSec: 24.0 },
    { slot: 2, short: 'Rear', label: 'Rear', masterStartSec: 6.6, durationSec: 18.0 },
    { slot: 3, short: 'Other', label: 'Other', masterStartSec: 10.5, durationSec: 13.5 },
    { slot: 4, short: 'CCTV', label: 'CCTV', masterStartSec: 0.0, durationSec: 30.0 },
  ];

  const buildEvidenceKeyframeMoments = (c, ev) => {
    const baseSec = parseTimeSec(ev?.time || '00:12.4');
    const primaryCam = Math.max(1, Math.min(4, Number(ev?.cam) || 1));
    const camSpecs = CAM_META_FALLBACK.map((fb) => {
      const match = (c?.videos || []).find((v) => v.slot === fb.slot);
      return {
        ...fb,
        masterStartSec: match?.masterStartSec ?? fb.masterStartSec,
        durationSec: match?.durationSec ?? fb.durationSec,
      };
    });

    let momentDefs;
    if (ev?.type === 'range') {
      const sSec = parseTimeSec(ev.startTime || '00:09.6');
      const eSec = Math.max(sSec + 0.6, parseTimeSec(ev.endTime || formatSecMMSS(Math.min(timing.frontDurationSec, sSec + 1.6))));
      const existingKfs = Array.isArray(ev?.keyframes) ? ev.keyframes : [];
      if (existingKfs.length >= 3) {
        momentDefs = existingKfs.map((kf, i) => ({
          id: kf.id || `${ev.id || 'kf'}-k${i}`,
          label: kf.label || `Keyframe ${i + 1}`,
          cam1Sec: parseTimeSec(kf.time || ev.startTime || '00:09.6'),
          hud: kf.hud || kf.label || `Keyframe ${i + 1}`,
          isPrimary: i === 0,
          reticle: kf.reticle || ev.reticle || 'lane',
        }));
      } else {
        const kfCount = 4;
        momentDefs = Array.from({ length: kfCount }, (_, i) => {
          const seed = existingKfs[i];
          const sec = seed?.time
            ? parseTimeSec(seed.time)
            : Number((sSec + ((eSec - sSec) * i) / (kfCount - 1)).toFixed(1));
          return {
            id: seed?.id || `${ev.id || 'kf'}-k${i}`,
            label: seed?.label || `Keyframe ${i + 1}`,
            cam1Sec: Math.max(0, Math.min(timing.frontDurationSec, sec)),
            hud: seed?.hud || seed?.label || `Keyframe ${i + 1}`,
            isPrimary: i === 0,
            reticle: seed?.reticle || ev.reticle || 'lane',
          };
        });
      }
    } else if (Array.isArray(ev?.moments) && ev.moments.length) {
      momentDefs = ev.moments;
    } else {
      momentDefs = [
        { id: `${ev?.id || 'kf'}-m0`, label: 'Pre-event', cam1Sec: Math.max(0.4, baseSec - 0.4), hud: `Pre · ${ev?.hud || ev?.title || ''}`, isPrimary: false, reticle: 'lane' },
        { id: `${ev?.id || 'kf'}-m1`, label: ev?.hud || ev?.title || 'Peak', cam1Sec: baseSec, hud: ev?.hud || ev?.title || '', isPrimary: true, reticle: ev?.reticle || 'impact' },
        { id: `${ev?.id || 'kf'}-m2`, label: 'Follow-through', cam1Sec: Math.min(timing.frontDurationSec - 0.4, baseSec + 0.4), hud: `Post · ${ev?.hud || ev?.title || ''}`, isPrimary: false, reticle: ev?.reticle || 'impact' },
      ];
    }

    const moments = momentDefs.map((m) => {
      const mCam = m?.cam ? Math.max(1, Math.min(4, Number(m.cam) || primaryCam)) : null;
      const cam1Sec = typeof m.cam1Sec === 'number'
        ? m.cam1Sec
        : (typeof m.masterSec === 'number' ? Math.max(0, Math.min(timing.frontDurationSec, m.masterSec - timing.frontStartSec)) : parseTimeSec(m.time || ev.time));
      const masterSec = typeof m.masterSec === 'number' ? m.masterSec : timing.frontStartSec + cam1Sec;
      const frameCam = mCam || primaryCam;
      const frames = camSpecs.map((cam) => {
        const localSec = Math.max(0, Math.min(cam.durationSec, masterSec - cam.masterStartSec));
        return {
          cam: cam.slot,
          camShort: cam.short,
          camLabel: cam.label,
          localSec,
          localTime: formatSecShort(localSec),
          frameNo: `F${Math.max(1, Math.round(localSec * 60))}`,
          imgSrc: `./assets/video-thumbs/cam-0${cam.slot}.jpg`,
          isPrimaryCam: cam.slot === frameCam,
          reticle: cam.slot === frameCam ? (m.reticle || ev.reticle || 'impact') : 'lane',
        };
      });
      return {
        id: m.id,
        label: m.label,
        cam: mCam,
        cam1Sec,
        masterSec,
        time: formatSecMMSS(cam1Sec),
        shortTime: typeof m.masterSec === 'number' ? ctx.fn.formatMasterShort(masterSec) : formatSecShort(cam1Sec),
        hud: m.hud || m.label,
        isPrimary: Boolean(m.isPrimary),
        reticle: m.reticle || ev.reticle || 'impact',
        frames,
      };
    });

    const primaryMomentIdx = Math.max(0, moments.findIndex((m) => m.isPrimary));
    const totalCount = ev?.type === 'range'
      ? moments.length
      : moments.reduce((sum, m) => sum + m.frames.length, 0);
    return { moments, primaryMomentIdx, primaryCam, totalCount };
  };

  const renderEvidenceKeyframeStackHtml = (c, chart, ev, idx = 0, opts = {}) => {
    const showAll = Boolean(opts?.showAll);
    const readonly = Boolean(opts?.readonly);
    const evId = ev.id ?? idx;
    const { moments, primaryMomentIdx, primaryCam, totalCount } = buildEvidenceKeyframeMoments(c, ev);
    const primaryMoment = moments[primaryMomentIdx] || moments[0];
    let previewFrames;
    if (showAll) {
      if (ev?.type === 'range') {
        previewFrames = moments
          .map((m) => m.frames.find((f) => f.cam === primaryCam) || m.frames[0])
          .filter(Boolean);
      } else {
        previewFrames = moments.flatMap((m) => m.frames || []).filter(Boolean);
      }
    } else if (ev?.type === 'range') {
      previewFrames = moments
        .slice(0, 3)
        .map((m) => m.frames.find((f) => f.cam === primaryCam) || m.frames[0])
        .filter(Boolean);
    } else if (Array.isArray(ev?.moments) && ev.moments.length > 1) {
      previewFrames = moments
        .slice(0, 3)
        .map((m) => m.frames.find((f) => f.cam === (m.cam || primaryCam)) || m.frames[0])
        .filter(Boolean);
      if (previewFrames.length < 3 && primaryMoment?.frames?.length) {
        const usedCams = new Set(previewFrames.map((f) => f.cam));
        const camOrder = [1, 4, 2, 3];
        for (const slot of camOrder) {
          if (previewFrames.length >= 3) break;
          if (!usedCams.has(slot)) {
            const extra = primaryMoment.frames.find((f) => f.cam === slot);
            if (extra) {
              previewFrames.push(extra);
              usedCams.add(slot);
            }
          }
        }
      }
    } else {
      const camOrder = [primaryCam, 1, 4, 2, 3].filter((v, i, arr) => arr.indexOf(v) === i);
      previewFrames = camOrder
        .slice(0, 3)
        .map((slot) => primaryMoment.frames.find((f) => f.cam === slot))
        .filter(Boolean);
    }
    if (ev.previewFrames?.length) previewFrames = ev.previewFrames;
    const remainingCount = showAll || ev.previewFrames ? 0 : Math.max(0, totalCount - previewFrames.length);
    const thumbsHtml = previewFrames.map((pf) => `
      <span class="ux-ev-kf-thumb" aria-hidden="true">
        <img class="ux-ev-kf-thumb__img" src="${pf.imgSrc}" alt="" decoding="async" />
      </span>
    `).join('');

    if (readonly) {
      return `
        <div class="ux-ev-kf-row">
          <div class="ux-ev-kf-stack ${showAll ? 'ux-ev-kf-stack--all' : ''}" aria-label="${totalCount} keyframes for ${esc(ev.title)}">
            ${thumbsHtml}
            ${remainingCount > 0 ? `<span class="ux-ev-kf-more" aria-hidden="true">+${remainingCount}</span>` : ''}
          </div>
        </div>
      `;
    }

    return `
      <div class="ux-ev-kf-row">
        <button type="button" class="ux-ev-kf-stack" data-ux-ev-kf-open="${esc(evId)}" data-ux-ev-kf-moment="${primaryMomentIdx}" data-ux-ev-kf-cam="${primaryCam}" data-ux-ev-kf-view="single" aria-label="View all ${totalCount} keyframes for ${esc(ev.title)}">
          ${thumbsHtml}
          ${remainingCount > 0 ? `<span class="ux-ev-kf-more" aria-hidden="true">+${remainingCount}</span>` : ''}
        </button>
      </div>
    `;
  };

  const syncScrubberVisuals = (c, sec) => {
    const activeRange = store.activeTimelineRange;
    if (activeRange) {
      const kfs = activeRange.keyframes || [];
      let closestKf = null;
      let bestKfDist = Infinity;
      kfs.forEach((kf) => {
        const d = Math.abs(kf.cam1Sec - sec);
        if (d < bestKfDist) {
          bestKfDist = d;
          closestKf = kf;
        }
      });
      const inWindow = sec >= activeRange.startSec - 0.25 && sec <= activeRange.endSec + 0.25;
      if (bestKfDist <= 0.3 && closestKf) {
        renderStageOverlay(closestKf);
      } else if (inWindow) {
        renderStageOverlay(activeRange);
      } else {
        renderStageOverlay(null);
      }
      return;
    }

    if (isRawVideoState(c)) {
      if (store.activeConditionTarget) {
        store.activeConditionTarget = null;
        renderStageOverlay(null);
      }
      return;
    }

    const condTarget = store.activeConditionTarget;
    if (condTarget && Math.abs(condTarget.sec - sec) <= 0.25) {
      renderStageOverlay(condTarget);
      return;
    }

    if (condTarget) {
      store.activeConditionTarget = null;
      renderStageOverlay(null);
      document.querySelectorAll('[data-ux-cond-key][data-active="true"]').forEach((el) => {
        el.dataset.active = 'false';
      });
      if (!store.activeTimelineRange && store.activeStep2EvidenceTag) {
        store.activeStep2EvidenceTag = null;
      }
      syncLinkedEvidenceHighlight();
    }
  };

  ctx.state.lastCam1RefSec = timing.impactSec - timing.frontStartSec;

  const syncCaseClosedControls = (c) => {
    const isClosed = ctx.fn.isViewOnly(c);
    document.querySelectorAll('[data-action="manage-videos"], [data-action="edit-current-case"], [data-action="toggle-auto-mode"]').forEach((btn) => {
      btn.disabled = isClosed;
    });
  };

  const syncMissingCameraStates = (c) => {
    (c?.videos || []).forEach((v) => {
      const cellEl = videoCanvasEl?.querySelector(`[data-video-grid-cell="${v.slot}"]`);
      const still = cellEl?.hasAttribute('data-still');
      const missing = !v.present && !still;
      if (cellEl) cellEl.dataset.missing = String(missing);
      const laneEl = document.querySelector(`[data-nle-lane="${v.slot}"]`);
      if (laneEl) {
        laneEl.dataset.missing = String(missing);
        laneEl.hidden = missing;
      }
      const durEl = document.querySelector(`[data-video-card-dur="${v.slot}"]`);
      const source = still ? sampleCoverage[v.slot] : v;
      const duration = Number(source.durationSec || 24);
      if (durEl) {
        durEl.textContent = missing ? 'No clip' : `${duration.toFixed(1)}s`;
      }
      const clipEl = document.querySelector(`[data-nle-clip="${v.slot}"]`);
      if (clipEl) {
        if (!missing) {
          const durSec = Math.max(0.5, Math.min(timing.durationSec, duration));
          const startSec = Number.isFinite(source.masterStartSec)
            ? Math.max(0, Math.min(timing.durationSec - durSec, source.masterStartSec))
            : Math.max(0, (timing.durationSec - durSec) / 2);
          clipEl.hidden = false;
          clipEl.style.setProperty('--clip-start', `${((startSec / timing.durationSec) * 100).toFixed(3)}%`);
          clipEl.style.setProperty('--clip-span', `${((durSec / timing.durationSec) * 100).toFixed(3)}%`);
        } else {
          clipEl.hidden = true;
        }
      }
    });
  };

  const renderNoVideoFieldReportPanel = (c) => {
    if (!noVideoPanelEl) return;
    const report = c?.fieldReport || null;
    const isReadable = caseHasReadableFieldReport(c);
    const isError = caseHasFieldReportError(c);
    const excerpts = getFieldReportExcerpts(c);
    if (!report || !report.fileName) {
      noVideoPanelEl.innerHTML = renderEmptyStateHtml({
        className: 'ux-novideo-panel__intro ux-novideo-empty',
        icon: ICON_FIELD_REPORT_LG,
        title: 'No video or field report attached',
        body: 'Upload a PDF or Word field report or add a camera clip to continue.',
        action: '<ds-button variant="secondary" data-ux-nv-edit-case>Upload report</ds-button>',
      });
      noVideoPanelEl.querySelector('[data-ux-nv-edit-case]')?.addEventListener('click', () => {
        ctx.state.openCaseEditModal?.(c.id);
      });
      return;
    }

    const badgeTone = isError ? 'red' : (isReadable ? 'green' : 'default');
    const badgeText = isError ? 'Read failed' : (isReadable ? 'Ready' : 'Pending');
    noVideoPanelEl.innerHTML = `
      <div class="ux-novideo-report">
        <div class="ux-report-card" data-status="${esc(report.status || 'ready')}">
          <div class="ux-report-card__head">
            <div class="ux-report-card__lead">
              <span class="ux-report-card__icon" aria-hidden="true">${ICON_FIELD_REPORT}</span>
              <div class="ux-report-card__info">
                <div class="ux-report-card__name">${esc(report.fileName)}</div>
                <div class="ux-report-card__meta ux-num">${esc(formatFieldReportMeta(report))}</div>
              </div>
            </div>
            <ds-badge pill tone="${badgeTone}">${badgeText}</ds-badge>
          </div>
          ${isError ? `<p class="ux-report-card__err">${esc(report.errorMessage || 'Unable to read this file.')}</p>` : ''}
          <div class="ux-report-card__actions">
            ${isReadable ? '<ds-button variant="secondary" data-ux-nv-open-report>Open file</ds-button>' : ''}
            <ds-button variant="secondary" data-ux-nv-edit-case>${isError ? 'Replace report' : 'Manage'}</ds-button>
          </div>
        </div>
      </div>
    `;
    noVideoPanelEl.querySelector('[data-ux-nv-open-report]')?.addEventListener('click', () => {
      ctx.fn.openFieldReportPreview?.(report);
    });
    noVideoPanelEl.querySelector('[data-ux-nv-edit-case]')?.addEventListener('click', () => {
      ctx.state.openCaseEditModal?.(c.id);
    });
  };

  const renderVideoTimeline = (c) => {
    const videoDetail = store.activeNav === 'video-detail';
    if (videoDetail && c !== ctx.fn.currentVideoCase()) return;
    const hasVid = caseHasVideo(c);
    if (videoPlayerEl) videoPlayerEl.hidden = !hasVid;
    if (noVideoPanelEl) noVideoPanelEl.hidden = hasVid;
    if (videoPanelTitleEl) videoPanelTitleEl.textContent = hasVid ? 'Videos' : 'Field report';
    if (manageVideoBtnLabelEl) manageVideoBtnLabelEl.textContent = hasVid ? 'Manage' : 'Add video';

    if (!hasVid) {
      clearCameraPreviews(videoCanvasEl);
      if (videoJumpImpactBtn) videoJumpImpactBtn.hidden = true;
      renderNoVideoFieldReportPanel(c);
      return;
    }

    const isRaw = isRawVideoState(c);
    const hasImpact = videoDetail
      ? ctx.fn.hasVideoImpact(c)
      : Boolean(c?.analysisDone && !ctx.fn.runningStepState[1] && c.stage !== 'undetermined');

    if (videoDetail) {
      syncCameraPreviews(videoCanvasEl, c.videos, c.showSampleAngles);
    } else if (videoCanvasEl && [1, 2, 3].includes(store.activeStep) && store.activeNav === 'case-detail') {
      syncCameraPreviews(videoCanvasEl, c?.videos);
    } else {
      clearCameraPreviews(videoCanvasEl);
    }
    if (videoJumpImpactBtn) videoJumpImpactBtn.hidden = !hasImpact;
    if (gridTimelineEl) {
      gridTimelineEl.dataset.hasImpact = String(hasImpact);
      if (hasImpact) delete gridTimelineEl.dataset.raw;
      else gridTimelineEl.dataset.raw = 'true';
      const nleImpactBtn = gridTimelineEl.querySelector('[data-nle-impact-node]');
      if (nleImpactBtn) nleImpactBtn.hidden = !hasImpact;
      document.dispatchEvent(new CustomEvent('ux-timeline-meta-sync'));
    }

    syncMissingCameraStates(c);

    if (isRaw) {
      renderStageOverlay(null);
    }

    if (!videoDetail) syncScrubberVisuals(c, ctx.state.lastCam1RefSec);
  };

  document.addEventListener('ux-range-clear', () => {
    const c = getCase();
    store.activeConditionTarget = null;
    renderStageOverlay(null);
    clearTimelineRangeFocus(c, store.activeNav === 'case-detail');
  });

  document.addEventListener('ux-range-kf-select', (e) => {
    const kfId = e.detail?.kfId;
    const kf = store.activeTimelineRange?.keyframes?.find((x) => x.id === kfId);
    if (kf) jumpToRangeKeyframe(getCase(), kf);
  });

  document.addEventListener('ux-scrubber-change', (e) => {
    ctx.state.lastCam1RefSec = e.detail?.seconds ?? timing.impactSec - timing.frontStartSec;
    if (store.activeNav === 'case-detail') {
      syncScrubberVisuals(getCase(), ctx.state.lastCam1RefSec);
    }
  });

  document.addEventListener('ux-camera-change', () => {
    if (store.activeNav === 'case-detail') {
      renderVideoTimeline(getCase());
    }
  });

  ctx.fn.videoCanvasEl = videoCanvasEl;
  ctx.fn.isRawVideoState = isRawVideoState;
  ctx.fn.parseTimeSec = parseTimeSec;
  ctx.fn.renderStageOverlay = renderStageOverlay;
  ctx.fn.clearTimelineRangeFocus = clearTimelineRangeFocus;
  ctx.fn.jumpToScenarioCondition = jumpToScenarioCondition;
  ctx.fn.syncLinkedEvidenceHighlight = syncLinkedEvidenceHighlight;
  ctx.fn.getEvidenceTagKey = getEvidenceTagKey;
  ctx.fn.isEvidenceTagActive = isEvidenceTagActive;
  ctx.fn.getCamShortName = getCamShortName;
  ctx.fn.renderCueTrackHtml = renderCueTrackHtml;
  ctx.fn.bindEvidenceTagClicks = bindEvidenceTagClicks;
  ctx.fn.buildEvidenceKeyframeMoments = buildEvidenceKeyframeMoments;
  ctx.fn.renderEvidenceKeyframeStackHtml = renderEvidenceKeyframeStackHtml;
  ctx.fn.syncCaseClosedControls = syncCaseClosedControls;
  ctx.fn.renderVideoTimeline = renderVideoTimeline;
}
