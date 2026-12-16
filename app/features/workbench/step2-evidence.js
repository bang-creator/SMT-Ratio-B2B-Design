import { KNIA_CHART_CATALOG, getSimilarResolvedCases, scenarioLabel } from '../../data/knia-catalog.js';
import {
  bindZeroJumpTabStage,
  clampRatioUnit,
  esc,
  nowStamp,
  renderMiniSplitSvg,
  renderRingMeterHtml,
  renderSplitBarHtml,
} from '../../shared/formatters.js';
import { parseRatioInsuredPct } from '../../shared/ratio-math.js';
import {
  ICON_ARROW_RIGHT,
  ICON_CLOCK_SM,
  ICON_EDIT_SM,
  ICON_INFO_CIRCLE,
  ICON_PLUS,
  ICON_TRASH_SM,
} from '../../data/icons.js';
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

export function registerStep2Evidence(ctx) {
  const { bridge, getCaseSet, hideUxToast, logActivity, showUxToast, store } = ctx;
  let uiState = {
    caseId: null,
    pendingOverrideByFact: new Map(),
    expandedOverrideByFact: new Map(),
  };

  const resetUiStateIfCaseChanged = (caseId) => {
    if (uiState.caseId !== caseId) {
      uiState = {
        caseId,
        pendingOverrideByFact: new Map(),
        expandedOverrideByFact: new Map(),
      };
    }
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
      const stmtCount = Array.isArray(c.partyStatements) ? c.partyStatements.length : 0;
      const conflictCount = facts.filter((f) => f.hasConflict).length;
      return {
        caseId: c.id,
        scenario: chart.title,
        guidance,
        doneGroupLabel: `Extracted ${facts.length} case fact${facts.length === 1 ? '' : 's'} from ${stmtCount} statement${stmtCount === 1 ? '' : 's'} · ${label}`,
        runningPrefix: 'Cross-checking statements',
        liveAnnouncement: `${label} statement facts extracted`,
        steps: [
          {
            id: 's2-stmt-extract',
            tool: 'frame-detection',
            title: `Extracted ${facts.length} atomic fact${facts.length === 1 ? '' : 's'} from statements`,
            runningTitle: 'Extracting case facts from submitted statements',
            durationMs: 1800,
            summary: `${facts.length} facts`,
            proseOnly: true,
            thinkingSteps: [
              `Parsing ${stmtCount} submitted statement(s) into verifiable accident facts for ${label}...`,
              `Grouped ${facts.length} case fact(s) without fabricated video cues.`,
            ],
            output: {
              type: 'prose',
              text: `Extracted ${facts.length} statement-based case fact(s) under ${label}.${guidance ? ` Adjuster guidance applied: ${guidance}.` : ''}`,
            },
          },
          {
            id: 's2-stmt-crosscheck',
            tool: 'knia-engine',
            title: conflictCount > 0
              ? `Flagged ${conflictCount} conflicting account${conflictCount === 1 ? '' : 's'} for selection`
              : `Cross-checked party consistency for ${label}`,
            runningTitle: 'Cross-checking party accounts',
            durationMs: 1800,
            summary: conflictCount > 0 ? `${conflictCount} conflict` : 'Consistent',
            proseOnly: true,
            thinkingSteps: [
              'Comparing accounts across involved parties...',
              conflictCount > 0
                ? `Highlighted ${conflictCount} disputed topic(s) requiring adjuster selection before Step 3.`
                : 'No inter-party contradiction flagged.',
            ],
            output: {
              type: 'prose',
              text: conflictCount > 0
                ? `Flagged ${conflictCount} disputed topic(s) across party accounts so the adjuster can select the authoritative account prior to Step 3.`
                : `Consolidated ${facts.length} statement-based case fact(s) and precedents for ${label}.`,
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

  const renderRefSectionHtml = (c, chart, sectionTitle, items, kindPrefix) => {
    if (!items.length) return '';
    const expandedSet = getCaseSet(store.expandedRefByCase, c.id);
    return `
      <div class="ux-ref-group">
        <div class="ux-section-head">
          <h3 class="ux-title">${esc(sectionTitle)}</h3>
        </div>
        <div class="ux-ref-list">
          ${items.map((ref, idx) => {
            const refKey = `${chart.code}:${kindPrefix}:${ref.id || idx}`;
            const isOpen = expandedSet.has(refKey);
            const simPct = Math.round((ref.similarity || 0) * 100);
            return `
              <div class="ux-ref-card" data-expanded="${isOpen}">
                <button type="button" class="ux-ref-card__head" data-ux-ref-toggle="${esc(refKey)}" aria-expanded="${isOpen}">
                  <span class="ux-ref-card__main">
                    <span class="ux-ref-card__title">${esc(ref.title)}</span>
                    <span class="ux-ref-card__sub">
                      <span class="ux-ref-card__id ux-num">${esc(ref.id)}</span>
                      <span class="ux-ref-card__dot" aria-hidden="true">·</span>
                      <span class="ux-ref-card__meta">${esc(ref.authority || 'Committee')} · ${esc(ref.date || '2024')}</span>
                    </span>
                  </span>
                  <span class="ux-ref-card__aside">
                    <span class="ux-metric-meter">${renderRingMeterHtml(simPct, { tone: simPct >= 75 ? 'success' : simPct >= 45 ? 'warning' : 'neutral', size: 'sm' })}<span class="ux-metric-meter__val ux-num">${simPct}%</span></span>
                    <svg class="ux-ref-card__chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M6 8.99993L12 14.9999L18 8.99988" stroke="currentColor" stroke-width="1.5" stroke-miterlimit="16"/>
                    </svg>
                  </span>
                </button>
                <div class="ux-collapse" data-open="${isOpen}" ${isOpen ? '' : 'inert'}>
                  <div class="ux-collapse__inner">
                    <div class="ux-ref-card__detail">
                      <div class="ux-meta-strip ux-meta-strip--3">
                        <div class="ux-meta-item">
                          <span class="ux-meta-item__label">Base ratio</span>
                          <span class="ux-meta-item__val ux-ratio-chip">${renderMiniSplitSvg(parseRatioInsuredPct(ref.baseRatio || chart.baseRatio, chart.insuredFault))}<span class="ux-num">${esc(ref.baseRatio || chart.baseRatio)}</span></span>
                        </div>
                        <div class="ux-meta-item">
                          <span class="ux-meta-item__label">Authority</span>
                          <span class="ux-meta-item__val">${esc(ref.authority || 'Committee')} · ${esc(ref.date || '2024')}</span>
                        </div>
                        <div class="ux-meta-item">
                          <span class="ux-meta-item__label">Awarded ratio</span>
                          <span class="ux-meta-item__val ux-ratio-chip">${renderMiniSplitSvg(parseRatioInsuredPct(ref.rulingRatio || chart.baseRatio, chart.insuredFault))}<span class="ux-num">${esc(ref.rulingRatio || chart.baseRatio)}</span></span>
                        </div>
                      </div>
                      <div class="ux-ref-card__rows">
                        <div class="ux-ref-card__row">
                          <span class="ux-ref-card__kicker">Modifiers applied</span>
                          <p class="ux-ref-card__prose">${esc(ref.modifier || 'None (0%)')}</p>
                        </div>
                        <div class="ux-ref-card__row">
                          <span class="ux-ref-card__kicker">Ruling</span>
                          <p class="ux-ref-card__prose">${esc(ref.summary)}</p>
                        </div>
                        <div class="ux-ref-card__row">
                          <span class="ux-ref-card__kicker">Facts</span>
                          <p class="ux-ref-card__prose">${esc(ref.facts || ref.title)}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  };

  const renderStep2Body = (c, chart, animateReveal = false) => {
    if (!ctx.fn.step2BodyEl) return;
    const primaryScrollEl = document.querySelector('.ds-detail-workspace--primary');
    const prevScrollTop = (!animateReveal && primaryScrollEl && ctx.fn.step2BodyEl.children.length > 0)
      ? primaryScrollEl.scrollTop
      : null;
    ctx.fn.step2BodyEl.hidden = false;
    resetUiStateIfCaseChanged(c.id);

    const hasReport = c.versions.length > 0;
    const latest = hasReport ? c.versions[c.versions.length - 1] : null;
    const nextVer = `v${c.versions.length + 1}`;
    const chartChanged = Boolean(latest && latest.chartCode !== chart.code);
    if (store.step2SubTab === 'factors') store.step2SubTab = 'references';

    const facts = buildCaseFacts(c, chart);
    const hasVid = caseHasVideo(c);
    const selectedFacts = facts.filter((f) => isFactSelected(c, chart.code, f));
    const unmatchedCount = facts.filter((f) => f.hasConflict || f.status === 'unmatched').length;
    const videoEvList = getVideoEvidenceList(c, chart);
    const similarCases = getSimilarResolvedCases(chart);
    const expandedRefSet = getCaseSet(store.expandedRefByCase, c.id);
    const disputes = chart.disputes || [];
    const precedents = chart.precedents || [];
    const allRefsCount = disputes.length + precedents.length;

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
              const mMaster = Number.isFinite(m.masterSec) ? m.masterSec : (ctx.fn.parseTimeSec(m.time || ev.time) + 2.6);
              const mCam = ctx.fn.getCamShortName(m.cam || ev.cam || 1);
              const mLabel = `${mCam} · ${ctx.fn.formatMasterShort(mMaster)}`;
              const pillKey = `${evKey}:m${mIdx}`;
              const isPillActive = !store.activeTimelineRange && store.activeConditionTarget?.key === pillKey;
              return `<button type="button" class="ux-ev-tag" data-ux-ev-moment-jump="${esc(evId)}" data-ux-ev-moment-idx="${mIdx}" data-ux-ev-tag-key="${esc(pillKey)}" data-active="${isPillActive}" aria-label="Jump to ${esc(mLabel)}">${ICON_CLOCK_SM}<span class="ux-num">${esc(mLabel)}</span></button>`;
            }).join('')}
          </div>
        ` : '')}
        ${hasMultiMoments ? ctx.fn.renderEvidenceKeyframeStackHtml(c, chart, ev, idx) : ''}
      `;
    };

    const renderSourceRowHtml = (src, evIdx = 0, { hideVideoConf = false, fact = null } = {}) => {
      if (src.kind === 'video') {
        const showConf = !hideVideoConf && typeof src.conf === 'number';
        const canEditVideo = Boolean(!c.isClosed && src.videoEv);
        return `
          <div class="ux-fact-source ux-fact-source--video">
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
        const canModifyManual = Boolean(!c.isClosed && fact?.manual);
        return `
          <div class="ux-fact-source ux-fact-source--manual">
            <div class="ux-fact-source__head">
              <span class="ux-fact-source__kicker">
                <span class="ux-fact-source__dot" data-party="adjuster" aria-hidden="true"></span>
                <span class="ux-fact-source__title">${esc(src.title || 'Manual note')}</span>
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
      return `
        <div class="ux-fact-source ux-fact-source--statement" data-party="${esc(src.party || 'insured')}">
          <div class="ux-fact-source__head">
            <span class="ux-fact-source__kicker">
              <span class="ux-fact-source__dot" data-party="${esc(src.party || 'insured')}" aria-hidden="true"></span>
              <span class="ux-fact-source__title">${esc(src.title || src.roleLabel)}</span>
              <ds-badge pill tone="default" class="ux-fact-source__party-badge">${esc(src.roleLabel)}</ds-badge>
            </span>
            ${!c.isClosed ? `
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
        const hasReasonText = Boolean(String(draftReason || '').trim());
        return `
          <div class="ux-fact-override-box" data-ux-fact-override-box="${esc(fact.id)}">
            <span class="ux-fact-override-box__kicker">${ICON_INFO_CIRCLE}<span>Basis required to override video</span></span>
            <ds-textarea rows="2" autogrow placeholder="Record source and reason..." data-ux-fact-override-reason="${esc(fact.id)}" value="${esc(draftReason || '')}"></ds-textarea>
            <div class="ux-fact-override-box__foot">
              <div class="ux-fact-override-box__actions">
                <ds-button variant="secondary" size="sm" data-ux-fact-override-cancel="${esc(fact.id)}">Cancel</ds-button>
                <ds-button variant="primary" size="sm" data-ux-fact-override-confirm="${esc(fact.id)}" data-opt-id="${esc(opt.id)}" ${hasReasonText ? '' : 'disabled'}>Confirm choice</ds-button>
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
              ${c.isClosed ? '' : `<ds-button variant="ghost" size="xs" data-ux-fact-edit-basis="${esc(fact.id)}" data-opt-id="${esc(opt.id)}">Edit</ds-button>`}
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
      const pending = uiState.pendingOverrideByFact.get(factKey) || null;
      const resolution = getFactResolution(c, chart.code, fact.id);
      const activeOption = getFactActiveOption(c, chart.code, fact);
      const isSelected = isFactSelected(c, chart.code, fact);
      const needsResolve = fact.hasConflict;
      const gated = fact.hasConflict && !isResolved;
      const evIdx = fact.rawVideoEv
        ? Math.max(0, videoEvList.findIndex((x) => x.id === fact.rawVideoEv.id))
        : factIdx;

      // Header status badge: Matched (green), Unmatched (yellow — stays Unmatched regardless of chosen option), Unknown (default)
      let statusBadgeHtml = '';
      if (fact.hasConflict || fact.status === 'unmatched') {
        statusBadgeHtml = '<ds-badge pill tone="yellow">Unmatched</ds-badge>';
      } else if (fact.status === 'matched') {
        statusBadgeHtml = '<ds-badge pill tone="green">Matched</ds-badge>';
      } else if (fact.status === 'unknown') {
        statusBadgeHtml = '<ds-badge pill tone="default">Unknown</ds-badge>';
      }

      // Header AI confidence ring: shown on AI-extracted facts (matched, unmatched, or unknown), ordered before status badge
      const headerConf = !fact.manual
        ? (typeof fact.conf === 'number' ? fact.conf : (typeof activeOption?.conf === 'number' ? activeOption.conf : null))
        : null;
      const showHeaderConf = typeof headerConf === 'number';
      const headerConfHtml = showHeaderConf
        ? `<span class="ux-metric-meter">${renderRingMeterHtml(headerConf, { tone: headerConf >= 90 ? 'success' : headerConf >= 75 ? 'warning' : 'danger', size: 'sm' })}<span class="ux-metric-meter__val ux-num">${esc(headerConf)}%</span></span>`
        : '';

      let bodyHtml = '';
      if (fact.hasConflict) {
        const currentPickId = pending?.optionId || resolution?.optionId || '';
        bodyHtml = `
          <div class="ux-fact-resolve">
            <div class="ux-fact-resolve__bar" data-ux-fact-prompt-bar${gated ? '' : ' hidden'}>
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
                        <ds-radio value="${esc(opt.id)}" data-ux-fact-radio="${esc(fact.id)}" data-opt-id="${esc(opt.id)}" ${isPicked ? 'checked' : ''} ${c.isClosed ? 'disabled' : ''} aria-label="${esc(opt.label)}"></ds-radio>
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
          </div>
        `;
      } else {
        const chosen = activeOption || fact.options[0];
        const sources = chosen?.sources || [];
        const hasPrimaryVideo = sources.some((s) => s.kind === 'video');
        const primaryVideoSrc = hasPrimaryVideo ? sources.find((s) => s.kind === 'video') : null;
        const secondarySources = hasPrimaryVideo ? sources.filter((s) => s.kind !== 'video') : sources;

        const allSources = primaryVideoSrc ? [primaryVideoSrc, ...secondarySources] : sources;

        bodyHtml = `
          <div class="ux-fact-body">
            ${allSources.length ? `
              <div class="ux-fact-source-list">
                ${allSources.map((src) => renderSourceRowHtml(src, evIdx, { fact, hideVideoConf: showHeaderConf })).join('')}
              </div>
            ` : ''}
            ${fact.status === 'unknown' && fact.unknownNote ? `
              <p class="ux-fact-unknown-note">${ICON_INFO_CIRCLE}<span>${esc(fact.unknownNote)}</span></p>
            ` : ''}
            ${fact.manual && fact.crossCheckNote ? `
              <p class="ux-fact-crosscheck-note">${ICON_INFO_CIRCLE}<span>${esc(fact.crossCheckNote)}</span></p>
            ` : ''}
          </div>
        `;
      }

      const defaultExpanded = Boolean(fact.hasConflict);
      const isExpanded = uiState.expandedOverrideByFact.has(factKey)
        ? Boolean(uiState.expandedOverrideByFact.get(factKey))
        : defaultExpanded;

      return `
        <div class="ux-ev-item ux-fact-card" data-ux-fact-id="${esc(fact.id)}" data-ux-ev-item-key="${fact.rawVideoEv ? esc(ctx.fn.getEvidenceTagKey(chart, fact.rawVideoEv, evIdx)) : ''}" data-selected="${isSelected}" data-gated="${gated}" data-needs-resolve="${needsResolve}" data-expanded="${isExpanded}">
          <div class="ux-ev-item__head">
            <span class="ux-ev-item__main">
              <ds-checkbox class="ux-ev-item__check" data-ux-fact-toggle="${esc(fact.id)}" data-gated="${gated}" ${isSelected ? 'checked' : ''} ${c.isClosed ? 'disabled' : ''} aria-label="Include ${esc(fact.title)}"></ds-checkbox>
              <span class="ux-ev-item__title">${esc(fact.title)}</span>
              ${fact.manual ? '<ds-badge pill tone="default">Manual</ds-badge>' : ''}
            </span>
            <span class="ux-ev-item__actions">
              ${headerConfHtml}
              ${statusBadgeHtml}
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

    const renderCaseFactsListHtml = () => {
      if (facts.length === 0) {
        return '<p class="ux-subtitle">No case facts extracted yet. Add party statements or add an observation manually.</p>';
      }
      return `
        <div class="ux-ev-list">
          ${facts.map((fact, idx) => renderFactCardHtml(fact, idx)).join('')}
        </div>
      `;
    };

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
        <section class="ux-heading-block ux-heading-block--s2" aria-label="Scenario conclusion to corroborate">
          <div class="ux-heading-block__head">
            <span class="ux-heading-block__kicker ux-num">${esc(scenarioLabel(chart))} · ${esc(chart.title)}</span>
          </div>
          <div class="ux-heading-block__hero">
            <div class="ux-heading-block__thumb" data-ux-s2-sim-stage>
              ${ctx.fn.buildScenarioSimulationSvg(chart, { animated: true })}
              <ds-button variant="ghost" size="xs" icon-only class="ux-heading-block__replay" data-ux-s2-replay-sim aria-label="Replay simulation" title="Replay">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
                </svg>
              </ds-button>
            </div>
            <div class="ux-heading-block__summary">
              <div class="ux-split-header">
                <div class="ux-split-side">
                  <span class="ux-split-side__num">${esc(chart.insuredFault)}%</span>
                </div>
                <div class="ux-split-side ux-split-side--right">
                  <span class="ux-split-side__num">${esc(chart.counterpartyFault)}%</span>
                </div>
              </div>
              ${renderSplitBarHtml({ cls: 'ux-as-split-track' })}
              <div class="ux-heading-block__parties">
                <span class="ux-heading-block__party">
                  <span class="ux-as-dot ux-as-dot--a" aria-hidden="true"></span>
                  <span class="ux-heading-block__party-key">A</span>
                  <span>${esc(chart.partyARole || 'Insured')}</span>
                </span>
                <span class="ux-heading-block__party">
                  <span class="ux-heading-block__party-key">B</span>
                  <span>${esc(chart.partyBRole || 'Counterparty')}</span>
                  <span class="ux-as-dot ux-as-dot--b" aria-hidden="true"></span>
                </span>
              </div>
            </div>
          </div>
        </section>

        <section class="ux-info-canvas" aria-label="Case facts and corroboration">
          <ds-tabs class="ux-s2-tabs" data-ux-s2-tabs value="${esc(store.step2SubTab)}" label="Corroboration sections">
            <ds-tab slot="tab" value="supporting">Case facts <ds-badge pill tone="default" class="ux-num" data-ux-s2-ev-count>${selectedFacts.length}</ds-badge></ds-tab>
            <ds-tab slot="tab" value="references">Matching cases <ds-badge pill tone="default" class="ux-num">${similarCases.length}</ds-badge></ds-tab>
            <ds-tab slot="tab" value="precedents">Legal rulings <ds-badge pill tone="default" class="ux-num">${allRefsCount}</ds-badge></ds-tab>

            <ds-tab-panel id="ux-s2-panel-supporting" class="ux-tabpanel" value="supporting">
              <div class="ux-s2-ev-section">
                <div class="ux-s2-ev-toolbar">
                  <div class="ux-s2-stmt-head__info">
                    ${unmatchedCount > 0 ? `<div class="ux-s2-stmt-head__top"><ds-badge pill tone="yellow" class="ux-num" data-ux-s2-conflict-count>${unmatchedCount} unmatch</ds-badge></div>` : ''}
                  </div>
                  <div class="ux-s2-stmt-head__actions">
                    <ds-button variant="secondary" data-ux-s2-add-evidence ${c.isClosed ? 'disabled' : ''}>${ICON_PLUS}<span>Add evidence</span></ds-button>
                  </div>
                </div>
                ${renderCaseFactsListHtml()}
              </div>
            </ds-tab-panel>

            <ds-tab-panel id="ux-s2-panel-references" class="ux-tabpanel" value="references">
              ${similarCases.length === 0 ? '<p class="ux-subtitle">No matching settled cases yet</p>' : `
                <div class="ux-ref-group">
                  <div class="ux-section-head">
                    <h3 class="ux-title">Corroborating settled cases</h3>
                  </div>
                  <div class="ux-ref-list">
                    ${similarCases.map((rc, idx) => {
                      const refKey = `${chart.code}:resolved:${rc.caseId || idx}`;
                      const isOpen = expandedRefSet.has(refKey);
                      const simPct = Math.round((rc.similarity || 0) * 100);
                      return `
                        <div class="ux-ref-card" data-expanded="${isOpen}">
                          <button type="button" class="ux-ref-card__head" data-ux-ref-toggle="${esc(refKey)}" aria-expanded="${isOpen}">
                            <span class="ux-ref-card__main">
                              <span class="ux-ref-card__title">${esc(rc.title)}</span>
                              <span class="ux-ref-card__sub">
                                <span class="ux-ref-card__id ux-num">${esc(rc.caseId)}</span>
                                <span class="ux-ref-card__dot" aria-hidden="true">·</span>
                                <span class="ux-ref-card__meta">${esc(rc.disposition)} · ${esc(rc.resolvedDate)}</span>
                              </span>
                            </span>
                            <span class="ux-ref-card__aside">
                              <span class="ux-metric-meter">${renderRingMeterHtml(simPct, { tone: simPct >= 85 ? 'success' : simPct >= 65 ? 'warning' : 'neutral', size: 'sm' })}<span class="ux-metric-meter__val ux-num">${simPct}%</span></span>
                              <svg class="ux-ref-card__chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                <path d="M6 8.99993L12 14.9999L18 8.99988" stroke="currentColor" stroke-width="1.5" stroke-miterlimit="16"/>
                              </svg>
                            </span>
                          </button>
                          <div class="ux-collapse" data-open="${isOpen}" ${isOpen ? '' : 'inert'}>
                            <div class="ux-collapse__inner">
                              <div class="ux-ref-card__detail">
                                <div class="ux-meta-strip ux-meta-strip--3">
                                  <div class="ux-meta-item">
                                    <span class="ux-meta-item__label">Base ratio</span>
                                    <span class="ux-meta-item__val ux-ratio-chip">${renderMiniSplitSvg(parseRatioInsuredPct(rc.baseRatio, chart.insuredFault))}<span class="ux-num">${esc(rc.baseRatio)}</span></span>
                                  </div>
                                  <div class="ux-meta-item">
                                    <span class="ux-meta-item__label">Disposition</span>
                                    <span class="ux-meta-item__val">${esc(rc.disposition)} · ${esc(rc.resolvedDate)}</span>
                                  </div>
                                  <div class="ux-meta-item">
                                    <span class="ux-meta-item__label">Final ratio</span>
                                    <span class="ux-meta-item__val ux-ratio-chip">${renderMiniSplitSvg(parseRatioInsuredPct(rc.settledRatio, chart.insuredFault))}<span class="ux-num">${esc(rc.settledRatio)}</span></span>
                                  </div>
                                </div>
                                <div class="ux-ref-card__rows">
                                  <div class="ux-ref-card__row">
                                    <span class="ux-ref-card__kicker">Modifiers applied</span>
                                    <p class="ux-ref-card__prose">${esc(rc.appliedModifiers)}</p>
                                  </div>
                                  <div class="ux-ref-card__row">
                                    <span class="ux-ref-card__kicker">Resolution</span>
                                    <p class="ux-ref-card__prose">${esc(rc.summary)}</p>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              `}
            </ds-tab-panel>

            <ds-tab-panel id="ux-s2-panel-precedents" class="ux-tabpanel" value="precedents">
              ${allRefsCount === 0 ? '<p class="ux-subtitle">No dispute decisions or court precedents linked</p>' : `
                <div class="ux-ref-stack">
                  ${renderRefSectionHtml(c, chart, 'Supporting dispute decisions', disputes, 'dispute')}
                  ${renderRefSectionHtml(c, chart, 'Supporting court precedents', precedents, 'court')}
                </div>
              `}
            </ds-tab-panel>
          </ds-tabs>
        </section>
      </div>
    `;

    ctx.fn.step2BodyEl.querySelector('.ux-heading-block--s2 .ux-as-split-track')?.style.setProperty('--ratio-a', String(clampRatioUnit(chart.insuredFault)));
    ctx.fn.mountScenarioSimulations(ctx.fn.step2BodyEl);

    const s2TabsEl = ctx.fn.step2BodyEl.querySelector('[data-ux-s2-tabs]');
    bindZeroJumpTabStage({
      tabsEl: s2TabsEl,
      stageEl: s2TabsEl,
      scrollEl: document.querySelector('.ds-detail-workspace--primary'),
    });

    ctx.fn.step2BodyEl.querySelector('[data-ux-s2-replay-sim]')?.addEventListener('click', () => {
      const svg = ctx.fn.step2BodyEl.querySelector('[data-ux-s2-sim-stage] svg');
      if (svg) ctx.fn.playScenarioSimulation(svg, { force: true });
    });

    ctx.fn.step2BodyEl.querySelector('[data-ux-s2-sim-stage]')?.addEventListener('click', (e) => {
      if (e.target.closest('[data-ux-s2-replay-sim]')) return;
      const svg = ctx.fn.step2BodyEl.querySelector('[data-ux-s2-sim-stage] svg');
      if (svg) ctx.fn.playScenarioSimulation(svg, { force: true });
    });

    ctx.fn.step2BodyEl.querySelector('[data-ux-s2-add-evidence]')?.addEventListener('click', () => ctx.fn.openEvidenceEditor(c, chart, null));

    s2TabsEl?.addEventListener('ds-change', (e) => {
      if (e.target !== s2TabsEl) return;
      if (e.detail?.value) {
        store.step2SubTab = e.detail.value;
      }
    });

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

    const supportingPanel = ctx.fn.step2BodyEl.querySelector('#ux-s2-panel-supporting');

    const bindOptionExtraEvents = (scopeEl, fact) => {
      if (!scopeEl) return;
      scopeEl.querySelectorAll('[data-ux-fact-override-reason]').forEach((taEl) => {
        const factId = taEl.dataset.uxFactOverrideReason;
        const factKey = `${chart.code}:${factId}`;
        const syncReason = (val) => {
          const entry = uiState.pendingOverrideByFact.get(factKey);
          if (entry) entry.reason = String(val ?? '');
          const confirmBtn = scopeEl.querySelector(`[data-ux-fact-override-confirm="${CSS.escape(factId)}"]`);
          if (confirmBtn) confirmBtn.disabled = !String(val ?? '').trim();
        };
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
          if (c.isClosed) return;
          const factId = btn.dataset.uxFactOverrideConfirm;
          const optId = btn.dataset.optId;
          const targetFact = fact || facts.find((f) => String(f.id) === String(factId));
          const opt = targetFact?.options?.find((o) => String(o.id) === String(optId));
          if (!targetFact || !opt) return;
          const taEl = scopeEl.querySelector(`[data-ux-fact-override-reason="${CSS.escape(factId)}"]`);
          const reason = String(taEl?.value ?? uiState.pendingOverrideByFact.get(`${chart.code}:${factId}`)?.reason ?? '').trim();
          if (!reason) {
            taEl?.focus?.();
            return;
          }
          resolveAndSelectFactOption(targetFact, opt, reason);
        });
      });

      scopeEl.querySelectorAll('[data-ux-fact-edit-basis]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (c.isClosed) return;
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
      const pending = uiState.pendingOverrideByFact.get(factKey) || null;
      const resolution = getFactResolution(c, chart.code, fact.id);
      const isSelected = isFactSelected(c, chart.code, fact);
      const gated = fact.hasConflict && !isResolved;
      const currentPickId = pending?.optionId || resolution?.optionId || '';

      cardEl.dataset.selected = String(isSelected);
      cardEl.dataset.gated = String(gated);
      const chkEl = cardEl.querySelector(`[data-ux-fact-toggle="${CSS.escape(String(fact.id))}"]`);
      if (chkEl) {
        chkEl.checked = isSelected;
        chkEl.dataset.gated = String(gated);
      }
      const promptBar = cardEl.querySelector('[data-ux-fact-prompt-bar]');
      if (promptBar) promptBar.hidden = !gated;

      for (const opt of fact.options || []) {
        const isPicked = currentPickId === opt.id;
        const optEl = cardEl.querySelector(`.ux-fact-option[data-ux-fact-option="${CSS.escape(String(opt.id))}"]`);
        if (optEl) {
          optEl.dataset.selected = String(isPicked);
          const radioEl = optEl.querySelector('[data-ux-fact-radio]');
          if (radioEl && Boolean(radioEl.checked) !== isPicked) {
            radioEl.checked = isPicked;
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

      if (focusOverride) {
        requestAnimationFrame(() => {
          cardEl.querySelector(`[data-ux-fact-override-reason="${CSS.escape(String(fact.id))}"]`)?.focus?.({ preventScroll: true });
        });
      }
    };

    const resolveAndSelectFactOption = (fact, opt, reasonText = '') => {
      const factKey = `${chart.code}:${fact.id}`;
      setFactResolution(c, chart.code, fact.id, {
        optionId: opt.id,
        reason: reasonText,
        overridesVideo: Boolean(opt.overridesVideo),
        resolvedAt: nowStamp(),
      });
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
        inp.addEventListener('change', () => {
          if (c.isClosed) return;
          const factId = inp.dataset.uxFactToggle;
          const fact = facts.find((f) => String(f.id) === String(factId));
          if (!fact) return;
          const cardEl = inp.closest('.ux-fact-card');

          if (fact.hasConflict && !isFactResolved(c, chart.code, fact)) {
            inp.checked = false;
            if (cardEl) {
              delete cardEl.dataset.gateWarn;
              void cardEl.offsetWidth;
              cardEl.dataset.gateWarn = 'true';
              cardEl.querySelector('ds-radio')?.focus?.();
            }
            return;
          }

          const nextSelected = Boolean(inp.checked);
          if (!c.selectedFactMap) c.selectedFactMap = {};
          c.selectedFactMap[`${chart.code}:${fact.id}`] = nextSelected;
          c.step3AnalysedKey = null;
          if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;

          if (!nextSelected) {
            clearFactVideoHighlight(fact);
            logActivity(c.id, 'ANALYSIS', `Excluded case fact: ${fact.title}`, 'Adjuster');
          } else {
            logActivity(c.id, 'ANALYSIS', `Included case fact: ${fact.title}`, 'Adjuster');
          }

          if (cardEl) cardEl.dataset.selected = String(nextSelected);
          const nextSelectedCount = facts.filter((f) => isFactSelected(c, chart.code, f)).length;
          const tabCountBadge = ctx.fn.step2BodyEl.querySelector('[data-ux-s2-ev-count]');
          if (tabCountBadge) tabCountBadge.textContent = String(nextSelectedCount);
          ctx.fn.renderVideoTimeline(c);
          ctx.fn.renderFloatBar(c);
        });
      });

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

      const pickOption = (factId, optId) => {
        if (c.isClosed) return;
        const fact = facts.find((f) => String(f.id) === String(factId));
        const opt = fact?.options?.find((o) => String(o.id) === String(optId));
        if (!fact || !opt) return;
        const factKey = `${chart.code}:${fact.id}`;
        const prevPending = uiState.pendingOverrideByFact.get(factKey);
        const prevRes = getFactResolution(c, chart.code, fact.id);

        if (opt.overridesVideo) {
          if (prevPending?.optionId === opt.id) return;
          const seedReason = prevRes?.optionId === opt.id ? prevRes.reason : '';
          uiState.pendingOverrideByFact.set(factKey, { optionId: opt.id, reason: seedReason });
          syncConflictCardInPlace(fact, { focusOverride: true });
          return;
        }

        if (prevRes?.optionId === opt.id && !prevPending) return;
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
          if (c.isClosed) return;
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
          if (c.isClosed) return;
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

    const toggleRefCardInPlace = (btn, setObj, key) => {
      const cardEl = btn.closest('.ux-ref-card');
      const collapseEl = cardEl?.querySelector(':scope > .ux-collapse');
      const expanded = !(cardEl?.dataset.expanded === 'true');
      if (key) {
        if (expanded) setObj.add(key);
        else setObj.delete(key);
      }
      if (cardEl) cardEl.dataset.expanded = String(expanded);
      btn.setAttribute('aria-expanded', String(expanded));
      if (collapseEl) {
        collapseEl.dataset.open = String(expanded);
        collapseEl.inert = !expanded;
      }
    };

    ctx.fn.step2BodyEl.querySelectorAll('[data-ux-ref-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        toggleRefCardInPlace(btn, expandedRefSet, btn.dataset.uxRefToggle);
      });
    });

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
    const chart = KNIA_CHART_CATALOG.find((x) => x.code === (c.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
    if (ctx.fn.step2WrapEl) ctx.fn.step2WrapEl.hidden = false;

    if (c.evidenceAnalysedChart !== chart.code || forceRun) {
      const targetKey = `${c.id}:${chart.code}:live:${forceRun ? Date.now() : 'init'}`;
      if (ctx.fn.step2AnalysingEl?.dataset.renderedKey === targetKey && !forceRun) return;
      if (ctx.fn.step2AnalysingEl) ctx.fn.step2AnalysingEl.dataset.renderedKey = targetKey;
      if (ctx.fn.step2BodyEl) {
        ctx.fn.step2BodyEl.innerHTML = '';
        ctx.fn.step2BodyEl.hidden = true;
      }
      ctx.fn.runningStepState[2] = true;
      ctx.fn.renderFloatBar(c);
      ctx.fn.renderVideoTimeline(c);
      bridge.startStep2Analysis?.(buildStep2AnalysisRecord(c, chart), {
        instantCollapsed: false,
        overlayPlan: caseHasVideo(c)
          ? buildStep2OverlayPlan(c, chart, getVideoEvidenceList(c, chart), getSimilarResolvedCases(chart))
          : null,
        onRerun: (guidance) => ctx.fn.rerunStep2(c, chart, guidance),
        rerunDisabled: Boolean(c.isClosed),
        onComplete: () => {
          ctx.fn.runningStepState[2] = false;
          c.evidenceAnalysedChart = chart.code;
          if (ctx.fn.step2AnalysingEl) ctx.fn.step2AnalysingEl.dataset.renderedKey = `${c.id}:${chart.code}:done`;
          renderStep2Body(c, chart, true);
          ctx.fn.renderVideoTimeline(c);
          ctx.fn.renderFloatBar(c);
        },
      });
      return;
    }

    ctx.fn.runningStepState[2] = false;
    const doneKey = `${c.id}:${chart.code}:done`;
    if (ctx.fn.step2AnalysingEl && ctx.fn.step2AnalysingEl.dataset.renderedKey !== doneKey) {
      ctx.fn.step2AnalysingEl.dataset.renderedKey = doneKey;
      bridge.startStep2Analysis?.(buildStep2AnalysisRecord(c, chart), {
        instantCollapsed: true,
        onRerun: (guidance) => ctx.fn.rerunStep2(c, chart, guidance),
        rerunDisabled: Boolean(c.isClosed),
      });
    }
    renderStep2Body(c, chart, false);
    ctx.fn.renderFloatBar(c);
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
