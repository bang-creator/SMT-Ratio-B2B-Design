import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import {
  clampRatioUnit,
  esc,
  formatAddPct,
  isCounterpartyMod,
  modifierPartyLabel,
  renderSplitBarHtml,
} from '../../shared/formatters.js';
import { computeNegotiatedRatio, findAgreedOrGroupConflict, getSelectedChart } from '../../shared/ratio-math.js';
import { ICON_CHEVRON_DOWN_SM, ICON_DETAILS, ICON_KB_AGREED, ICON_KB_EXCLUDED, ICON_KB_PENDING, ICON_PLUS, ICON_REFERENCE_STMT } from '../../data/icons.js';
import { getStatementStatusMeta, renderReferenceStatementsListHtml } from '../../shared/party-statements.js';
import {
  caseHasVideo,
  computeStep3FactsSignature,
  getSelectedFacts,
} from '../../shared/case-facts.js';
import {
  MODIFIER_CATALOG,
  getCatalogModifierById,
  matchCatalogModifierForText,
  renderModifierBadgesHtml,
} from '../../data/modifier-catalog.js';
import { buildStep3OverlayPlan } from '../analysing/video-overlay.js';

export function registerStep3Negotiate(ctx) {
  const { bridge, closeDialogSmooth, dialogs, logActivity, openDialogSmooth, showUxToast, store } = ctx;

  const getStep3Signature = (chart, selectedEvidence = [], selectedStatements = [], c = null) => {
    if (c && chart) return computeStep3FactsSignature(c, chart);
    return `${chart.code}:${selectedEvidence.map((e, i) => e.id || i).join(',')}|s:${selectedStatements.map((s) => s.id).join(',')}`;
  };

  const describeFactSources = (fact) => {
    const sources = fact?.chosenOption?.sources || [];
    if (!sources.length) return 'Case fact';
    const labels = sources.map((s) => (s.kind === 'video' && s.videoEv
      ? `${s.roleLabel} (${ctx.fn.formatEvidenceCue(s.videoEv)}, Cam ${s.videoEv.cam || 1})`
      : s.roleLabel));
    const unique = [...new Set(labels)];
    if (fact.resolution?.overridesVideo) {
      return `${unique.join(' + ')} (Adjuster override: ${fact.resolution.reason})`;
    }
    return unique.join(' + ');
  };

  const pickCatalogModifier = (text, fallbackIds = [], used = new Set()) => {
    const matched = matchCatalogModifierForText(text, used);
    if (matched) {
      used.add(matched.id);
      return matched;
    }
    for (const fid of fallbackIds) {
      if (!used.has(fid)) {
        const found = getCatalogModifierById(fid);
        if (found) {
          used.add(found.id);
          return found;
        }
      }
    }
    const anyUnused = MODIFIER_CATALOG.find((m) => !used.has(m.id)) || MODIFIER_CATALOG[0];
    used.add(anyUnused.id);
    return anyUnused;
  };

  const buildStatementModifier = (chart, selectedStatements = [], selectedFacts = [], used = new Set()) => {
    const overrideFact = selectedFacts.find((f) => f.resolution?.overridesVideo);
    if (overrideFact) {
      const chosenSrc = overrideFact.chosenOption?.sources?.[0];
      const roleLabel = chosenSrc?.roleLabel || 'Field report';
      const atZeroOur = (chart?.insuredFault ?? 0) <= 0;
      const party = chosenSrc?.party || 'insured';
      const mod = pickCatalogModifier(
        `${overrideFact.title} ${overrideFact.resolution.reason}`,
        ['mod-improper-lane-pos', 'mod-distracted-driving', 'mod-yield-line-breach'],
        used
      );
      return {
        id: `f-ai-stmt-${Date.now()}`,
        catalogId: mod.id,
        side: party === 'insured' ? (atZeroOur ? 'insured' : 'counterparty') : 'insured',
        group: 'Conduct',
        title: mod.reason,
        category: mod.category,
        exclusive: Boolean(mod.exclusive),
        orGroup: mod.orGroup ?? null,
        rationale: `${roleLabel} (${overrideFact.title}): ${overrideFact.resolution.reason}`,
        delta: mod.points,
        status: 'negotiating',
        note: `${roleLabel} basis confirmed over video (${overrideFact.resolution.reason})`,
      };
    }
    if (!selectedStatements.length) return null;
    const atZeroOur = (chart?.insuredFault ?? 0) <= 0;
    const ex0 = selectedStatements.find((s) => s.status === 'matched') || selectedStatements[0];
    const roleLabel = ex0.section ? `Field report (${ex0.section})` : 'Field report';
    const exText = ex0.text || ex0.statement || '';
    const statusMeta = getStatementStatusMeta(ex0.status);
    const extraTitles = selectedStatements.slice(1).map((s) => s.title).filter(Boolean);
    const extraNote = extraTitles.length ? ` (+${extraTitles.length} more: ${extraTitles.join('; ')})` : '';
    const mod = pickCatalogModifier(
      `${ex0.title} ${exText}`,
      ['mod-improper-lane-pos', 'mod-distracted-driving', 'mod-yield-line-breach'],
      used
    );
    if (ex0.status === 'matched') {
      return {
        id: `f-ai-stmt-${Date.now()}`,
        catalogId: mod.id,
        side: atZeroOur ? 'insured' : 'counterparty',
        group: 'Conduct',
        title: mod.reason,
        category: mod.category,
        exclusive: Boolean(mod.exclusive),
        orGroup: mod.orGroup ?? null,
        rationale: `${roleLabel} (${statusMeta.label}): "${exText}"${extraNote}`,
        delta: mod.points,
        status: 'negotiating',
        note: `Field report aligned with evidence${extraNote}`,
      };
    }
    if (ex0.status === 'unmatched') {
      return {
        id: `f-ai-stmt-${Date.now()}`,
        catalogId: mod.id,
        side: atZeroOur ? 'insured' : 'counterparty',
        group: 'Conduct',
        title: mod.reason,
        category: mod.category,
        exclusive: Boolean(mod.exclusive),
        orGroup: mod.orGroup ?? null,
        rationale: `${roleLabel} (${statusMeta.label}): ${ex0.evidenceNote || exText}${extraNote}`,
        delta: mod.points,
        status: 'negotiating',
        note: `Field report differed from video evidence${extraNote}`,
      };
    }
    return {
      id: `f-ai-stmt-${Date.now()}`,
      catalogId: mod.id,
      side: 'insured',
      group: 'Situational',
      title: mod.reason,
      category: mod.category,
      exclusive: Boolean(mod.exclusive),
      orGroup: mod.orGroup ?? null,
      rationale: `${roleLabel} (${statusMeta.label}): "${exText}"${extraNote}`,
      delta: mod.points,
      status: 'negotiating',
      note: `Field report noted in fault analysis${extraNote}`,
    };
  };

  const synthesizeStep3Modifiers = (chart, selectedEvidence, selectedStatements = [], selectedFacts = []) => {
    const label = scenarioLabel(chart);
    const items = [];
    const used = new Set();
    const atZeroOur = (chart?.insuredFault ?? 0) <= 0;
    const atFullOur = (chart?.insuredFault ?? 0) >= 100;
    const f0 = selectedFacts[0];
    const f1 = selectedFacts[1];

    if (f0) {
      const srcDesc = describeFactSources(f0);
      const mod0 = pickCatalogModifier(`${f0.title} ${chart.title}`, ['mod-no-turn-signal', 'mod-red-signal-breach'], used);
      items.push({
        id: `f-ai-${Date.now()}-1`,
        catalogId: mod0.id,
        side: atZeroOur ? 'insured' : 'counterparty',
        group: 'Situational',
        title: mod0.reason,
        category: mod0.category,
        exclusive: Boolean(mod0.exclusive),
        orGroup: mod0.orGroup ?? null,
        rationale: `${f0.title} — ${srcDesc} (${label})`,
        delta: mod0.points,
        status: 'negotiating',
        note: `${f0.title} — ${srcDesc} (${label})`,
      });
    } else if (selectedEvidence[0]) {
      const ev0 = selectedEvidence[0];
      const ev0Rationale = `${ev0.title} (${ctx.fn.formatEvidenceCue(ev0)} on Cam ${ev0.cam}, ${label})`;
      const mod0 = pickCatalogModifier(`${ev0.title} ${chart.title}`, ['mod-no-turn-signal', 'mod-red-signal-breach'], used);
      items.push({
        id: `f-ai-${Date.now()}-1`,
        catalogId: mod0.id,
        side: atZeroOur ? 'insured' : 'counterparty',
        group: 'Situational',
        title: mod0.reason,
        category: mod0.category,
        exclusive: Boolean(mod0.exclusive),
        orGroup: mod0.orGroup ?? null,
        rationale: ev0Rationale,
        delta: mod0.points,
        status: 'negotiating',
        note: ev0Rationale,
      });
    }

    if (f1) {
      const oppHeavy = chart.insuredFault >= 50;
      const srcDesc1 = describeFactSources(f1);
      const mod1 = pickCatalogModifier(`${f1.title} ${chart.title}`, ['mod-speed-10', 'mod-blind-spot-accel'], used);
      items.push({
        id: `f-ai-${Date.now()}-2`,
        catalogId: mod1.id,
        side: atZeroOur ? 'insured' : (atFullOur ? 'counterparty' : (oppHeavy ? 'insured' : 'counterparty')),
        group: 'Conduct',
        title: mod1.reason,
        category: mod1.category,
        exclusive: Boolean(mod1.exclusive),
        orGroup: mod1.orGroup ?? null,
        rationale: `${f1.title} — ${srcDesc1}`,
        delta: mod1.points,
        status: 'negotiating',
        note: `${f1.title} — ${srcDesc1}`,
      });
    } else if (selectedEvidence[1]) {
      const ev1 = selectedEvidence[1];
      const oppHeavy = chart.insuredFault >= 50;
      const ev1Rationale = `${ev1.title} (${ctx.fn.formatEvidenceCue(ev1)} on Cam ${ev1.cam})`;
      const mod1 = pickCatalogModifier(`${ev1.title} ${chart.title}`, ['mod-speed-10', 'mod-blind-spot-accel'], used);
      items.push({
        id: `f-ai-${Date.now()}-2`,
        catalogId: mod1.id,
        side: atZeroOur ? 'insured' : (atFullOur ? 'counterparty' : (oppHeavy ? 'insured' : 'counterparty')),
        group: 'Conduct',
        title: mod1.reason,
        category: mod1.category,
        exclusive: Boolean(mod1.exclusive),
        orGroup: mod1.orGroup ?? null,
        rationale: ev1Rationale,
        delta: mod1.points,
        status: 'negotiating',
        note: ev1Rationale,
      });
    }

    const modSight = pickCatalogModifier('sightline occlusion corner visibility', ['mod-obstructed-sightline', 'mod-narrow-merge-taper'], used);
    const sightlineRationale = `Road geometry & occlusion check for ${label}`;
    items.push({
      id: `f-ai-${Date.now()}-3s`,
      catalogId: modSight.id,
      side: 'insured',
      group: 'Situational',
      title: modSight.reason,
      category: modSight.category,
      exclusive: Boolean(modSight.exclusive),
      orGroup: modSight.orGroup ?? null,
      rationale: sightlineRationale,
      delta: modSight.points,
      status: 'negotiating',
      note: sightlineRationale,
    });
    const modLookout = pickCatalogModifier('reaction lookout braking', ['mod-late-braking', 'mod-distracted-driving'], used);
    const lookoutRationale = `Standard comparative check for ${label}`;
    items.push({
      id: `f-ai-${Date.now()}-3`,
      catalogId: modLookout.id,
      side: 'insured',
      group: 'Conduct',
      title: modLookout.reason,
      category: modLookout.category,
      exclusive: Boolean(modLookout.exclusive),
      orGroup: modLookout.orGroup ?? null,
      rationale: lookoutRationale,
      delta: modLookout.points,
      status: 'negotiating',
      note: lookoutRationale,
    });
    const stmtMod = buildStatementModifier(chart, selectedStatements, selectedFacts, used);
    if (stmtMod) items.push(stmtMod);
    return items;
  };

  const buildStep3AnalysisRecord = (c, chart, selectedEvidence, selectedStatements = [], selectedFacts = []) => {
    const label = scenarioLabel(chart);
    const hasVid = caseHasVideo(c);
    const guidance = String(c?.rerunGuidance?.[3] || '').trim();
    const activeFactors = (c.factors || []).filter((f) => !f.archivedUnder);
    const mods = activeFactors.length ? activeFactors : synthesizeStep3Modifiers(chart, selectedEvidence, selectedStatements, selectedFacts);
    const oppMods = mods.filter(isCounterpartyMod);
    const ourMods = mods.filter((m) => !isCounterpartyMod(m));
    const factCount = selectedFacts.length || (selectedEvidence.length + selectedStatements.length);
    const cueSummary = selectedFacts.length
      ? selectedFacts.slice(0, 3).map((f) => `${f.title} (${describeFactSources(f)})`).join('; ')
      : (`baseline scenario ${chart.title}`);
    const combinedTitles = selectedFacts.length
      ? selectedFacts.map((f) => f.title).join(', ')
      : (chart.title);
    const modSummary = mods.map((m) => `${modifierPartyLabel(m)} ${m.title} (${formatAddPct(m.delta)})`).join('; ');

    if (!hasVid) {
      return {
        caseId: c.id,
        scenario: chart.title,
        guidance,
        hasVideo: false,
        pendingOutputLabel: 'Evaluating fault adjustments',
        doneGroupLabel: `Reasoned from ${factCount} case fact${factCount === 1 ? '' : 's'} · ${mods.length} adjustment${mods.length === 1 ? '' : 's'}`,
        runningPrefix: 'Evaluating step',
        liveAnnouncement: `Proposed ${mods.length} fault adjustments for ${label}`,
        steps: [
          {
            id: 's3-stmt-identify',
            tool: 'factor-identify',
            title: `Identified ${mods.length} adjustment factor${mods.length === 1 ? '' : 's'}`,
            runningTitle: 'Identifying adjustment factors',
            durationMs: 1800,
            summary: `${mods.length} factors`,
            proseOnly: true,
            thinkingSteps: [
              guidance
                ? `Reviewing candidate KNIA fault adjustment factors with adjuster guidance ("${guidance}") for ${label} (${chart.baseRatio})...`
                : `Scanning KNIA modifier catalog for candidate fault adjustment factors under ${label} (${chart.baseRatio})...`,
              `Identified ${mods.length} potentially relevant adjustment factor(s) (${oppMods.length} Counterparty, ${ourMods.length} Insured).`,
            ],
            output: {
              type: 'prose',
              text: `Identified ${mods.length} candidate adjustment factor${mods.length === 1 ? '' : 's'} under ${label} (${chart.baseRatio}) for evaluation.${guidance ? ` Guidance applied: ${guidance}.` : ''}`,
            },
          },
          {
            id: 's3-stmt-match',
            tool: 'evidence-match',
            title: `Matched ${factCount} supporting fact${factCount === 1 ? '' : 's'}`,
            runningTitle: 'Matching supporting evidence',
            durationMs: 1900,
            summary: `${factCount} fact${factCount === 1 ? '' : 's'}`,
            proseOnly: true,
            thinkingSteps: [
              `Matching Step 2 case facts (${combinedTitles}) against each candidate adjustment factor...`,
              `Linked ${factCount} corroborated field report/video fact(s) to corresponding modifier criteria.`,
            ],
            output: {
              type: 'prose',
              text: `Matched ${factCount} Step 2 case fact${factCount === 1 ? '' : 's'} under ${label}: ${cueSummary}.`,
            },
          },
          {
            id: 's3-stmt-evaluate',
            tool: 'factor-eval',
            title: 'Evaluated applicable factors',
            runningTitle: 'Evaluating applicable factors',
            durationMs: 1900,
            summary: `${oppMods.length} Counterparty · ${ourMods.length} Insured`,
            proseOnly: true,
            thinkingSteps: [
              'Evaluating party attribution, severity tiers, and exclusivity rules across matched primary evidence...',
              `Confirmed ${oppMods.length} Counterparty and ${ourMods.length} Insured applicable factor(s) against ${chart.baseRatio}.`,
            ],
            output: {
              type: 'prose',
              text: `Evaluated ${oppMods.length} Counterparty and ${ourMods.length} Insured applicable factor${mods.length === 1 ? '' : 's'} against base ratio ${chart.baseRatio}.`,
            },
          },
          {
            id: 's3-stmt-calculate',
            tool: 'knia-engine',
            title: `Calculated ${mods.length} proposed adjustment${mods.length === 1 ? '' : 's'}`,
            runningTitle: 'Calculating proposed adjustments',
            durationMs: 1800,
            summary: `${mods.length} adjustments`,
            proseOnly: true,
            thinkingSteps: [
              'Calculating proposed adjustment points and rationale from corroborated primary evidence...',
              `Prepared ${mods.length} proposed adjustment(s) relative to ${chart.baseRatio} for Step 3 review.`,
            ],
            output: {
              type: 'prose',
              text: `Calculated ${mods.length} proposed fault adjustment${mods.length === 1 ? '' : 's'} against ${chart.baseRatio}: ${modSummary || 'no adjustments proposed'}.${guidance ? ` Guidance incorporated: ${guidance}.` : ''}`,
            },
          },
        ],
      };
    }

    return {
      caseId: c.id,
      scenario: chart.title,
      guidance,
      doneGroupLabel: `Reasoned from ${factCount} case fact${factCount === 1 ? '' : 's'} · ${mods.length} modifiers`,
      runningPrefix: 'Evaluating modifiers step',
      liveAnnouncement: `Proposed ${mods.length} fault modifiers for ${label}`,
      steps: [
        {
          id: 's3-map-evidence',
          tool: 'frame-detection',
          title: `Mapped ${factCount} selected case fact${factCount === 1 ? '' : 's'}`,
          runningTitle: hasVid ? 'Scanning selected case facts (video & field report) for triggers' : 'Scanning field-report case facts for triggers',
          durationMs: 2100,
          summary: `${factCount} facts`,
          proseOnly: true,
          thinkingSteps: [
            guidance
              ? `Applying adjuster context ("${guidance}") to ${factCount} case fact(s) under ${label} (${chart.baseRatio})...`
              : `Scanning ${factCount} selected case fact(s) under ${label} (${chart.baseRatio}) for additive party fault triggers...`,
            `Matched ${combinedTitles} against KNIA comparative fault rules.`,
          ],
          output: {
            type: 'prose',
            text: `Mapped ${factCount} Step 2 case fact${factCount === 1 ? '' : 's'} under ${label} (${chart.baseRatio}): ${cueSummary}.${guidance ? ` Adjuster guidance applied: ${guidance}.` : ''}`,
          },
        },
        {
          id: 's3-score-modifiers',
          tool: 'kinematics-eval',
          title: 'Evaluated Counterparty vs Insured modifiers',
          runningTitle: 'Evaluating additive fault modifiers',
          durationMs: 2300,
          summary: `${oppMods.length} Counterparty · ${ourMods.length} Insured`,
          proseOnly: true,
          thinkingSteps: [
            'Scoring additive Counterparty (+%) and Insured (+%) fault modifiers...',
            `Balanced ${oppMods.length} Counterparty modifier(s) and ${ourMods.length} Insured modifier(s) relative to baseline ${chart.baseRatio}.`,
          ],
          output: {
            type: 'prose',
            text: `Evaluated ${oppMods.length} Counterparty and ${ourMods.length} Insured modifier${mods.length === 1 ? '' : 's'} against ${chart.baseRatio}: ${modSummary || 'no adjustments proposed'}.`,
          },
        },
        {
          id: 's3-propose-list',
          tool: 'knia-engine',
          title: `Prepared ${mods.length} fault adjustment modifiers`,
          runningTitle: 'Preparing additive modifier list',
          durationMs: 2000,
          summary: `${mods.length} modifiers`,
          proseOnly: true,
          thinkingSteps: [
            `Finalizing additive modifier list with party allocation and rationale for adjuster review in Step 3...`,
            `Ready: ${mods.length} modifier(s) prepared without altering Step 1 scenario or Step 2 proof selection.`,
          ],
          output: {
            type: 'prose',
            text: `Prepared ${mods.length} fault adjustment modifier${mods.length === 1 ? '' : 's'} for adjuster negotiation relative to base ratio ${chart.baseRatio}, keeping Step 1 scenario and Step 2 proof selection unchanged.${guidance ? ` Guidance incorporated: ${guidance}.` : ''}`,
          },
        },
      ],
    };
  };

  const rerunStep3 = (c, guidance = '') => {
    if (!c || c.isClosed) return;
    ctx.fn.prepareBranchForReanalyse?.(c, 3);
    const cleanGuidance = String(guidance || '').trim();
    if (cleanGuidance) {
      c.rerunGuidance = { ...(c.rerunGuidance || {}), 3: cleanGuidance };
    }
    c.step3AnalysedKey = null;
    if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
    logActivity(c.id, 'NEGO', cleanGuidance ? `Re-ran Step 3 modifier reasoning (${cleanGuidance})` : 'Re-ran Step 3 modifier reasoning', 'Adjuster');
    renderStep3(c, true);
  };

  const openScenarioReferenceModal = (c, chart) => {
    const dlg = dialogs.scenarioRef;
    if (!dlg || !chart) return;
    const titleEl = dlg.querySelector('[data-ux-as-ref-title]');
    const descEl = dlg.querySelector('[data-ux-as-ref-desc]');
    const bodyEl = dlg.querySelector('[data-ux-as-ref-body]');
    if (titleEl) titleEl.textContent = scenarioLabel(chart);
    if (descEl) descEl.textContent = chart.title || '';
    if (bodyEl) {
      bodyEl.innerHTML = ctx.fn.renderScenarioDetailHtml(chart, true, c?.isClosed, true);
      bodyEl.querySelector('.ux-as-split-track')?.style.setProperty('--ratio-a', String(clampRatioUnit(chart.insuredFault)));
    }
    openDialogSmooth(dlg);
    if (!bodyEl) return;
    ctx.fn.mountScenarioSimulations(bodyEl);
    bodyEl.querySelectorAll('[data-ux-replay-sim]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const svg = bodyEl.querySelector(`[data-ux-sim-stage="${btn.dataset.uxReplaySim}"] svg.ux-as-sim__svg`);
        if (svg) ctx.fn.playScenarioSimulation(svg, { force: true });
      });
    });
    bodyEl.querySelectorAll('[data-ux-sim-stage]').forEach((stageEl) => {
      stageEl.addEventListener('click', () => {
        const svg = stageEl.querySelector('svg.ux-as-sim__svg');
        if (svg) ctx.fn.playScenarioSimulation(svg, { force: true });
      });
    });
    bodyEl.querySelectorAll('[data-ux-cond-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ch = KNIA_CHART_CATALOG.find((x) => x.code === btn.dataset.uxCondChart);
        const cond = ch?.kniaBasis?.find((x) => x.id === btn.dataset.uxCondId);
        if (!ch || !cond) return;
        closeDialogSmooth(dlg);
        ctx.fn.jumpToScenarioCondition(c, ch, cond);
      });
    });
  };

  const renderStep3Body = (c, animateReveal = false) => {
    if (!ctx.fn.step3BodyEl) return;
    ctx.fn.step3BodyEl.hidden = false;

    const chart = getSelectedChart(c) || KNIA_CHART_CATALOG[0];
    const calc = computeNegotiatedRatio(c);
    const activeFactors = c.factors.filter((f) => !f.archivedUnder);
    const archivedFactors = c.factors.filter((f) => Boolean(f.archivedUnder));

    const renderMatrixCardHtml = (f) => {
      const noteOpen = store.openNoteFactorIds.has(f.id);
      const isOppAdd = isCounterpartyMod(f);
      const sideKey = isOppAdd ? 'counterparty' : 'insured';
      const weight = Math.abs(Number(f.delta) || 0);
      const signedLabel = weight === 0 ? '0%' : (isOppAdd ? `-${weight}%` : `+${weight}%`);
      const detailText = f.note ?? f.rationale ?? '';
      return `
        <div class="ux-mcard" role="listitem" tabindex="${c.isClosed ? '-1' : '0'}" data-ux-factor="${esc(f.id)}" data-status="${esc(f.status)}" data-nature="all" data-side="${sideKey}">
          <div class="ux-mcard__top">
            <div class="ux-mcard__meta">
              <span class="ux-mcard__dot ux-mcard__dot--${sideKey}" aria-hidden="true"></span>
              <span class="ux-mcard__party">${isOppAdd ? 'Counterparty' : 'Insured'}</span>
            </div>
            <span class="ux-mcard__weight ux-num" data-ux-fdelta="${esc(f.id)}">${esc(signedLabel)}</span>
          </div>
          <div class="ux-mcard__title">${esc(f.title)}</div>
          <div class="ux-mcard__badges">${renderModifierBadgesHtml(f)}</div>
          <div class="ux-mcard__foot">
            <ds-button variant="ghost" size="sm" class="ux-mcard__note-btn" data-ux-toggle-note="${esc(f.id)}" aria-expanded="${noteOpen}">${ICON_DETAILS}<span class="ux-mcard__note-label">Details</span></ds-button>
          </div>
          <div class="ux-collapse ux-mcard__note-wrap" data-open="${noteOpen}" ${noteOpen ? '' : 'inert'}>
            <div class="ux-collapse__inner">
              <div class="ux-mcard__note-inner">
                <ds-textarea class="ux-mcard__note-input" autogrow rows="1" placeholder="Enter modifier details..." aria-label="Modifier details" data-ux-factor-note="${esc(f.id)}" value="${esc(detailText)}" ${c.isClosed ? 'disabled' : ''}></ds-textarea>
              </div>
            </div>
          </div>
        </div>
      `;
    };

    const renderKanbanColHtml = (items, status) => {
      const colItems = items.filter((f) => f.status === status);
      const colLabel = ctx.fn.KB_STATUS_LABELS[status] || 'Pending';
      const colIcon = status === 'agreed' ? ICON_KB_AGREED : status === 'excluded' ? ICON_KB_EXCLUDED : ICON_KB_PENDING;
      return `
        <div class="ux-kb-column" data-status="${status}">
          <div class="ux-kb-colhead" data-status="${status}">
            ${colIcon}
            <span>${colLabel}</span>
            <ds-badge pill tone="neutral" class="ux-kb-colhead__count ux-num" data-ux-kb-col-count="${status}">${colItems.length}</ds-badge>
          </div>
          <div class="ux-kb-col" role="list" aria-label="Modifiers · ${colLabel}" data-ux-kb-col data-nature="all" data-status="${status}">
            ${colItems.map((f) => renderMatrixCardHtml(f)).join('')}
          </div>
        </div>
      `;
    };

    const initialNetShift = calc.finalOur - calc.baseOur;
    const initialDeltaDir = initialNetShift < 0 ? 'decrease' : (initialNetShift > 0 ? 'increase' : 'none');

    ctx.fn.step3BodyEl.innerHTML = `
      <div class="ux-section${animateReveal ? ' ux-reveal' : ''}">
        <section class="ux-heading-block ux-tug-card" aria-label="Negotiated fault split">
          <div class="ux-heading-block__head">
            <span class="ux-heading-block__kicker ux-num"><span class="ux-heading-block__scenario">${esc(scenarioLabel(chart))}</span> · ${esc(chart.title)}</span>
            <ds-button variant="secondary" size="sm" data-ux-open-as-ref aria-haspopup="dialog"><span>Scenario reference</span></ds-button>
          </div>
          <div class="ux-split-header">
            <div class="ux-split-side">
              <span class="ux-split-side__num" data-ux-tug-our>${calc.finalOur}%</span>
            </div>
            <div class="ux-split-center" data-ux-tug-shift></div>
            <div class="ux-split-side ux-split-side--right">
              <span class="ux-split-side__num" data-ux-tug-opp>${calc.finalOpp}%</span>
            </div>
          </div>
          ${renderSplitBarHtml({
            cls: 'ds-progress-bar ux-split-bar',
            attrs: 'data-ux-tug-bar',
            baseTick: true,
            baseShifted: calc.finalOpp !== calc.baseOpp,
            deltaHighlight: true,
            deltaDir: initialDeltaDir,
          })}
          <div class="ux-split-legend">
            <span class="ux-split-side__label"><span class="ux-as-dot ux-as-dot--insured" aria-hidden="true"></span><span>Insured</span></span>
            <span class="ux-split-side__label"><span>Counterparty</span><span class="ux-as-dot ux-as-dot--counterparty" aria-hidden="true"></span></span>
          </div>
        </section>

        <section class="ux-info-canvas" aria-label="Modifiers negotiation board">
          <div class="ux-kanban" data-ux-kanban aria-label="Negotiation modifiers board">
            <div class="ux-kb-topbar">
              <div class="ux-canvas-head__title-group">
                <h3 class="ux-title">Modifiers</h3>
                ${archivedFactors.length > 0 ? `<ds-badge pill tone="neutral" class="ux-num">${archivedFactors.length} archived</ds-badge>` : ''}
              </div>
              <ds-button variant="secondary" data-ux-open-add-modifier ${c.isClosed ? 'disabled' : ''}>${ICON_PLUS}<span>Add modifier</span></ds-button>
            </div>

            <div class="ux-kb-lane" data-nature="all" data-ux-tier="all">
              <div class="ux-kb-grid">
                ${ctx.fn.KB_STATUSES.map((st) => renderKanbanColHtml(activeFactors, st)).join('')}
              </div>
            </div>

            <div class="ux-sr-only" role="status" aria-live="polite" aria-atomic="true" data-ux-kb-live></div>
          </div>
        </section>
      </div>
    `;

    ctx.fn.step3BodyEl.querySelectorAll('.ux-mcard').forEach((el) => {
      el.style.viewTransitionName = `kb-card-${String(el.dataset.uxFactor || '').replace(/[^a-zA-Z0-9_-]/g, '')}`;
    });

    const syncGaugeLive = () => {
      const next = computeNegotiatedRatio(c);
      const barEl = ctx.fn.step3BodyEl.querySelector('[data-ux-tug-bar]');
      const baseTickEl = ctx.fn.step3BodyEl.querySelector('[data-ux-tug-base]');
      const deltaEl = ctx.fn.step3BodyEl.querySelector('[data-ux-s4-delta]');
      const oppEl = ctx.fn.step3BodyEl.querySelector('[data-ux-tug-opp]');
      const ourEl = ctx.fn.step3BodyEl.querySelector('[data-ux-tug-our]');
      const shiftEl = ctx.fn.step3BodyEl.querySelector('[data-ux-tug-shift]');

      const netOurShift = next.finalOur - next.baseOur;
      const deltaDir = netOurShift < 0 ? 'decrease' : (netOurShift > 0 ? 'increase' : 'none');
      const deltaStart = Math.min(next.finalOur, next.baseOur);
      const deltaSpan = Math.abs(netOurShift);

      barEl?.style.setProperty('--ratio-a', String(clampRatioUnit(next.finalOur)));
      baseTickEl?.style.setProperty('--base-a-scale', String(clampRatioUnit(next.baseOur)));
      if (baseTickEl) baseTickEl.dataset.shifted = String(next.finalOpp !== next.baseOpp);
      if (deltaEl) {
        deltaEl.dataset.dir = deltaDir;
        deltaEl.style.setProperty('--delta-start', String(clampRatioUnit(deltaStart)));
        deltaEl.style.setProperty('--delta-span', String(clampRatioUnit(deltaSpan)));
      }

      if (oppEl) oppEl.textContent = `${next.finalOpp}%`;
      if (ourEl) ourEl.textContent = `${next.finalOur}%`;

      if (shiftEl) {
        if (next.isOverride) {
          shiftEl.innerHTML = netOurShift !== 0
            ? `<span class="ux-split-side__label ux-s4-ratio-legend__delta ux-num" data-dir="${deltaDir}"><span class="ux-s4-ratio-legend__swatch" aria-hidden="true"></span><span>Override · Base ${next.baseOur}% → Final ${next.finalOur}%</span></span>`
            : `<span class="ux-split-side__label ux-num">Override · Base ${next.baseOur}%</span>`;
        } else if (netOurShift !== 0) {
          shiftEl.innerHTML = `<span class="ux-split-side__label ux-s4-ratio-legend__delta ux-num" data-dir="${deltaDir}"><span class="ux-s4-ratio-legend__swatch" aria-hidden="true"></span><span>Base ${next.baseOur}% → Final ${next.finalOur}%</span></span>`;
        } else {
          shiftEl.innerHTML = `<span class="ux-split-side__label ux-num">Base ${next.baseOur}%</span>`;
        }
      }

      const pendCntEl = ctx.fn.step3BodyEl.querySelector('[data-ux-kb-col-count="negotiating"]');
      const agreedCntEl = ctx.fn.step3BodyEl.querySelector('[data-ux-kb-col-count="agreed"]');
      const exclCntEl = ctx.fn.step3BodyEl.querySelector('[data-ux-kb-col-count="excluded"]');
      if (pendCntEl) pendCntEl.textContent = String(next.pendingCount);
      if (agreedCntEl) agreedCntEl.textContent = String(next.agreedCount);
      if (exclCntEl) exclCntEl.textContent = String(next.excludedCount);

      ctx.fn.renderFloatBar(c);
      return next;
    };
    syncGaugeLive();

    const autoSizeNoteFields = () => {};
    requestAnimationFrame(() => {
      autoSizeNoteFields(ctx.fn.step3BodyEl.querySelectorAll('[data-ux-factor-note]'));
    });

    ctx.fn.step3BodyEl.querySelectorAll('[data-ux-toggle-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.uxToggleNote;
        const cardEl = btn.closest('.ux-mcard');
        const noteWrap = cardEl?.querySelector('.ux-mcard__note-wrap');
        const noteInput = noteWrap?.querySelector('[data-ux-factor-note]');
        const nextOpen = !store.openNoteFactorIds.has(fid);
        if (nextOpen) store.openNoteFactorIds.add(fid);
        else store.openNoteFactorIds.delete(fid);
        btn.setAttribute('aria-expanded', String(nextOpen));
        if (noteWrap) {
          noteWrap.dataset.open = String(nextOpen);
          noteWrap.inert = !nextOpen;
        }
        if (nextOpen && noteInput) {
          autoSizeNoteFields([noteInput]);
          requestAnimationFrame(() => {
            autoSizeNoteFields([noteInput]);
            noteInput.focus({ preventScroll: true });
          });
        }
      });
    });

    ctx.fn.wireKanbanBoard(ctx.fn.step3BodyEl.querySelector('[data-ux-kanban]'), {
      disabled: Boolean(c.isClosed),
      getLabel: (cardEl) => c.factors.find((x) => x.id === cardEl.dataset.uxFactor)?.title || 'Modifier',
      canMove: ({ factorId, targetStatus }) => {
        if (targetStatus !== 'agreed') return true;
        const f = c.factors.find((x) => x.id === factorId);
        if (!f) return true;
        const conflict = findAgreedOrGroupConflict(c.factors, f);
        if (conflict) {
          showUxToast?.(`Cannot agree "${esc(f.title)}" — same exclusive group and points as "${esc(conflict.title)}".`, 3200);
          return false;
        }
        return true;
      },
      onMove: ({ factorId, targetStatus, cardEl, statusChanged }) => {
        if (c.isClosed) return;
        if (statusChanged) ctx.fn.forkDraftIfConfirmed?.(c, 'Manual edit · Step 3', { invalidateFromStep: 3 });
        const f = c.factors.find((x) => x.id === factorId);
        if (!f) return;
        f.status = targetStatus;
        cardEl.dataset.status = targetStatus;

        const orderedIds = Array.from(ctx.fn.step3BodyEl.querySelectorAll('.ux-mcard')).map((el) => el.dataset.uxFactor);
        const byId = new Map(c.factors.map((x) => [x.id, x]));
        const archived = c.factors.filter((x) => Boolean(x.archivedUnder));
        const seen = new Set();
        const reordered = [];
        orderedIds.forEach((id) => {
          const item = byId.get(id);
          if (item && !item.archivedUnder && !seen.has(id)) {
            seen.add(id);
            reordered.push(item);
          }
        });
        c.factors.forEach((x) => {
          if (!x.archivedUnder && !seen.has(x.id)) reordered.push(x);
        });
        c.factors = [...reordered, ...archived];

        if (statusChanged) c.finalOverrideInsuredPct = null;
        const nextCalc = syncGaugeLive();
        if (statusChanged) {
          logActivity(c.id, 'NEGO', `Moved "${f.title}" -> ${ctx.fn.KB_STATUS_LABELS[targetStatus] || targetStatus} (${nextCalc.text})`, 'Adjuster');
        }
        ctx.fn.syncActiveDraftFromCase?.(c);
        ctx.fn.renderCaseHistoryDock?.(c);
      },
    });

    ctx.fn.step3BodyEl.querySelectorAll('[data-ux-factor-note]').forEach((inp) => {
      const syncNote = () => {
        ctx.fn.forkDraftIfConfirmed?.(c, 'Manual edit · Step 3', { invalidateFromStep: 3 });
        const f = c.factors.find((x) => x.id === inp.dataset.uxFactorNote);
        if (!f) return;
        f.note = inp.value;
        ctx.fn.syncActiveDraftFromCase?.(c);
        autoSizeNoteFields([inp]);
      };
      inp.addEventListener('input', syncNote);
      inp.addEventListener('change', syncNote);
    });

    ctx.fn.step3BodyEl.querySelector('[data-ux-open-add-modifier]')?.addEventListener('click', () => {
      ctx.fn.openAddModifierModal(c);
    });
    ctx.fn.step3BodyEl.querySelector('[data-ux-open-as-ref]')?.addEventListener('click', () => {
      openScenarioReferenceModal(c, chart);
    });
  };

  const renderStep3 = (c, forceRun = false) => {
    if (!forceRun && ctx.fn.stoppedStepState?.[3] === c.id) {
      ctx.fn.renderFloatBar(c);
      return;
    }
    if (ctx.fn.stoppedStepState) ctx.fn.stoppedStepState[3] = null;

    if (c.versions.length === 0 && !c.isClosed) {
      ctx.fn.runningStepState[3] = false;
      if (ctx.fn.step3WrapEl) ctx.fn.step3WrapEl.hidden = true;
      if (ctx.fn.step3BodyEl) {
        ctx.fn.step3BodyEl.hidden = false;
        ctx.fn.step3BodyEl.innerHTML = `
          <div class="ux-section">
            <section class="ux-info-canvas" aria-label="Negotiation prerequisite">
              <div class="ux-empty-card">
                <div class="ds-platform-empty">
                  <strong>Corroborate proof in Step 2 first</strong>
                  <p>Confirm supporting proof and rulings before negotiating fault modifiers.</p>
                </div>
              </div>
            </section>
          </div>
        `;
      }
      bridge.stopStep3Analysis?.();
      ctx.fn.renderFloatBar(c);
      return;
    }

    const chart = getSelectedChart(c) || KNIA_CHART_CATALOG[0];
    const selectedEvidence = ctx.fn.getSelectedEvidenceList(c, chart);
    const selectedStatements = ctx.fn.getSelectedStatementsList ? ctx.fn.getSelectedStatementsList(c) : [];
    const selectedFacts = getSelectedFacts(c, chart);
    const sig = getStep3Signature(chart, selectedEvidence, selectedStatements, c);
    if (ctx.fn.step3WrapEl) ctx.fn.step3WrapEl.hidden = false;

    const computeUpdatedFactors = () => {
      const baseFactors = (c.factors || []).filter(
        (f) => f.archivedUnder || f.status !== 'negotiating' || !String(f.id || '').startsWith('f-ai-')
      );
      const activeBase = baseFactors.filter((f) => !f.archivedUnder);
      if (activeBase.length === 0) {
        const fresh = synthesizeStep3Modifiers(chart, selectedEvidence, selectedStatements, selectedFacts);
        return { all: [...baseFactors, ...fresh], preview: fresh };
      }
      const hasStmtMod = activeBase.some((f) => String(f.id || '').startsWith('f-ai-stmt-'));
      const usedSet = new Set(activeBase.map((f) => f.catalogId).filter(Boolean));
      const stmtMod = !hasStmtMod ? buildStatementModifier(chart, selectedStatements, selectedFacts, usedSet) : null;
      const nextAll = stmtMod ? [...baseFactors, stmtMod] : baseFactors;
      return { all: nextAll, preview: nextAll.filter((f) => !f.archivedUnder) };
    };

    if (c.step3AnalysedKey !== sig || forceRun) {
      const targetKey = `${c.id}:${sig}:live:${forceRun ? Date.now() : 'init'}`;
      if (ctx.fn.step3AnalysingEl?.dataset.renderedKey === targetKey && !forceRun) return;
      if (ctx.fn.step3AnalysingEl) ctx.fn.step3AnalysingEl.dataset.renderedKey = targetKey;
      if (ctx.fn.step3BodyEl) {
        ctx.fn.step3BodyEl.innerHTML = '';
        ctx.fn.step3BodyEl.hidden = true;
      }
      ctx.fn.runningStepState[3] = true;
      ctx.fn.renderVideoTimeline(c);
      ctx.fn.renderFloatBar(c);
      const factorPlan = computeUpdatedFactors();
      bridge.startStep3Analysis?.(buildStep3AnalysisRecord(c, chart, selectedEvidence, selectedStatements, selectedFacts), {
        instantCollapsed: false,
        overlayPlan: caseHasVideo(c) ? buildStep3OverlayPlan(c, chart, selectedEvidence, factorPlan.preview) : null,
        onRerun: (guidance) => ctx.fn.openRerunConfirmModal({
          title: 'Re-analyse fault modifiers?',
          description: ctx.fn.hasNextStepDataForCase?.(c, 3)
            ? 'Step 4 already has AI report data. A new Draft branch will be created and your previous work will be preserved.'
            : 'Step 4 is still locked. Re-analysing updates the current Draft in place without creating a new branch.',
          onConfirm: () => rerunStep3(c, guidance),
        }),
        rerunDisabled: Boolean(c.isClosed),
        onComplete: () => {
          ctx.fn.runningStepState[3] = false;
          c.factors = computeUpdatedFactors().all;
          c.step3AnalysedKey = sig;
          if (ctx.fn.step3AnalysingEl) ctx.fn.step3AnalysingEl.dataset.renderedKey = `${c.id}:${sig}:done`;
          if (c.pendingSourceReanalyse) {
            const stopAuto = Boolean(c.pendingSourceReanalyse.stopAuto);
            c.pendingSourceReanalyse = null;
            if (stopAuto) ctx.fn.stopAutoRun?.(c, { silent: true });
            ctx.fn.forkDraftIfConfirmed?.(c, 'Field report updated', { invalidateFromStep: 1 });
            c.analysisDone = false;
            c.evidenceAnalysedChart = null;
            c.step3AnalysedKey = null;
            if (ctx.fn.analysingEl) delete ctx.fn.analysingEl.dataset.renderedKey;
            showUxToast?.('Running Step 1 with updated field report.', 3200, 'info');
            ctx.fn.selectStep?.(1);
            return;
          }
          renderStep3Body(c, true);
          ctx.fn.renderFloatBar(c);
          ctx.fn.syncActiveDraftFromCase?.(c);
          ctx.fn.renderCaseHistoryDock?.(c);
          ctx.fn.onAutoStepReady?.(c, 3);
        },
      });
      return;
    }

    ctx.fn.runningStepState[3] = false;
    const doneKey = `${c.id}:${sig}:done`;
    if (ctx.fn.step3AnalysingEl && ctx.fn.step3AnalysingEl.dataset.renderedKey !== doneKey) {
      ctx.fn.step3AnalysingEl.dataset.renderedKey = doneKey;
      bridge.startStep3Analysis?.(buildStep3AnalysisRecord(c, chart, selectedEvidence, selectedStatements, selectedFacts), {
        instantCollapsed: true,
        onRerun: (guidance) => ctx.fn.openRerunConfirmModal({
          title: 'Re-analyse fault modifiers?',
          description: ctx.fn.hasNextStepDataForCase?.(c, 3)
            ? 'Step 4 already has AI report data. A new Draft branch will be created and your previous work will be preserved.'
            : 'Step 4 is still locked. Re-analysing updates the current Draft in place without creating a new branch.',
          onConfirm: () => rerunStep3(c, guidance),
        }),
        rerunDisabled: Boolean(c.isClosed),
      });
    }
    renderStep3Body(c, false);
    ctx.fn.renderFloatBar(c);
    if (ctx.fn.isAutoRunningForCase?.(c)) ctx.fn.onAutoStepReady?.(c, 3);
  };

  const openCloseCaseModal = (c) => {
    const dlg = dialogs.closeCase;
    if (!dlg || !c || c.isClosed) return;
    openDialogSmooth(dlg);
  };

  ctx.fn.getStep3Signature = getStep3Signature;
  ctx.fn.renderStep3Body = renderStep3Body;
  ctx.fn.renderStep3 = renderStep3;
  ctx.fn.openCloseCaseModal = openCloseCaseModal;
}
