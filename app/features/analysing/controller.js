import {
  buildFallbackOverlaySteps,
  createVideoAiOverlayController,
} from './video-overlay.js';
import { clearCameraPreviews } from './step1-media.js';
import { mountSolvingOrb } from './solving-orb.js';
import {
  escHtml,
  getCaseAnalysisRecord,
  CASE_EASE_STANDARD,
  CASE_EASE_ENTER,
  CASE_SPRING,
  REASON_CHECK_SVG,
  UI_SVGS,
  copyText,
  animateHeight,
  createShimmer,
  renderKvHtml,
  createSection,
  renderOutputNode,
  formatOutputCopyText,
  buildStepsForRecord,
} from './step-plans.js';

const WORD_INTERVAL_MS = 44;
const PHRASE_GAP_MS = 260;

// Absolute times let a remounted panel seek directly into a streaming row.
// Reserve space for the video passes, but never wait for a shader or frame.
function buildTimeline(steps, reduced, video, workflowStep) {
  const scanTimes = workflowStep === 1 ? [0, 2200, 3600] : [0, 3600, 2200];
  let cursor = Date.now() + (reduced ? 60 : 180);
  const rows = steps.map(({ thinkingSteps = [] }, rowIndex) => {
    const start = cursor;
    const textAt = start + (reduced ? 50 : 320);
    const stream = thinkingSteps.reduce((ms, phrase, index) =>
      ms + (index ? PHRASE_GAP_MS : 0) + (phrase.split(' ').length - 1) * WORD_INTERVAL_MS, 0);
    const textEnd = textAt + (reduced ? 440 : stream + 480);
    const scan = video && !reduced ? scanTimes[rowIndex] || 0 : 0;
    const end = Math.max(textEnd, start + scan);
    cursor = end + (reduced ? 80 : scan ? 1200 : 900);
    return { start, textAt, end };
  });
  return { rows, end: (rows.at(-1)?.end ?? cursor) + (reduced ? 100 : 1150) };
}

export const createCaseAnalysingController = (root, controllerOpts = {}) => {
  if (!root) {
    return { start: () => {}, stop: () => {}, completeNow: () => {} };
  }

  const getCaseRows = controllerOpts.getCaseRows || (() => []);
  const detailCaseIdEl = controllerOpts.detailCaseIdEl || null;
  const videoOverlay = controllerOpts.videoOverlay || null;
  const workflowStep = controllerOpts.workflowStep || 1;

  const isReducedMotion = () => (
    (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    || Boolean(root.closest('[data-reduced-motion="true"]'))
  );

  const uidBase = controllerOpts.uidBase || 'case-analysing';
  let runId = 0;
  let activeGroupShimmer = null;
  let activeOverlayToken = null;
  let activeSkipHandler = null;
  let releasePresence;
  const release = reason => {
    releasePresence?.(reason);
    releasePresence = null;
  };
  let activeAbortHandler = null;
  let activeOrb = null;
  let timeouts = [];
  let rafIds = [];
  const rowMap = new Map();

  const clearTimers = () => {
    activeGroupShimmer?.destroy();
    activeGroupShimmer = null;
    activeOrb?.destroy();
    activeOrb = null;
    timeouts.forEach((id) => clearTimeout(id));
    timeouts = [];
    rafIds.forEach((id) => cancelAnimationFrame(id));
    rafIds = [];
    rowMap.forEach((entry) => {
      entry.thinkToken++;
      clearInterval(entry.counterTimer);
      entry.counterTimer = 0;
      entry.titleShimmer._shimmer?.destroy();
    });
    rowMap.clear();
  };

  const waitMs = (ms, expectedRun) => new Promise((resolve) => {
    const id = window.setTimeout(() => {
      resolve(runId === expectedRun && root.isConnected);
    }, ms);
    timeouts.push(id);
  });

  const stop = (stopOpts = {}) => {
    release(stopOpts.markStopped ? 'stop' : 'leave');
    if (stopOpts?.markStopped && activeAbortHandler) {
      activeAbortHandler();
      return;
    }
    runId++;
    activeSkipHandler = null;
    activeAbortHandler = null;
    if (activeOverlayToken != null) {
      videoOverlay?.stopRun(activeOverlayToken);
      activeOverlayToken = null;
    }
    clearTimers();
  };

  const completeNow = () => {
    activeSkipHandler?.();
  };

  const start = async (recordInput, options = {}) => {
    const rec = recordInput || getCaseAnalysisRecord(detailCaseIdEl?.textContent?.trim(), getCaseRows);
    const {
      instantCollapsed = false,
      onComplete,
      onStateChange,
      onRerun,
      rerunDisabled = false,
      overlayPlan = null,
    } = options || {};
    release('leave');
    const myRun = ++runId;
    activeSkipHandler = null;
    activeAbortHandler = null;
    if (activeOverlayToken != null) {
      videoOverlay?.stopRun(activeOverlayToken);
      activeOverlayToken = null;
    }
    clearTimers();

    const steps = Array.isArray(rec?.steps) ? rec.steps : buildStepsForRecord(rec);
    const doneGroupLabel = rec?.doneGroupLabel || '4 keyframes';
    const runningPrefix = rec?.runningPrefix || 'Analysing step';
    const reduced = isReducedMotion();
    const timeline = options.presence?.timeline(() =>
      buildTimeline(steps, reduced, rec?.hasVideo !== false, workflowStep));
    const callsState = [];
    let groupOpen = !instantCollapsed;

    const target = options.mountAt || root;
    target.innerHTML = '';

    const slotEl = document.createElement('div');
    slotEl.className = 'ds-tool-run__slot';
    slotEl.hidden = !instantCollapsed;

    const rootContainer = document.createElement('div');
    rootContainer.className = 'ds-tool-run__root';

    const groupEl = document.createElement('div');
    groupEl.className = 'ds-tool-run__group';
    if (groupOpen) groupEl.dataset.open = 'true';

    const groupHead = document.createElement('div');
    groupHead.className = 'ds-tool-run__group-head';

    const listId = `${uidBase}-list`;
    const groupToggle = document.createElement('button');
    groupToggle.type = 'button';
    groupToggle.className = 'ds-tool-run__group-toggle';
    groupToggle.setAttribute('aria-expanded', String(groupOpen));
    groupToggle.setAttribute('aria-controls', listId);

    const orbWrap = document.createElement('span');
    orbWrap.className = 'ux-reasoning-orb';
    orbWrap.setAttribute('aria-hidden', 'true');
    const orbCanvas = document.createElement('canvas');
    orbCanvas.className = 'ux-reasoning-orb__canvas';
    orbWrap.appendChild(orbCanvas);

    const groupShimmer = createShimmer(instantCollapsed ? doneGroupLabel : `${runningPrefix} 1 of ${steps.length}`, !instantCollapsed, 'ds-tool-run__group-label');

    const groupMetaEl = document.createElement('span');
    groupMetaEl.className = 'ds-tool-run__group-meta';
    groupMetaEl.hidden = true;

    const groupChevronWrap = document.createElement('span');
    groupChevronWrap.innerHTML = UI_SVGS.chevronDown;
    const groupChevron = groupChevronWrap.firstElementChild;
    groupChevron.classList.add('ds-tool-run__chevron');

    groupToggle.appendChild(orbWrap);
    groupToggle.appendChild(groupShimmer);
    groupToggle.appendChild(groupMetaEl);
    groupToggle.appendChild(groupChevron);
    groupHead.appendChild(groupToggle);

    let groupActionsEl = null;
    let rerunBtn = null;
    if (typeof onRerun === 'function') {
      groupActionsEl = document.createElement('div');
      groupActionsEl.className = 'ux-tool-run__actions';
      groupActionsEl.hidden = !instantCollapsed;

      rerunBtn = document.createElement('ds-button');
      rerunBtn.variant = 'ghost';
      rerunBtn.size = 'sm';
      rerunBtn.className = 'ux-tool-run__rerun';
      rerunBtn.dataset.uxToolRerun = 'true';
      rerunBtn.setAttribute('aria-label', 'Re-analyse');
      rerunBtn.setAttribute('aria-expanded', 'false');
      rerunBtn.setAttribute('title', 'Re-analyse with context');
      rerunBtn.disabled = Boolean(rerunDisabled);
      rerunBtn.innerHTML = `${UI_SVGS.rotateMd}<span>Re-analyse</span>`;
      rerunBtn.hidden = !instantCollapsed;

      rerunBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (rerunBtn.disabled) return;
        onRerun('', rerunBtn);
      });

      groupActionsEl.appendChild(rerunBtn);
      groupHead.appendChild(groupActionsEl);
    }

    const listClip = document.createElement('div');
    listClip.id = listId;
    listClip.className = 'ds-tool-run__list-clip';
    if (!groupOpen) listClip.hidden = true;

    const callsEl = document.createElement('div');
    callsEl.className = 'ds-tool-run__calls';
    callsEl.setAttribute('role', 'list');
    listClip.appendChild(callsEl);

    groupEl.appendChild(groupHead);
    releasePresence = options.presence?.mount(groupEl, () => revealResults(false));
    groupEl.appendChild(listClip);
    rootContainer.appendChild(groupEl);
    slotEl.appendChild(rootContainer);

    const liveRegion = document.createElement('span');
    liveRegion.className = 'ds-tool-run__sr-only';
    liveRegion.setAttribute('role', 'status');
    liveRegion.setAttribute('aria-live', 'polite');

    target.appendChild(slotEl);
    target.appendChild(liveRegion);

    activeOrb = mountSolvingOrb(orbCanvas, {
      size: 26, running: !instantCollapsed, animateIdle: !target.closest('[data-vu-body]'), isReducedMotion,
    });
    activeGroupShimmer = groupShimmer._shimmer;
    activeGroupShimmer.start();

    const setGroupOpen = (nextOpen, { animate = true, duration = 300, onComplete: onDone } = {}) => {
      groupOpen = nextOpen;
      if (nextOpen) groupEl.dataset.open = 'true';
      else delete groupEl.dataset.open;
      groupToggle.setAttribute('aria-expanded', String(nextOpen));
      if (!animate || isReducedMotion()) {
        listClip.hidden = !nextOpen;
        onDone?.();
        return;
      }
      animateHeight(listClip, { open: nextOpen, fade: true, reduced: false, duration, onComplete: onDone });
    };

    groupToggle.addEventListener('click', () => {
      setGroupOpen(!groupOpen, { animate: true });
    });

    const renderRowBody = (entry) => {
      const call = entry.call;
      if (!entry.bodyEl.children.length && call.input) {
        const kvWrap = document.createElement('div');
        kvWrap.innerHTML = renderKvHtml(call.input);
        entry.bodyEl.appendChild(createSection('Input', JSON.stringify(call.input, null, 2), kvWrap.firstElementChild));
      }
      if (entry.outputSectionEl) {
        entry.outputSectionEl.querySelectorAll('.ds-tool-run-shimmer').forEach((s) => s._shimmer?.destroy());
        entry.outputSectionEl.remove();
        entry.outputSectionEl = null;
      }
      let contentNode = null;
      let copyVal = null;
      if (call.status === 'running') {
        const pendingText = rec?.pendingOutputLabel || (rec?.hasVideo === false ? 'Analyzing field report' : 'Analyzing video evidence');
        const shimmer = createShimmer(pendingText, true, 'ds-tool-run__pending');
        shimmer._shimmer.start();
        contentNode = shimmer;
      } else if (call.output) {
        copyVal = formatOutputCopyText(call.output);
        contentNode = renderOutputNode(call.output);
      }
      entry.outputSectionEl = createSection('Output', copyVal, contentNode);
      entry.bodyEl.appendChild(entry.outputSectionEl);
    };

    const syncGroupHeader = (finished) => {
      activeOrb?.setRunning(!finished);
      if (groupActionsEl) groupActionsEl.hidden = !finished;
      if (rerunBtn) rerunBtn.hidden = !finished;
      groupMetaEl.innerHTML = '';
      groupMetaEl.hidden = true;
      if (finished) {
        groupShimmer._shimmer.setText(doneGroupLabel, false);
      } else {
        const runningPos = callsState.findIndex((c) => c.status === 'running');
        const doneCount = callsState.filter((c) => c.status === 'success').length;
        const activeIdx = runningPos >= 0 ? runningPos + 1 : Math.min(steps.length, Math.max(1, doneCount));
        groupShimmer._shimmer.setText(`${runningPrefix} ${activeIdx} of ${steps.length}`, true);
      }
    };

    const addOrUpdateRow = (call, stepNum, isLast = false) => {
      let entry = rowMap.get(call.id);
      const isNew = !entry;
      if (isNew) {
        const rowId = `${uidBase}-${call.id}`;
        const itemEl = document.createElement('div');
        itemEl.className = 'ds-tool-run__item';
        itemEl.setAttribute('role', 'listitem');
        itemEl.dataset.status = call.status;

        if (!isLast) {
          const lineEl = document.createElement('span');
          lineEl.className = 'ux-reason-step__line';
          lineEl.setAttribute('aria-hidden', 'true');
          itemEl.appendChild(lineEl);
        }

        const callEl = document.createElement('div');
        callEl.className = 'ds-tool-run__call';
        callEl.dataset.status = call.status;

        const headClip = document.createElement('div');
        headClip.className = 'ds-tool-run__head-clip';

        const headEl = document.createElement('div');
        headEl.className = 'ds-tool-run__head';

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'ds-tool-run__toggle';
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.setAttribute('aria-controls', `${rowId}-body`);
        toggleBtn.disabled = call.status === 'pending';

        const markEl = document.createElement('span');
        markEl.className = 'ds-tool-run__mark';
        markEl.setAttribute('aria-hidden', 'true');
        markEl.innerHTML = `<span class="ux-reason-mark__num">${stepNum}</span><span class="ux-reason-mark__check">${REASON_CHECK_SVG}</span>`;

        const titleWrap = document.createElement('span');
        titleWrap.className = 'ds-tool-run__title';
        const titleInner = document.createElement('span');
        titleInner.className = 'ds-tool-run__title-inner';
        const titleText = call.status === 'success' ? call.title : (call.runningTitle || call.title);
        const titleShimmer = createShimmer(titleText, call.status === 'running', 'ds-tool-run__title-text');
        titleInner.appendChild(titleShimmer);
        titleWrap.appendChild(titleInner);

        const asideEl = document.createElement('span');
        asideEl.className = 'ds-tool-run__aside';

        const chevronWrap = document.createElement('span');
        chevronWrap.innerHTML = UI_SVGS.chevronDown;
        const chevronEl = chevronWrap.firstElementChild;
        chevronEl.classList.add('ds-tool-run__chevron');

        headEl.appendChild(toggleBtn);
        headEl.appendChild(markEl);
        headEl.appendChild(titleWrap);
        headEl.appendChild(asideEl);
        headEl.appendChild(chevronEl);
        headClip.appendChild(headEl);

        const liveClip = document.createElement('div');
        liveClip.className = 'ds-tool-run__live-clip';
        liveClip.setAttribute('aria-hidden', 'true');
        liveClip.hidden = true;
        const liveBox = document.createElement('div');
        liveBox.className = 'ds-tool-run__live';
        liveClip.appendChild(liveBox);

        const bodyClip = document.createElement('div');
        bodyClip.id = `${rowId}-body`;
        bodyClip.className = 'ds-tool-run__body-clip';
        bodyClip.hidden = true;
        const bodyEl = document.createElement('div');
        bodyEl.className = 'ds-tool-run__body';
        bodyClip.appendChild(bodyEl);

        callEl.appendChild(headClip);
        callEl.appendChild(liveClip);
        callEl.appendChild(bodyClip);
        itemEl.appendChild(callEl);
        callsEl.appendChild(itemEl);

        entry = {
          call,
          open: false,
          lastStatus: null,
          lastAsideKey: null,
          thinkToken: 0,
          hasLiveContent: false,
          runStartTime: 0,
          lastSeconds: -1,
          counterTimer: 0,
          itemEl,
          callEl,
          toggleBtn,
          titleShimmer,
          asideEl,
          liveClip,
          liveBox,
          bodyClip,
          bodyEl,
          outputSectionEl: null,
        };
        rowMap.set(call.id, entry);

        liveClip.addEventListener('click', () => toggleBtn.click());
        toggleBtn.addEventListener('click', () => {
          if (entry.call.status === 'pending') return;
          entry.open = !entry.open;
          toggleBtn.setAttribute('aria-expanded', String(entry.open));
          const rNow = isReducedMotion();
          if (entry.open) {
            callEl.dataset.open = 'true';
            renderRowBody(entry);
            if (!liveClip.hidden) animateHeight(liveClip, { open: false, fade: true, reduced: rNow, duration: 220 });
          } else {
            delete callEl.dataset.open;
            if (entry.call.status === 'running' && entry.hasLiveContent) {
              animateHeight(liveClip, { open: true, fade: true, reduced: rNow, duration: 240 });
            }
          }
          animateHeight(bodyClip, { open: entry.open, fade: true, reduced: rNow });
        });

        titleShimmer._shimmer.start();
      }

      entry.call = call;
      entry.itemEl.dataset.status = call.status;
      entry.callEl.dataset.status = call.status;
      entry.toggleBtn.disabled = call.status === 'pending';
      entry.titleShimmer._shimmer.setText(call.status === 'success' ? call.title : (call.runningTitle || call.title), call.status === 'running');

      const asideKey = call.status === 'pending'
        ? 'pending'
        : call.status === 'running'
          ? 'running'
          : `meta:${call.summary}`;
      if (call.status !== 'running') {
        clearInterval(entry.counterTimer);
        entry.counterTimer = 0;
        if (entry.hasLiveContent) {
          entry.thinkToken++;
          entry.hasLiveContent = false;
          animateHeight(entry.liveClip, {
            open: false,
            fade: true,
            reduced: isReducedMotion(),
            duration: 240,
            onComplete: () => {
              if (!entry.hasLiveContent) entry.liveBox.innerHTML = '';
            },
          });
        }
      }

      if (entry.lastAsideKey !== asideKey) {
        entry.lastAsideKey = asideKey;
        clearInterval(entry.counterTimer);
        entry.counterTimer = 0;
        entry.asideEl.innerHTML = '';
        if (asideKey !== 'pending') {
          const inner = document.createElement('span');
          inner.className = 'ds-tool-run__aside-inner';

          if (asideKey === 'running') {
            entry.runStartTime = timeline.rows[stepNum - 1].start;
            entry.lastSeconds = Math.max(0, Math.floor((Date.now() - entry.runStartTime) / 1000));
            const counter = document.createElement('span');
            counter.className = 'ds-tool-run__counter';
            counter.setAttribute('aria-hidden', 'true');
            const valSpan = document.createElement('span');
            valSpan.className = 'ds-tool-run__counter-value';
            valSpan.textContent = `${entry.lastSeconds}s`;
            counter.appendChild(valSpan);
            inner.appendChild(counter);

            entry.counterTimer = window.setInterval(() => {
              if (!counter.isConnected || entry.call.status !== 'running') {
                clearInterval(entry.counterTimer);
                entry.counterTimer = 0;
                return;
              }
              const secs = Math.max(0, Math.floor((Date.now() - entry.runStartTime) / 1000));
              if (secs === entry.lastSeconds) return;
              entry.lastSeconds = secs;
              valSpan.textContent = `${secs}s`;
            }, 250);
          } else {
            const meta = document.createElement('span');
            meta.className = 'ds-tool-run__meta';
            meta.setAttribute('aria-hidden', 'true');
            const confMatch = String(call.summary || '').trim().match(/^(\d+(?:\.\d+)?)%\s*(conf|avg)$/i);
            if (confMatch) {
              const pctVal = Math.max(0, Math.min(100, parseFloat(confMatch[1]) || 0));
              const clamped = Math.round(pctVal);
              const tone = pctVal >= 70 ? 'success' : pctVal >= 40 ? 'warning' : 'danger';
              meta.innerHTML = `
                <span class="ux-metric-meter">
                  <span class="ux-ring-meter ux-ring-meter--sm" data-tone="${tone}" aria-hidden="true">
                    <svg class="ux-ring-meter__svg" viewBox="0 0 20 20" width="18" height="18" fill="none">
                      <circle class="ux-ring-meter__track" cx="10" cy="10" r="7.5" />
                      <circle class="ux-ring-meter__arc" cx="10" cy="10" r="7.5" pathLength="100" stroke-dasharray="${clamped} 100" transform="rotate(-90 10 10)" />
                    </svg>
                  </span>
                  <span class="ux-metric-meter__val ux-num">${escHtml(confMatch[1])}%</span>
                </span>
              `;
            } else {
              const sumSpan = document.createElement('span');
              sumSpan.className = 'ds-tool-run__meta-summary';
              sumSpan.textContent = call.summary;
              meta.appendChild(sumSpan);
            }
            inner.appendChild(meta);
          }
          entry.asideEl.appendChild(inner);
        }
      }

      entry.lastStatus = call.status;
      if (entry.open) renderRowBody(entry);
    };

    const runThinkingStream = async (entry, thinkingSteps, textAt) => {
      if (!entry || !thinkingSteps?.length) return true;
      const token = ++entry.thinkToken;
      entry.hasLiveContent = true;
      entry.liveBox.innerHTML = '';
      const rNow = isReducedMotion();
      if (!entry.open) animateHeight(entry.liveClip, { open: true, fade: true, reduced: rNow, duration: 240 });

      const layer = document.createElement('div');
      layer.className = 'ds-tool-run__live-layer';
      const slot = document.createElement('div');
      slot.className = 'ds-tool-run__live-slot';
      const tail = document.createElement('div');
      tail.className = 'ds-tool-run__live-tail';
      slot.appendChild(tail);
      layer.appendChild(slot);
      entry.liveBox.appendChild(layer);

      if (rNow) {
        tail.textContent = thinkingSteps.join(' ');
        const isOverflowing = tail.offsetHeight > slot.clientHeight;
        if (isOverflowing) slot.dataset.overflow = 'true';
        else delete slot.dataset.overflow;
        return;
      }

      let prevOverflow = 0;
      let overflowRaf = 0;
      let wordAt = textAt;

      const scheduleOverflowSync = () => {
        if (overflowRaf) return;
        overflowRaf = requestAnimationFrame(() => {
          overflowRaf = 0;
          if (runId !== myRun || entry.thinkToken !== token || !root.isConnected) return;
          const tailHeight = tail.offsetHeight;
          const slotHeight = slot.clientHeight;
          const newOverflow = Math.max(0, tailHeight - slotHeight);
          if (newOverflow > 0) {
            if (slot.dataset.overflow !== 'true') slot.dataset.overflow = 'true';
          } else if (slot.dataset.overflow) {
            delete slot.dataset.overflow;
          }
          const delta = newOverflow - prevOverflow;
          prevOverflow = newOverflow;
          if (delta > 0) {
            tail.animate([{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0px)' }], { duration: 240, easing: CASE_EASE_STANDARD });
          }
        });
        rafIds.push(overflowRaf);
      };

      for (let sIdx = 0; sIdx < thinkingSteps.length; sIdx++) {
        if (runId !== myRun || entry.thinkToken !== token || !root.isConnected) return false;
        if (sIdx > 0) {
          wordAt += PHRASE_GAP_MS;
          if (wordAt > Date.now() && !(await waitMs(wordAt - Date.now(), myRun))) return false;
          if (entry.thinkToken !== token) return false;
        }

        const words = thinkingSteps[sIdx].split(' ');
        for (let wIdx = 0; wIdx < words.length; wIdx++) {
          if (runId !== myRun || entry.thinkToken !== token || !root.isConnected) return false;
          const tokenEl = document.createElement('span');
          tokenEl.className = 'ds-streaming-token';
          const wordEl = document.createElement('span');
          wordEl.className = 'ds-streaming-word';
          wordEl.textContent = words[wIdx];
          tokenEl.appendChild(wordEl);
          tokenEl.appendChild(document.createTextNode(' '));
          tail.appendChild(tokenEl);
          scheduleOverflowSync();

          if (wIdx + 1 < words.length) {
            wordAt += WORD_INTERVAL_MS;
            if (wordAt > Date.now() && !(await waitMs(wordAt - Date.now(), myRun))) return false;
            if (entry.thinkToken !== token) return false;
          }
        }
      }

    };

    const finalizeRun = ({ instant = false, skipped = false } = {}) => {
      if (myRun !== runId) return;
      release('complete');
      activeSkipHandler = null;
      activeAbortHandler = null;
      const revealWithResults = !instant && !skipped && !isReducedMotion();
      if (!revealWithResults && activeOverlayToken != null) {
        videoOverlay?.completeRun({ runToken: activeOverlayToken, skipped: Boolean(instant || skipped) });
        activeOverlayToken = null;
      }
      syncGroupHeader(true);
      liveRegion.textContent = rec?.liveAnnouncement || `${rec.scenario} analysed via ${rec.profile?.chart || ''}`;
      if (instant || isReducedMotion()) {
        setGroupOpen(false, { animate: false });
        onStateChange?.({ running: false, rec });
        onComplete?.(rec, { instant, skipped });
        return;
      }
      let done = false;
      const fireComplete = () => {
        if (done || myRun !== runId) return;
        done = true;
        if (revealWithResults && activeOverlayToken != null) {
          // Keep the reveal cancellable if the user leaves during the animation.
          const runToken = activeOverlayToken;
          videoOverlay?.completeRun({
            runToken,
            onExit: () => {
              if (activeOverlayToken === runToken) activeOverlayToken = null;
            },
          });
        }
        onStateChange?.({ running: false, rec });
        onComplete?.(rec, { instant, skipped });
      };
      setGroupOpen(false, {
        animate: true,
        duration: 300,
        onComplete: () => {
          if (myRun !== runId) return;
          const rafId = requestAnimationFrame(fireComplete);
          rafIds.push(rafId);
        },
      });
      timeouts.push(window.setTimeout(fireComplete, 360));
    };

    if (instantCollapsed) {
      steps.forEach((stepSpec, idx) => {
        const doneCall = { ...stepSpec, status: 'success' };
        callsState.push(doneCall);
        addOrUpdateRow(doneCall, idx + 1, idx === steps.length - 1);
      });
      finalizeRun({ instant: true });
      return;
    }

    activeAbortHandler = () => {
      if (myRun !== runId) return;
      runId++;
      activeSkipHandler = null;
      activeAbortHandler = null;
      if (activeOverlayToken != null) {
        videoOverlay?.stopRun(activeOverlayToken);
        activeOverlayToken = null;
      }
      timeouts.forEach((id) => clearTimeout(id));
      timeouts = [];
      rafIds.forEach((id) => cancelAnimationFrame(id));
      rafIds = [];
      rowMap.forEach((entry) => {
        entry.thinkToken++;
        clearInterval(entry.counterTimer);
        entry.counterTimer = 0;
        if (entry.call.status === 'running') {
          entry.call.status = 'stopped';
          entry.itemEl.dataset.status = 'stopped';
          entry.callEl.dataset.status = 'stopped';
          entry.toggleBtn.disabled = true;
          entry.asideEl.innerHTML = '';
          entry.liveClip.hidden = true;
          entry.titleShimmer._shimmer?.setText(entry.call.title || entry.call.runningTitle || '', false);
        }
      });
      activeOrb?.setRunning(false);
      slotEl.hidden = false;
      if (groupActionsEl) groupActionsEl.hidden = false;
      if (rerunBtn) rerunBtn.hidden = false;
      groupMetaEl.innerHTML = '';
      groupMetaEl.hidden = true;
      groupShimmer._shimmer.setText('Analysis stopped', false);
      liveRegion.textContent = 'Analysis stopped';
      onStateChange?.({ running: false, stopped: true, rec });
    };

    const revealResults = (skipped) => {
      if (myRun !== runId) return;
      timeouts.forEach((id) => clearTimeout(id));
      timeouts = [];
      rafIds.forEach((id) => cancelAnimationFrame(id));
      rafIds = [];
      slotEl.hidden = false;
      for (let j = 0; j < steps.length; j++) {
        const stepSpec = steps[j];
        let call = callsState.find((c) => c.id === stepSpec.id);
        if (!call) {
          call = { ...stepSpec, status: 'success' };
          callsState.push(call);
        } else {
          call.status = 'success';
        }
        addOrUpdateRow(call, j + 1, j === steps.length - 1);
      }
      finalizeRun({ instant: false, skipped });
    };
    activeSkipHandler = () => revealResults(true);

    const useVideoOverlay = rec?.hasVideo !== false;
    const resolvedPlan = useVideoOverlay ? (overlayPlan || rec?.overlayPlan || null) : null;
    const overlaySteps = useVideoOverlay
      ? (Array.isArray(resolvedPlan?.steps)
        ? resolvedPlan.steps
        : buildFallbackOverlaySteps(steps, rec))
      : [];
    const overlayToken = useVideoOverlay ? `${uidBase}-${myRun}` : null;
    activeOverlayToken = overlayToken;
    if (useVideoOverlay) {
      videoOverlay?.startRun({
        runToken: overlayToken,
        workflowStep,
        totalSteps: steps.length,
        overlayPlan: resolvedPlan,
      });
    }

    onStateChange?.({ running: true, rec });
    const at = async time => time <= Date.now() ? myRun === runId : waitMs(time - Date.now(), myRun);
    if (!(await at(timeline.rows[0]?.start))) return;
    steps.forEach((stepSpec, idx) => {
      const { start, end } = timeline.rows[idx];
      const status = end <= Date.now() ? 'success' : start <= Date.now() ? 'running' : 'pending';
      const initCall = { ...stepSpec, status };
      callsState.push(initCall);
      addOrUpdateRow(initCall, idx + 1, idx === steps.length - 1);
    });
    syncGroupHeader(false);
    animateHeight(slotEl, { open: true, fade: true, reduced });

    for (const [i, timing] of timeline.rows.entries()) {
      if (!(await at(timing.start))) return;
      const call = callsState[i];
      const last = i === steps.length - 1;
      const stepPlan = overlaySteps[i] || overlaySteps.at(-1) || null;
      const frame = { runToken: overlayToken, stepIndex: i, totalSteps: steps.length, call, stepPlan };
      if (Date.now() < timing.end) {
        call.status = 'running';
        addOrUpdateRow(call, i + 1, last);
        syncGroupHeader(false);
        if (useVideoOverlay) videoOverlay?.onStepRunning(frame);
        if (!(await at(timing.textAt))) return;
        if (Date.now() < timing.end) {
          void runThinkingStream(rowMap.get(call.id), call.thinkingSteps, timing.textAt);
        }
        if (!(await at(timing.end))) return;
        if (useVideoOverlay) videoOverlay?.onStepDone(frame);
      }
      call.status = 'success';
      addOrUpdateRow(call, i + 1, last);
      liveRegion.textContent = call.title;
    }
    syncGroupHeader(true);
  };

  return { start, stop, completeNow };
      };

export function initAnalysingControllers({ detailCaseIdEl, getCaseRows, videoTimeline }) {
  const analysingRoot = document.querySelector('[data-case-analysing]');
  const step2AnalysingRoot = document.querySelector('[data-step2-analysing]');
  const step3AnalysingRoot = document.querySelector('[data-step3-analysing]');
  const videoStage = document.querySelector('[data-video-canvas]');
  const videoOverlay = createVideoAiOverlayController(videoStage, videoTimeline);

  const caseAnalysingController = createCaseAnalysingController(analysingRoot, {
    detailCaseIdEl,
    getCaseRows,
    videoOverlay,
    workflowStep: 1,
  });
  const startCaseAnalysis = (caseId, opts) => {
    const statements = Array.isArray(opts?.statements) ? opts.statements : [];
    const rec = {
      ...(opts?.record || getCaseAnalysisRecord(caseId, getCaseRows)),
      guidance: opts?.guidance || '',
      contexts: Array.isArray(opts?.contexts) ? opts.contexts : [],
      hasVideo: opts?.hasVideo !== false,
      statements,
      statementCount: Number.isFinite(opts?.statementCount) ? opts.statementCount : statements.length,
      ...(opts?.doneGroupLabel ? { doneGroupLabel: opts.doneGroupLabel } : {}),
      ...(opts?.pendingOutputLabel ? { pendingOutputLabel: opts.pendingOutputLabel } : {}),
      ...(opts?.runningPrefix ? { runningPrefix: opts.runningPrefix } : {}),
    };
    return caseAnalysingController.start(rec, opts);
  };
  const stopCaseAnalysis = (opts) => {
    caseAnalysingController.stop(opts);
    if (!opts?.keepPreview) clearCameraPreviews(videoStage);
  };
  const skipCaseAnalysis = () => caseAnalysingController.completeNow();

  const step2AnalysingController = step2AnalysingRoot
    ? createCaseAnalysingController(step2AnalysingRoot, {
        uidBase: 'step2-analysing',
        detailCaseIdEl,
        getCaseRows,
        videoOverlay,
        workflowStep: 2,
      })
    : null;
  const startStep2Analysis = (record, opts) => step2AnalysingController?.start(record, opts);
  const stopStep2Analysis = (opts) => step2AnalysingController?.stop(opts);
  const skipStep2Analysis = () => step2AnalysingController?.completeNow();

  const step3AnalysingController = step3AnalysingRoot
    ? createCaseAnalysingController(step3AnalysingRoot, {
        uidBase: 'step3-analysing',
        detailCaseIdEl,
        getCaseRows,
        videoOverlay,
        workflowStep: 3,
      })
    : null;
  const startStep3Analysis = (record, opts) => step3AnalysingController?.start(record, opts);
  const stopStep3Analysis = (opts) => step3AnalysingController?.stop(opts);
  const skipStep3Analysis = () => step3AnalysingController?.completeNow();

  return {
    startCaseAnalysis,
    stopCaseAnalysis,
    skipCaseAnalysis,
    startStep2Analysis,
    stopStep2Analysis,
    skipStep2Analysis,
    startStep3Analysis,
    stopStep3Analysis,
    skipStep3Analysis,
  };
}
