import { isAnalysing, analysisPresence } from './analysis-presence.js';
import { bindStep1Facts, renderStep1FactsHtml } from './step1-facts.js';
import { createDemoStep1Result } from '../../data/step1-results.js';
import { renderApplicabilityCriteriaHtml, renderSuggestedScenariosHtml } from '../../shared/ui-patterns.js';
import {
  clampRatioUnit,
  esc,
  renderRingMeterHtml,
  renderSplitBarHtml,
} from '../../shared/formatters.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import {
  createDefaultKniaReconciliation,
  fitTier,
  getChartsForCase,
  getTopConfidenceChartCode,
} from '../../shared/ratio-math.js';
import { ICON_ALERT_CIRCLE, ICON_CHEVRON_DOWN_SM, ICON_PLUS, ICON_REFERENCE_STMT } from '../../data/icons.js';
import { renderReferenceStatementsListHtml } from '../../shared/party-statements.js';
import { caseHasReadableFieldReport, getFieldReportExcerpts, toFieldReportContextItems } from '../../shared/field-report.js';
import { caseHasVideo } from '../../shared/case-facts.js';
import { buildStep1OverlayPlan } from '../analysing/video-overlay.js';

export const compareButton = (open, label = 'Compare') => `<ds-button variant="ghost" class="ux-compare-toggle" data-ux-open-compare aria-expanded="${open}">
                  <span>${esc(label)}</span>${ICON_CHEVRON_DOWN_SM}
                </ds-button>`;

export function bindCompareHover(root) {
  const section = root.querySelector('[data-ux-compare]');
  if (!section) return;
  const table = section.querySelector('table');
  const setHoverCol = (idx) => {
    table.querySelectorAll('[data-col-hover]').forEach((el) => el.removeAttribute('data-col-hover'));
    if (idx < 1) return;
    table.querySelectorAll('tr').forEach((row) => row.cells[idx]?.setAttribute('data-col-hover', ''));
  };
  table.addEventListener('pointerover', (e) => setHoverCol(e.target.closest('th, td')?.cellIndex ?? -1));
  table.addEventListener('pointerleave', () => setHoverCol(-1));
}

export function bindCompare(root, state, id, listSelector) {
  const compareBtn = root.querySelector('[data-ux-open-compare]');
  const compareWrapEl = root.querySelector('[data-ux-compare-wrap]');
  if (compareWrapEl?.id) compareBtn?.setAttribute('aria-controls', compareWrapEl.id);
  const setCompareOpen = (open) => {
    state[id] = open;
    if (listSelector) {
      root.querySelectorAll(listSelector).forEach(list => { list.hidden = open; });
      const label = compareBtn?.querySelector('span');
      if (label) label.textContent = open ? 'Back to list' : 'Compare';
    }
    compareBtn?.setAttribute('aria-expanded', String(open));
    if (compareWrapEl) {
      compareWrapEl.inert = !open;
      compareWrapEl.dataset.open = String(open);
      compareWrapEl.setAttribute('aria-hidden', String(!open));
    }
  };
  compareBtn?.addEventListener('click', () => setCompareOpen(!state[id]));
  setCompareOpen(Boolean(state[id]));
  bindCompareHover(root);
}

export function analysisSummary(c, hasVid, hasReadableReport, manualContexts) {
  const frameCount = c.step1Result?.facts.reduce((sum, fact) => sum + fact.keyframes.length, 0);
  const labelParts = hasVid && frameCount ? [`${frameCount} keyframes`] : [];
  if (hasReadableReport) labelParts.push(c.fieldReport?.fileName || 'Field report');
  const otherCtxCount = manualContexts.filter((x) => x.kind !== 'report').length;
  if (otherCtxCount > 0) labelParts.push(`${otherCtxCount} context${otherCtxCount === 1 ? '' : 's'}`);
  return labelParts.join(' · ') || 'Case intake';
}

export function registerStep1Scenarios(ctx) {
  const { bridge, getCaseSet, logActivity, store } = ctx;

  const resolveBasisCondStatus = (c, ch, cond, idx, total) => {
    const camMissing = Boolean(
      c?.videos?.length
      && cond?.cam
      && c.videos.find((v) => Number(v.id) === Number(cond.cam))?.missing
    );
    if (camMissing) return 'unknown';
    if (cond?.status === 'match' || cond?.status === 'unmatch' || cond?.status === 'unknown') {
      return cond.status;
    }
    const fit = Number(ch?.fit) || 0;
    if (fit >= 80) {
      if (total >= 3 && idx === 1) return 'unknown';
      return 'match';
    }
    if (fit >= 50) {
      if (idx === 0) return 'unmatch';
      if (idx === 1) return 'match';
      return 'unknown';
    }
    return idx % 2 === 0 ? 'unmatch' : 'unknown';
  };

  const formatCondStatusLabel = (status) => (
    status === 'match' ? 'Match' : status === 'unknown' ? 'Unknown' : 'Unmatch'
  );

  const COND_STOP_WORDS = new Set([
    'with', 'that', 'from', 'into', 'this', 'when', 'line', 'inside', 'vehicle',
    'after', 'before', 'without', 'through', 'while', 'other', 'under', 'across',
  ]);

  const COND_SYNONYM_GROUPS = [
    ['green', 'signal', 'light'],
    ['cut', 'dashed', 'swerve', 'merge', 'lane'],
    ['left', 'turn', 'permissive'],
    ['straight', 'corridor', 'taper'],
    ['roundabout', 'rotary'],
    ['rear', 'stopped', 'brake'],
  ];

  const tokenizeCondWords = (text) => (
    String(text || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !COND_STOP_WORDS.has(w))
  );

  const scoreCondStatementOverlap = (cond, stmt) => {
    const condWords = new Set(tokenizeCondWords(`${cond?.highlight || ''} ${cond?.hud || ''}`));
    const stmtText = `${stmt?.title || ''} ${stmt?.statement || ''}`.toLowerCase();
    const stmtWords = new Set(tokenizeCondWords(stmtText));
    let score = 0;
    for (const w of condWords) {
      if (stmtWords.has(w)) score += 2;
    }
    for (const grp of COND_SYNONYM_GROUPS) {
      const inCond = grp.some((k) => condWords.has(k) || String(cond?.highlight || '').toLowerCase().includes(k));
      const inStmt = grp.some((k) => stmtWords.has(k) || stmtText.includes(k));
      if (inCond && inStmt) score += 1;
    }
    return score;
  };

  const findMatchingReportExcerptForCond = (c, cond, { allowFallback = false } = {}) => {
    const allEx = getFieldReportExcerpts(c);
    if (!allEx.length) return null;
    const hasAnyVideo = (c?.videos || []).some((v) => v.present);
    const matchedOnly = allEx.filter((s) => s.status === 'matched');
    const pool = matchedOnly.length ? matchedOnly : (!hasAnyVideo ? allEx : []);
    if (!pool.length) return null;
    if (cond?.excerptId) {
      const exact = pool.find((s) => s.id === cond.excerptId);
      if (exact) return exact;
    }
    let best = null;
    let bestScore = 0;
    for (const ex of pool) {
      const score = scoreCondStatementOverlap(cond, { title: ex.title, statement: ex.text });
      if (score > bestScore) {
        bestScore = score;
        best = ex;
      }
    }
    if (best && bestScore >= 1) return best;
    return allowFallback ? pool[0] : null;
  };

  const buildCondTooltipPayload = (c, ch, cond, condIdx, total) => {
    const hasReadableReport = caseHasReadableFieldReport(c);
    const camObj = (c?.videos || []).find((v) => Number(v.slot ?? v.id) === Number(cond?.cam));
    const hasCamVideo = !c?.videos?.length ? true : Boolean(camObj && camObj.present !== false && !camObj.missing);
    const hasAnyVideo = caseHasVideo(c);
    const status = (!hasAnyVideo && !hasReadableReport)
      ? 'unknown'
      : resolveBasisCondStatus(c, ch, cond, condIdx, total);
    const cleanTime = String(cond?.time || '').replace(/^00:/, '');
    const camShort = ctx.fn.getCamShortName(cond?.cam);

    if (status === 'unmatch' || status === 'unknown') {
      let aiReason = String(cond?.aiReason || '').trim();
      if (!aiReason && status === 'unknown') {
        aiReason = (!hasAnyVideo && !hasReadableReport)
          ? `Neither camera footage nor a readable field report provides evidence for "${cond.highlight}".`
          : (!hasCamVideo
              ? `${camShort} camera feed is not attached to this case, so AI could not visually verify "${cond.highlight}".`
              : `AI could not conclusively confirm "${cond.highlight}"${cond.hud ? ` (${cond.hud})` : ''} from ${camShort} due to limited visual clarity or brief occlusion.`);
      } else if (!aiReason) {
        const unmatchedEx = getFieldReportExcerpts(c).filter((s) => s.status === 'unmatched');
        let bestUnmatched = null;
        let bestScore = 0;
        for (const s of unmatchedEx) {
          const score = scoreCondStatementOverlap(cond, { title: s.title, statement: s.text });
          if (score > bestScore) {
            bestScore = score;
            bestUnmatched = s;
          }
        }
        aiReason = bestUnmatched?.evidenceNote
          || `Observed field report and video evidence contradict "${cond.highlight}", so this criterion does not match.`;
      }
      return {
        status,
        matchSource: 'none',
        hasVideo: false,
        cam: cond?.cam,
        time: cleanTime,
        aiReason,
        statement: null,
      };
    }

    const matchedEx = findMatchingReportExcerptForCond(c, cond, { allowFallback: !hasCamVideo });
    let matchSource = 'video';
    if (cond?.matchSource === 'video' || cond?.matchSource === 'statement' || cond?.matchSource === 'both') {
      matchSource = (cond.matchSource !== 'video' && !matchedEx) ? (hasCamVideo ? 'video' : 'statement') : cond.matchSource;
    } else if (hasCamVideo && matchedEx) {
      matchSource = 'both';
    } else if (!hasCamVideo && matchedEx) {
      matchSource = 'statement';
    }

    return {
      status: 'match',
      matchSource,
      hasVideo: matchSource === 'video' || matchSource === 'both',
      cam: cond?.cam,
      time: cleanTime,
      aiReason: '',
      statement: (matchSource === 'statement' || matchSource === 'both') && matchedEx ? {
        party: 'adjuster',
        roleLabel: matchedEx.section || 'Field report',
        title: matchedEx.title,
        quote: matchedEx.text,
        status: matchedEx.status || 'matched',
      } : null,
    };
  };

  const areTopCandidateCriteriaAllUnknown = (c, chartCode) => {
    const ch = KNIA_CHART_CATALOG.find((x) => x.code === (chartCode || c?.selectedChart));
    if (!ch) return false;
    const basis = ch.kniaBasis || [];
    if (!basis.length) return false;
    return basis.every((cond, idx) => buildCondTooltipPayload(c, ch, cond, idx, basis.length).status === 'unknown');
  };

  const renderBasisProseHtml = (ch, basis, activeCondKey, c = null) => {
    if (!basis.length) return esc(ch.criteria?.join(', ') || ch.title || '');
    const indexById = new Map(basis.map((cond, idx) => [cond.id, idx]));
    const byId = new Map(basis.map((cond) => [cond.id, cond]));
    const template = ch.kniaProse || basis.map((cond) => `{${cond.id}}`).join(' · ');
    const tokenRe = /\{([^}]+)\}/g;
    let html = '';
    let lastIndex = 0;
    let match;
    while ((match = tokenRe.exec(template)) !== null) {
      if (match.index > lastIndex) {
        html += esc(template.slice(lastIndex, match.index));
      }
      const cond = byId.get(match[1]);
      if (cond) {
        if (ch.manual) {
          html += esc(cond.highlight);
        } else {
          const condIdx = indexById.get(cond.id) ?? 0;
          const payload = buildCondTooltipPayload(c, ch, cond, condIdx, basis.length);
          const status = payload.status;
          const statusLabel = formatCondStatusLabel(status);
          const condKey = `${ch.code}:${cond.id}`;
          const isActiveCond = payload.hasVideo && activeCondKey === condKey;
          const cleanTime = payload.time;
          const camShort = ctx.fn.getCamShortName(cond.cam);
          const ariaLabel = status !== 'match'
            ? `${statusLabel} — ${payload.aiReason}`
            : payload.matchSource === 'both'
              ? `Match (video & field report) — jump to ${camShort} at 0:${cleanTime}`
              : payload.matchSource === 'statement'
                ? `Match — corroborated by field report (${payload.statement?.roleLabel || 'report'})`
                : `Match — jump to ${camShort} at 0:${cleanTime}`;
          html += `<button type="button" class="ux-as-cond-hl" data-status="${esc(status)}" data-match-source="${esc(payload.matchSource)}" data-ux-cond-has-video="${payload.hasVideo}" data-ux-cond-key="${esc(condKey)}" data-ux-cond-chart="${esc(ch.code)}" data-ux-cond-id="${esc(cond.id)}" data-ux-cond-cam="${esc(cond.cam)}" data-ux-cond-time="${esc(cleanTime)}" data-active="${isActiveCond}" aria-label="${esc(ariaLabel)}">${esc(cond.highlight)}</button>`;
        }
      } else {
        html += esc(match[0]);
      }
      lastIndex = tokenRe.lastIndex;
    }
    if (lastIndex < template.length) {
      html += esc(template.slice(lastIndex));
    }
    return html;
  };

  const renderScenarioDetailHtml = (ch, isSelected = false, isClosed = false, isExpanded = false, caseObj = null) => {
    const basis = ch.kniaBasis || [];
    const activeCondKey = store.activeConditionTarget?.key || '';
    const label = scenarioLabel(ch);
    return `
      <div class="ux-as-detail" role="region" aria-label="${esc(label)} details">
        <div class="ux-as-hero">
          <div class="ux-as-sim">
            <div class="ux-as-sim__stage" data-ux-sim-stage="${esc(ch.code)}">
              ${ctx.fn.buildScenarioSimulationSvg(ch, { animated: isExpanded })}
              <ds-button variant="ghost" size="xs" icon-only class="ux-heading-block__replay" data-ux-replay-sim="${esc(ch.code)}" aria-label="Replay simulation" title="Replay">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
                </svg>
              </ds-button>
            </div>
          </div>

          <div class="ux-as-ratio">
            <div class="ux-as-ratio__summary" aria-label="Base ratio ${esc(ch.baseRatio)}">
              <div class="ux-split-header">
                <div class="ux-split-side">
                  <span class="ux-split-side__num">${esc(ch.insuredFault)}%</span>
                </div>
                <div class="ux-split-side ux-split-side--right">
                  <span class="ux-split-side__num">${esc(ch.counterpartyFault)}%</span>
                </div>
              </div>
              ${renderSplitBarHtml({ cls: 'ux-as-split-track' })}
              <div class="ux-heading-block__parties">
                <span class="ux-heading-block__party">
                  <span class="ux-as-dot ux-as-dot--a" aria-hidden="true"></span>
                  <span class="ux-heading-block__party-key">A</span>
                  <span>${esc(ch.partyARole || 'Insured')}</span>
                </span>
                <span class="ux-heading-block__party">
                  <span class="ux-heading-block__party-key">B</span>
                  <span>${esc(ch.partyBRole || 'Counterparty')}</span>
                  <span class="ux-as-dot ux-as-dot--b" aria-hidden="true"></span>
                </span>
              </div>
            </div>
          </div>

          ${renderApplicabilityCriteriaHtml(renderBasisProseHtml(ch, basis, activeCondKey, caseObj), !ch.manual && basis.length ? `
                <div class="ux-as-basis__legend" aria-label="Evidence match status legend">
                  <span class="ux-as-basis__legend-item"><span class="ux-as-basis__legend-dot ux-as-basis__legend-dot--match" aria-hidden="true"></span><span>Match</span></span>
                  <span class="ux-as-basis__legend-item"><span class="ux-as-basis__legend-dot ux-as-basis__legend-dot--unmatch" aria-hidden="true"></span><span>Unmatch</span></span>
                  <span class="ux-as-basis__legend-item"><span class="ux-as-basis__legend-dot ux-as-basis__legend-dot--unknown" aria-hidden="true"></span><span>Unknown</span></span>
                </div>
              ` : '')}
        </div>
      </div>
    `;
  };

  let step1AccordionHeightTimer = 0;

  const setScenarioItemExpanded = (c, itemEl, nextOpen) => {
    if (!itemEl) return;
    const code = itemEl.dataset.uxScenarioCode;
    const expandedSet = getCaseSet(store.expandedScenarioByCase, c.id, getTopConfidenceChartCode(c));
    if (code) {
      if (nextOpen) expandedSet.add(code);
      else expandedSet.delete(code);
    }
    itemEl.dataset.expanded = String(nextOpen);
    itemEl.querySelector('[data-ux-toggle-as]')?.setAttribute('aria-expanded', String(nextOpen));
    const collapseEl = itemEl.querySelector(':scope > .ux-collapse');
    if (collapseEl) {
      collapseEl.dataset.open = String(nextOpen);
      collapseEl.inert = !nextOpen;
    }
    const simSvg = itemEl.querySelector('[data-ux-sim-stage] svg.ux-as-sim__svg');
    if (simSvg) {
      if (nextOpen) ctx.fn.playScenarioSimulation(simSvg, { force: false });
      else ctx.fn.stopScenarioSimulation(simSvg);
    }
  };

  const activateScenarioAccordion = (c, code, { allowCollapse = true } = {}) => {
    if (!c || !code) return;
    const chartListEl = ctx.fn.step1ChartsEl?.querySelector('.ux-chart-list');
    const targetItemEl = chartListEl?.querySelector(`.ux-scenario-item[data-ux-scenario-code="${CSS.escape(code)}"]`);
    if (!chartListEl || !targetItemEl) {
      handleSelectChart(c, code, { forceExpand: true, goToStep2: false });
      return;
    }

    const scrollEl = document.querySelector('.ds-detail-workspace--primary');
    const prevListH = chartListEl.offsetHeight;
    const wasExpanded = targetItemEl.dataset.expanded === 'true';
    const otherOpenEl = Array.from(chartListEl.querySelectorAll('.ux-scenario-item[data-expanded="true"]'))
      .find((el) => el !== targetItemEl);
    const hasCollapsingAbove = Boolean(
      otherOpenEl && (otherOpenEl.compareDocumentPosition(targetItemEl) & Node.DOCUMENT_POSITION_FOLLOWING)
    );

    const clearAccordionAnchorStyles = () => {
      if (chartListEl.isConnected) {
        chartListEl.style.minHeight = '';
        chartListEl.style.overflowAnchor = '';
      }
      if (scrollEl?.isConnected) scrollEl.style.overflowAnchor = '';
      chartListEl.querySelectorAll('.ux-scenario-item').forEach((el) => {
        el.style.overflowAnchor = '';
      });
    };

    if (prevListH > 0) {
      clearTimeout(step1AccordionHeightTimer);
      chartListEl.style.minHeight = `${prevListH}px`;
    }

    if (wasExpanded && allowCollapse) {
      setScenarioItemExpanded(c, targetItemEl, false);
      step1AccordionHeightTimer = window.setTimeout(clearAccordionAnchorStyles, 250);
      return;
    }

    if (scrollEl && hasCollapsingAbove && scrollEl.scrollTop > 0) {
      scrollEl.style.overflowAnchor = 'auto';
      chartListEl.style.overflowAnchor = 'auto';
      if (otherOpenEl) otherOpenEl.style.overflowAnchor = 'none';
      targetItemEl.style.overflowAnchor = 'auto';
    }

    const expandedSet = getCaseSet(store.expandedScenarioByCase, c.id, getTopConfidenceChartCode(c));
    expandedSet.clear();
    expandedSet.add(code);

    chartListEl.querySelectorAll('.ux-scenario-item').forEach((itemEl) => {
      setScenarioItemExpanded(c, itemEl, itemEl.dataset.uxScenarioCode === code);
    });

    if (!ctx.fn.isViewOnly(c)) {
      handleSelectChart(c, code, { preserveExpand: true, goToStep2: false });
    }

    step1AccordionHeightTimer = window.setTimeout(clearAccordionAnchorStyles, 250);
  };

  const renderCompareHtml = (c, candidates) => {
    // Only scenarios the AI proposed; manually added ones are not compared
    const cols = candidates.filter((ch) => !ch.manual).slice(0, 10);
    return `
      <section class="ux-compare" data-ux-compare aria-label="Compare scenarios">
        <div class="ds-table-wrap" tabindex="0">
          <table class="ds-table">
            <thead>
              <tr><th>Moment</th>${cols.map((ch) => `<th>${esc(scenarioLabel(ch))} (${esc(ch.baseRatio)})</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${c.events.map((ev, rIdx) => `
                <tr>
                  <td><span class="ux-num">${esc(ev.time)}</span> · ${esc(ev.shortTag)}</td>
                  ${cols.map((ch, cIdx) => {
                    const verdict = cIdx === 0 ? 'Supports' : (rIdx % 2 === 0 ? 'Unclear' : 'Conflicts');
                    const badge = verdict === 'Supports' ? 'green' : verdict === 'Unclear' ? 'yellow' : 'red';
                    return `<td><ds-badge pill tone="${badge}">${verdict}</ds-badge></td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  };

  const renderStep1Charts = (c, animateReveal = false) => {
    if (!ctx.fn.step1ChartsEl) return;
    if (c.stage === 'undetermined' && !c.lowMatchSimulation) {
      ctx.fn.step1ChartsEl.hidden = false;
      ctx.fn.step1ChartsEl.innerHTML = `
        <div class="ux-card ux-card--muted ux-recovery-card ux-reveal">
          <div class="ux-recovery-card__head">
            <div class="ux-recovery-card__copy">
              <span class="ux-title">${esc(c.haltStage || 'Unclear lane marking')}</span>
              <p class="ux-subtitle">${esc(c.haltReason || 'Confirm impact timestamp to resume.')}</p>
            </div>
            <ds-badge pill tone="red">Paused</ds-badge>
          </div>
          <form class="ux-form" data-ux-recovery-form>
            <div class="ux-grid-2">
              <div class="ux-field">
                <label class="ux-label" for="ux-recovery-ts">Impact time</label>
                <ds-input id="ux-recovery-ts" size="sm" type="text" value="00:12.4" required></ds-input>
              </div>
              <div class="ux-field">
                <label class="ux-label" for="ux-recovery-note">Note</label>
                <ds-input id="ux-recovery-note" size="sm" type="text" value="Red clearance entry on Cam 4" required></ds-input>
              </div>
            </div>
            <div class="ux-toolbar-group">
              <ds-button type="submit" variant="primary" size="sm">Resume</ds-button>
              <ds-button variant="ghost" size="sm" data-ux-open-library ${ctx.fn.isViewOnly(c) ? 'disabled' : ''}>Add scenario</ds-button>
            </div>
          </form>
        </div>
      `;
      ctx.fn.step1ChartsEl.querySelector('[data-ux-open-library]')?.addEventListener('click', () => ctx.fn.openKniaLibraryModal(c));
      ctx.fn.step1ChartsEl.querySelector('[data-ux-recovery-form]')?.addEventListener('submit', (e) => {
        e.preventDefault();
        c.stage = 'pending_chart';
        c.selectedChart = c.selectedChart || 'KNIA-205';
        c.analysisDone = false;
        if (ctx.fn.analysingEl) delete ctx.fn.analysingEl.dataset.renderedKey;
        logActivity(c.id, 'ANALYSIS', 'Resolved halt using timestamp 00:12.4', 'Adjuster');
        ctx.fn.renderVideoTimeline(c);
        ctx.fn.renderBanners(c);
        ctx.fn.renderCaseQueueRows();
        renderStep1(c, true);
      });
      return;
    }

    const candidates = getChartsForCase(c).filter((ch) => (
      ctx.fn.isChartSelectionEnabled?.(ch.code, c.selectedChart) !== false
    ));
    const aiCandidates = candidates.filter((ch) => !ch.manual);
    const featuredCode = aiCandidates.length ? getTopConfidenceChartCode(c, aiCandidates) : null;
    const selectedObj = KNIA_CHART_CATALOG.find((ch) => ch.code === c.selectedChart) || null;
    const defaultExpandCode = getTopConfidenceChartCode(c, candidates);
    const expandedSet = getCaseSet(store.expandedScenarioByCase, c.id, defaultExpandCode);
    if (expandedSet.size > 1) {
      const keepCode = (c.selectedChart && expandedSet.has(c.selectedChart))
        ? c.selectedChart
        : (expandedSet.has(defaultExpandCode) ? defaultExpandCode : expandedSet.values().next().value);
      expandedSet.clear();
      if (keepCode) expandedSet.add(keepCode);
    }

    ctx.fn.step1ChartsEl.hidden = false;
    const showFacts = c.analysisDone && caseHasVideo(c) && c.step1Result;
    ctx.fn.step1ChartsEl.innerHTML = `
      <div class="ux-section ${animateReveal ? (candidates.length > 0 ? 'ux-reveal-cards' : 'ux-reveal') : ''}">
        ${showFacts ? renderStep1FactsHtml(c, candidates.length) : ''}
        <section class="ux-info-canvas" aria-label="Matched accident cases">
          ${candidates.length === 0 ? `
            <ds-callout tone="danger" title="No match &ge;20%" class="ux-callout">
          <span slot="icon" aria-hidden="true">${ICON_ALERT_CIRCLE}</span>
          <ds-button slot="action" variant="primary" data-ux-open-library ${ctx.fn.isViewOnly(c) ? 'disabled' : ''}>Add accident case</ds-button>
        </ds-callout>
          ` : `
            <div class="ux-canvas-head">
              ${showFacts ? '' : `<div class="ux-canvas-head__title-group">
                <h3 class="ux-canvas-head__title">Matched accident cases</h3>
                <ds-badge pill tone="default" class="ux-num">${candidates.length}</ds-badge>
              </div>`}
              <div class="ux-toolbar-group">
                ${compareButton(Boolean(store.compareOpenByCase[c.id]))}
                <ds-button variant="secondary" data-ux-open-library ${ctx.fn.isViewOnly(c) ? 'disabled' : ''}>
                  ${ICON_PLUS}
                  <span>Add accident case</span>
                </ds-button>
              </div>
            </div>
            <div class="ux-compare-collapse" data-ux-compare-wrap data-open="${Boolean(store.compareOpenByCase[c.id])}" aria-hidden="${!store.compareOpenByCase[c.id]}">
              <div class="ux-compare-collapse__inner">
                ${renderCompareHtml(c, candidates)}
              </div>
            </div>
            <div class="ux-chart-list ${animateReveal ? 'ux-chart-list--animate' : ''}" aria-label="Matched accident scenarios" data-has-selection="${Boolean(selectedObj)}">
              ${candidates.map((ch) => {
                const tier = fitTier(ch.fit);
                const active = Boolean(selectedObj && selectedObj.code === ch.code);
                const isExpanded = expandedSet.has(ch.code);
                const label = scenarioLabel(ch);
                const isFeatured = Boolean(featuredCode && ch.code === featuredCode);
                const itemHtml = `
                  <div class="ux-scenario-item" data-ux-scenario-code="${esc(ch.code)}" data-selected="${active}" data-expanded="${isExpanded}"${isFeatured ? ' data-featured="true"' : ''}>
                    <div class="ux-scenario-row">
                      <ds-radio class="ux-scenario-row__radio" value="${esc(ch.code)}" data-ux-select-as="${esc(ch.code)}" ${active ? 'checked' : ''} ${ctx.fn.isViewOnly(c) ? 'disabled' : ''} aria-label="Select ${esc(label)}: ${esc(ch.title)}"></ds-radio>
                      <button type="button" class="ux-chart-card" data-ux-toggle-as="${esc(ch.code)}" aria-expanded="${isExpanded}" data-selected="${active}" data-fit="${esc(ch.fit)}" data-our="${esc(ch.insuredFault)}" data-opp="${esc(ch.counterpartyFault)}">
                        <div class="ux-chart-card__info">
                          <span class="ux-chart-card__title">${esc(ch.title)}</span>
                          <span class="ux-chart-card__sub">
                            <span class="ux-chart-card__code">${esc(label)}</span>
                            <span class="ux-chart-card__ratio ux-num"><span class="ux-chart-card__sep" aria-hidden="true">·</span><span>${esc(ch.baseRatio)}</span></span>
                          </span>
                        </div>
                        <div class="ux-chart-card__metrics">
                          ${ch.manual ? `<ds-badge pill tone="neutral">Manual</ds-badge>` : `<span class="ux-metric-meter">${renderRingMeterHtml(ch.fit, { tone: ch.fit >= 70 ? 'success' : ch.fit >= 40 ? 'warning' : 'danger', size: 'sm' })}<span class="ux-metric-meter__val ux-num">${esc(ch.fit)}%</span></span>`}
                          <svg class="ux-chart-card__chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M6 8.99993L12 14.9999L18 8.99988" stroke="currentColor" stroke-width="1.5" stroke-miterlimit="16"/>
                          </svg>
                        </div>
                      </button>
                    </div>
                    <div class="ux-collapse" data-open="${isExpanded}" ${isExpanded ? '' : 'inert'}>
                      <div class="ux-collapse__inner">
                        ${renderScenarioDetailHtml(ch, active, ctx.fn.isViewOnly(c), isExpanded, c)}
                      </div>
                    </div>
                  </div>
                `;
                return isFeatured ? renderSuggestedScenariosHtml(itemHtml) : itemHtml;
              }).join('')}
            </div>
          `}
        </section>
      </div>
    `;

    bindStep1Facts(ctx, c);
    ctx.fn.step1ChartsEl.querySelectorAll('.ux-scenario-item').forEach((itemEl) => {
      const card = itemEl.querySelector('.ux-chart-card');
      if (!card) return;
      const our = clampRatioUnit(card.dataset.our || '20');
      itemEl.querySelector('.ux-as-split-track')?.style.setProperty('--ratio-a', String(our));
      card.addEventListener('click', () => {
        activateScenarioAccordion(c, itemEl.dataset.uxScenarioCode, { allowCollapse: true });
      });
    });

    ctx.fn.step1ChartsEl.querySelectorAll('[data-ux-select-as]').forEach((inp) => {
      inp.addEventListener('change', () => {
        if (inp.checked) {
          activateScenarioAccordion(c, inp.dataset.uxSelectAs, { allowCollapse: false });
        }
      });
    });

    ctx.fn.mountScenarioSimulations(ctx.fn.step1ChartsEl);

    ctx.fn.step1ChartsEl.querySelectorAll('[data-ux-replay-sim]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const code = btn.dataset.uxReplaySim;
        const svg = ctx.fn.step1ChartsEl.querySelector(`[data-ux-sim-stage="${code}"] svg.ux-as-sim__svg`);
        if (svg) ctx.fn.playScenarioSimulation(svg, { force: true });
      });
    });

    ctx.fn.step1ChartsEl.querySelectorAll('[data-ux-sim-stage]').forEach((stageEl) => {
      stageEl.addEventListener('click', () => {
        const svg = stageEl.querySelector('svg.ux-as-sim__svg');
        if (svg) ctx.fn.playScenarioSimulation(svg, { force: true });
      });
    });

    ctx.fn.step1ChartsEl.querySelectorAll('[data-ux-cond-id]').forEach((btn) => {
      const resolveBtnPayload = () => {
        const ch = candidates.find((x) => x.code === btn.dataset.uxCondChart) || KNIA_CHART_CATALOG.find((x) => x.code === btn.dataset.uxCondChart);
        const basis = ch?.kniaBasis || [];
        const condIdx = basis.findIndex((x) => x.id === btn.dataset.uxCondId);
        const cond = condIdx >= 0 ? basis[condIdx] : null;
        return cond ? buildCondTooltipPayload(c, ch, cond, condIdx, basis.length) : null;
      };
      btn.addEventListener('pointerenter', () => ctx.fn.showCondThumbTip(btn, resolveBtnPayload()));
      btn.addEventListener('pointerleave', ctx.fn.hideCondThumbTip);
      btn.addEventListener('focusin', () => ctx.fn.showCondThumbTip(btn, resolveBtnPayload()));
      btn.addEventListener('focusout', ctx.fn.hideCondThumbTip);
      btn.addEventListener('click', () => {
        ctx.fn.hideCondThumbTip();
        if (btn.dataset.uxCondHasVideo !== 'true') return;
        const ch = KNIA_CHART_CATALOG.find((x) => x.code === btn.dataset.uxCondChart);
        const cond = ch?.kniaBasis?.find((x) => x.id === btn.dataset.uxCondId);
        if (!ch || !cond) return;
        ctx.fn.jumpToScenarioCondition(c, ch, cond);
        ctx.fn.step1ChartsEl.querySelectorAll('[data-ux-cond-key]').forEach((el) => {
          el.dataset.active = String(el === btn);
        });
      });
    });

    bindCompare(ctx.fn.step1ChartsEl, store.compareOpenByCase, c.id, '.ux-chart-list');
    ctx.fn.step1ChartsEl.querySelectorAll('[data-ux-open-library]').forEach((b) => b.addEventListener('click', () => ctx.fn.openKniaLibraryModal(c)));
  };

  const renderStep1 = (c, forceRun = false) => {
    if (!forceRun && ctx.fn.stoppedStepState?.[1] === c.id) {
      ctx.fn.renderVideoTimeline(c);
      ctx.fn.renderFloatBar(c);
      return;
    }
    if (ctx.fn.stoppedStepState) ctx.fn.stoppedStepState[1] = null;

    if (c.stage === 'undetermined' && !c.lowMatchSimulation) {
      ctx.fn.runningStepState[1] = false;
      ctx.fn.renderVideoTimeline(c);
      if (ctx.fn.step1WrapEl) ctx.fn.step1WrapEl.hidden = true;
      bridge.stopCaseAnalysis();
      renderStep1Charts(c, false);
      ctx.fn.renderFloatBar(c);
      return;
    }

    if (ctx.fn.step1WrapEl) ctx.fn.step1WrapEl.hidden = false;

    const hasVid = caseHasVideo(c);
    const hasReadableReport = caseHasReadableFieldReport(c);
    const reportExcerpts = getFieldReportExcerpts(c);
    const manualContexts = (Array.isArray(c.step1Contexts) ? c.step1Contexts : []).filter((x) => x.kind !== 'statement');
    const existingRepIds = new Set(manualContexts.filter((x) => x.kind === 'report').map((x) => x.id));
    const extraReports = toFieldReportContextItems(c.fieldReport).filter((ctxItem) => !existingRepIds.has(ctxItem.id));
    const ctxList = [...manualContexts, ...extraReports];
    const step1DoneLabel = analysisSummary(c, hasVid, hasReadableReport, manualContexts);

    if (!ctx.fn.inactiveDraft(c) && (!c.analysisDone || forceRun || isAnalysing(c, 1))) {
      const targetKey = `${c.id}:${c.versioning.activeNodeId}:step1:live`;
      if (ctx.fn.analysingEl?.dataset.renderedKey === targetKey && isAnalysing(c, 1)) return;
      if (ctx.fn.analysingEl) ctx.fn.analysingEl.dataset.renderedKey = targetKey;
      if (ctx.fn.step1ChartsEl) {
        ctx.fn.step1ChartsEl.innerHTML = '';
        ctx.fn.step1ChartsEl.hidden = true;
      }
      if (ctx.fn.analysingEl) ctx.fn.analysingEl.dataset.runDraft = c.versioning.activeNodeId;
      ctx.fn.runningStepState[1] = true;
      ctx.fn.renderVideoTimeline(c);
      ctx.fn.renderFloatBar(c);
      const pending = ctx.state.pendingStep1Answers;
      const result = hasVid ? (c.step1Result ?? createDemoStep1Result(c)) : c.step1Result;
      const step1Result = structuredClone(result);
      if (pending?.caseId === c.id) {
        step1Result?.clarifications?.forEach(q => {
          if (pending.answers[q.id] && pending.answers[q.id] !== 'Unclear') q.answer = pending.answers[q.id];
        });
        delete ctx.state.pendingStep1Answers;
      }
      bridge.startCaseAnalysis(c.id, {
        presence: analysisPresence(ctx, c, 1, forceRun, target => {
          target.analysisDone = true;
          target.step1Result = structuredClone(step1Result);
          if (target.stage === 'analyzing' || target.stage === 'pending_analysis') target.stage = 'pending_chart';
        }),
        hasVideo: hasVid,
        fieldReportName: hasReadableReport ? c.fieldReport.fileName : '',
        statements: reportExcerpts,
        statementCount: reportExcerpts.length,
        doneGroupLabel: step1DoneLabel,
        guidance: c.rerunGuidance?.[1] || '',
        contexts: ctxList,
        overlayPlan: hasVid ? buildStep1OverlayPlan(c, getChartsForCase(c), ctxList) : null,
        onRerun: () => {
          if (ctx.fn.isStep1ReanalyseOpen()) ctx.fn.closeStep1ReanalyseSheet({ discardDraft: false });
          else ctx.fn.openStep1ReanalyseSheet(c, 'context');
        },
        rerunDisabled: ctx.fn.isViewOnly(c),
        onComplete: () => {
          ctx.fn.runningStepState[1] = false;
          if (store.step1ReanalyseDraft?.caseId === c.id) store.step1ReanalyseDraft = null;
          if (store.activeStep !== 1) return;
          if (ctx.fn.analysingEl) ctx.fn.analysingEl.dataset.renderedKey = `${c.id}:done`;
          if (hasVid && !bridge.getVideoPlayheadState?.()?.isPlaying) {
            ctx.state.lastCam1RefSec = 12.4;
            bridge.setScrubberValue(12.4);
          }
          ctx.fn.renderVideoTimeline(c);
          ctx.fn.renderBanners(c);
          ctx.fn.syncStepperUI(c);
          renderStep1Charts(c, true);
          ctx.fn.renderFloatBar(c);
          ctx.fn.onAutoStepReady?.(c, 1);
        },
      });
    } else {
      ctx.fn.runningStepState[1] = false;
      ctx.fn.renderVideoTimeline(c);
      const doneKey = `${c.id}:${c.versioning.activeNodeId}:${Boolean(ctx.fn.inactiveDraft(c))}:done`;
      if (ctx.fn.analysingEl && ctx.fn.analysingEl.dataset.renderedKey !== doneKey) {
        ctx.fn.analysingEl.dataset.renderedKey = doneKey;
        bridge.startCaseAnalysis(c.id, {
          instantCollapsed: true,
          hasVideo: hasVid,
          fieldReportName: hasReadableReport ? c.fieldReport.fileName : '',
          statements: reportExcerpts,
          statementCount: reportExcerpts.length,
          doneGroupLabel: step1DoneLabel,
          guidance: c.rerunGuidance?.[1] || '',
          contexts: ctxList,
          onRerun: () => {
            if (ctx.fn.isStep1ReanalyseOpen()) ctx.fn.closeStep1ReanalyseSheet({ discardDraft: false });
            else ctx.fn.openStep1ReanalyseSheet(c, 'context');
          },
          rerunDisabled: ctx.fn.isViewOnly(c),
        });
      }
      renderStep1Charts(c, false);
      ctx.fn.renderFloatBar(c);
    }
  };

  const handleSelectChart = (c, nextCode, opts = {}) => {
    if (!nextCode) return;
    const ch = KNIA_CHART_CATALOG.find((x) => x.code === nextCode);
    if (!ch) return;
    if (ctx.fn.isChartSelectionEnabled?.(ch.code, c.selectedChart) === false) return;
    const expandedSet = getCaseSet(store.expandedScenarioByCase, c.id, getTopConfidenceChartCode(c));
    if (!opts.preserveExpand) {
      if (opts.forceExpand) {
        expandedSet.add(ch.code);
      } else if (expandedSet.has(ch.code)) {
        expandedSet.delete(ch.code);
      } else {
        expandedSet.add(ch.code);
      }
    }

    const isConfirming = Boolean(opts.goToStep2 || opts.confirmScenario);
    const chartChanged = !ctx.fn.isViewOnly(c) && c.selectedChart !== ch.code;
    if (chartChanged) {
      c.autoHaltReason = null;
      if (ctx.fn.forkDraftIfConfirmed?.(c, 'Manual edit · Step 1', { invalidateFromStep: 1 }) === false) return;
      c.selectedChart = ch.code;
      c.baseRatio = ch.baseRatio;
      c.baseInsuredPct = ch.insuredFault;
      c.baseOpponentPct = ch.counterpartyFault;
      c.kniaReconciliation = createDefaultKniaReconciliation(c);
      c.evidenceAnalysedChart = null;
      c.step3AnalysedKey = null;
      c.finalOverrideInsuredPct = null;
      c.finalOverrideReason = '';
      c.confirmedRatioSnapshot = null;
      delete store.expandedModByCase[c.id];
      if (ctx.fn.step2AnalysingEl) delete ctx.fn.step2AnalysingEl.dataset.renderedKey;
      if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
      ctx.fn.clearTimelineRangeFocus(c, true);
      logActivity(c.id, 'ANALYSIS', `Selected ${scenarioLabel(ch)} (${ch.baseRatio})`, 'Adjuster');
    }
    if (!ctx.fn.isViewOnly(c) && isConfirming && (c.stage === 'pending_chart' || c.stage === 'analyzing')) {
      c.analysisDone = true;
      c.stage = 'pending_report';
      if (!chartChanged) {
        logActivity(c.id, 'ANALYSIS', `Confirmed ${scenarioLabel(ch)} (${ch.baseRatio})`, 'Adjuster');
      }
    }
    if (chartChanged || isConfirming) {
      ctx.fn.renderCaseQueueRows();
      ctx.fn.syncStepperUI(c);
      ctx.fn.renderBanners?.(c);
    }
    if (opts.goToStep2) {
      ctx.fn.selectStep(2);
      return;
    }

    const chartListEl = ctx.fn.step1ChartsEl?.querySelector('.ux-chart-list');
    const targetItemEl = chartListEl?.querySelector(`.ux-scenario-item[data-ux-scenario-code="${CSS.escape(ch.code)}"]`);
    if (chartListEl && targetItemEl) {
      chartListEl.dataset.hasSelection = String(Boolean(c.selectedChart));
      chartListEl.querySelectorAll('.ux-scenario-item').forEach((itemEl) => {
        const itemCode = itemEl.dataset.uxScenarioCode;
        const isSel = itemCode === c.selectedChart;
        const itemObj = KNIA_CHART_CATALOG.find((x) => x.code === itemCode);
        const itemLabel = itemObj ? scenarioLabel(itemObj) : itemCode;
        itemEl.dataset.selected = String(isSel);
        const rowBtn = itemEl.querySelector('.ux-chart-card');
        if (rowBtn) rowBtn.dataset.selected = String(isSel);
        const codeEl = itemEl.querySelector('.ux-chart-card__code');
        if (codeEl) codeEl.textContent = itemLabel;
        const radioEl = itemEl.querySelector('[data-ux-select-as]');
        if (radioEl) radioEl.checked = isSel;
      });
      if (opts.forceExpand) setScenarioItemExpanded(c, targetItemEl, true);
      ctx.fn.renderFloatBar(c);
      return;
    }

    renderStep1Charts(c, false);
    ctx.fn.renderFloatBar(c);
  };

  ctx.fn.renderScenarioDetailHtml = renderScenarioDetailHtml;
  ctx.fn.renderStep1 = renderStep1;
  ctx.fn.handleSelectChart = handleSelectChart;
  ctx.fn.areTopCandidateCriteriaAllUnknown = areTopCandidateCriteriaAllUnknown;
}
