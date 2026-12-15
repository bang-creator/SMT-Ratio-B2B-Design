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
  ICON_ALERT_TRIANGLE,
  ICON_ARROW_RIGHT,
  ICON_CHECK,
  ICON_CLOCK_SM,
  ICON_EDIT_SM,
  ICON_INFO_CIRCLE,
  ICON_PLUS,
  ICON_TRASH_SM,
} from '../../data/icons.js';
import { PARTY_STATEMENT_ROLES } from '../../data/constants.js';
import {
  getPartyRoleLabel,
  getStatementStatusMeta,
  normalizePartyStatements,
  serializePartyStatements,
  statementSignature,
  syncCaseStatementContexts,
} from '../../shared/party-statements.js';
import { buildStep2OverlayPlan } from '../analysing/video-overlay.js';

export function registerStep2Evidence(ctx) {
  const { bridge, getCaseSet, hideUxToast, logActivity, showUxToast, store } = ctx;
  let stmtUiState = { caseId: null, editingId: null, bulkDraft: null };

  const formatEvidenceCue = (ev) => {
    if (!ev) return '0:12.4';
    if (ev.type === 'range') {
      const s = String(ev.startTime || '00:10.0').replace(/^00:/, '');
      const e = String(ev.endTime || '00:12.0').replace(/^00:/, '');
      return `0:${s}–0:${e}`;
    }
    return `0:${String(ev.time || '00:12.4').replace(/^00:/, '')}`;
  };

  const toStepOutputItems = (ev) => (
    ev.type === 'range' && Array.isArray(ev.keyframes) && ev.keyframes.length
      ? ev.keyframes.map((kf) => ({
          lead: `0:${String(kf.time || '').replace(/^00:/, '')}`,
          title: `${kf.label} · ${kf.hud}`,
          tag: `Cam ${kf.cam}`,
        }))
      : [{ lead: formatEvidenceCue(ev), title: ev.supportText, tag: `Cam ${ev.cam}` }]
  );

  const buildStep2AnalysisRecord = (c, chart) => {
    const label = scenarioLabel(chart);
    const evList = getEvidenceList(c, chart);
    const guidance = String(c?.rerunGuidance?.[2] || '').trim();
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
      doneGroupLabel: `Corroborated ${evList.length} proof items · ${label}`,
      runningPrefix: 'Corroborating proof step',
      liveAnnouncement: `${label} supporting proof corroborated`,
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
          title: `Reinforced ${ev1.title} (${formatEvidenceCue(ev1)})`,
          runningTitle: `Corroborating ${ev1.title.toLowerCase()}`,
          durationMs: 2400,
          summary: `${ev1.conf}% conf`,
          proseOnly: true,
          thinkingSteps: [
            `Cross-checking trajectory continuity across Cam ${ev1.cam} (${formatEvidenceCue(ev1)}) for ${chart.partyARole} vs ${chart.partyBRole}...`,
            `${ev1.supportText} Finding reinforced at ${ev1.conf}% confidence.`,
          ],
          output: {
            type: 'prose',
            text: `Corroborated ${ev1.title} on Cam ${ev1.cam} at ${formatEvidenceCue(ev1)} (${ev1.conf}% confidence). ${ev1.supportText}`,
          },
        },
        {
          id: 's2-impact-corroboration',
          tool: 'knia-engine',
          title: `Strengthened ${label} fault finding (${chart.baseRatio})`,
          runningTitle: `Consolidating ${label} proof & legal precedents`,
          durationMs: 2200,
          summary: `${avgConf}% avg`,
          proseOnly: true,
          thinkingSteps: [
            `Aligning ${evList.length || 3} proof cues, matching cases, and rulings with ${label} (${chart.baseRatio})...`,
            `${ev2.supportText} Corroboration package ready (${avgConf}% mean confidence).`,
          ],
          output: {
            type: 'prose',
            text: `Consolidated ${evList.length} verified proof items supporting ${label} (${chart.baseRatio}) at ${avgConf}% average confidence. ${ev2.supportText}`,
          },
        },
      ],
    };
  };

  const getEvidenceList = (c, chart) => {
    const overrides = c?.evidenceOverridesByChart?.[chart?.code] || {};
    const boost = Math.min(6, Math.max(0, Number(c?.guidanceBoostByStep?.[2]) || 0));
    const applyBoost = (ev) => {
      const merged = overrides[ev.id] ? { ...ev, ...overrides[ev.id] } : { ...ev };
      if (!merged.manual && typeof merged.conf === 'number' && boost > 0) {
        merged.conf = Math.min(99, merged.conf + boost);
      }
      return merged;
    };
    const templateItems = (chart?.evidenceTemplate || []).map(applyBoost);
    const customItems = (c?.customEvidenceByChart?.[chart?.code] || []).map((ev) => ({ ...ev }));
    return [...templateItems, ...customItems];
  };

  const isEvidenceSelected = (c, chartCode, evId) => {
    const key = `${chartCode}:${evId}`;
    return c?.selectedEvidenceMap?.[key] !== false;
  };

  const getSelectedEvidenceList = (c, chart) =>
    getEvidenceList(c, chart).filter((ev, idx) => isEvidenceSelected(c, chart.code, ev.id || idx));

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
    ctx.fn.step2BodyEl.hidden = false;
    const hasReport = c.versions.length > 0;
    const latest = hasReport ? c.versions[c.versions.length - 1] : null;
    const nextVer = `v${c.versions.length + 1}`;
    const chartChanged = Boolean(latest && latest.chartCode !== chart.code);
    if (store.step2SubTab === 'factors') store.step2SubTab = 'references';
    if (stmtUiState.caseId !== c.id) {
      stmtUiState = { caseId: c.id, editingId: null, bulkDraft: null };
    }
    const evList = getEvidenceList(c, chart);
    const selectedList = getSelectedEvidenceList(c, chart);
    const statements = normalizePartyStatements(c.partyStatements);
    const similarCases = getSimilarResolvedCases(chart);
    const expandedRefSet = getCaseSet(store.expandedRefByCase, c.id);
    const expandedStmtSet = getCaseSet(store.expandedStatementByCase, c.id);
    const disputes = chart.disputes || [];
    const precedents = chart.precedents || [];
    const allRefsCount = disputes.length + precedents.length;

    const renderSupportingEvidenceHtml = () => {
      if (evList.length === 0) return '<p class="ux-subtitle">No evidence attached yet</p>';
      return `
        <div class="ux-ev-list">
          ${evList.map((ev, idx) => {
            const evId = ev.id || idx;
            const evKey = ctx.fn.getEvidenceTagKey(chart, ev, idx);
            const isSelected = isEvidenceSelected(c, chart.code, evId);
            const isEvActive = isSelected && ctx.fn.isEvidenceTagActive(evKey, ev.type === 'range');
            const hasMultiMoments = (ev.type === 'range' && Array.isArray(ev.keyframes) && ev.keyframes.length > 0)
              || (ev.type !== 'range');
            return `
              <div class="ux-ev-item" data-ux-ev-item-key="${esc(evKey)}" data-ux-ev-id="${esc(evId)}" data-selected="${isSelected}" data-active="${isEvActive}">
                <div class="ux-ev-item__head">
                  <span class="ux-ev-item__main">
                    <ds-checkbox class="ux-ev-item__check" data-ux-ev-toggle="${esc(evId)}" ${isSelected ? 'checked' : ''} ${c.isClosed ? 'disabled' : ''} aria-label="Include ${esc(ev.title)}"></ds-checkbox>
                    <span class="ux-ev-item__title">${esc(ev.title)}</span>
                  </span>
                  <span class="ux-ev-item__actions">
                    ${ev.manual ? '<ds-badge pill tone="neutral">Manual</ds-badge>' : `<span class="ux-metric-meter">${renderRingMeterHtml(ev.conf || 0, { tone: (ev.conf || 0) >= 90 ? 'success' : (ev.conf || 0) >= 75 ? 'warning' : 'danger', size: 'sm' })}<span class="ux-metric-meter__val ux-num">${esc(ev.conf)}%</span></span>`}
                    ${c.isClosed ? '' : `<ds-button variant="ghost" size="sm" icon-only class="ux-ev-item__edit-btn" data-ux-ev-edit="${esc(evId)}" aria-label="Edit ${esc(ev.title)}" title="Edit evidence">${ICON_EDIT_SM}</ds-button>`}
                  </span>
                </div>
                <p class="ux-ev-item__desc">${esc(ev.supportText)}</p>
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
              </div>
            `;
          }).join('')}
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

        <section class="ux-info-canvas" aria-label="Corroboration and proof">
          <ds-tabs class="ux-s2-tabs" data-ux-s2-tabs value="${esc(store.step2SubTab)}" label="Corroboration sections">
            <ds-tab slot="tab" value="supporting">Evidence &amp; Party statements <ds-badge pill tone="default" class="ux-num" data-ux-s2-ev-count>${selectedList.length + statements.length}</ds-badge></ds-tab>
            <ds-tab slot="tab" value="references">Matching cases <ds-badge pill tone="default" class="ux-num">${similarCases.length}</ds-badge></ds-tab>
            <ds-tab slot="tab" value="precedents">Legal rulings <ds-badge pill tone="default" class="ux-num">${allRefsCount}</ds-badge></ds-tab>

            <ds-tab-panel id="ux-s2-panel-supporting" class="ux-tabpanel" value="supporting">
              <div class="ux-s2-ev-toolbar">
                <ds-button variant="secondary" data-ux-s2-add-evidence ${c.isClosed ? 'disabled' : ''}>${ICON_PLUS}<span>Add evidence</span></ds-button>
              </div>
              ${renderSupportingEvidenceHtml()}
              <div class="ux-s2-stmt-section" data-ux-s2-stmt-section></div>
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

    const refreshEvidencePanel = () => {
      const supportingPanel = ctx.fn.step2BodyEl.querySelector('#ux-s2-panel-supporting');
      if (supportingPanel) {
        supportingPanel.querySelectorAll('.ux-ev-item').forEach((itemEl) => {
          const evId = itemEl.dataset.uxEvId;
          const isSelected = isEvidenceSelected(c, chart.code, evId);
          itemEl.dataset.selected = String(isSelected);
          const toggleInput = itemEl.querySelector('[data-ux-ev-toggle]');
          if (toggleInput) toggleInput.checked = isSelected;
          if (!isSelected) itemEl.dataset.active = 'false';
        });
      }
      const liveSelected = getSelectedEvidenceList(c, chart);
      const liveStmtCount = normalizePartyStatements(c.partyStatements).length;
      const evCountBadge = ctx.fn.step2BodyEl.querySelector('[data-ux-s2-ev-count]');
      if (evCountBadge) {
        evCountBadge.textContent = String(liveSelected.length + liveStmtCount);
      }
      ctx.fn.renderVideoTimeline(c);
      ctx.fn.renderFloatBar(c);
    };

    const setEvidenceSelected = (evId, nextSelected) => {
      if (c.isClosed) return;
      const ev = evList.find((x, i) => String(x.id || i) === String(evId));
      if (!ev) return;
      if (!c.selectedEvidenceMap) c.selectedEvidenceMap = {};
      c.selectedEvidenceMap[`${chart.code}:${evId}`] = nextSelected;
      c.step3AnalysedKey = null;
      if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
      if (!nextSelected) {
        const evKey = `ev:${chart.code}:${evId}`;
        if (store.activeTimelineRange?.key === evKey) {
          store.activeConditionTarget = null;
          ctx.fn.renderStageOverlay(null);
          ctx.fn.clearTimelineRangeFocus(c, false);
        } else if (store.activeConditionTarget?.key === evKey || store.activeStep2EvidenceTag?.key === evKey) {
          store.activeConditionTarget = null;
          store.activeStep2EvidenceTag = null;
          ctx.fn.renderStageOverlay(null);
        }
        logActivity(c.id, 'ANALYSIS', `Excluded proof item: ${ev.title}`, 'Adjuster');
      } else {
        logActivity(c.id, 'ANALYSIS', `Included proof item: ${ev.title}`, 'Adjuster');
      }
      refreshEvidencePanel();
    };

    const bindSupportingEvidenceEvents = (supportingPanel) => {
      if (!supportingPanel) return;
      supportingPanel.querySelectorAll('.ux-ev-item__check').forEach((lbl) => {
        lbl.addEventListener('click', (e) => e.stopPropagation());
      });
      supportingPanel.querySelectorAll('[data-ux-ev-toggle]').forEach((inp) => {
        inp.addEventListener('change', () => {
          setEvidenceSelected(inp.dataset.uxEvToggle, inp.checked);
        });
      });

      supportingPanel.querySelectorAll('[data-ux-ev-edit]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const ev = evList.find((x, i) => String(x.id ?? i) === String(btn.dataset.uxEvEdit));
          if (ev) ctx.fn.openEvidenceEditor(c, chart, ev);
        });
      });

      ctx.fn.bindEvidenceTagClicks(supportingPanel, c, chart, evList);
      supportingPanel.querySelectorAll('[data-ux-ev-kf-open]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const ev = evList.find((x, i) => String(x.id ?? i) === String(btn.dataset.uxEvKfOpen));
          if (!ev) return;
          const mIdx = Number(btn.dataset.uxEvKfMoment);
          const cam = Number(btn.dataset.uxEvKfCam);
          const viewMode = btn.dataset.uxEvKfView === 'grid' ? 'grid' : 'single';
          ctx.fn.openKeyframeEvidenceModal(c, chart, ev, { momentIdx: mIdx, cam, viewMode });
        });
      });
    };

    const commitStep2Statements = (nextRawList) => {
      const prevSig = serializePartyStatements(c.partyStatements);
      const prevById = new Map(normalizePartyStatements(c.partyStatements).map((item) => [item.id, item]));
      const nextList = normalizePartyStatements(nextRawList).map((s) => {
        const sig = statementSignature(s);
        const prev = prevById.get(s.id);
        if (prev && (prev.signature || statementSignature(prev)) === sig) {
          return { ...s, status: prev.status || 'unknown', evidenceNote: prev.evidenceNote || '', signature: sig };
        }
        return {
          ...s,
          status: 'unknown',
          evidenceNote: 'Updated by adjuster — re-analyze from Step 1 to cross-check against video evidence.',
          signature: sig,
        };
      });
      const nextSig = serializePartyStatements(nextList);
      stmtUiState.editingId = null;
      stmtUiState.bulkDraft = null;
      if (prevSig === nextSig) {
        renderStep2StatementsSection();
        return;
      }
      c.partyStatements = nextList;
      syncCaseStatementContexts(c, nextList);
      logActivity(c.id, 'OTHER', 'Updated party statements in Validate evidence', 'Adjuster');
      refreshEvidencePanel();
      renderStep2StatementsSection();
      ctx.fn.openStatementChangedModal?.(c);
    };

    const renderStep2StatementsSection = ({ focusIdx = -1, focusStmtId = null } = {}) => {
      const sectionEl = ctx.fn.step2BodyEl.querySelector('[data-ux-s2-stmt-section]');
      if (!sectionEl) return;
      const liveStmts = normalizePartyStatements(c.partyStatements);
      const isBulk = Array.isArray(stmtUiState.bulkDraft) && !c.isClosed;

      const defaultStatusNote = (status) => (
        status === 'matched'
          ? 'Confirmed by synced video frames.'
          : status === 'unmatched'
            ? 'Conflicts with observed camera frames.'
            : 'Insufficient visual detail in video.'
      );

      const renderEditorCardHtml = (item, idx, { singleMode = false } = {}) => `
        <div class="ux-stmt-s2-card ux-stmt-s2-card--editing" data-ux-s2-editor-idx="${idx}" data-ux-s2-editor-id="${esc(item.id)}">
          <div class="ux-stmt-s2-editor">
            <div class="ux-stmt-card__top">
              <div class="ux-stmt-card__party-field">
                <ds-select data-ux-s2-stmt-party="${idx}" value="${esc(item.party || 'insured')}" aria-label="Party"></ds-select>
              </div>
              <ds-button variant="ghost" icon-only class="ux-stmt-card__remove" data-ux-s2-stmt-del="${idx}" aria-label="Remove statement" title="Remove">${ICON_TRASH_SM}</ds-button>
            </div>
            <div class="ux-field">
              <label class="ux-label" for="ux-s2-stmt-title-${esc(item.id)}">Title</label>
              <ds-input id="ux-s2-stmt-title-${esc(item.id)}" type="text" data-ux-s2-stmt-title="${idx}" placeholder="Short summary" aria-label="Statement title"></ds-input>
            </div>
            <div class="ux-field">
              <label class="ux-label" for="ux-s2-stmt-body-${esc(item.id)}">Statement</label>
              <ds-textarea id="ux-s2-stmt-body-${esc(item.id)}" rows="3" autogrow data-ux-s2-stmt-body="${idx}" placeholder="Enter party statement details..." aria-label="Party statement details"></ds-textarea>
            </div>
            ${singleMode ? `
              <p class="ux-error" data-ux-s2-stmt-err hidden></p>
              <div class="ux-s2-stmt-editor-actions">
                <ds-button variant="secondary" data-ux-s2-stmt-cancel>Cancel</ds-button>
                <ds-button variant="primary" data-ux-s2-stmt-save="${esc(item.id)}">Save</ds-button>
              </div>
            ` : ''}
          </div>
        </div>
      `;

      const renderViewCardHtml = (stmt) => {
        const isOpen = expandedStmtSet.has(stmt.id);
        const meta = getStatementStatusMeta(stmt.status);
        const roleLabel = getPartyRoleLabel(stmt.party);
        const statusKey = stmt.status || 'unknown';
        const statusHeading = statusKey === 'matched'
          ? 'Video match'
          : statusKey === 'unmatched'
            ? 'Video conflict'
            : 'Unverified on video';
        const statusIcon = statusKey === 'matched'
          ? ICON_CHECK
          : statusKey === 'unmatched'
            ? ICON_ALERT_TRIANGLE
            : ICON_INFO_CIRCLE;
        return `
          <div class="ux-stmt-s2-card" data-ux-s2-stmt-id="${esc(stmt.id)}" data-expanded="${isOpen}">
            <div class="ux-stmt-s2-card__head">
              <button type="button" class="ux-stmt-s2-card__toggle" data-ux-s2-stmt-toggle="${esc(stmt.id)}" aria-expanded="${isOpen}">
                <span class="ux-stmt-s2-card__main">
                  <span class="ux-stmt-s2-card__title">${esc(stmt.title)}</span>
                  <span class="ux-stmt-s2-card__party">${esc(roleLabel)}</span>
                </span>
                <span class="ux-stmt-s2-card__aside">
                  <ds-badge pill tone="${esc(meta.tone)}">${esc(meta.label)}</ds-badge>
                  <svg class="ux-ref-card__chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M6 8.99993L12 14.9999L18 8.99988" stroke="currentColor" stroke-width="1.5" stroke-miterlimit="16"/>
                  </svg>
                </span>
              </button>
            </div>
            <div class="ux-collapse" data-open="${isOpen}" ${isOpen ? '' : 'inert'}>
              <div class="ux-collapse__inner">
                <div class="ux-stmt-s2-card__detail">
                  <blockquote class="ux-stmt-s2-quote" data-party="${esc(stmt.party || 'insured')}">${esc(stmt.statement)}</blockquote>
                  <div class="ux-stmt-s2-check" data-status="${esc(statusKey)}">
                    <div class="ux-stmt-s2-check__head">
                      <span class="ux-stmt-s2-check__flow">
                        <span class="ux-stmt-s2-check__icon" aria-hidden="true">${statusIcon}</span>
                        <span class="ux-stmt-s2-check__title">${statusHeading}</span>
                      </span>
                    </div>
                    <p class="ux-stmt-s2-check__desc">${esc(stmt.evidenceNote || defaultStatusNote(statusKey))}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `;
      };

      const draftItems = isBulk
        ? stmtUiState.bulkDraft
        : (stmtUiState.editingId
            ? liveStmts.filter((s) => s.id === stmtUiState.editingId).map((s) => ({ ...s }))
            : []);

      sectionEl.innerHTML = `
        <div class="ux-s2-stmt-head">
          <div class="ux-s2-stmt-head__info">
            <div class="ux-s2-stmt-head__top">
              <h3 class="ux-s2-stmt-title">Party statements</h3>
              <ds-badge pill tone="default" class="ux-num">${isBulk ? stmtUiState.bulkDraft.length : liveStmts.length}</ds-badge>
            </div>
          </div>
          <div class="ux-s2-stmt-head__actions">
            ${isBulk ? `
              <ds-button variant="secondary" data-ux-s2-stmt-bulk-add>${ICON_PLUS}<span>Add statement</span></ds-button>
              <ds-button variant="secondary" data-ux-s2-stmt-bulk-cancel>Cancel</ds-button>
              <ds-button variant="primary" data-ux-s2-stmt-bulk-save>Save changes</ds-button>
            ` : `
              <ds-button variant="secondary" data-ux-s2-edit-statements ${c.isClosed ? 'disabled' : ''}>Edit statements</ds-button>
            `}
          </div>
        </div>
        ${isBulk ? '<p class="ux-error" data-ux-s2-stmt-bulk-err hidden></p>' : ''}
        <div class="ux-s2-stmt-list">
          ${isBulk
            ? (stmtUiState.bulkDraft.length
                ? stmtUiState.bulkDraft.map((item, idx) => renderEditorCardHtml(item, idx, { singleMode: false })).join('')
                : '<p class="ux-stmt-empty">No party statements. Click Add statement or Save changes.</p>')
            : (liveStmts.length
                ? liveStmts.map((stmt) => {
                    if (stmtUiState.editingId === stmt.id && !c.isClosed) {
                      return renderEditorCardHtml(draftItems[0] || stmt, 0, { singleMode: true });
                    }
                    return renderViewCardHtml(stmt);
                  }).join('')
                : '<p class="ux-stmt-empty">No party statements recorded yet.</p>')}
        </div>
      `;

      const activeDraftList = isBulk ? stmtUiState.bulkDraft : draftItems;
      activeDraftList.forEach((item, idx) => {
        const cardEl = sectionEl.querySelector(`[data-ux-s2-editor-idx="${idx}"]`);
        if (!cardEl) return;
        const partySel = cardEl.querySelector(`[data-ux-s2-stmt-party="${idx}"]`);
        const titleEl = cardEl.querySelector(`[data-ux-s2-stmt-title="${idx}"]`);
        const bodyEl = cardEl.querySelector(`[data-ux-s2-stmt-body="${idx}"]`);

        if (partySel) {
          partySel.options = PARTY_STATEMENT_ROLES.map((r) => ({ value: r.value, label: r.label }));
          partySel.value = item.party || 'insured';
          partySel.addEventListener('ds-change', (e) => {
            item.party = e.detail?.value || partySel.value || 'insured';
          });
        }
        if (titleEl) {
          titleEl.value = item.title || '';
          titleEl.addEventListener('input', () => {
            item.title = titleEl.value;
          });
        }
        if (bodyEl) {
          bodyEl.value = item.statement || '';
          bodyEl.addEventListener('input', () => {
            item.statement = bodyEl.value;
          });
        }
        cardEl.querySelector(`[data-ux-s2-stmt-del="${idx}"]`)?.addEventListener('click', () => {
          if (isBulk) {
            stmtUiState.bulkDraft.splice(idx, 1);
            renderStep2StatementsSection();
          } else {
            const nextList = liveStmts.filter((s) => s.id !== item.id);
            commitStep2Statements(nextList);
          }
        });
      });

      if (isBulk) {
        sectionEl.querySelector('[data-ux-s2-stmt-bulk-add]')?.addEventListener('click', () => {
          stmtUiState.bulkDraft.push({
            id: `stmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            party: 'insured',
            title: '',
            statement: '',
            status: 'unknown',
            evidenceNote: '',
            signature: '',
          });
          renderStep2StatementsSection({ focusIdx: stmtUiState.bulkDraft.length - 1 });
        });
        sectionEl.querySelector('[data-ux-s2-stmt-bulk-cancel]')?.addEventListener('click', () => {
          stmtUiState.bulkDraft = null;
          renderStep2StatementsSection();
        });
        sectionEl.querySelector('[data-ux-s2-stmt-bulk-save]')?.addEventListener('click', () => {
          const invalid = stmtUiState.bulkDraft.find((s) => {
            const t = String(s.title || '').trim();
            const b = String(s.statement || '').trim();
            return (t && !b) || (!t && b) || (!t && !b);
          });
          const errEl = sectionEl.querySelector('[data-ux-s2-stmt-bulk-err]');
          if (invalid) {
            if (errEl) {
              errEl.textContent = 'Enter both title and statement for each statement card, or remove blank cards.';
              errEl.hidden = false;
            }
            return;
          }
          commitStep2Statements(stmtUiState.bulkDraft);
        });
      } else {
        sectionEl.querySelector('[data-ux-s2-edit-statements]')?.addEventListener('click', () => {
          if (c.isClosed) return;
          stmtUiState.editingId = null;
          stmtUiState.bulkDraft = liveStmts.map((s) => ({ ...s }));
          renderStep2StatementsSection({ focusIdx: stmtUiState.bulkDraft.length ? 0 : -1 });
        });

        sectionEl.querySelectorAll('[data-ux-s2-stmt-toggle]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.uxS2StmtToggle;
            const cardEl = btn.closest('.ux-stmt-s2-card');
            const collapseEl = cardEl?.querySelector(':scope > .ux-collapse');
            const expanded = !(cardEl?.dataset.expanded === 'true');
            if (id) {
              if (expanded) expandedStmtSet.add(id);
              else expandedStmtSet.delete(id);
            }
            if (cardEl) cardEl.dataset.expanded = String(expanded);
            btn.setAttribute('aria-expanded', String(expanded));
            if (collapseEl) {
              collapseEl.dataset.open = String(expanded);
              collapseEl.inert = !expanded;
            }
          });
        });

        sectionEl.querySelectorAll('[data-ux-s2-stmt-edit]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (c.isClosed) return;
            stmtUiState.bulkDraft = null;
            stmtUiState.editingId = btn.dataset.uxS2StmtEdit || null;
            renderStep2StatementsSection({ focusStmtId: stmtUiState.editingId });
          });
        });

        sectionEl.querySelector('[data-ux-s2-stmt-cancel]')?.addEventListener('click', () => {
          stmtUiState.editingId = null;
          renderStep2StatementsSection();
        });

        sectionEl.querySelector('[data-ux-s2-stmt-save]')?.addEventListener('click', (e) => {
          const id = e.currentTarget.dataset.uxS2StmtSave;
          const edited = draftItems[0];
          const errEl = sectionEl.querySelector('[data-ux-s2-stmt-err]');
          if (!edited || !String(edited.title || '').trim() || !String(edited.statement || '').trim()) {
            if (errEl) {
              errEl.textContent = 'Both title and statement are required.';
              errEl.hidden = false;
            }
            return;
          }
          const nextList = liveStmts.map((s) => (s.id === id ? edited : s));
          commitStep2Statements(nextList);
        });
      }

      if (focusIdx >= 0) {
        requestAnimationFrame(() => {
          sectionEl.querySelector(`[data-ux-s2-stmt-title="${focusIdx}"]`)?.focus?.();
        });
      } else if (focusStmtId) {
        requestAnimationFrame(() => {
          sectionEl.querySelector(`[data-ux-s2-editor-id="${focusStmtId}"] ds-input`)?.focus?.();
        });
      }
    };

    renderStep2StatementsSection();
    bindSupportingEvidenceEvents(ctx.fn.step2BodyEl.querySelector('#ux-s2-panel-supporting'));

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
        overlayPlan: buildStep2OverlayPlan(c, chart, getEvidenceList(c, chart), getSimilarResolvedCases(chart)),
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
    const selectedCount = getSelectedEvidenceList(c, chart).length;
    const ver = `v${c.versions.length + 1}`;
    c.versions.push({
      ver,
      chartCode: chart.code,
      baseRatio: chart.baseRatio,
      interpretation: c.interpretation,
      createdAt: nowStamp(),
      eventsCount: selectedCount,
    });
    if (resetNegotiation) {
      c.factors.forEach((f) => {
        if (!f.archivedUnder) f.archivedUnder = `v${c.versions.length - 1}`;
      });
    }
    if (c.stage === 'pending_chart' || c.stage === 'pending_report' || c.stage === 'analyzing') {
      c.stage = 'negotiating';
    }
    logActivity(c.id, 'REPORT', `Confirmed ${ver} (${scenarioLabel(chart)} · ${chart.baseRatio} · ${selectedCount} evidence cues)`, 'Adjuster');
    ctx.fn.renderCaseQueueRows();
    ctx.fn.selectStep(3);
  };

  ctx.fn.formatEvidenceCue = formatEvidenceCue;
  ctx.fn.getEvidenceList = getEvidenceList;
  ctx.fn.isEvidenceSelected = isEvidenceSelected;
  ctx.fn.getSelectedEvidenceList = getSelectedEvidenceList;
  ctx.fn.renderStep2Body = renderStep2Body;
  ctx.fn.renderStep2 = renderStep2;
  ctx.fn.commitNewReportVersion = commitNewReportVersion;
}
