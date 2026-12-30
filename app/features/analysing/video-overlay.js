import { CASE_SCENARIO_PROFILES } from '../../data/analysing-profiles.js';
import { scenarioLabel } from '../../data/knia-catalog.js';
import { formatAddPct, isCounterpartyMod } from '../../shared/formatters.js';
import { createAnalysisShaders } from './analysis-shaders.js';
import { startAnalysisTransition } from './step1-transition.js';
import { mountSolvingOrb } from './solving-orb.js';
import {
  CASE_EASE_ENTER,
  CASE_EASE_STANDARD,
  CASE_SPRING,
  UI_SVGS,
  animateHeight,
  createShimmer,
  escHtml,
} from './step-plans.js';

const VERDICT_SYMBOLS = {
  match: '●',
  unclear: '○',
  conflict: '×',
};

const FACT_TONES = {
  MEASURED: 'accent',
  VISION: 'blue',
  UNDETERMINED: 'warning',
};

const BAND_GLYPHS = {
  supported: '✓',
  possible: '!',
  'no-basis': '–',
};

function clipText(str, maxLen = 40) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (!s || s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trimEnd()}…`;
}

function conciseFactorTitle(title) {
  const cleaned = String(title || '')
    .replace(/^(Verified|Corroborated|Observed|Confirmed)\s+/i, '')
    .trim();
  const formatted = cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Fault factor';
  return clipText(formatted, 30);
}

function formatFactTime(ev) {
  if (!ev) return '';
  if (ev.type === 'range' && ev.startTime && ev.endTime) {
    return `${ev.startTime}–${ev.endTime}`;
  }
  return String(ev.time || ev.startTime || '');
}

export function buildStep1OverlayPlan(c, candidates = [], ctxList = []) {
  const profile = CASE_SCENARIO_PROFILES[c?.scenario] || CASE_SCENARIO_PROFILES['Intersection T-bone'];
  const events = Array.isArray(c?.events) ? c.events : [];
  const cleanContexts = Array.isArray(ctxList) ? ctxList.filter((item) => item?.text) : [];
  const sortedCandidates = [...(candidates || [])]
    .filter((ch) => !ch.manual)
    .sort((a, b) => (Number(b.fit) || 0) - (Number(a.fit) || 0));
  const pool = sortedCandidates.length ? sortedCandidates : [...(candidates || [])];
  const topCandidate = pool[0] || null;
  const ctxTag = cleanContexts.length ? ` · ${clipText(cleanContexts[0].text, 18)}` : '';

  const impactEv = events.find((e) => e.kind === 'impact') || events[2] || null;
  const impactTime = impactEv?.time || '00:12.4';

  const factsPart1 = [
    {
      type: 'MEASURED',
      time: events[0]?.time || '00:09.8',
      text: `Approach ${profile.insuredSpeed} vs ${profile.counterpartySpeed} km/h`,
    },
    {
      type: 'VISION',
      time: events[1]?.time || '00:11.6',
      text: clipText(profile.signalState, 42),
    },
  ];

  const factsPart2 = [
    {
      type: 'MEASURED',
      time: impactTime,
      text: `Impact impulse · 2.8G peak`,
    },
    {
      type: 'VISION',
      time: '00:12.0',
      text: `${clipText(profile.violation, 40)}${ctxTag}`,
    },
    {
      type: 'UNDETERMINED',
      time: '',
      text: 'Driver gaze not visible',
    },
  ];

  const candidateCount = Math.max(201, pool.length);
  const typeBranches = pool.slice(0, 3).map((ch, idx) => {
    const rawFit = Number(ch.fit) || (idx === 0 ? 92 : idx === 1 ? 74 : 55);
    const score = Math.max(0.05, Math.min(1, rawFit / 100));
    return {
      codeLabel: scenarioLabel(ch),
      subTitle: clipText(ch.title, 34),
      score,
      scoreText: score.toFixed(2),
      top: idx === 0,
    };
  });
  if (typeBranches.length === 0) {
    typeBranches.push({
      codeLabel: profile.chart || 'Scenario 205',
      subTitle: clipText(c?.scenario || 'Primary trajectory', 34),
      score: 0.88,
      scoreText: '0.88',
      top: true,
    });
  }

  const compareList = (pool.length ? pool.slice(0, 2) : [{
    code: topCandidate?.code || 'KNIA-205',
    short: topCandidate?.short || 'Scenario 205',
    title: profile.chart,
    baseRatio: profile.baseSplit || '20 : 80',
    criteria: ['Travel direction', 'Signal priority', 'Impact geometry'],
  }]).map((ch, idx) => {
    const criteriaNames = Array.isArray(ch.criteria) && ch.criteria.length
      ? ch.criteria.slice(0, 3).map((lbl) => clipText(lbl, 26))
      : ['Travel direction', 'Signal priority', 'Impact geometry'];
    const verdicts = idx === 0
      ? ['match', 'match', 'match']
      : ['match', 'unclear', 'conflict'];
    return {
      code: ch.code || scenarioLabel(ch),
      title: clipText(ch.title || scenarioLabel(ch), 30),
      baseRatio: ch.baseRatio || '20 : 80',
      selected: idx === 0,
      criteria: criteriaNames.map((label, cIdx) => ({
        label,
        verdict: verdicts[cIdx] || 'unclear',
      })),
    };
  });

  return {
    steps: [
      {
        stageKey: 'facts',
        append: false,
        continuesStage: true,
        groupLabel: 'FACTS',
        kickerTitle: 'FACTS',
        countTarget: factsPart1.length,
        layout: 'facts',
        items: factsPart1,
      },
      {
        stageKey: 'facts',
        append: true,
        continuesStage: false,
        groupLabel: 'FACTS',
        kickerTitle: 'FACTS',
        frameTime: impactTime,
        countTarget: factsPart1.length + factsPart2.length,
        layout: 'facts',
        items: factsPart2,
      },
      {
        stageKey: 'accident-type',
        append: false,
        continuesStage: false,
        groupLabel: 'ACCIDENT TYPE',
        kickerTitle: 'ACCIDENT TYPE',
        metaText: '',
        frameTime: factsPart1[0].time,
        layout: 'accident-type',
        items: typeBranches,
      },
      {
        stageKey: 'candidate-comparison',
        append: false,
        continuesStage: false,
        groupLabel: 'CANDIDATE COMPARISON',
        kickerTitle: 'CANDIDATE COMPARISON',
        metaText: '',
        layout: 'candidate-comparison',
        items: compareList,
      },
    ],
  };
}

export function buildStep2OverlayPlan(c, chart, evList = [], similarCases = []) {
  const proofs = Array.isArray(evList) ? evList : [];
  const allRefs = [...(chart?.disputes || []), ...(chart?.precedents || [])]
    .sort((a, b) => (b.similarity || 0) - (a.similarity || 0));

  const ev0 = proofs[0];
  const ev1 = proofs[1];

  const factsItems = [
    ev0
      ? {
          type: 'MEASURED',
          time: formatFactTime(ev0),
          text: `${clipText(ev0.title, 26)} · Cam ${ev0.cam || 1}`,
        }
      : {
          type: 'MEASURED',
          time: '00:09.8',
          text: 'Corridor speed · Cam 1',
        },
    ev1
      ? {
          type: 'VISION',
          time: formatFactTime(ev1),
          text: `${clipText(ev1.title, 26)} · Cam ${ev1.cam || 4}`,
        }
      : {
          type: 'VISION',
          time: '00:11.6',
          text: 'Signal transition · Cam 4',
        },
    {
      type: 'UNDETERMINED',
      time: '',
      text: 'Brake pressure unverified',
    },
  ];

  const combinedRefs = [];
  const pushRef = (entry) => {
    if (!entry || combinedRefs.length >= 2) return;
    if (combinedRefs.some((x) => x.id === entry.id)) return;
    combinedRefs.push(entry);
  };

  if (similarCases?.[0]) {
    const sc = similarCases[0];
    pushRef({
      id: sc.caseId || 'CASE-2026-0098',
      title: clipText(sc.title || sc.scenario || 'Comparable collision settlement', 36),
      reason: clipText(sc.summary || 'Matching collision vector & right-of-way', 46),
      ratio: sc.settledRatio || sc.baseRatio || chart?.baseRatio || '20 : 80',
    });
  }

  allRefs.forEach((ref) => {
    pushRef({
      id: ref.id || ref.title || 'KNIA Reference',
      title: clipText(ref.title || 'Corroborating ruling', 36),
      reason: clipText(ref.relevance || ref.summary || 'Matching junction priority & fault basis', 46),
      ratio: ref.rulingRatio || chart?.baseRatio || '20 : 80',
    });
  });

  (similarCases || []).forEach((sc) => {
    pushRef({
      id: sc.caseId || 'Prior case',
      title: clipText(sc.title || sc.scenario || 'Settled case archive', 36),
      reason: clipText(sc.summary || 'Verified 4-camera collision alignment', 46),
      ratio: sc.settledRatio || sc.baseRatio || chart?.baseRatio || '20 : 80',
    });
  });

  if (combinedRefs.length === 0) {
    combinedRefs.push({
      id: 'Archive baseline',
      title: clipText(chart?.title || 'Comparable precedent match', 36),
      reason: 'Matching right-of-way and impact point',
      ratio: chart?.baseRatio || '20 : 80',
    });
  }

  const firstBatch = combinedRefs.slice(0, 1);
  const secondBatch = combinedRefs.slice(1, 2);

  return {
    steps: [
      {
        stageKey: 'facts',
        append: false,
        continuesStage: false,
        groupLabel: 'FACTS',
        kickerTitle: 'FACTS',
        countTarget: factsItems.length,
        layout: 'facts',
        items: factsItems,
      },
      {
        stageKey: 'similar-case-search',
        append: false,
        continuesStage: true,
        groupLabel: 'SIMILAR CASE SEARCH',
        kickerTitle: 'SIMILAR CASE SEARCH',
        metaText: `${firstBatch.length} matched`,
        layout: 'similar-case-search',
        frameTime: formatFactTime(ev0),
        scanFrom: 0,
        scanTo: 1230,
        scanTotal: 2460,
        items: firstBatch,
      },
      {
        stageKey: 'similar-case-search',
        append: true,
        continuesStage: false,
        groupLabel: 'SIMILAR CASE SEARCH',
        kickerTitle: 'SIMILAR CASE SEARCH',
        metaText: `${combinedRefs.length} matched`,
        layout: 'similar-case-search',
        frameTime: formatFactTime(ev1),
        scanFrom: 1230,
        scanTo: 2460,
        scanTotal: 2460,
        items: secondBatch,
      },
    ],
  };
}

export function buildStep3OverlayPlan(c, chart, selectedEvidence = [], mods = []) {
  const safeMods = Array.isArray(mods) ? mods : [];

  const supportedItems = (safeMods.slice(0, 2).length
    ? safeMods.slice(0, 2)
    : [{
        title: selectedEvidence[0]?.title || 'Lane priority verified',
        side: 'counterparty',
        delta: 0,
      }]
  ).map((m) => {
    const weight = Math.abs(Number(m.delta) || 0);
    return {
      title: conciseFactorTitle(m.title),
      deltaText: weight === 0 ? '0%' : formatAddPct(weight),
    };
  });

  const thirdMod = safeMods[2];
  const possibleItems = [
    thirdMod
      ? {
          title: conciseFactorTitle(thirdMod.title),
          deltaText: formatAddPct(Math.abs(Number(thirdMod.delta) || 10)),
        }
      : {
          title: 'Hazard reaction check',
          deltaText: '-10%',
        },
  ];

  const noBasisItems = [
    { title: 'Restricted lane' },
    { title: 'Signal fault' },
    { title: 'Reckless speed' },
  ];

  return {
    steps: [
      {
        stageKey: 'fault-adjustment',
        append: false,
        continuesStage: true,
        groupLabel: 'FAULT ADJUSTMENT',
        kickerTitle: 'FAULT ADJUSTMENT',
        metaText: '',
        layout: 'fault-adjustment',
        group: {
          kind: 'supported',
          label: 'Supported',
          items: supportedItems,
        },
      },
      {
        stageKey: 'fault-adjustment',
        append: true,
        continuesStage: true,
        groupLabel: 'FAULT ADJUSTMENT',
        kickerTitle: 'FAULT ADJUSTMENT',
        metaText: '',
        layout: 'fault-adjustment',
        frameTime: formatFactTime(selectedEvidence[0]),
        group: {
          kind: 'possible',
          label: 'Possible',
          items: possibleItems,
        },
      },
      {
        stageKey: 'fault-adjustment',
        append: true,
        continuesStage: false,
        groupLabel: 'FAULT ADJUSTMENT',
        kickerTitle: 'FAULT ADJUSTMENT',
        metaText: '',
        layout: 'fault-adjustment',
        frameTime: formatFactTime(selectedEvidence[1] || selectedEvidence[0]),
        group: {
          kind: 'no-basis',
          label: 'No basis',
          items: noBasisItems,
        },
      },
    ],
  };
}

export function buildFallbackOverlaySteps(steps = [], rec = {}) {
  return (steps || []).map((st, idx) => ({
    stageKey: `fallback-${idx}`,
    append: false,
    continuesStage: false,
    groupLabel: 'FACTS',
    kickerTitle: 'FACTS',
    countTarget: 1,
    layout: 'facts',
    items: [
      {
        type: 'VISION',
        time: '',
        text: clipText(st.runningTitle || st.title || rec.scenario || `Step ${idx + 1}`, 42),
      },
    ],
  }));
}

export function createVideoAiOverlayController(videoCanvasEl, videoTimeline) {
  if (!videoCanvasEl) {
    return {
      startRun: () => {},
      onStepRunning: () => {},
      onStepDone: () => {},
      completeRun: () => {},
      stopRun: () => {},
    };
  }

  let overlayEl = null;
  let transition = null;
  let shaders = null;
  let effects = [];
  const sequences = {
    1: [null, 'flash', 'negative'],
    2: ['grid', 'negative', 'flash'],
    3: [null, 'negative', 'flash'],
  };
  const stopShaders = () => {
    shaders?.destroy();
    shaders = null;
  };
  let hudEl = null;
  let orbHostEl = null;
  let orbCheckEl = null;
  let kickerEl = null;
  let metaEl = null;
  let bodyClipEl = null;
  let bodyEl = null;

  let activeRunToken = null;
  let currentStageKey = null;
  let activeOrb = null;
  let kickerShimmer = null;
  let timeouts = [];
  let rafIds = [];
  let activeAnims = [];
  let pendingWaitResolvers = [];
  let seqRunId = 0;
  let currentStepFlush = null;

  const isReducedMotion = () => (
    (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    || Boolean(videoCanvasEl.closest('[data-reduced-motion="true"]'))
    || document.documentElement?.dataset?.reducedMotion === 'true'
  );

  const trackTimeout = (fn, delay) => {
    const id = window.setTimeout(fn, delay);
    timeouts.push(id);
    return id;
  };

  const trackAnim = (anim) => {
    if (!anim) return null;
    activeAnims.push(anim);
    return anim;
  };

  let releaseFrame = null;
  const finishScan = (resumePlayback = true) => {
    shaders?.stop();
    releaseFrame?.(resumePlayback);
    releaseFrame = null;
    if (hudEl) {
      delete hudEl.dataset.scan;
      hudEl.style.removeProperty('--scan-at');
    }
  };

  const clearTimersAndAnims = (resumePlayback = true) => {
    finishScan(resumePlayback);
    seqRunId += 1;
    currentStepFlush = null;
    const resolvers = pendingWaitResolvers;
    pendingWaitResolvers = [];
    resolvers.forEach((resolve) => {
      try { resolve(false); } catch (_) { /* noop */ }
    });
    timeouts.forEach((id) => clearTimeout(id));
    timeouts = [];
    rafIds.forEach((id) => cancelAnimationFrame(id));
    rafIds = [];
    activeAnims.forEach((anim) => {
      try { anim.cancel(); } catch (_) { /* noop */ }
    });
    activeAnims = [];
    if (bodyClipEl) {
      bodyClipEl.style.removeProperty('height');
      bodyClipEl.style.removeProperty('overflow');
    }
  };

  const isSeqCancelled = (mySeq, runToken) => (
    mySeq !== seqRunId || runToken !== activeRunToken
  );

  const waitSeq = (ms, mySeq, runToken) => {
    if (isSeqCancelled(mySeq, runToken)) return Promise.resolve(false);
    if (ms <= 0) return Promise.resolve(true);
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        pendingWaitResolvers = pendingWaitResolvers.filter((fn) => fn !== cancelResolve);
        resolve(ok);
      };
      const cancelResolve = () => done(false);
      pendingWaitResolvers.push(cancelResolve);
      trackTimeout(() => {
        done(!isSeqCancelled(mySeq, runToken));
      }, ms);
    });
  };

  const animateValueSeq = (from, to, duration, onUpdate, mySeq, runToken) => {
    if (isSeqCancelled(mySeq, runToken)) return Promise.resolve(false);
    if (isReducedMotion() || duration <= 0) {
      onUpdate(to);
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        pendingWaitResolvers = pendingWaitResolvers.filter((fn) => fn !== cancelResolve);
        if (ok) onUpdate(to);
        resolve(ok);
      };
      const cancelResolve = () => finish(false);
      pendingWaitResolvers.push(cancelResolve);
      const t0 = performance.now();
      const tick = (now) => {
        if (settled || isSeqCancelled(mySeq, runToken)) {
          finish(false);
          return;
        }
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        onUpdate(from + (to - from) * eased);
        if (p < 1) {
          const id = requestAnimationFrame(tick);
          rafIds.push(id);
        } else {
          finish(true);
        }
      };
      const id = requestAnimationFrame(tick);
      rafIds.push(id);
    });
  };

  const destroyInstances = () => {
    stopShaders();
    transition?.destroy();
    transition = null;
    activeOrb?.destroy();
    activeOrb = null;
    kickerShimmer?._shimmer?.destroy();
    kickerShimmer = null;
  };

  const syncBodyOverflow = () => {
    if (!bodyEl) return;
    const topOverflow = bodyEl.scrollTop > 6;
    const bottomOverflow = bodyEl.scrollTop + bodyEl.clientHeight < bodyEl.scrollHeight - 10;
    if (topOverflow) bodyEl.dataset.overflowTop = 'true';
    else delete bodyEl.dataset.overflowTop;
    if (bottomOverflow) bodyEl.dataset.overflowBottom = 'true';
    else delete bodyEl.dataset.overflowBottom;
  };

  const scrollBodyToItem = (itemEl) => {
    if (!bodyEl || !itemEl || !itemEl.isConnected) return;
    const id = requestAnimationFrame(() => {
      if (!bodyEl?.isConnected || !itemEl.isConnected) return;
      const itemBottom = itemEl.offsetTop + itemEl.offsetHeight;
      const visibleBottom = bodyEl.scrollTop + bodyEl.clientHeight;
      if (itemBottom > visibleBottom - 2) {
        const targetTop = Math.max(0, itemBottom - bodyEl.clientHeight + 4);
        bodyEl.scrollTo({
          top: targetTop,
          behavior: isReducedMotion() ? 'auto' : 'smooth',
        });
      }
      syncBodyOverflow();
    });
    rafIds.push(id);
  };

  const ensureOverlayDom = () => {
    if (overlayEl?.isConnected) return;
    const existing = videoCanvasEl.querySelector('[data-video-ai-overlay]');
    if (existing) existing.remove();

    overlayEl = document.createElement('div');
    overlayEl.className = 'ux-video-ai-overlay';
    overlayEl.dataset.videoAiOverlay = 'true';
    overlayEl.setAttribute('aria-hidden', 'true');
    overlayEl.hidden = true;

    overlayEl.innerHTML = `
      <div class="ux-ai-stage__scrim"></div>
      <div class="ux-ai-hud" data-ai-hud data-step-phase="running">
        <div class="ux-ai-hud__head">
          <span class="ux-ai-hud__orb">
            <span class="ux-ai-hud__orb-canvas" data-ai-orb-host></span>
            <span class="ux-ai-hud__orb-check" data-ai-orb-check></span>
          </span>
          <span class="ux-ai-hud__kicker" data-ai-kicker></span>
          <span class="ux-ai-hud__meta" data-ai-meta></span>
        </div>
        <div class="ux-ai-hud__body-clip" data-ai-body-clip>
          <div class="ux-ai-hud__body" data-ai-body></div>
        </div>
      </div>
    `;

    const exitFullBtn = videoCanvasEl.querySelector('[data-action="video-exit-full"]');
    if (exitFullBtn) videoCanvasEl.insertBefore(overlayEl, exitFullBtn);
    else videoCanvasEl.appendChild(overlayEl);

    hudEl = overlayEl.querySelector('[data-ai-hud]');
    orbHostEl = overlayEl.querySelector('[data-ai-orb-host]');
    orbCheckEl = overlayEl.querySelector('[data-ai-orb-check]');
    kickerEl = overlayEl.querySelector('[data-ai-kicker]');
    metaEl = overlayEl.querySelector('[data-ai-meta]');
    bodyClipEl = overlayEl.querySelector('[data-ai-body-clip]');
    bodyEl = overlayEl.querySelector('[data-ai-body]');

    bodyEl?.addEventListener('scroll', syncBodyOverflow, { passive: true });
  };

  const setOrbPhase = (phase) => {
    activeOrb?.setRunning(phase !== 'done');
    if (orbCheckEl) {
      orbCheckEl.innerHTML = phase === 'done' ? UI_SVGS.check(false) : '';
    }
  };

  const morphBodyWithHeight = (renderFn) => {
    if (!bodyClipEl || !bodyEl) return;
    const reduced = isReducedMotion();
    const prevHeight = bodyClipEl.getBoundingClientRect().height;
    renderFn();
    syncBodyOverflow();
    if (reduced || prevHeight < 2) return;
    bodyClipEl.style.removeProperty('height');
    const nextHeight = bodyClipEl.getBoundingClientRect().height;
    if (Math.abs(nextHeight - prevHeight) < 2) return;
    bodyClipEl.style.setProperty('overflow', 'hidden');
    bodyClipEl.style.setProperty('height', `${prevHeight}px`);
    const anim = trackAnim(bodyClipEl.animate(
      [{ height: `${prevHeight}px` }, { height: `${nextHeight}px` }],
      { duration: 280, easing: CASE_SPRING, fill: 'forwards' }
    ));
    if (anim) {
      anim.onfinish = () => {
        anim.cancel();
        bodyClipEl.style.removeProperty('height');
        bodyClipEl.style.removeProperty('overflow');
        syncBodyOverflow();
      };
    }
  };

  const startWhisperStream = () => {};

  const stopWhisperStream = () => {};

  const streamWordsSeq = async (
    targetEl,
    fullText,
    { mySeq, runToken, wordMs = 32, showCaret = true, scrollItemEl = null } = {}
  ) => {
    if (!targetEl || !targetEl.isConnected || isSeqCancelled(mySeq, runToken)) return false;
    const text = String(fullText ?? '');
    if (!text) return true;
    const tokens = text.match(/\S+\s*/g) || [text];
    targetEl.textContent = '';

    let caretEl = null;
    if (showCaret) {
      caretEl = document.createElement('span');
      caretEl.className = 'ux-ai-stream-caret';
      caretEl.setAttribute('aria-hidden', 'true');
      targetEl.appendChild(caretEl);
    }

    for (let i = 0; i < tokens.length; i += 1) {
      if (!targetEl.isConnected || isSeqCancelled(mySeq, runToken)) return false;
      const wordSpan = document.createElement('span');
      wordSpan.className = 'ux-ai-stream-word';
      wordSpan.textContent = tokens[i];
      if (caretEl && caretEl.parentNode === targetEl) {
        targetEl.insertBefore(wordSpan, caretEl);
      } else {
        targetEl.appendChild(wordSpan);
      }
      if (scrollItemEl && (i === tokens.length - 1 || i % 4 === 2)) {
        scrollBodyToItem(scrollItemEl);
      }
      const ok = await waitSeq(wordMs, mySeq, runToken);
      if (!ok) return false;
    }

    if (showCaret) {
      const ok = await waitSeq(50, mySeq, runToken);
      if (!ok) return false;
    }

    if (targetEl.isConnected && !isSeqCancelled(mySeq, runToken)) {
      targetEl.textContent = text;
    }
    return !isSeqCancelled(mySeq, runToken);
  };

  const buildFactItemEl = (it, reduced) => {
    const el = document.createElement('div');
    el.className = 'ux-ai-fact ux-ai-item';
    if (reduced) el.dataset.shown = 'true';
    const tone = FACT_TONES[it.type] || 'blue';
    el.innerHTML = `
      <div class="ux-ai-fact__top">
        <span class="ux-ai-tag" data-tone="${escHtml(tone)}">${escHtml(it.type)}</span>
        ${it.time ? `<span class="ux-ai-fact__time">${escHtml(it.time)}</span>` : ''}
      </div>
      <p class="ux-ai-fact__text">${reduced ? escHtml(it.text) : ''}</p>
    `;
    return el;
  };

  const buildFaultFactorItemEl = (kind, it, reduced) => {
    const item = document.createElement('div');
    item.className = 'ux-ai-adj-item ux-ai-item';
    item.dataset.kind = kind;
    if (reduced) item.dataset.shown = 'true';
    const badgeHtml = kind !== 'no-basis' && it.deltaText
      ? `<span class="ux-ai-delta-badge" data-kind="${escHtml(kind)}"${reduced ? ' data-badge-shown="true"' : ''}>${escHtml(it.deltaText)}</span>`
      : '';
    item.innerHTML = `
      <span class="ux-ai-adj-item__title">${reduced ? escHtml(it.title) : ''}</span>
      ${badgeHtml}
    `;
    return item;
  };

  const buildSimilarCardEl = (it, reduced) => {
    const card = document.createElement('div');
    card.className = 'ux-ai-sim-card ux-ai-item';
    if (reduced) card.dataset.shown = 'true';
    card.innerHTML = `
      <div class="ux-ai-sim-card__top">
        <span class="ux-ai-sim-card__id">${escHtml(it.id)}</span>
        <span class="ux-ai-mini-badge">${escHtml(it.ratio)}</span>
      </div>
      <div class="ux-ai-sim-card__title">${reduced ? escHtml(it.title) : ''}</div>
    `;
    return card;
  };

  // Reveal each row once as the scan advances. Keep the active row lit until the next hit.
  const scanRows = (entries, reveal) => {
    let next = 0;
    let active;
    let hits;
    return (progress, position) => {
      const flash = hudEl.dataset.scan === 'flash';
      if (!hits) {
        // Reserve wrapped text before measuring the rows, including previously shown facts.
        for (const entry of entries) {
          if (entry.textEl) entry.textEl.textContent = entry.text;
          if (entry.titleEl) entry.titleEl.textContent = entry.title;
        }
        const bounds = overlayEl.getBoundingClientRect();
        hits = entries.map((entry, index) => {
          if (!flash) return (index + 1) / (entries.length + 1);
          const rect = (entry.itemEl || entry.row).getBoundingClientRect();
          return Math.min(.95, (rect.top - bounds.top + rect.height * .25) / bounds.height);
        });
      }
      const front = flash ? position : progress;
      while (next < entries.length && (progress === 1 || front >= hits[next])) {
        if (active) delete active.dataset.reasoning;
        active = reveal(entries[next++]);
        active.dataset.shown = 'true';
        active.dataset.reasoning = 'active';
        scrollBodyToItem(active);
      }
      if (progress === 1 && active) {
        delete active.dataset.reasoning;
        active = null;
      }
    };
  };

  const buildOrAppendStepDom = (stepPlan, isContinuation) => {
    const layout = stepPlan?.layout || 'facts';
    const reduced = isReducedMotion();

    if (layout === 'facts') {
      let listEl = isContinuation ? bodyEl.querySelector('.ux-ai-facts') : null;
      if (!listEl) {
        bodyEl.replaceChildren();
        listEl = document.createElement('div');
        listEl.className = 'ux-ai-facts';
        bodyEl.appendChild(listEl);
      }

      const startCount = listEl.querySelectorAll('.ux-ai-fact').length;
      if (metaEl && !isContinuation) metaEl.textContent = String(startCount);

      const factEntries = (stepPlan.items || []).map((it, idx) => {
        const itemEl = buildFactItemEl(it, reduced);
        const textEl = itemEl.querySelector('.ux-ai-fact__text');
        listEl.appendChild(itemEl);
        return {
          itemEl,
          textEl,
          text: String(it.text || ''),
          countAfter: startCount + idx + 1,
        };
      });

      const flushAll = () => {
        factEntries.forEach((entry) => {
          entry.itemEl.dataset.shown = 'true';
          delete entry.itemEl.dataset.reasoning;
          if (entry.textEl) entry.textEl.textContent = entry.text;
        });
        if (metaEl) metaEl.textContent = String(stepPlan.countTarget || listEl.querySelectorAll('.ux-ai-fact').length);
        const lastEl = factEntries[factEntries.length - 1]?.itemEl;
        if (lastEl) scrollBodyToItem(lastEl);
      };

      const runSequential = async (mySeq, runToken) => {
        if (!(await waitSeq(isContinuation ? 80 : 140, mySeq, runToken))) return;
        const wordMs = factEntries.length >= 3 ? 28 : 32;
        for (let i = 0; i < factEntries.length; i += 1) {
          if (isSeqCancelled(mySeq, runToken)) return;
          const entry = factEntries[i];
          entry.itemEl.dataset.shown = 'true';
          entry.itemEl.dataset.reasoning = 'active';
          scrollBodyToItem(entry.itemEl);
          syncBodyOverflow();
          if (!(await waitSeq(95, mySeq, runToken))) return;
          const streamed = await streamWordsSeq(entry.textEl, entry.text, {
            mySeq,
            runToken,
            wordMs,
            showCaret: true,
            scrollItemEl: entry.itemEl,
          });
          if (!streamed) return;
          delete entry.itemEl.dataset.reasoning;
          if (metaEl) metaEl.textContent = String(entry.countAfter);
          if (i < factEntries.length - 1) {
            if (!(await waitSeq(95, mySeq, runToken))) return;
          }
        }
        if (metaEl) metaEl.textContent = String(stepPlan.countTarget || listEl.querySelectorAll('.ux-ai-fact').length);
      };

      const scan = scanRows(factEntries, (entry) => {
        entry.textEl.textContent = entry.text;
        if (metaEl) metaEl.textContent = String(entry.countAfter);
        return entry.itemEl;
      });
      return { runSequential, flushAll, scan };
    }

    if (layout === 'accident-type') {
      bodyEl.replaceChildren();
      if (metaEl) metaEl.textContent = stepPlan.metaText || '';
      const listEl = document.createElement('div');
      listEl.className = 'ux-ai-types';

      const rowEntries = (stepPlan.items || []).map((it) => {
        const row = document.createElement('div');
        row.className = 'ux-ai-type ux-ai-item';
        if (it.top) row.dataset.topCandidate = 'true';
        if (reduced) {
          row.dataset.shown = 'true';
          if (it.top) row.dataset.winner = 'true';
        }
        const initialScoreText = reduced ? it.scoreText : '0.00';
        row.innerHTML = `
          <div class="ux-ai-type__head">
            <span class="ux-ai-type__main">
              <span class="ux-ai-type__code">${reduced ? escHtml(it.codeLabel) : ''}</span>
              ${it.top && it.subTitle ? `<span class="ux-ai-type__sub">${reduced ? escHtml(it.subTitle) : ''}</span>` : ''}
            </span>
            <span class="ux-ai-type__score" data-top="${it.top ? 'true' : 'false'}">${escHtml(initialScoreText)}</span>
          </div>
          <div class="ux-ai-type__bar" data-top="${it.top ? 'true' : 'false'}">
            <span class="ux-ai-type__bar-fill" data-top="${it.top ? 'true' : 'false'}"></span>
          </div>
        `;
        const codeEl = row.querySelector('.ux-ai-type__code');
        const subEl = row.querySelector('.ux-ai-type__sub');
        const scoreEl = row.querySelector('.ux-ai-type__score');
        const fillEl = row.querySelector('.ux-ai-type__bar-fill');
        const numericScore = Math.max(0, Math.min(1, Number(it.score) || 0));
        const targetScale = String(Math.max(0.06, Math.min(1, numericScore || 0.5)));
        if (fillEl) fillEl.style.setProperty('--bar-scale', reduced ? targetScale : '0');

        listEl.appendChild(row);
        return {
          item: it,
          row,
          codeEl,
          subEl,
          scoreEl,
          fillEl,
          numericScore,
          targetScale,
        };
      });

      bodyEl.appendChild(listEl);

      const flushAll = () => {
        rowEntries.forEach((entry) => {
          entry.row.dataset.shown = 'true';
          delete entry.row.dataset.reasoning;
          if (entry.item.top) entry.row.dataset.winner = 'true';
          if (entry.codeEl) entry.codeEl.textContent = entry.item.codeLabel;
          if (entry.subEl && entry.item.top && entry.item.subTitle) {
            entry.subEl.textContent = entry.item.subTitle;
          }
          if (entry.scoreEl) entry.scoreEl.textContent = entry.item.scoreText;
          if (entry.fillEl) {
            delete entry.fillEl.dataset.filling;
            entry.fillEl.style.setProperty('--bar-scale', entry.targetScale);
          }
        });
      };

      const runSequential = async (mySeq, runToken) => {
        if (!(await waitSeq(150, mySeq, runToken))) return;
        for (let i = 0; i < rowEntries.length; i += 1) {
          if (isSeqCancelled(mySeq, runToken)) return;
          const entry = rowEntries[i];
          entry.row.dataset.shown = 'true';
          entry.row.dataset.reasoning = 'active';
          scrollBodyToItem(entry.row);
          syncBodyOverflow();
          if (!(await waitSeq(85, mySeq, runToken))) return;

          if (entry.codeEl) {
            const okCode = await streamWordsSeq(entry.codeEl, entry.item.codeLabel, {
              mySeq,
              runToken,
              wordMs: 28,
              showCaret: false,
            });
            if (!okCode) return;
          }

          if (entry.subEl && entry.item.top && entry.item.subTitle) {
            const okSub = await streamWordsSeq(entry.subEl, entry.item.subTitle, {
              mySeq,
              runToken,
              wordMs: 26,
              showCaret: true,
            });
            if (!okSub) return;
          }

          if (!(await waitSeq(55, mySeq, runToken))) return;

          if (entry.fillEl) entry.fillEl.dataset.filling = 'true';
          const barDur = entry.item.top ? 440 : 300;
          const okVal = await animateValueSeq(0, entry.numericScore, barDur, (val) => {
            if (entry.scoreEl?.isConnected) {
              entry.scoreEl.textContent = val.toFixed(2);
            }
            if (entry.fillEl?.isConnected) {
              const clampedScale = Math.max(0.03, Math.min(1, val));
              entry.fillEl.style.setProperty('--bar-scale', String(clampedScale));
            }
          }, mySeq, runToken);
          if (!okVal) return;

          if (entry.scoreEl) entry.scoreEl.textContent = entry.item.scoreText;
          if (entry.fillEl) {
            delete entry.fillEl.dataset.filling;
            entry.fillEl.style.setProperty('--bar-scale', entry.targetScale);
          }
          delete entry.row.dataset.reasoning;

          if (i < rowEntries.length - 1) {
            if (!(await waitSeq(95, mySeq, runToken))) return;
          }
        }

        if (!(await waitSeq(100, mySeq, runToken))) return;
        rowEntries.forEach((entry) => {
          if (entry.item.top) entry.row.dataset.winner = 'true';
        });
      };

      const scan = (progress) => {
        rowEntries.forEach((entry, index) => {
          const value = Math.min(1, Math.max(0, (progress - .08 - index * .12) / .6));
          if (!value) return;
          if (!entry.row.dataset.shown) {
            entry.row.dataset.shown = 'true';
            entry.row.dataset.reasoning = 'active';
            entry.codeEl.textContent = entry.item.codeLabel;
            if (entry.subEl) entry.subEl.textContent = entry.item.subTitle;
            entry.fillEl.dataset.filling = 'true';
          }
          entry.scoreEl.textContent = (entry.numericScore * value).toFixed(2);
          entry.fillEl.style.setProperty('--bar-scale', String(value * entry.numericScore));
          if (progress === 1 && entry.row.dataset.reasoning) {
            delete entry.row.dataset.reasoning;
            delete entry.fillEl.dataset.filling;
            if (entry.item.top) entry.row.dataset.winner = 'true';
          }
        });
      };
      return { runSequential, flushAll, scan };
    }

    if (layout === 'candidate-comparison') {
      bodyEl.replaceChildren();
      if (metaEl) metaEl.textContent = stepPlan.metaText || '';
      const listEl = document.createElement('div');
      listEl.className = 'ux-ai-cands';

      const cardEntries = (stepPlan.items || []).map((cand) => {
        const card = document.createElement('div');
        card.className = 'ux-ai-cand ux-ai-item';
        if (cand.selected) card.dataset.winnerCand = 'true';
        if (reduced) {
          card.dataset.shown = 'true';
          if (cand.selected) card.dataset.selected = 'true';
        }

        const criteriaHtml = (cand.criteria || []).map((cr) => `
          <div class="ux-ai-cand__crit"${reduced ? ' data-crit-shown="true"' : ''}>
            <span class="ux-ai-cand__crit-label">${escHtml(cr.label)}</span>
            <span class="ux-ai-verdict" data-verdict="${escHtml(cr.verdict)}"${reduced ? ' data-lit="true"' : ''}>${VERDICT_SYMBOLS[cr.verdict] || '○'}</span>
          </div>
        `).join('');

        card.innerHTML = `
          <div class="ux-ai-cand__head">
            <div class="ux-ai-cand__lead">
              <span class="ux-ai-cand__code">${escHtml(cand.code)}</span>
              ${cand.selected && cand.title ? `<span class="ux-ai-cand__sub">${reduced ? escHtml(cand.title) : ''}</span>` : ''}
            </div>
            <div class="ux-ai-cand__aside">
              ${cand.selected ? `<span class="ux-ai-selected-pill" data-cand-selected${reduced ? ' data-visible="true"' : ''}>SELECTED</span>` : ''}
              <span class="ux-ai-mini-badge">${escHtml(cand.baseRatio)}</span>
            </div>
          </div>
          <div class="ux-ai-cand__grid">${criteriaHtml}</div>
        `;

        const subEl = card.querySelector('.ux-ai-cand__sub');
        const critEls = Array.from(card.querySelectorAll('.ux-ai-cand__crit'));
        const verdictEls = Array.from(card.querySelectorAll('.ux-ai-verdict'));
        const selectedPill = card.querySelector('[data-cand-selected]');
        listEl.appendChild(card);

        return {
          cand,
          card,
          subEl,
          critEls,
          verdictEls,
          selectedPill,
        };
      });

      bodyEl.appendChild(listEl);

      const flushAll = () => {
        cardEntries.forEach((entry) => {
          entry.card.dataset.shown = 'true';
          delete entry.card.dataset.reasoning;
          if (entry.subEl && entry.cand.selected && entry.cand.title) {
            entry.subEl.textContent = entry.cand.title;
          }
          entry.critEls.forEach((cEl) => {
            cEl.dataset.critShown = 'true';
            delete cEl.dataset.evaluating;
          });
          entry.verdictEls.forEach((vEl) => {
            vEl.dataset.lit = 'true';
          });
          if (entry.cand.selected) {
            entry.card.dataset.selected = 'true';
            if (entry.selectedPill) entry.selectedPill.dataset.visible = 'true';
          }
        });
        bodyEl?.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      };

      const runSequential = async (mySeq, runToken) => {
        if (!(await waitSeq(140, mySeq, runToken))) return;
        for (let i = 0; i < cardEntries.length; i += 1) {
          if (isSeqCancelled(mySeq, runToken)) return;
          const entry = cardEntries[i];
          entry.card.dataset.shown = 'true';
          entry.card.dataset.reasoning = 'active';
          scrollBodyToItem(entry.card.querySelector('.ux-ai-cand__head') || entry.card);
          syncBodyOverflow();

          if (entry.subEl && entry.cand.selected && entry.cand.title) {
            if (!(await waitSeq(65, mySeq, runToken))) return;
            const okSub = await streamWordsSeq(entry.subEl, entry.cand.title, {
              mySeq,
              runToken,
              wordMs: 24,
              showCaret: true,
            });
            if (!okSub) return;
          } else {
            if (!(await waitSeq(75, mySeq, runToken))) return;
          }

          for (let c = 0; c < entry.critEls.length; c += 1) {
            if (isSeqCancelled(mySeq, runToken)) return;
            const cEl = entry.critEls[c];
            const vEl = entry.verdictEls[c];
            cEl.dataset.critShown = 'true';
            cEl.dataset.evaluating = 'true';
            scrollBodyToItem(cEl);
            if (!(await waitSeq(entry.cand.selected ? 90 : 75, mySeq, runToken))) return;
            if (vEl?.isConnected) vEl.dataset.lit = 'true';
            delete cEl.dataset.evaluating;
            if (c < entry.critEls.length - 1) {
              if (!(await waitSeq(65, mySeq, runToken))) return;
            }
          }

          delete entry.card.dataset.reasoning;
          if (i < cardEntries.length - 1) {
            if (!(await waitSeq(110, mySeq, runToken))) return;
          }
        }

        if (!(await waitSeq(100, mySeq, runToken))) return;
        cardEntries.forEach((entry) => {
          if (entry.cand.selected) {
            entry.card.dataset.selected = 'true';
            if (entry.selectedPill) entry.selectedPill.dataset.visible = 'true';
          }
        });
        bodyEl?.scrollTo({ top: 0, behavior: 'smooth' });
      };

      return { runSequential, flushAll };
    }

    if (layout === 'fault-adjustment') {
      let wrapEl = isContinuation ? bodyEl.querySelector('.ux-ai-adj') : null;
      if (!wrapEl) {
        bodyEl.replaceChildren();
        if (metaEl) metaEl.textContent = '';
        wrapEl = document.createElement('div');
        wrapEl.className = 'ux-ai-adj';
        wrapEl.innerHTML = `<div class="ux-ai-adj__bands" data-adj-bands></div>`;
        bodyEl.appendChild(wrapEl);
      }

      const bandsEl = wrapEl.querySelector('[data-adj-bands]');
      const grp = stepPlan.group;
      let band = null;
      const itemEntries = [];

      if (grp && bandsEl) {
        band = document.createElement('div');
        band.className = 'ux-ai-adj-band ux-ai-item';
        band.dataset.kind = grp.kind;
        if (reduced) band.dataset.shown = 'true';

        const glyph = BAND_GLYPHS[grp.kind] || '–';
        band.innerHTML = `
          <div class="ux-ai-adj-band__left">
            <span class="ux-ai-adj-status" data-kind="${escHtml(grp.kind)}">${glyph} ${escHtml(grp.label)}</span>
          </div>
          <div class="ux-ai-adj-band__right" data-adj-items></div>
        `;

        const itemsEl = band.querySelector('[data-adj-items]');
        bandsEl.appendChild(band);

        (grp.items || []).forEach((it) => {
          const row = buildFaultFactorItemEl(grp.kind, it, reduced);
          const titleEl = row.querySelector('.ux-ai-adj-item__title');
          const badgeEl = row.querySelector('.ux-ai-delta-badge');
          itemsEl.appendChild(row);
          itemEntries.push({
            row,
            titleEl,
            badgeEl,
            title: String(it.title || ''),
          });
        });
      }

      const flushAll = () => {
        if (band) band.dataset.shown = 'true';
        itemEntries.forEach((entry) => {
          entry.row.dataset.shown = 'true';
          delete entry.row.dataset.reasoning;
          if (entry.titleEl) entry.titleEl.textContent = entry.title;
          if (entry.badgeEl) entry.badgeEl.dataset.badgeShown = 'true';
        });
        const lastRow = itemEntries[itemEntries.length - 1]?.row || band;
        if (lastRow) scrollBodyToItem(lastRow);
      };

      const runSequential = async (mySeq, runToken) => {
        if (!band) return;
        if (!(await waitSeq(isContinuation ? 80 : 130, mySeq, runToken))) return;
        band.dataset.shown = 'true';
        scrollBodyToItem(band);
        syncBodyOverflow();
        if (!(await waitSeq(130, mySeq, runToken))) return;

        const wordMs = grp?.kind === 'no-basis' ? 28 : 34;
        for (let i = 0; i < itemEntries.length; i += 1) {
          if (isSeqCancelled(mySeq, runToken)) return;
          const entry = itemEntries[i];
          entry.row.dataset.shown = 'true';
          entry.row.dataset.reasoning = 'active';
          scrollBodyToItem(entry.row);
          syncBodyOverflow();
          if (!(await waitSeq(75, mySeq, runToken))) return;

          const okTitle = await streamWordsSeq(entry.titleEl, entry.title, {
            mySeq,
            runToken,
            wordMs,
            showCaret: true,
            scrollItemEl: entry.row,
          });
          if (!okTitle) return;

          if (entry.badgeEl) {
            if (!(await waitSeq(60, mySeq, runToken))) return;
            entry.badgeEl.dataset.badgeShown = 'true';
          }
          delete entry.row.dataset.reasoning;

          if (i < itemEntries.length - 1) {
            if (!(await waitSeq(100, mySeq, runToken))) return;
          }
        }
      };

      const revealItems = scanRows(itemEntries, (entry) => {
        entry.titleEl.textContent = entry.title;
        return entry.row;
      });
      const scan = (progress, position) => {
        if (band && progress >= .1) band.dataset.shown = 'true';
        revealItems(progress, position);
        if (progress >= .9) {
          itemEntries.forEach(({ badgeEl }) => {
            if (badgeEl) badgeEl.dataset.badgeShown = 'true';
          });
        }
      };
      return { runSequential, flushAll, scan };
    }

    if (layout === 'similar-case-search') {
      let wrapEl = isContinuation ? bodyEl.querySelector('.ux-ai-sim') : null;
      const totalScan = stepPlan.scanTotal || 2460;
      const scanFrom = Number.isFinite(stepPlan.scanFrom) ? stepPlan.scanFrom : 0;
      const scanTo = Number.isFinite(stepPlan.scanTo) ? stepPlan.scanTo : totalScan;
      if (metaEl) metaEl.textContent = stepPlan.metaText || '';

      if (!wrapEl) {
        bodyEl.replaceChildren();
        wrapEl = document.createElement('div');
        wrapEl.className = 'ux-ai-sim';
        wrapEl.innerHTML = `
          <div class="ux-ai-sim__scan" data-sim-scan>
            <div class="ux-ai-sim__scan-top">
              <span class="ux-ai-sim__count" data-sim-scanned>${reduced ? scanTo.toLocaleString('en-US') : scanFrom.toLocaleString('en-US')}</span>
              <span class="ux-ai-sim__total">/ ${totalScan.toLocaleString('en-US')} cases</span>
            </div>
            <div class="ux-ai-sim__bar">
              <span class="ux-ai-sim__bar-fill" data-sim-fill></span>
            </div>
          </div>
          <div class="ux-ai-sim__list" data-sim-list></div>
        `;
        bodyEl.appendChild(wrapEl);
      }

      const scanEl = wrapEl.querySelector('[data-sim-scan]');
      const scannedEl = wrapEl.querySelector('[data-sim-scanned]');
      const fillEl = wrapEl.querySelector('[data-sim-fill]');
      const listEl = wrapEl.querySelector('[data-sim-list]');
      const fromScale = Math.max(0.04, Math.min(1, scanFrom / totalScan));
      const toScale = Math.max(0.06, Math.min(1, scanTo / totalScan));

      if (fillEl) {
        fillEl.style.setProperty('--bar-scale', reduced ? String(toScale) : String(fromScale));
      }

      const cardEntries = (stepPlan.items || []).map((it) => {
        const card = buildSimilarCardEl(it, reduced);
        const titleEl = card.querySelector('.ux-ai-sim-card__title');
        listEl.appendChild(card);
        return {
          card,
          titleEl,
          title: String(it.title || ''),
        };
      });

      const flushAll = () => {
        if (metaEl) metaEl.textContent = stepPlan.metaText || '';
        if (scanEl) delete scanEl.dataset.scanning;
        if (scannedEl) scannedEl.textContent = scanTo.toLocaleString('en-US');
        if (fillEl) {
          delete fillEl.dataset.filling;
          fillEl.style.setProperty('--bar-scale', String(toScale));
        }
        cardEntries.forEach((entry) => {
          entry.card.dataset.shown = 'true';
          delete entry.card.dataset.reasoning;
          if (entry.titleEl) entry.titleEl.textContent = entry.title;
        });
        const lastCard = cardEntries[cardEntries.length - 1]?.card;
        if (lastCard) scrollBodyToItem(lastCard);
      };

      const runSequential = async (mySeq, runToken) => {
        if (!(await waitSeq(isContinuation ? 75 : 140, mySeq, runToken))) return;

        if (scanEl) scanEl.dataset.scanning = 'true';
        if (fillEl) fillEl.dataset.filling = 'true';
        const okScan = await animateValueSeq(scanFrom, scanTo, 680, (val) => {
          if (scannedEl?.isConnected) scannedEl.textContent = Math.round(val).toLocaleString('en-US');
          if (fillEl?.isConnected) {
            const curScale = Math.max(0.04, Math.min(1, val / totalScan));
            fillEl.style.setProperty('--bar-scale', String(curScale));
          }
        }, mySeq, runToken);
        if (!okScan) return;

        if (scannedEl) scannedEl.textContent = scanTo.toLocaleString('en-US');
        if (fillEl) {
          delete fillEl.dataset.filling;
          fillEl.style.setProperty('--bar-scale', String(toScale));
        }
        if (scanEl) delete scanEl.dataset.scanning;

        if (!(await waitSeq(120, mySeq, runToken))) return;

        for (let i = 0; i < cardEntries.length; i += 1) {
          if (isSeqCancelled(mySeq, runToken)) return;
          const entry = cardEntries[i];
          entry.card.dataset.shown = 'true';
          entry.card.dataset.reasoning = 'active';
          scrollBodyToItem(entry.card);
          syncBodyOverflow();
          if (!(await waitSeq(90, mySeq, runToken))) return;

          const okTitle = await streamWordsSeq(entry.titleEl, entry.title, {
            mySeq,
            runToken,
            wordMs: 30,
            showCaret: true,
            scrollItemEl: entry.card,
          });
          if (!okTitle) return;
          delete entry.card.dataset.reasoning;
          if (i < cardEntries.length - 1) {
            if (!(await waitSeq(100, mySeq, runToken))) return;
          }
        }
      };

      let matched = false;
      const scan = (progress) => {
        if (matched) return;
        if (progress < 1 && metaEl && metaEl.textContent) metaEl.textContent = '';
        const count = Math.round(scanFrom + (scanTo - scanFrom) * progress);
        scannedEl.textContent = count.toLocaleString('en-US');
        fillEl.dataset.filling = 'true';
        fillEl.style.setProperty('--bar-scale', String(count / totalScan));
        if (progress === 1) {
          flushAll();
          matched = true;
        }
      };
      return { runSequential, flushAll, scan };
    }

    return {
      runSequential: async () => {},
      flushAll: () => {},
    };
  };

  const stopRun = (runToken = null) => {
    if (runToken != null && activeRunToken !== null && runToken !== activeRunToken) return;
    activeRunToken = null;
    currentStageKey = null;
    clearTimersAndAnims(false);
    destroyInstances();
    delete videoCanvasEl.dataset.aiOverlayActive;
    if (overlayEl) {
      overlayEl.hidden = true;
      delete overlayEl.dataset.stepPhase;
    }
    if (bodyEl) {
      bodyEl.innerHTML = '';
      delete bodyEl.dataset.overflowTop;
      delete bodyEl.dataset.overflowBottom;
    }
  };

  const startRun = ({ runToken, workflowStep = 1, overlayPlan = null }) => {
    clearTimersAndAnims(false);
    destroyInstances();
    ensureOverlayDom();
    activeRunToken = runToken;
    currentStageKey = null;

    const firstStep = overlayPlan?.steps?.[0] || null;
    const initialKicker = firstStep?.kickerTitle
      || firstStep?.groupLabel
      || (workflowStep === 3 ? 'FAULT ADJUSTMENT' : 'FACTS');

    videoCanvasEl.dataset.aiOverlayActive = 'true';
    overlayEl.toggleAttribute('data-step1', workflowStep === 1);
    overlayEl.hidden = false;
    overlayEl.dataset.stepPhase = 'running';
    if (hudEl) hudEl.dataset.stepPhase = 'running';
    if (metaEl) metaEl.textContent = firstStep?.metaText || '';

    if (kickerEl) {
      kickerShimmer = createShimmer(initialKicker, true, 'ux-ai-hud__shimmer');
      kickerEl.replaceChildren(kickerShimmer);
      kickerShimmer._shimmer.start();
    }

    if (orbHostEl) {
      const orbCanvas = document.createElement('canvas');
      orbCanvas.setAttribute('aria-hidden', 'true');
      orbHostEl.replaceChildren(orbCanvas);
      activeOrb = mountSolvingOrb(orbCanvas, { size: 18, running: true, isReducedMotion });
    }
    setOrbPhase('running');

    effects = sequences[workflowStep];
    if (!isReducedMotion() && hudEl) {
      transition = startAnalysisTransition(overlayEl, hudEl, workflowStep);
    }
    if (workflowStep !== 1 || isReducedMotion()) {
      videoCanvasEl.dispatchEvent(new CustomEvent('ux-step1-video-play'));
    }
  };

  const onStepRunning = async ({ runToken, stepIndex, call, stepPlan }) => {
    if (runToken !== activeRunToken) return;
    ensureOverlayDom();
    clearTimersAndAnims();

    const effect = effects[stepIndex];


    const plan = stepPlan || {
      stageKey: `fallback-${stepIndex}`,
      append: false,
      continuesStage: false,
      groupLabel: 'FACTS',
      kickerTitle: 'FACTS',
      layout: 'facts',
      items: [{ type: 'VISION', time: '', text: clipText(call?.runningTitle || call?.title || `Step ${stepIndex + 1}`, 42) }],
    };

    const isContinuation = Boolean(
      plan.append
      && plan.stageKey
      && plan.stageKey === currentStageKey
      && bodyEl?.children?.length > 0
    );

    overlayEl.dataset.stepPhase = 'running';
    if (hudEl) hudEl.dataset.stepPhase = 'running';
    setOrbPhase('running');
    kickerShimmer?._shimmer?.setText(plan.kickerTitle || plan.groupLabel || 'FACTS', true);

    const mySeq = seqRunId;

    let stepResult = null;
    if (isContinuation) {
      stepResult = buildOrAppendStepDom(plan, true);
      syncBodyOverflow();
    } else {
      currentStageKey = plan.stageKey || null;
      if (bodyEl) bodyEl.scrollTop = 0;
      morphBodyWithHeight(() => {
        stepResult = buildOrAppendStepDom(plan, false);
      });
    }

    startWhisperStream(runToken, call?.thinkingSteps?.length ? call.thinkingSteps : [call?.runningTitle || plan.groupLabel]);

    const flushAll = () => {
      stepResult?.flushAll?.();
      syncBodyOverflow();
    };
    currentStepFlush = flushAll;

    if (!isReducedMotion()) {
      if (stepIndex === 0 && transition) {
        if (!(await waitSeq(transition.introEnd - performance.now(), mySeq, runToken))) return;
      }
      if (effect && transition) shaders ??= createAnalysisShaders(overlayEl);
      if (effect === 'grid') shaders?.show(effect);
      if (effect && effect !== 'grid' && shaders && stepResult?.scan) {
        const clip = videoCanvasEl.querySelector('[data-cam-tile][data-active="true"] video.ux-ai-camera-preview');
        const frame = document.createElement('span');
        frame.className = 'ux-ai-scan-frame';
        const hold = clip && videoTimeline && videoCanvasEl.dataset.viewMode === 'single';
        const resume = hold && !clip.paused;
        const completed = new Promise((resolve) => {
          releaseFrame = resumePlayback => {
            frame.remove();
            if (resumePlayback && resume && !document.hidden && runToken === activeRunToken && clip.isConnected && clip.paused) {
              videoTimeline.setVideoPlaying(true);
            }
            resolve(performance.now());
          };
        });
        if (hold) {
          videoTimeline.setVideoPlaying(false);
          const stamp = /^(\d+):(\d+(?:\.\d+)?)/.exec(plan.frameTime || '');
          if (stamp && clip.closest('[data-cam-tile]').dataset.camTile === '1' && Number.isFinite(clip.duration)) {
            const seconds = Number(stamp[1]) * 60 + Number(stamp[2]);
            if (seconds < clip.duration) videoTimeline.setScrubberValue(seconds);
          }
          const deadline = performance.now() + 400;
          while (clip.seeking && performance.now() < deadline) {
            if (!(await waitSeq(16, mySeq, runToken))) return;
          }
          if (clip.readyState >= 2 && !clip.seeking) {
            const sec = clip.currentTime;
            frame.textContent = `FRAME  ${String(Math.floor(sec / 60)).padStart(2, '0')}:${(sec % 60).toFixed(2).padStart(5, '0')}`;
            overlayEl.append(frame);
          }
        }
        hudEl.dataset.scan = effect;
        const vertical = effect === 'negative';
        const span = vertical ? overlayEl.clientWidth : overlayEl.clientHeight;
        const offset = vertical ? hudEl.offsetLeft : hudEl.offsetTop;
        shaders.show(effect, (progress, position, done) => {
          if (isSeqCancelled(mySeq, runToken)) return;
          if (done) {
            flushAll();
            finishScan();
            return;
          }
          hudEl.style.setProperty('--scan-at', `${position * span - offset}px`);
          stepResult.scan(progress, position);
        });
        return completed;
      }
      stepResult?.runSequential?.(mySeq, runToken).then(() => {
        if (!isSeqCancelled(mySeq, runToken)) syncBodyOverflow();
      });
    } else {
      flushAll();
    }
  };

  const onStepDone = ({ runToken, stepPlan }) => {
    if (runToken !== activeRunToken) return;
    const flush = currentStepFlush;
    clearTimersAndAnims();
    flush?.();

    if (stepPlan?.continuesStage) {
      return;
    }

    overlayEl.dataset.stepPhase = 'done';
    if (hudEl) hudEl.dataset.stepPhase = 'done';
    setOrbPhase('done');
    kickerShimmer?._shimmer?.setText(stepPlan?.kickerTitle || stepPlan?.groupLabel || 'COMPLETE', false);
    stopWhisperStream();
    syncBodyOverflow();
  };

  const completeRun = ({ runToken, skipped = false, onExit } = {}) => {
    if (runToken !== activeRunToken) return;
    if (skipped || isReducedMotion() || !overlayEl) {
      stopRun(runToken);
      onExit?.();
      return;
    }
    const targetToken = runToken;
    let settled = false;
    const finishExit = () => {
      if (settled || activeRunToken !== targetToken) return;
      settled = true;
      stopRun(targetToken);
      onExit?.();
    };
    if (transition) {
      stopShaders();
      transition.reveal(finishExit);
      return;
    }
    const exitAnim = trackAnim(overlayEl.animate(
      [
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
        { opacity: 0, transform: 'translate3d(0, -4px, 0) scale(0.988)' },
      ],
      { duration: 260, easing: CASE_EASE_STANDARD, fill: 'forwards' }
    ));
    if (exitAnim) {
      exitAnim.onfinish = finishExit;
      trackTimeout(finishExit, 300);
    } else {
      finishExit();
    }
  };

  return {
    startRun,
    onStepRunning,
    onStepDone,
    completeRun,
    stopRun,
  };
}
