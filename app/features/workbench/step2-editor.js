import { scenarioLabel } from '../../data/knia-catalog.js';
import { esc, formatSecMMSS } from '../../shared/formatters.js';
import { ICON_CLOCK_SM, ICON_CLOSE_SM, ICON_PLUS } from '../../data/icons.js';
import { getChartsForCase, getSelectedChart } from '../../shared/ratio-math.js';
import { buildCaseFacts, caseHasVideo, needsFactChoice } from '../../shared/case-facts.js';
import { getPartyRoleLabel, syncCaseStatementContexts } from '../../shared/party-statements.js';

export function registerStep2Editor(ctx) {
  const { bridge, dialogs, getCase, logActivity, openDialogSmooth, showUxToast, store } = ctx;
  const { timing } = bridge;

  const triggerStep2ToStep3 = (c, chart, { reanalysisConfirmed = false } = {}) => {
    const hasReport = c.versions.length > 0;
    const latest = hasReport ? c.versions[c.versions.length - 1] : null;
    const chartChanged = Boolean(latest && latest.chartCode !== chart.code);
    const needConfirm = !hasReport || chartChanged;
    const facts = buildCaseFacts(c, chart);
    const selectedFacts = ctx.fn.getSelectedFacts ? ctx.fn.getSelectedFacts(c, chart) : [];
    if (facts.length > 0 && selectedFacts.length === 0) return;
    const hasUnresolvedConflict = facts.some((f) => needsFactChoice(c, chart.code, f));
    const hasPendingOverride = Boolean(ctx.fn.hasStep2PendingOverride?.(c, chart.code));
    if (!c.isClosed && (hasUnresolvedConflict || hasPendingOverride)) return;

    if (!needConfirm) {
      ctx.fn.selectStep(3);
      return;
    }
    if (c.isClosed) return;
    const hasVid = caseHasVideo(c);
    c.interpretation = c.interpretation || (hasVid
      ? 'Corroborated synchronized video and field report proof bundle.'
      : 'Corroborated field-report case facts bundle.');
    const hasNegoActivity = c.versions.length > 0 && (c.factors || []).length > 0;
    if (hasNegoActivity && !reanalysisConfirmed) {
      const dlg = dialogs.versionWarning;
      if (dlg) {
        dlg.dataset.pendingCaseId = c.id;
        openDialogSmooth(dlg);
        return;
      }
    }
    ctx.fn.commitNewReportVersion(c, hasNegoActivity);
  };

  const rerunStep2 = (c, chart, guidance = '') => {
    if (!c || !chart || c.isClosed) return;
    if (ctx.fn.prepareBranchForReanalyse?.(c, 2)?.blocked) return;
    const cleanGuidance = String(guidance || '').trim();
    if (cleanGuidance) {
      c.rerunGuidance = { ...(c.rerunGuidance || {}), 2: cleanGuidance };
      c.guidanceBoostByStep = { ...(c.guidanceBoostByStep || {}), 2: (c.guidanceBoostByStep?.[2] || 0) + 2 };
    }
    store.evidenceDraft = null;
    if (ctx.fn.isStep2EvidenceSheetOpen()) ctx.fn.hideSpotlightLayer();
    else bridge.setTimelineDraftMode?.(false);
    c.evidenceAnalysedChart = null;
    c.step3AnalysedKey = null;
    delete store.expandedModByCase[c.id];
    if (ctx.fn.step2AnalysingEl) delete ctx.fn.step2AnalysingEl.dataset.renderedKey;
    if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
    ctx.fn.clearTimelineRangeFocus(c, true);
    logActivity(c.id, 'ANALYSIS', cleanGuidance ? `Re-corroborated Step 2 proof (${cleanGuidance})` : `Re-ran Step 2 corroboration for ${scenarioLabel(chart)}`, 'Adjuster');
    ctx.fn.renderStep2(c, true);
  };

  const parseDraftSec = (val, fallback = timing.impactSec - timing.frontStartSec) => {
    const match = String(val || '').trim().match(/^(?:(\d{1,2}):)?(\d{1,2}(?:\.\d+)?)$/);
    if (!match) return fallback;
    return Math.max(0, Math.min(timing.frontDurationSec, (parseInt(match[1] || '0', 10) * 60) + (parseFloat(match[2]) || 0)));
  };

  const normalizeEvidenceMomentItem = (source, fallbackCam = 1, fallbackMaster = timing.impactSec, idx = 0) => {
    const cam = Math.max(1, Math.min(4, Number(source?.cam || fallbackCam) || 1));
    const parsedCam1 = source?.time != null ? parseDraftSec(source.time, Math.max(0, fallbackMaster - timing.frontStartSec)) : null;
    const rawMaster = Number.isFinite(source?.masterSec)
      ? Number(source.masterSec)
      : (parsedCam1 != null ? parsedCam1 + timing.frontStartSec : Number(fallbackMaster));
    const masterSec = Math.max(0, Math.min(timing.durationSec, Number.isFinite(rawMaster) ? rawMaster : timing.impactSec));
    return {
      id: String(source?.id || `evm-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`),
      label: source?.label ? String(source.label) : '',
      cam,
      masterSec,
    };
  };

  const getActiveDraftMomentItem = (draft) => {
    if (!draft) return null;
    if (!Array.isArray(draft.momentItems) || draft.momentItems.length === 0) {
      draft.momentItems = [normalizeEvidenceMomentItem({ cam: draft.cam, masterSec: draft.masterSec }, draft.cam || 1, draft.masterSec ?? timing.impactSec, 0)];
    }
    let active = draft.momentItems.find((x) => x.id === draft.activeMomentId);
    if (!active) {
      active = draft.momentItems[0];
      draft.activeMomentId = active.id;
    }
    return active;
  };

  const toStep2CueBadgeModel = (draft) => ({
    id: draft?.editId || 'ev-draft',
    mode: draft?.type === 'range' ? 'range' : 'moment',
    cam: Math.max(1, Math.min(4, Number(draft?.cam) || 1)),
    masterSec: Math.max(0, Math.min(timing.durationSec, Number(draft?.masterSec ?? timing.impactSec))),
    startMasterSec: Math.max(0, Math.min(timing.durationSec - 0.5, Number(draft?.startMasterSec ?? timing.impactSec - 1.5))),
    endMasterSec: Math.max(0.5, Math.min(timing.durationSec, Number(draft?.endMasterSec ?? timing.impactSec + 1.5))),
  });

  const renderStep2DraftCuesHtml = (draft) => {
    if (!draft) return '';
    if (draft.type === 'range') {
      return ctx.fn.renderStep2ContextBadgeHtml(toStep2CueBadgeModel(draft), { interactive: false, active: true });
    }
    const active = getActiveDraftMomentItem(draft);
    const items = draft.momentItems || [];
    const canDelete = items.length > 1;
    return `
      <div class="ux-ev-moment-list">
        ${items.map((m, idx) => {
          const isActive = m.id === active?.id;
          const camName = ctx.fn.getCamShortName(m.cam || 1);
          const tLabel = ctx.fn.formatMasterShort(m.masterSec);
          return `
            <span class="ux-ev-moment-chip" data-ux-s2-moment-chip="${esc(m.id)}" data-active="${isActive}">
              <ds-button variant="ghost" class="ux-ev-moment-chip__pick" data-ux-s2-moment-pick="${esc(m.id)}" aria-pressed="${isActive}" aria-label="Select moment ${idx + 1}: ${esc(camName)} at ${esc(tLabel)}">
                ${ICON_CLOCK_SM}
                <span class="ux-num" data-ux-s2-moment-label>${esc(camName)} · ${esc(tLabel)}</span>
              </ds-button>
              ${canDelete ? `<ds-button variant="ghost" size="xs" icon-only class="ux-ev-moment-chip__del" data-ux-s2-moment-del="${esc(m.id)}" aria-label="Remove moment ${esc(tLabel)}">${ICON_CLOSE_SM}</ds-button>` : ''}
            </span>
          `;
        }).join('')}
        <ds-button variant="outline" size="sm" pill class="ux-ev-moment-add" data-ux-s2-moment-add aria-label="Add another moment">${ICON_PLUS}<span>Add</span></ds-button>
      </div>
    `;
  };

  const syncStep2EvidenceDraftToTimeline = (draft, { jumpVideo = false } = {}) => {
    if (!draft?.open || draft.type === 'text' || !draft.hasVideo) {
      bridge.setTimelineDraftMode?.(false);
      bridge.setTimelineFocusRange?.(null);
      bridge.setTimelineContextMarkers?.([]);
      return;
    }
    bridge.setTimelineDraftMode?.(true);

    if (draft.type === 'range') {
      bridge.setTimelineContextMarkers?.([]);
      const sMaster = Math.max(0, Math.min(timing.durationSec - 0.6, Number(draft.startMasterSec ?? timing.impactSec - 1.5)));
      const eMaster = Math.max(sMaster + 0.5, Math.min(timing.durationSec, Number(draft.endMasterSec) || sMaster + 3.0));
      draft.startMasterSec = sMaster;
      draft.endMasterSec = eMaster;
      bridge.setTimelineFocusRange?.({
        key: 'step2-draft:range',
        startTime: formatSecMMSS(Math.max(0, sMaster - timing.frontStartSec)),
        endTime: formatSecMMSS(Math.max(0.4, eMaster - timing.frontStartSec)),
        startSec: sMaster - timing.frontStartSec,
        endSec: eMaster - timing.frontStartSec,
        startMasterSec: sMaster,
        endMasterSec: eMaster,
        cam: draft.cam,
      });
      if (jumpVideo) ctx.fn.silentJumpVideoForReanalyse(draft.cam, sMaster);
    } else {
      bridge.setTimelineFocusRange?.(null);
      const active = getActiveDraftMomentItem(draft);
      const markers = (draft.momentItems || []).map((m, idx) => ({
        id: String(m.id),
        mode: 'moment',
        masterSec: m.masterSec,
        active: m.id === active?.id,
        title: `${ctx.fn.getCamShortName(m.cam)} · ${ctx.fn.formatMasterShort(m.masterSec)} (Moment ${idx + 1})`,
      }));
      bridge.setTimelineContextMarkers?.(markers);
      if (jumpVideo && active) ctx.fn.silentJumpVideoForReanalyse(active.cam, active.masterSec);
    }
  };

  const bindStep2DraftCueEvents = (draft) => {
    if (!ctx.fn.reanalyseSheetEl || !draft || draft.type === 'range') return;
    const liveWrapEl = ctx.fn.reanalyseSheetEl.querySelector('[data-ux-s2-ev-live-wrap]');
    if (!liveWrapEl) return;

    liveWrapEl.querySelectorAll('[data-ux-s2-moment-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = (draft.momentItems || []).find((x) => String(x.id) === String(btn.dataset.uxS2MomentPick));
        if (!m) return;
        draft.activeMomentId = m.id;
        draft.cam = m.cam;
        draft.masterSec = m.masterSec;
        ctx.fn.silentJumpVideoForReanalyse(m.cam, m.masterSec);
        liveWrapEl.querySelectorAll('[data-ux-s2-moment-chip]').forEach((chipEl) => {
          const on = String(chipEl.dataset.uxS2MomentChip) === String(m.id);
          chipEl.dataset.active = String(on);
          chipEl.querySelector('[data-ux-s2-moment-pick]')?.setAttribute('aria-pressed', String(on));
        });
        syncStep2EvidenceDraftToTimeline(draft, { jumpVideo: false });
      });
    });

    liveWrapEl.querySelectorAll('[data-ux-s2-moment-del]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!Array.isArray(draft.momentItems) || draft.momentItems.length <= 1) return;
        const removeId = String(btn.dataset.uxS2MomentDel);
        const removedIdx = draft.momentItems.findIndex((x) => String(x.id) === removeId);
        if (removedIdx < 0) return;
        const wasActive = String(draft.activeMomentId) === removeId;
        draft.momentItems.splice(removedIdx, 1);
        const nextActive = draft.momentItems[Math.min(removedIdx, draft.momentItems.length - 1)] || draft.momentItems[0];
        if (wasActive && nextActive) {
          draft.activeMomentId = nextActive.id;
          draft.cam = nextActive.cam;
          draft.masterSec = nextActive.masterSec;
          ctx.fn.silentJumpVideoForReanalyse(nextActive.cam, nextActive.masterSec);
        }
        syncStep2EvidenceBadgeDom(draft);
        syncStep2EvidenceDraftToTimeline(draft, { jumpVideo: false });
      });
    });

    liveWrapEl.querySelector('[data-ux-s2-moment-add]')?.addEventListener('click', () => {
      if (!Array.isArray(draft.momentItems)) draft.momentItems = [];
      const ph = bridge.getVideoPlayheadState?.() || {};
      let nextMaster = Number.isFinite(ph.masterSec) ? ph.masterSec : (draft.masterSec ?? timing.impactSec);
      const nextCam = Math.max(1, Math.min(4, Number(ph.activeCamId || draft.cam || 1)));
      if (draft.momentItems.some((m) => Math.abs(m.masterSec - nextMaster) < 0.25)) {
        nextMaster = nextMaster + 1.5 <= timing.durationSec ? nextMaster + 1.5 : Math.max(0, nextMaster - 1.5);
      }
      const created = normalizeEvidenceMomentItem({ cam: nextCam, masterSec: nextMaster }, nextCam, nextMaster, draft.momentItems.length);
      draft.momentItems.push(created);
      draft.activeMomentId = created.id;
      draft.cam = created.cam;
      draft.masterSec = created.masterSec;
      ctx.fn.silentJumpVideoForReanalyse(created.cam, created.masterSec);
      syncStep2EvidenceBadgeDom(draft);
      syncStep2EvidenceDraftToTimeline(draft, { jumpVideo: false });
    });
  };

  function syncStep2EvidenceBadgeDom(draft, { activeLabelOnly = false } = {}) {
    if (!ctx.fn.reanalyseSheetEl || !draft) return;
    const liveWrapEl = ctx.fn.reanalyseSheetEl.querySelector('[data-ux-s2-ev-live-wrap]');
    if (!liveWrapEl) return;
    if (activeLabelOnly && draft.type !== 'range') {
      const active = getActiveDraftMomentItem(draft);
      const chipEl = active ? liveWrapEl.querySelector(`[data-ux-s2-moment-chip="${CSS.escape(String(active.id))}"]`) : null;
      const labelEl = chipEl?.querySelector('[data-ux-s2-moment-label]');
      if (labelEl && active) {
        labelEl.textContent = `${ctx.fn.getCamShortName(active.cam || 1)} · ${ctx.fn.formatMasterShort(active.masterSec)}`;
        return;
      }
    }
    liveWrapEl.innerHTML = renderStep2DraftCuesHtml(draft);
    bindStep2DraftCueEvents(draft);
  }

  const closeStep2EvidenceSheet = ({ reRender = true } = {}) => {
    const draftCaseId = store.evidenceDraft?.caseId;
    const draftChartCode = store.evidenceDraft?.chartCode;
    store.evidenceDraft = null;
    ctx.fn.hideSpotlightLayer();
    if (reRender && draftCaseId) {
      const curCase = getCase(draftCaseId);
      const curChart = curCase
        ? (getChartsForCase(curCase).find((ch) => ch.code === draftChartCode) || getSelectedChart(curCase))
        : null;
      if (curCase && curChart && store.activeStep === 2) {
        ctx.fn.renderStep2Body(curCase, curChart, false);
        ctx.fn.renderVideoTimeline(curCase);
      }
    }
  };

  const renderStep2EvidenceSheet = (c, chart) => {
    if (!ctx.fn.reanalyseSheetEl || !c || !chart) return;
    const draft = store.evidenceDraft;
    if (!draft) return;

    const hasVid = Boolean(draft.hasVideo);
    const isTextOnly = !hasVid || draft.type === 'text';
    const segValue = draft.type === 'range' ? 'range' : (draft.type === 'keyframe' ? 'keyframe' : 'text');
    ctx.fn.reanalyseSheetEl.dataset.sheetMode = 'evidence';

    ctx.fn.reanalyseSheetEl.innerHTML = `
      <div class="ux-dialog__header">
        <div class="ux-dialog__title-wrap">
          <h3 class="ux-dialog__title">${draft.editId ? 'Edit evidence' : 'Add evidence'}</h3>
        </div>
      </div>

      <div class="ux-dialog__body ux-reanalyse-sheet__body ds-scrollbar" data-ux-reanalyse-body>
        <form id="ux-s2-evidence-form" class="ux-reanalyse-composer" data-ux-s2-ev-form>
          ${draft.videoEditor?.factTypes ? `<div class="ux-ev-sheet-field">
            <label class="ds-label" for="ux-ev-fact-type">Fact type</label>
            <ds-select id="ux-ev-fact-type" aria-label="Fact type" placeholder="Select fact type" required></ds-select>
          </div>` : ''}
          <div class="ux-ev-sheet-field">
            <label class="ds-label" for="ux-ev-sheet-title">Title</label>
            <ds-input id="ux-ev-sheet-title" class="ux-ev-sheet-title" data-ux-ev-sheet-title type="text" value="${esc(draft.title || '')}" placeholder="e.g. Late red cross-traffic window or Road wet glare"></ds-input>
          </div>

          <div class="ux-ev-sheet-field">
            <label class="ds-label" for="ux-ev-sheet-desc">Description</label>
            <div class="ux-reanalyse-composer-card">
              <ds-textarea id="ux-ev-sheet-desc" class="ux-reanalyse-input" data-ux-ev-sheet-desc rows="2" placeholder="Describe supporting observation or field finding..." value="${esc(draft.supportText || '')}"></ds-textarea>
              ${hasVid ? `
                <div class="ux-reanalyse-composer-card__foot">
                  <div class="ux-reanalyse-composer-card__bar">
                    <span class="ds-label">Video cue</span>
                    <ds-segmented size="sm" class="ux-reanalyse-mode" data-ux-s2-ev-mode value="${segValue}" aria-label="Evidence cue type">
                      <button value="keyframe">Moment</button>
                      <button value="range">Range</button>
                      ${draft.isTemplateEdit ? '' : '<button value="text">None</button>'}
                    </ds-segmented>
                  </div>
                  <div class="ux-reanalyse-composer-card__bar ux-ev-sheet-cues-bar" data-ux-s2-ev-cues-bar${isTextOnly ? ' hidden' : ''}>
                    <div class="ux-reanalyse-anchor-box__live" data-ux-s2-ev-live-wrap>
                      ${isTextOnly ? '' : renderStep2DraftCuesHtml(draft)}
                    </div>
                  </div>
                </div>
              ` : ''}
            </div>
          </div>
        </form>
      </div>

      <div class="ux-dialog__footer">
        <ds-button variant="secondary" data-ux-s2-ev-close>Cancel</ds-button>
        <ds-button type="submit" form="ux-s2-evidence-form" variant="primary" data-ux-s2-ev-submit>
          <span>${draft.editId ? 'Save changes' : 'Add evidence'}</span>
        </ds-button>
      </div>
    `;

    const formEl = ctx.fn.reanalyseSheetEl.querySelector('[data-ux-s2-ev-form]');
    const factType = formEl.querySelector('#ux-ev-fact-type');
    if (factType) {
      factType.options = draft.videoEditor.factTypes.map(({ id, title }) => ({ value: id, label: `${id} · ${title}` }));
      factType.value = draft.videoEditor.factType;
      factType.addEventListener('ds-change', () => { draft.videoEditor.factType = factType.value; });
    }
    const titleInp = ctx.fn.reanalyseSheetEl.querySelector('[data-ux-ev-sheet-title]');
    const descInp = ctx.fn.reanalyseSheetEl.querySelector('[data-ux-ev-sheet-desc]');
    if (descInp) descInp.value = draft.supportText || '';
    const modeSeg = ctx.fn.reanalyseSheetEl.querySelector('[data-ux-s2-ev-mode]');
    const submitBtn = ctx.fn.reanalyseSheetEl.querySelector('[data-ux-s2-ev-submit]');

    const syncTitleInput = (nextTitle) => {
      draft.title = String(nextTitle ?? '');
    };
    titleInp?.addEventListener('input', () => syncTitleInput(titleInp.value));
    titleInp?.addEventListener('ds-input', (e) => syncTitleInput(e.detail?.value ?? titleInp.value));

    descInp?.addEventListener('input', () => {
      draft.supportText = descInp.value;
    });
    descInp?.addEventListener('ds-input', (e) => {
      draft.supportText = e.detail?.value ?? descInp.value;
    });

    descInp?.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        formEl?.requestSubmit?.();
      }
    });

    bindStep2DraftCueEvents(draft);

    if (modeSeg) {
      requestAnimationFrame(() => modeSeg.syncThumb?.());
      modeSeg.addEventListener('ds-change', (e) => {
        const rawVal = e.detail?.value;
        const nextType = rawVal === 'range' ? 'range' : (rawVal === 'keyframe' ? 'keyframe' : 'text');
        if (draft.type === nextType) return;
        draft.type = nextType;
        const cuesBar = ctx.fn.reanalyseSheetEl.querySelector('[data-ux-s2-ev-cues-bar]');
        if (nextType === 'text') {
          if (cuesBar) cuesBar.hidden = true;
          syncStep2EvidenceDraftToTimeline(draft, { jumpVideo: false });
          return;
        }
        if (cuesBar) cuesBar.hidden = false;
        const ph = bridge.getVideoPlayheadState?.() || {};
        if (nextType === 'keyframe') {
          const active = getActiveDraftMomentItem(draft);
          if (active) {
            draft.masterSec = active.masterSec;
            draft.cam = active.cam;
          } else {
            draft.masterSec = Number.isFinite(ph.masterSec) ? ph.masterSec : draft.masterSec;
            draft.cam = Number(ph.activeCamId || draft.cam || 1);
          }
        } else {
          const center = Number.isFinite(ph.masterSec) ? ph.masterSec : draft.masterSec;
          draft.startMasterSec = Math.max(0, Math.min(timing.durationSec - 3.0, center - 1.5));
          draft.endMasterSec = Math.min(timing.durationSec, draft.startMasterSec + 3.0);
          draft.cam = Number(ph.activeCamId || draft.cam || 1);
        }
        syncStep2EvidenceBadgeDom(draft);
        syncStep2EvidenceDraftToTimeline(draft, { jumpVideo: nextType === 'keyframe' });
      });
    }

    ctx.fn.reanalyseSheetEl.querySelector('[data-ux-s2-ev-close]')?.addEventListener('click', () => {
      closeStep2EvidenceSheet({ reRender: false });
    });

    formEl?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (c.isClosed) return;
      if (factType && !factType.value) {
        factType.focus();
        return;
      }
      const title = String(titleInp?.value ?? draft.title ?? '').trim() || 'Manual evidence note';
      const desc = String(descInp?.value ?? draft.supportText ?? '').trim();
      const cam = Math.max(1, Math.min(4, Number(draft.cam) || 1));
      const evId = draft.editId || `ev-custom-${Date.now()}`;
      const isRangeSave = draft.hasVideo && draft.type === 'range';
      const isTextSave = !draft.hasVideo || draft.type === 'text';

      let payload;
      if (isTextSave) {
        payload = {
          id: evId,
          title,
          supportText: desc || 'Recorded manually by adjuster.',
          type: 'text',
          moments: null,
          keyframes: null,
        };
      } else if (isRangeSave) {
        const sCam1 = Math.max(0, Math.min(timing.frontDurationSec - 0.5, (Number(draft.startMasterSec ?? timing.impactSec - 1.5)) - timing.frontStartSec));
        const eCam1 = Math.max(sCam1 + 0.5, Math.min(timing.frontDurationSec, (Number(draft.endMasterSec ?? timing.impactSec + 1.5)) - timing.frontStartSec));
        const startTime = formatSecMMSS(sCam1);
        const endTime = formatSecMMSS(eCam1);
        payload = {
          id: evId,
          title,
          supportText: desc || `Validated on ${ctx.fn.getCamShortName(cam)} (${startTime.replace(/^00:/, '0:')}–${endTime.replace(/^00:/, '0:')}).`,
          type: 'range',
          startTime,
          endTime,
          cam,
          hud: title.slice(0, 22),
          reticle: 'lane',
          moments: null,
          keyframes: Array.isArray(draft.keyframes) && draft.keyframes.length
            ? draft.keyframes
            : [{ id: `${evId}-k0`, label: title.slice(0, 20), time: startTime, cam, hud: title.slice(0, 22), reticle: 'lane' }],
        };
      } else {
        const rawMoments = Array.isArray(draft.momentItems) && draft.momentItems.length
          ? draft.momentItems
          : [normalizeEvidenceMomentItem({ cam, masterSec: draft.masterSec }, cam, draft.masterSec ?? timing.impactSec, 0)];
        const sortedMoments = [...rawMoments].sort((a, b) => a.masterSec - b.masterSec);
        const savedMoments = sortedMoments.map((m, idx) => {
          const mCam = Math.max(1, Math.min(4, Number(m.cam) || 1));
          const mMaster = Math.max(0, Math.min(timing.durationSec, Number(m.masterSec ?? timing.impactSec)));
          const mCam1Sec = Math.max(0, Math.min(timing.frontDurationSec, mMaster - timing.frontStartSec));
          const mTime = formatSecMMSS(mCam1Sec);
          return {
            id: m.id || `${evId}-m${idx}`,
            label: m.label || `${ctx.fn.getCamShortName(mCam)} · ${ctx.fn.formatMasterShort(mMaster)}`,
            cam: mCam,
            masterSec: mMaster,
            cam1Sec: mCam1Sec,
            time: mTime,
            hud: idx === 0 ? title.slice(0, 22) : `${ctx.fn.getCamShortName(mCam)} · ${ctx.fn.formatMasterShort(mMaster)}`,
            isPrimary: idx === 0,
            reticle: 'impact',
          };
        });
        const primaryM = savedMoments[0];
        const summaryCue = savedMoments.length > 1
          ? `${savedMoments.length} moments · ${savedMoments.map((m) => `${ctx.fn.getCamShortName(m.cam)} ${ctx.fn.formatMasterShort(m.masterSec)}`).join(', ')}`
          : `Validated on ${ctx.fn.getCamShortName(primaryM.cam)} (${ctx.fn.formatMasterShort(primaryM.masterSec)})`;
        payload = {
          id: evId,
          title,
          supportText: desc || `${summaryCue}.`,
          type: 'keyframe',
          time: primaryM.time,
          cam: primaryM.cam,
          masterSec: primaryM.masterSec,
          startTime: undefined,
          endTime: undefined,
          hud: title.slice(0, 22),
          reticle: 'impact',
          moments: savedMoments,
          keyframes: null,
        };
      }

      if (draft.videoEditor) {
        closeStep2EvidenceSheet({ reRender: false });
        draft.videoEditor.save(payload, factType?.value);
        return;
      }
      if (ctx.fn.forkDraftIfConfirmed?.(c, 'Manual edit · Step 2', { invalidateFromStep: 2 }) === false) return;
      if (draft.isStatementEdit) {
        const list = Array.isArray(c.partyStatements) ? c.partyStatements : [];
        const stmt = list.find((s) => String(s.id) === String(draft.statementId));
        if (stmt) {
          stmt.title = title;
          stmt.statement = desc || stmt.statement || title;
          stmt.signature = '';
          syncCaseStatementContexts(c, list);
          logActivity(c.id, 'ANALYSIS', `Updated ${getPartyRoleLabel(stmt.party)} statement: ${title}`, 'Adjuster');
          showUxToast?.(`Updated "${esc(title)}"`);
        }
      } else if (draft.isTemplateEdit) {
        if (!c.evidenceOverridesByChart) c.evidenceOverridesByChart = {};
        if (!c.evidenceOverridesByChart[chart.code]) c.evidenceOverridesByChart[chart.code] = {};
        const orig = (chart.evidenceTemplate || []).find((x) => x.id === evId) || {};
        c.evidenceOverridesByChart[chart.code][evId] = { ...orig, ...payload };
        logActivity(c.id, 'ANALYSIS', `Updated evidence item: ${title}`, 'Adjuster');
      } else {
        if (!c.customEvidenceByChart) c.customEvidenceByChart = {};
        if (!Array.isArray(c.customEvidenceByChart[chart.code])) c.customEvidenceByChart[chart.code] = [];
        const list = c.customEvidenceByChart[chart.code];
        const existingIdx = draft.editId ? list.findIndex((x) => x.id === draft.editId) : -1;
        if (existingIdx >= 0) {
          list[existingIdx] = { ...list[existingIdx], ...payload, conf: null, manual: true };
          if (c.factResolutionMap) delete c.factResolutionMap[`${chart.code}:${evId}`];
          const nextFacts = buildCaseFacts(c, chart);
          const updatedFact = nextFacts.find((f) => String(f.id) === String(evId));
          if (updatedFact?.hasConflict) {
            if (!c.selectedFactMap) c.selectedFactMap = {};
            c.selectedFactMap[`${chart.code}:${evId}`] = false;
            showUxToast?.(`"${esc(title)}" conflicts with existing facts — choose an account before selecting.`);
          }
          logActivity(c.id, 'ANALYSIS', `Updated manual fact: ${title}`, 'Adjuster');
        } else {
          list.push({ conf: null, manual: true, ...payload });
          const nextFacts = buildCaseFacts(c, chart);
          const createdFact = nextFacts.find((f) => String(f.id) === String(evId));
          if (!c.selectedFactMap) c.selectedFactMap = {};
          if (createdFact?.hasConflict) {
            c.selectedFactMap[`${chart.code}:${evId}`] = false;
            showUxToast?.(`"${esc(title)}" conflicts with existing facts — choose an account before selecting.`);
          } else {
            c.selectedFactMap[`${chart.code}:${evId}`] = true;
            if (createdFact?.crossCheckNote) {
              showUxToast?.(`Added "${esc(title)}" · ${esc(createdFact.crossCheckNote)}`);
            }
          }
          logActivity(c.id, 'ANALYSIS', `Added manual fact: ${title}${isTextSave ? '' : ` (${ctx.fn.getCamShortName(cam)})`}`, 'Adjuster');
        }
      }

      c.step3AnalysedKey = null;
      if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
      closeStep2EvidenceSheet({ reRender: true });
      ctx.fn.renderFloatBar(c);
    });
  };

  const openEvidenceEditor = (c, chart, existingEv = null, videoEditor = null) => {
    if (!c || !chart || c.isClosed || !ctx.fn.reanalyseLayerEl || !ctx.fn.reanalyseSheetEl) return;
    clearTimeout(ctx.state.reanalyseCloseTimer);
    ctx.state.reanalyseCloseTimer = 0;
    if (store.step1ReanalyseDraft) store.step1ReanalyseDraft.open = false;
    bridge.setAgentPanelOpen?.(false);

    const ph = bridge.getVideoPlayheadState?.() || {};
    const liveMaster = Number.isFinite(ph.masterSec) ? ph.masterSec : timing.impactSec;
    const liveCam = Math.max(1, Math.min(4, Number(ph.activeCamId || ctx.fn.videoCanvasEl?.dataset.activeCam || 1)));

    const isStatementEdit = Boolean(existingEv?.isStatementEdit);
    const isTemplateEdit = Boolean(!isStatementEdit && existingEv && (chart.evidenceTemplate || []).some((t) => t.id === existingEv.id));
    const hasVid = caseHasVideo(c);
    const draftType = (!hasVid || isStatementEdit)
      ? 'text'
      : (existingEv?.type === 'range'
          ? 'range'
          : (existingEv?.type === 'text' ? 'text' : (!existingEv && !isTemplateEdit ? 'keyframe' : 'keyframe')));

    let masterSec = liveMaster;
    let startMasterSec = Math.max(0, Math.min(timing.durationSec - 3.0, liveMaster - 1.5));
    let endMasterSec = Math.min(timing.durationSec, startMasterSec + 3.0);
    let cam = liveCam;

    if (existingEv) {
      cam = Math.max(1, Math.min(4, Number(existingEv.cam) || liveCam));
      if (draftType === 'range') {
        const sCam1 = parseDraftSec(existingEv.startTime, Math.max(0, liveMaster - timing.frontStartSec - 1.5));
        const eCam1 = Math.max(sCam1 + 0.4, parseDraftSec(existingEv.endTime, Math.min(timing.frontDurationSec, sCam1 + 3.0)));
        startMasterSec = Math.max(0, Math.min(timing.durationSec - 0.6, sCam1 + timing.frontStartSec));
        endMasterSec = Math.max(startMasterSec + 0.5, Math.min(timing.durationSec, eCam1 + timing.frontStartSec));
        masterSec = startMasterSec;
      } else {
        const tCam1 = parseDraftSec(existingEv.time, Math.max(0, liveMaster - timing.frontStartSec));
        masterSec = Math.max(0, Math.min(timing.durationSec, tCam1 + timing.frontStartSec));
        startMasterSec = Math.max(0, Math.min(timing.durationSec - 3.0, masterSec - 1.5));
        endMasterSec = Math.min(timing.durationSec, startMasterSec + 3.0);
      }
    }

    let momentItems;
    if (existingEv && draftType !== 'range' && Array.isArray(existingEv.moments) && existingEv.moments.length) {
      momentItems = existingEv.moments.map((m, i) => normalizeEvidenceMomentItem(m, cam, masterSec, i));
    } else {
      momentItems = [normalizeEvidenceMomentItem({
        id: existingEv ? `${existingEv.id}-m0` : null,
        cam,
        masterSec,
      }, cam, masterSec, 0)];
    }

    store.evidenceDraft = {
      videoEditor,
      caseId: c.id,
      chartCode: chart.code,
      open: true,
      hasVideo: hasVid,
      editId: existingEv?.id || null,
      isTemplateEdit,
      isStatementEdit,
      statementId: isStatementEdit ? String(existingEv.id) : null,
      title: existingEv?.title || '',
      supportText: existingEv?.supportText || '',
      type: draftType,
      cam: momentItems[0]?.cam || cam,
      masterSec: momentItems[0]?.masterSec ?? masterSec,
      momentItems,
      activeMomentId: momentItems[0]?.id || null,
      startMasterSec,
      endMasterSec,
      origType: existingEv ? draftType : null,
      origMasterSec: existingEv ? masterSec : null,
      moments: Array.isArray(existingEv?.moments) ? existingEv.moments : null,
      keyframes: Array.isArray(existingEv?.keyframes) ? existingEv.keyframes : null,
    };

    if (ctx.fn.detailWorkspacesEl) ctx.fn.detailWorkspacesEl.dataset.reanalyseOpen = 'true';
    renderStep2EvidenceSheet(c, chart);
    syncStep2EvidenceDraftToTimeline(store.evidenceDraft, { jumpVideo: Boolean(existingEv) });

    ctx.fn.reanalyseLayerEl.hidden = false;
    ctx.fn.syncReanalyseSheetPosition();
    requestAnimationFrame(() => {
      if (store.evidenceDraft?.open && ctx.fn.reanalyseLayerEl) {
        ctx.fn.syncReanalyseSheetPosition();
        ctx.fn.reanalyseLayerEl.dataset.open = 'true';
        const titleEl = ctx.fn.reanalyseSheetEl.querySelector('[data-ux-ev-sheet-title]');
        titleEl?.focus({ preventScroll: true });
        if (titleEl && existingEv) titleEl.setSelectionRange?.(titleEl.value.length, titleEl.value.length);
      }
    });
  };

  document.addEventListener('ux-timeline-draft-change', (e) => {
    if (ctx.state.silentReanalyseVideoSync) return;
    const step1Draft = store.step1ReanalyseDraft;
    if (store.activeStep === 1 && step1Draft?.open) {
      const { kind, camId, masterSec, startMasterSec, endMasterSec } = e.detail || {};
      if (camId) step1Draft.cam = Math.max(1, Math.min(4, Number(camId)));
      if (kind === 'range' && step1Draft.mode === 'range') {
        if (Number.isFinite(startMasterSec)) step1Draft.startMasterSec = startMasterSec;
        if (Number.isFinite(endMasterSec)) step1Draft.endMasterSec = endMasterSec;
      } else if (Number.isFinite(masterSec)) {
        step1Draft.masterSec = masterSec;
      }
      ctx.fn.syncReanalyseCueBadgeDom(step1Draft);
      return;
    }

    const evDraft = store.evidenceDraft;
    if ((store.activeStep === 2 || evDraft?.videoEditor) && evDraft?.open) {
      const { kind, camId, masterSec, startMasterSec, endMasterSec } = e.detail || {};
      if (evDraft.type === 'range') {
        if (camId) evDraft.cam = Math.max(1, Math.min(4, Number(camId)));
        if (kind === 'range') {
          if (Number.isFinite(startMasterSec)) evDraft.startMasterSec = startMasterSec;
          if (Number.isFinite(endMasterSec)) evDraft.endMasterSec = endMasterSec;
        }
        syncStep2EvidenceBadgeDom(evDraft);
      } else {
        const activeM = getActiveDraftMomentItem(evDraft);
        if (activeM) {
          if (camId) activeM.cam = Math.max(1, Math.min(4, Number(camId)));
          if (Number.isFinite(masterSec)) activeM.masterSec = Math.max(0, Math.min(timing.durationSec, masterSec));
          evDraft.cam = activeM.cam;
          evDraft.masterSec = activeM.masterSec;
        }
        syncStep2EvidenceBadgeDom(evDraft, { activeLabelOnly: true });
        syncStep2EvidenceDraftToTimeline(evDraft, { jumpVideo: false });
      }
    }
  });

  ctx.fn.triggerStep2ToStep3 = triggerStep2ToStep3;
  ctx.fn.rerunStep2 = rerunStep2;
  ctx.fn.parseDraftSec = parseDraftSec;
  ctx.fn.syncStep2EvidenceDraftToTimeline = syncStep2EvidenceDraftToTimeline;
  ctx.fn.syncStep2EvidenceBadgeDom = syncStep2EvidenceBadgeDom;
  ctx.fn.openEvidenceEditor = openEvidenceEditor;
}
