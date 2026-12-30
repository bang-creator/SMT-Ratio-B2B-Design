import { bindCompare, compareButton } from './step1-scenarios.js';
import { scenarioHeadingHtml, bindScenarioHeading } from './step2-evidence.js';
import { isAnalysing, analysisPresence, warnIfBusy } from './analysis-presence.js';
import { markPeerEdit, peerEditor } from './collaboration.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import {
  clampRatioUnit,
  esc,
  isCounterpartyMod,
  modifierPartyLabel,
  renderSplitBarHtml,
} from '../../shared/formatters.js';
import { renderModifierCardHtml } from '../../shared/ui-patterns.js';
import {
  computeNegotiatedRatio,
  findAgreedGroupFactors,
  getModifierDisplayPct,
  getSelectedChart,
  hasSameCatalogModifierForParty,
} from '../../shared/ratio-math.js';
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
  getLiveAdjustmentOptions,
  findLiveAdjustmentForText,
  matchCatalogModifierForText,
  renderModifierBadgesHtml,
} from '../../data/modifier-catalog.js';
import { buildStep3OverlayPlan } from '../analysing/video-overlay.js';

export function bindAdjustmentDetails(root, store) {
  const autoSizeNoteFields = () => {};
  requestAnimationFrame(() => {
    autoSizeNoteFields(root.querySelectorAll('[data-ux-factor-note]'));
  });

  root.querySelectorAll('[data-ux-toggle-note]').forEach((btn) => {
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
  return autoSizeNoteFields;
}

function speedControls(f, locked) {
  const badge = f.catalogId ? renderModifierBadgesHtml(f)
    : f.status === 'excluded' ? '' : '<ds-badge pill tone="warning">Needs review</ds-badge>';
  if (locked) return badge;
  return `${badge}<ds-select data-speed-level placeholder="Choose level" aria-label="Speeding level"></ds-select>`;
}

// Keep a read-only counterpart for each visible adjustment, including manual additions.
function kniaComparison(factor, rules, chartCode) {
  const { id, title, side, reference, category } = factor;
  const card = { id: `knia-${id}`, title, side };
  const ruleId = factor.catalogId === 'mod-speed-20' ? 'knia-32-1-severe' : reference?.ruleId;
  const rule = ruleId ? rules.find(r => r.id === ruleId)
    : rules.find(r => r.name === title) || rules.find(r =>
      (category === 'substantial' || category === 'severe') && r.adjustmentType === category);
  if (!rule?.enabled) {
    return { ...card, referenceStatus: rule ? 'Disabled' : 'Needs review',
      note: rule ? 'This KNIA rule is disabled in Ratio Config.' : 'No KNIA rule is mapped to this adjustment.' };
  }
  const detail = reference?.ruleId === rule.id ? reference.note : rule.details.condition;
  const note = rule.chartCodes.includes(chartCode) ? detail : `Sample reference from ${rule.scopeLabel}. ${detail}`;
  return { ...card, signedPct: rule.signedPct, category: rule.adjustmentType, note };
}

export function negotiationBoardHtml(ctx, c) {
  const { store } = ctx;
  const activeFactors = c.factors.filter((f) => !f.archivedUnder);
  const archivedFactors = c.factors.filter((f) => Boolean(f.archivedUnder));

  const adjustmentEditor = id => !ctx.fn.isViewOnly(c) && peerEditor(c, `adjustment:${id}`);
  const renderMatrixCardHtml = (f, reference = false) => {
    const noteOpen = store.openNoteFactorIds.has(f.id);
    const isOppAdd = isCounterpartyMod(f);
    const sideKey = isOppAdd ? 'counterparty' : 'insured';
    const displayPct = getModifierDisplayPct(f);
    const signedLabel = displayPct === 0 ? '0%' : `${displayPct > 0 ? '+' : ''}${displayPct}%`;
    const detailText = f.note ?? f.rationale ?? '';
    return renderModifierCardHtml({
      factor: f,
      sideKey,
      partyLabel: isOppAdd ? 'Counterparty' : 'Insured',
      signedLabel: f.referenceStatus || (f.manualSpeed && !f.catalogId) ? '' : signedLabel,
      badgesHtml: f.referenceStatus
        ? `<ds-badge pill tone="neutral">${f.referenceStatus}</ds-badge>`
        : f.manualSpeed ? speedControls(f, ctx.fn.isViewOnly(c) || adjustmentEditor(f.id)) : renderModifierBadgesHtml(f),
      detailText,
      noteOpen,
      isClosed: reference || ctx.fn.isViewOnly(c) || Boolean(adjustmentEditor(f.id)),
      detailsIcon: ICON_DETAILS,
    });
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
          <div class="ux-kb-col" role="list" aria-label="Adjustments · ${colLabel}" data-ux-kb-col data-nature="all" data-status="${status}">
          ${colItems.map((f) => renderMatrixCardHtml(f)).join('')}
        </div>
      </div>
    `;
  };
  const refOpen = Boolean(c.kniaReferenceOpen);
  const references = c.videoChart
    ? activeFactors.map(f => kniaComparison(f, store.kniaAdjustments, c.videoChart.code))
    : [];
  return `
    <section class="ux-info-canvas ux-s4-stack" aria-label="Adjustments negotiation board">
      <div class="ux-kb-topbar">
        <div class="ux-canvas-head__title-group">
          <h3 class="ux-title">Adjustments</h3>
          ${archivedFactors.length > 0 ? `<ds-badge pill tone="neutral" class="ux-num">${archivedFactors.length} archived</ds-badge>` : ''}
        </div>
        <div class="ux-toolbar-group">
          ${c.videoChart ? compareButton(refOpen, 'KNIA reference') : ''}
          <ds-button variant="${c.videoChart ? 'primary' : 'secondary'}" data-ux-open-add-modifier ${ctx.fn.isViewOnly(c) ? 'disabled' : ''}>${ICON_PLUS}<span>Add adjustment</span></ds-button>
        </div>
      </div>
      ${c.videoChart ? `
        <div class="ux-compare-collapse" id="vu-knia-reference" data-ux-compare-wrap data-open="${refOpen}" aria-hidden="${!refOpen}" ${refOpen ? '' : 'inert'}>
          <div class="ux-compare-collapse__inner">
            ${references.length ? `<div class="ux-ev-list" role="list" aria-label="KNIA reference">
              ${references.map(f => renderMatrixCardHtml(f, true)).join('')}
            </div>` : '<p class="ux-subtitle">No adjustments to compare.</p>'}
          </div>
        </div>` : ''}
      <div class="ux-kanban" data-ux-kanban aria-label="Negotiation adjustments board">
        <div class="ux-kb-lane" data-nature="all" data-ux-tier="all">
          <div class="ux-kb-grid">
            ${ctx.fn.KB_STATUSES.map((st) => renderKanbanColHtml(activeFactors, st)).join('')}
          </div>
        </div>
        <div class="ux-sr-only" role="status" aria-live="polite" aria-atomic="true" data-ux-kb-live></div>
      </div>
    </section>
  `;
}

export function registerStep3Negotiate(ctx) {
  const { bridge, closeDialogSmooth, dialogs, logActivity, openDialogSmooth, showUxToast, store } = ctx;
  let pendingAdjustmentChoice = null;

  const adjustmentChoiceDlg = dialogs.adjustmentChoice;
  const finishAdjustmentChoice = (keepCandidate) => {
    const pending = pendingAdjustmentChoice;
    pendingAdjustmentChoice = null;
    if (!pending) return;
    closeDialogSmooth(adjustmentChoiceDlg);
    [pending.current, ...pending.others].forEach((item) => { item.status = keepCandidate ? 'excluded' : (item === pending.current ? 'agreed' : 'excluded'); });
    pending.candidate.status = keepCandidate ? 'agreed' : 'excluded';
    pending.caseRef.finalOverrideInsuredPct = null;
    renderStep3Body(pending.caseRef, false, pending.context);
    pending.context.fn.syncActiveDraftFromCase?.(pending.caseRef);
    pending.context.fn.renderCaseHistoryDock?.(pending.caseRef);
  };

  const openAdjustmentChoiceDialog = ({ caseRef, candidate, current, others = [], context = ctx } = {}) => {
    if (!adjustmentChoiceDlg || !caseRef || !candidate || !current) return false;
    pendingAdjustmentChoice = { caseRef, candidate, current, others, context };
    const titleEl = adjustmentChoiceDlg.querySelector('[data-ux-adjustment-choice-title]');
    const descEl = adjustmentChoiceDlg.querySelector('[data-ux-adjustment-choice-desc]');
    const keepCurrentEl = adjustmentChoiceDlg.querySelector('[data-ux-adjustment-keep-current]');
    const keepCandidateEl = adjustmentChoiceDlg.querySelector('[data-ux-adjustment-keep-candidate]');
    if (titleEl) titleEl.textContent = 'Choose adjustment';
    const formatChoice = (item) => `${item.title} (${getModifierDisplayPct(item) > 0 ? '+' : ''}${getModifierDisplayPct(item)}%)`;
    if (descEl) descEl.textContent = `${formatChoice(current)} and ${formatChoice(candidate)} have the same value in ${candidate.exclusionGroupName || 'this exclusion group'}. Keep one applied adjustment.`;
    if (keepCurrentEl) keepCurrentEl.textContent = 'Keep current';
    if (keepCandidateEl) keepCandidateEl.textContent = 'Apply new';
    openDialogSmooth(adjustmentChoiceDlg);
    return true;
  };

  ctx.fn.openAdjustmentChoiceDialog = openAdjustmentChoiceDialog;

  adjustmentChoiceDlg?.querySelector('[data-ux-adjustment-keep-current]')?.addEventListener('click', () => finishAdjustmentChoice(false));
  adjustmentChoiceDlg?.querySelector('[data-ux-adjustment-keep-candidate]')?.addEventListener('click', () => finishAdjustmentChoice(true));
  adjustmentChoiceDlg?.addEventListener('ds-close', () => { pendingAdjustmentChoice = null; });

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

  const getLiveAdjustments = (chartCode) => getLiveAdjustmentOptions(
    store.rules,
    chartCode,
    store.ruleModifierGroups
  );

  const pickCatalogModifier = (text, fallbackIds = [], used = new Set(), liveOptions = []) => {
    const markUsed = (item) => {
      used.add(item.id);
      if (item.catalogId) used.add(item.catalogId);
      return item;
    };
    const isUsed = (item) => used.has(item.id) || (item.catalogId && used.has(item.catalogId));
    const liveMatched = findLiveAdjustmentForText(text, liveOptions, used);
    if (liveMatched) return markUsed(liveMatched);
    for (const fid of fallbackIds) {
      const liveFallback = liveOptions.find((item) => item.catalogId === fid && !isUsed(item));
      if (liveFallback) return markUsed(liveFallback);
    }
    const liveUnused = liveOptions.find((item) => !isUsed(item));
    if (liveUnused) return markUsed(liveUnused);
    if (liveOptions.length) return null;
    const matched = matchCatalogModifierForText(text, used);
    if (matched) {
      return markUsed(matched);
    }
    for (const fid of fallbackIds) {
      if (!used.has(fid)) {
        const found = getCatalogModifierById(fid);
        if (found) {
          return markUsed(found);
        }
      }
    }
    const anyUnused = MODIFIER_CATALOG.find((m) => !used.has(m.id)) || MODIFIER_CATALOG[0];
    return markUsed(anyUnused);
  };

  const buildAdjustmentFactor = (id, mod, data = {}) => {
    if (!mod) return null;
    return {
      id,
      catalogId: mod.catalogId || null,
      adjustmentId: mod.ruleId || null,
      side: data.side,
      group: data.group || 'Adjustment',
      title: mod.reason,
      category: mod.category,
      exclusive: Boolean(mod.exclusive),
      orGroup: mod.orGroup ?? null,
      exclusionGroupName: mod.groupName || '',
      trigger: mod.trigger || '',
      rationale: data.rationale || '',
      delta: mod.points,
      signedPct: mod.signedPct,
      status: data.status || 'negotiating',
      note: [data.note || data.rationale || '', mod.trigger ? `Trigger: ${mod.trigger}` : ''].filter(Boolean).join(' · '),
    };
  };

  const buildStatementModifier = (chart, selectedStatements = [], selectedFacts = [], used = new Set()) => {
    const liveOptions = getLiveAdjustments(chart?.code);
    if (!liveOptions.length) return null;
    const overrideFact = selectedFacts.find((f) => f.resolution?.overridesVideo);
    if (overrideFact) {
      const chosenSrc = overrideFact.chosenOption?.sources?.[0];
      const roleLabel = chosenSrc?.roleLabel || 'Field report';
      const atZeroOur = (chart?.insuredFault ?? 0) <= 0;
      const party = chosenSrc?.party || 'insured';
      const mod = pickCatalogModifier(
        `${overrideFact.title} ${overrideFact.resolution.reason}`,
        ['mod-improper-lane-pos', 'mod-distracted-driving', 'mod-yield-line-breach'],
        used,
        liveOptions
      );
      return buildAdjustmentFactor(`f-ai-stmt-${Date.now()}`, mod, {
        side: party === 'insured' ? (atZeroOur ? 'insured' : 'counterparty') : 'insured',
        group: 'Conduct',
        rationale: `${roleLabel} (${overrideFact.title}): ${overrideFact.resolution.reason}`,
        note: `${roleLabel} basis confirmed over video (${overrideFact.resolution.reason})`,
      });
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
      used,
      liveOptions
    );
    if (ex0.status === 'matched') {
      return buildAdjustmentFactor(`f-ai-stmt-${Date.now()}`, mod, {
        side: atZeroOur ? 'insured' : 'counterparty',
        group: 'Conduct',
        rationale: `${roleLabel} (${statusMeta.label}): "${exText}"${extraNote}`,
        note: `Field report aligned with evidence${extraNote}`,
      });
    }
    if (ex0.status === 'unmatched') {
      return buildAdjustmentFactor(`f-ai-stmt-${Date.now()}`, mod, {
        side: atZeroOur ? 'insured' : 'counterparty',
        group: 'Conduct',
        rationale: `${roleLabel} (${statusMeta.label}): ${ex0.evidenceNote || exText}${extraNote}`,
        note: `Field report differed from video evidence${extraNote}`,
      });
    }
    return buildAdjustmentFactor(`f-ai-stmt-${Date.now()}`, mod, {
      side: 'insured',
      group: 'Situational',
      rationale: `${roleLabel} (${statusMeta.label}): "${exText}"${extraNote}`,
      note: `Field report noted in fault analysis${extraNote}`,
    });
  };

  const synthesizeStep3Modifiers = (chart, selectedEvidence, selectedStatements = [], selectedFacts = []) => {
    const label = scenarioLabel(chart);
    const liveOptions = getLiveAdjustments(chart?.code);
    if (!liveOptions.length) return [];
    const items = [];
    const used = new Set();
    const atZeroOur = (chart?.insuredFault ?? 0) <= 0;
    const atFullOur = (chart?.insuredFault ?? 0) >= 100;
    const f0 = selectedFacts[0];
    const f1 = selectedFacts[1];

    if (f0) {
      const srcDesc = describeFactSources(f0);
      const mod0 = pickCatalogModifier(`${f0.title} ${chart.title}`, ['mod-no-turn-signal', 'mod-red-signal-breach'], used, liveOptions);
      const factor = buildAdjustmentFactor(`f-ai-${Date.now()}-1`, mod0, {
        side: atZeroOur ? 'insured' : 'counterparty',
        group: 'Situational',
        rationale: `${f0.title} — ${srcDesc} (${label})`,
      });
      if (factor) items.push(factor);
    } else if (selectedEvidence[0]) {
      const ev0 = selectedEvidence[0];
      const ev0Rationale = `${ev0.title} (${ctx.fn.formatEvidenceCue(ev0)} on Cam ${ev0.cam}, ${label})`;
      const mod0 = pickCatalogModifier(`${ev0.title} ${chart.title}`, ['mod-no-turn-signal', 'mod-red-signal-breach'], used, liveOptions);
      const factor = buildAdjustmentFactor(`f-ai-${Date.now()}-1`, mod0, {
        side: atZeroOur ? 'insured' : 'counterparty',
        group: 'Situational',
        rationale: ev0Rationale,
      });
      if (factor) items.push(factor);
    }

    if (f1) {
      const oppHeavy = chart.insuredFault >= 50;
      const srcDesc1 = describeFactSources(f1);
      const mod1 = pickCatalogModifier(`${f1.title} ${chart.title}`, ['mod-speed-10', 'mod-blind-spot-accel'], used, liveOptions);
      const factor = buildAdjustmentFactor(`f-ai-${Date.now()}-2`, mod1, {
        side: atZeroOur ? 'insured' : (atFullOur ? 'counterparty' : (oppHeavy ? 'insured' : 'counterparty')),
        group: 'Conduct',
        rationale: `${f1.title} — ${srcDesc1}`,
      });
      if (factor) items.push(factor);
    } else if (selectedEvidence[1]) {
      const ev1 = selectedEvidence[1];
      const oppHeavy = chart.insuredFault >= 50;
      const ev1Rationale = `${ev1.title} (${ctx.fn.formatEvidenceCue(ev1)} on Cam ${ev1.cam})`;
      const mod1 = pickCatalogModifier(`${ev1.title} ${chart.title}`, ['mod-speed-10', 'mod-blind-spot-accel'], used, liveOptions);
      const factor = buildAdjustmentFactor(`f-ai-${Date.now()}-2`, mod1, {
        side: atZeroOur ? 'insured' : (atFullOur ? 'counterparty' : (oppHeavy ? 'insured' : 'counterparty')),
        group: 'Conduct',
        rationale: ev1Rationale,
      });
      if (factor) items.push(factor);
    }

    const modSight = pickCatalogModifier('sightline occlusion corner visibility', ['mod-obstructed-sightline', 'mod-narrow-merge-taper'], used, liveOptions);
    const sightlineRationale = `Road geometry & occlusion check for ${label}`;
    const sightlineFactor = buildAdjustmentFactor(`f-ai-${Date.now()}-3s`, modSight, {
      side: 'insured',
      group: 'Situational',
      rationale: sightlineRationale,
    });
    if (sightlineFactor) items.push(sightlineFactor);
    const modLookout = pickCatalogModifier('reaction lookout braking', ['mod-late-braking', 'mod-distracted-driving'], used, liveOptions);
    const lookoutRationale = `Standard comparative check for ${label}`;
    const lookoutFactor = buildAdjustmentFactor(`f-ai-${Date.now()}-3`, modLookout, {
      side: 'insured',
      group: 'Conduct',
      rationale: lookoutRationale,
    });
    if (lookoutFactor) items.push(lookoutFactor);
    const stmtMod = buildStatementModifier(chart, selectedStatements, selectedFacts, used);
    if (stmtMod) items.push(stmtMod);
    return items;
  };

  const buildStep3AnalysisRecord = (c, chart, selectedEvidence, selectedStatements = [], selectedFacts = []) => {
    const label = scenarioLabel(chart);
    const factStep = c.videoChart ? 'Analysis' : 'Step 2';
    const reviewStep = c.videoChart ? 'Negotiation' : 'Step 3';
    const inputs = c.videoChart ? 'the selected facts' : 'Step 1 scenario or Step 2 proof selection';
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
    const modSummary = mods.map((m) => {
      const pct = getModifierDisplayPct(m);
      return `${modifierPartyLabel(m)} ${m.title} (${pct > 0 ? '+' : ''}${pct}%)`;
    }).join('; ');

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
                : `Scanning active adjustment rules for candidate fault factors under ${label} (${chart.baseRatio})...`,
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
              `Matching ${factStep} case facts (${combinedTitles}) against each candidate adjustment factor...`,
              `Linked ${factCount} corroborated field report/video fact(s) to corresponding adjustment triggers.`,
            ],
            output: {
              type: 'prose',
              text: `Matched ${factCount} ${factStep} case fact${factCount === 1 ? '' : 's'} under ${label}: ${cueSummary}.`,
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
              `Prepared ${mods.length} proposed adjustment(s) relative to ${chart.baseRatio} for ${reviewStep} review.`,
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
      doneGroupLabel: `Reasoned from ${factCount} case fact${factCount === 1 ? '' : 's'} · ${mods.length} adjustments`,
      runningPrefix: 'Evaluating adjustments step',
      liveAnnouncement: `Proposed ${mods.length} fault adjustments for ${label}`,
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
            text: `Mapped ${factCount} ${factStep} case fact${factCount === 1 ? '' : 's'} under ${label} (${chart.baseRatio}): ${cueSummary}.${guidance ? ` Adjuster guidance applied: ${guidance}.` : ''}`,
          },
        },
        {
          id: 's3-score-modifiers',
          tool: 'kinematics-eval',
          title: 'Evaluated Counterparty vs Insured adjustments',
          runningTitle: 'Evaluating additive fault adjustments',
          durationMs: 2300,
          summary: `${oppMods.length} Counterparty · ${ourMods.length} Insured`,
          proseOnly: true,
          thinkingSteps: [
            'Scoring additive Counterparty (+%) and Insured (+%) fault adjustments...',
            `Balanced ${oppMods.length} Counterparty adjustment(s) and ${ourMods.length} Insured adjustment(s) relative to baseline ${chart.baseRatio}.`,
          ],
          output: {
            type: 'prose',
              text: `Evaluated ${oppMods.length} Counterparty and ${ourMods.length} Insured adjustment${mods.length === 1 ? '' : 's'} against ${chart.baseRatio}: ${modSummary || 'no adjustments proposed'}.`,
          },
        },
        {
          id: 's3-propose-list',
          tool: 'knia-engine',
          title: `Prepared ${mods.length} fault adjustments`,
          runningTitle: 'Preparing adjustment list',
          durationMs: 2000,
          summary: `${mods.length} adjustments`,
          proseOnly: true,
          thinkingSteps: [
            `Finalizing adjustment list with party allocation and rationale for adjuster review in ${reviewStep}...`,
            `Ready: ${mods.length} adjustment(s) prepared without altering ${inputs}.`,
          ],
          output: {
            type: 'prose',
            text: `Prepared ${mods.length} fault adjustment${mods.length === 1 ? '' : 's'} for adjuster negotiation relative to base ratio ${chart.baseRatio}, keeping ${c.videoChart ? 'the selected facts' : 'Step 1 scenario and Step 2 proof selection'} unchanged.${guidance ? ` Guidance incorporated: ${guidance}.` : ''}`,
          },
        },
      ],
    };
  };

  const rerunStep3 = (c, guidance = '') => {
    if (!c || ctx.fn.isViewOnly(c)) return;
    if (ctx.fn.prepareBranchForReanalyse?.(c, 3)?.blocked) return;
    const cleanGuidance = String(guidance || '').trim();
    if (cleanGuidance) {
      c.rerunGuidance = { ...(c.rerunGuidance || {}), 3: cleanGuidance };
    }
    c.step3AnalysedKey = null;
    if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
    logActivity(c.id, 'NEGO', cleanGuidance ? `Re-ran Step 3 adjustment reasoning (${cleanGuidance})` : 'Re-ran Step 3 adjustment reasoning', 'Adjuster');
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

  const defaultContext = ctx;
  const renderStep3Body = (c, animateReveal = false, ctx = defaultContext) => {
    const { store, logActivity } = ctx;
    if (!ctx.fn.step3BodyEl) return;
    ctx.fn.step3BodyEl.hidden = false;

    const chart = c.videoChart || getSelectedChart(c) || KNIA_CHART_CATALOG[0];
    const calc = computeNegotiatedRatio(c);
    const adjustmentEditor = id => !ctx.fn.isViewOnly(c) && peerEditor(c, `adjustment:${id}`);
    const referenceAction = `<ds-button variant="secondary" size="sm" data-ux-open-as-ref aria-haspopup="dialog"><span>Scenario reference</span></ds-button>`;
    const initialNetShift = calc.finalOur - calc.baseOur;
    const initialDeltaDir = initialNetShift < 0 ? 'decrease' : (initialNetShift > 0 ? 'increase' : 'none');

    const gaugeHtml = `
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
    `;
    // A local card edit should leave the ratio and the running scenario animation in place.
    const currentBoard = c.videoChart && !animateReveal && ctx.fn.step3BodyEl.querySelector('[data-ux-kanban]')?.closest('.ux-info-canvas');
    if (currentBoard) currentBoard.outerHTML = negotiationBoardHtml(ctx, c);
    else ctx.fn.step3BodyEl.innerHTML = `
      <div class="ux-section${animateReveal ? ' ux-reveal' : ''}">
        ${c.videoChart ? scenarioHeadingHtml(ctx, chart, '', gaugeHtml) : `<section class="ux-heading-block ux-tug-card" aria-label="Negotiated fault split">
          <div class="ux-heading-block__head">
            <span class="ux-heading-block__kicker ux-num"><span class="ux-heading-block__scenario">${esc(scenarioLabel(chart))}</span> · ${esc(chart.title)}</span>
            ${referenceAction}
          </div>
          ${gaugeHtml}
        </section>`}

        ${negotiationBoardHtml(ctx, c)}
      </div>
    `;

    if (c.videoChart) bindCompare(ctx.fn.step3BodyEl, c, 'kniaReferenceOpen');
    const board = ctx.fn.step3BodyEl.querySelector('[data-ux-kanban]');
    board.querySelectorAll('.ux-mcard').forEach((el) => {
      const editor = adjustmentEditor(el.dataset.uxFactor);
      if (editor) {
        markPeerEdit(el, editor);
        el.dataset.readonly = 'true';
        const hint = `${editor.name} is editing Details. View only.`;
        el.setAttribute('aria-label', hint);
        el.title = hint;
      }
      el.style.viewTransitionName = `kb-card-${String(el.dataset.uxFactor || '').replace(/[^a-zA-Z0-9_-]/g, '')}`;
    });

    ctx.fn.syncHeaderVersionChip(c);
    const scenario = ctx.fn.step3BodyEl.querySelector('.ux-heading-block--s2');
    if (scenario && !currentBoard) bindScenarioHeading(ctx, ctx.fn.step3BodyEl, chart);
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
        if (c.videoChart) {
          const change = netOurShift ? ` · ${netOurShift > 0 ? '+' : ''}${netOurShift} pp` : '';
          shiftEl.innerHTML = `<span class="ux-split-side__label ux-num">Internal base ${next.baseOur} : ${next.baseOpp}${change}</span>`;
        } else if (next.isOverride) {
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

    const autoSizeNoteFields = bindAdjustmentDetails(ctx.fn.step3BodyEl, store);

    const level = board.querySelector('[data-speed-level]');
    if (level) {
      const factor = c.factors.find(f => f.manualSpeed);
      const levels = [
        { value: 'mod-speed-10', label: '10–19 km/h over limit' },
        { value: 'mod-speed-20', label: '20+ km/h over limit' },
      ];
      level.options = levels;
      level.value = factor.catalogId || '';
      level.addEventListener('ds-change', e => {
        const selected = levels.find(item => item.value === e.detail.value);
        if (!selected || selected.value === factor.catalogId) return;
        const mod = getCatalogModifierById(selected.value);
        Object.assign(factor, {
          title: `Speeding (${selected.label})`, catalogId: mod.id, category: mod.category, orGroup: mod.orGroup,
          signedPct: mod.points, delta: mod.points, status: 'negotiating',
        });
        c.finalOverrideInsuredPct = null;
        renderStep3Body(c, false, ctx);
        const nextLevel = ctx.fn.step3BodyEl.querySelector('[data-speed-level]');
        nextLevel?.focus({ preventScroll: true });
        nextLevel?.scrollIntoView({ block: 'nearest' });
      });
    }

    ctx.fn.wireKanbanBoard(board, {
      statusLabels: ctx.fn.KB_STATUS_LABELS,
      disabled: ctx.fn.isViewOnly(c),
      getLabel: (cardEl) => c.factors.find((x) => x.id === cardEl.dataset.uxFactor)?.title || 'Adjustment',
      canMove: ({ factorId, targetStatus }) => {
        if (targetStatus !== 'agreed') return true;
        const f = c.factors.find((x) => x.id === factorId);
        if (!f) return true;
        if (f.manualSpeed && !f.catalogId) {
          ctx.showUxToast('Choose a speeding level before moving to Agreed.', 2600, 'info');
          level?.focus();
          return false;
        }
        const groupItems = findAgreedGroupFactors(c.factors, f);
        if (!groupItems.length) return true;
        const strongest = Math.max(...groupItems.map((item) => Math.abs(Number(item.signedPct ?? item.delta) || 0)));
        const candidatePoints = Math.abs(Number(f.signedPct ?? f.delta) || 0);
        if (candidatePoints > strongest) {
          groupItems.forEach((item) => { item.status = 'excluded'; });
          const excludedCol = ctx.fn.step3BodyEl.querySelector('[data-ux-kb-col][data-status="excluded"]');
          groupItems.forEach((item) => {
            const oldCard = ctx.fn.step3BodyEl.querySelector(`.ux-mcard[data-ux-factor="${CSS.escape(item.id)}"]`);
            if (oldCard && excludedCol) {
              oldCard.dataset.status = 'excluded';
              excludedCol.append(oldCard);
            }
          });
          showUxToast?.(`Applied "${esc(f.title)}". Lower-value adjustments in this group are excluded.`, 3200, 'info');
          return true;
        }
        if (candidatePoints < strongest) {
          f.status = 'excluded';
          showUxToast?.(`Excluded "${esc(f.title)}". A stronger adjustment is already applied.`, 3200, 'info');
          renderStep3Body(c, false, ctx);
          return false;
        }
        const current = groupItems.find((item) => Math.abs(Number(item.signedPct ?? item.delta) || 0) === strongest) || groupItems[0];
        const others = groupItems.filter((item) => item !== current);
        openAdjustmentChoiceDialog({ caseRef: c, candidate: f, current, others, context: ctx });
        return false;
      },
      onMove: ({ factorId, targetStatus, cardEl, statusChanged }) => {
        if (ctx.fn.isViewOnly(c)) return;
        if (statusChanged && ctx.fn.forkDraftIfConfirmed?.(c, 'Manual edit · Step 3', { invalidateFromStep: 3 }) === false) return;
        const f = c.factors.find((x) => x.id === factorId);
        if (!f) return;
        f.status = targetStatus;
        cardEl.dataset.status = targetStatus;

        const orderedIds = Array.from(board.querySelectorAll('.ux-mcard')).map((el) => el.dataset.uxFactor);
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

    board.querySelectorAll('[data-ux-factor-note]').forEach((inp) => {
      const syncNote = () => {
        if (ctx.fn.forkDraftIfConfirmed?.(c, 'Manual edit · Step 3', { invalidateFromStep: 3 }) === false) return;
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

    if (c.versions.length === 0 && !ctx.fn.isViewOnly(c)) {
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
                  <p>Confirm supporting proof and rulings before negotiating adjustments.</p>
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

    const chart = c.videoChart || getSelectedChart(c) || KNIA_CHART_CATALOG[0];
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
      const nextAll = stmtMod && !hasSameCatalogModifierForParty(activeBase, stmtMod)
        ? [...baseFactors, stmtMod]
        : baseFactors;
      return { all: nextAll, preview: nextAll.filter((f) => !f.archivedUnder) };
    };

    if (!ctx.fn.inactiveDraft(c) && (c.step3AnalysedKey !== sig || forceRun || isAnalysing(c, 3))) {
      const targetKey = `${c.id}:${c.versioning.activeNodeId}:step3:live`;
      if (ctx.fn.step3AnalysingEl?.dataset.renderedKey === targetKey && isAnalysing(c, 3)) return;
      if (ctx.fn.step3AnalysingEl) ctx.fn.step3AnalysingEl.dataset.renderedKey = targetKey;
      if (ctx.fn.step3BodyEl) {
        ctx.fn.step3BodyEl.innerHTML = '';
        ctx.fn.step3BodyEl.hidden = true;
      }
      ctx.fn.runningStepState[3] = true;
      if (ctx.fn.step3AnalysingEl) ctx.fn.step3AnalysingEl.dataset.runDraft = c.versioning?.activeNodeId;
      ctx.fn.renderVideoTimeline(c);
      ctx.fn.renderFloatBar(c);
      const factorPlan = computeUpdatedFactors();
      bridge.startStep3Analysis?.(buildStep3AnalysisRecord(c, chart, selectedEvidence, selectedStatements, selectedFacts), {
        presence: analysisPresence(ctx, c, 3, forceRun, target => {
          target.factors = structuredClone(factorPlan.all);
          target.step3AnalysedKey = sig;
        }),
        overlayPlan: caseHasVideo(c) ? buildStep3OverlayPlan(c, chart, selectedEvidence, factorPlan.preview) : null,
        onRerun: (guidance) => warnIfBusy(ctx, c, { reanalyseStep: 3 }) || ctx.fn.openRerunConfirmModal({
          title: 'Re-analyse fault adjustments?',
          description: ctx.fn.hasNextStepDataForCase?.(c, 3)
            ? 'Step 4 already has AI report data. A new Draft branch will be created and your previous work will be preserved.'
            : 'Step 4 is still locked. Re-analysing updates the current Draft in place without creating a new branch.',
          onConfirm: () => rerunStep3(c, guidance),
        }),
        rerunDisabled: ctx.fn.isViewOnly(c),
        onComplete: () => {
          ctx.fn.runningStepState[3] = false;
          if (c.versioning?.activeNodeId !== ctx.fn.step3AnalysingEl?.dataset.runDraft) return;
          if (ctx.fn.step3AnalysingEl) ctx.fn.step3AnalysingEl.dataset.renderedKey = `${c.id}:${sig}:done`;
          if (ctx.store.activeStep !== 3) {
            ctx.fn.syncStepperUI(c);
            ctx.fn.syncActiveDraftFromCase?.(c);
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
    const doneKey = `${c.id}:${c.versioning.activeNodeId}:${Boolean(ctx.fn.inactiveDraft(c))}:${sig}:done`;
    if (ctx.fn.step3AnalysingEl && ctx.fn.step3AnalysingEl.dataset.renderedKey !== doneKey) {
      ctx.fn.step3AnalysingEl.dataset.renderedKey = doneKey;
      bridge.startStep3Analysis?.(buildStep3AnalysisRecord(c, chart, selectedEvidence, selectedStatements, selectedFacts), {
        instantCollapsed: true,
        onRerun: (guidance) => warnIfBusy(ctx, c, { reanalyseStep: 3 }) || ctx.fn.openRerunConfirmModal({
          title: 'Re-analyse fault adjustments?',
          description: ctx.fn.hasNextStepDataForCase?.(c, 3)
            ? 'Step 4 already has AI report data. A new Draft branch will be created and your previous work will be preserved.'
            : 'Step 4 is still locked. Re-analysing updates the current Draft in place without creating a new branch.',
          onConfirm: () => rerunStep3(c, guidance),
        }),
        rerunDisabled: ctx.fn.isViewOnly(c),
      });
    }
    renderStep3Body(c, false);
    ctx.fn.renderFloatBar(c);
    if (ctx.fn.isAutoRunningForCase?.(c)) ctx.fn.onAutoStepReady?.(c, 3);
  };

  ctx.fn.buildStep3AnalysisRecord = buildStep3AnalysisRecord;
  ctx.fn.getStep3Signature = getStep3Signature;
  ctx.fn.renderStep3Body = renderStep3Body;
  ctx.fn.renderStep3 = renderStep3;
  ctx.fn.openCloseCaseModal = c => ctx.fn.requestCaseAction(c, 'close');
}
