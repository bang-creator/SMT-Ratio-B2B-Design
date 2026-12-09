import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import {
  clampRatioUnit,
  esc,
  formatAddPct,
  isCounterpartyMod,
  modifierPartyLabel,
  renderSplitBarHtml,
} from '../../shared/formatters.js';
import { computeNegotiatedRatio, getSelectedChart } from '../../shared/ratio-math.js';
import {
  ICON_DETAILS,
  ICON_KB_AGREED,
  ICON_KB_EXCLUDED,
  ICON_KB_PENDING,
  ICON_PLUS,
} from '../../data/icons.js';

export function registerStep3Negotiate(ctx) {
  const { bridge, closeDialogSmooth, dialogs, logActivity, openDialogSmooth, store } = ctx;

  const getStep3Signature = (chart, selectedEvidence) =>
    `${chart.code}:${selectedEvidence.map((e, i) => e.id || i).join(',')}`;

  const synthesizeStep3Modifiers = (chart, selectedEvidence) => {
    const label = scenarioLabel(chart);
    const items = [];
    const ev0 = selectedEvidence[0];
    const ev1 = selectedEvidence[1];
    const atZeroOur = (chart?.insuredFault ?? 0) <= 0;
    const atFullOur = (chart?.insuredFault ?? 0) >= 100;
    if (ev0) {
      const ev0Rationale = `${ctx.fn.formatEvidenceCue(ev0)} on Cam ${ev0.cam} (${label})`;
      items.push({
        id: `f-ai-${Date.now()}-1`,
        side: atZeroOur ? 'insured' : 'counterparty',
        group: 'Situational',
        title: `Verified ${ev0.title.toLowerCase()}`,
        rationale: ev0Rationale,
        delta: 10,
        status: 'negotiating',
        note: ev0Rationale,
      });
    }
    if (ev1) {
      const oppHeavy = chart.insuredFault >= 50;
      const ev1Rationale = `${ctx.fn.formatEvidenceCue(ev1)} on Cam ${ev1.cam}`;
      items.push({
        id: `f-ai-${Date.now()}-2`,
        side: atZeroOur ? 'insured' : (atFullOur ? 'counterparty' : (oppHeavy ? 'insured' : 'counterparty')),
        group: 'Conduct',
        title: `Corroborated ${ev1.title.toLowerCase()}`,
        rationale: ev1Rationale,
        delta: oppHeavy ? 10 : 5,
        status: 'negotiating',
        note: ev1Rationale,
      });
    }
    const sightlineRationale = `Road geometry & occlusion check for ${label}`;
    items.push({
      id: `f-ai-${Date.now()}-3s`,
      side: 'insured',
      group: 'Situational',
      title: 'Reduced junction sightline window',
      rationale: sightlineRationale,
      delta: 5,
      status: 'negotiating',
      note: sightlineRationale,
    });
    const lookoutRationale = `Standard comparative check for ${label}`;
    items.push({
      id: `f-ai-${Date.now()}-3`,
      side: 'insured',
      group: 'Conduct',
      title: 'Reaction timing & corridor lookout check',
      rationale: lookoutRationale,
      delta: 10,
      status: 'negotiating',
      note: lookoutRationale,
    });
    return items;
  };

  const buildStep3AnalysisRecord = (c, chart, selectedEvidence) => {
    const label = scenarioLabel(chart);
    const guidance = String(c?.rerunGuidance?.[3] || '').trim();
    const activeFactors = (c.factors || []).filter((f) => !f.archivedUnder);
    const mods = activeFactors.length ? activeFactors : synthesizeStep3Modifiers(chart, selectedEvidence);
    const oppMods = mods.filter(isCounterpartyMod);
    const ourMods = mods.filter((m) => !isCounterpartyMod(m));
    const cueSummary = selectedEvidence.length
      ? selectedEvidence.slice(0, 3).map((ev) => `${ev.title} (${ctx.fn.formatEvidenceCue(ev)}, Cam ${ev.cam})`).join('; ')
      : `baseline scenario ${chart.title}`;
    const modSummary = mods.map((m) => `${modifierPartyLabel(m)} ${m.title} (${formatAddPct(m.delta)})`).join('; ');

    return {
      caseId: c.id,
      scenario: chart.title,
      guidance,
      doneGroupLabel: `Reasoned from ${selectedEvidence.length} proof input${selectedEvidence.length === 1 ? '' : 's'} · ${mods.length} modifiers`,
      runningPrefix: 'Evaluating modifiers step',
      liveAnnouncement: `Proposed ${mods.length} fault modifiers for ${label}`,
      steps: [
        {
          id: 's3-map-evidence',
          tool: 'frame-detection',
          title: `Mapped ${selectedEvidence.length} Step 2 cues to modifier rules`,
          runningTitle: 'Scanning selected proof for adjustment triggers',
          durationMs: 2100,
          summary: `${selectedEvidence.length} cues`,
          proseOnly: true,
          thinkingSteps: [
            guidance
              ? `Applying adjuster context ("${guidance}") to ${selectedEvidence.length} proof cue(s) under ${label} (${chart.baseRatio})...`
              : `Scanning the ${selectedEvidence.length} selected proof cue(s) under ${label} (${chart.baseRatio}) for additive party fault triggers...`,
            `Matched ${selectedEvidence.map((e) => e.title).join(', ') || chart.title} against KNIA comparative fault rules.`,
          ],
          output: {
            type: 'prose',
            text: `Mapped ${selectedEvidence.length} Step 2 proof cue${selectedEvidence.length === 1 ? '' : 's'} under ${label} (${chart.baseRatio}): ${cueSummary}.${guidance ? ` Adjuster guidance applied: ${guidance}.` : ''}`,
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

    ctx.fn.step3BodyEl.innerHTML = `
      <div class="ux-section${animateReveal ? ' ux-reveal' : ''}">
        <section class="ux-heading-block ux-tug-card" aria-label="Negotiated fault split">
          <div class="ux-heading-block__head">
            <span class="ux-heading-block__kicker ux-num">${esc(scenarioLabel(chart))} · ${esc(chart.title)}</span>
            <ds-button variant="secondary" size="sm" data-ux-open-as-ref aria-haspopup="dialog"><span>Scenario reference</span></ds-button>
          </div>
          <div class="ux-split-header">
            <div class="ux-split-side">
              <span class="ux-split-side__num" data-ux-tug-our>${calc.finalOur}%</span>
            </div>
            <div class="ux-split-center">
              <span class="ux-shift-pill ux-num" data-ux-tug-shift data-tone="neutral">At base</span>
            </div>
            <div class="ux-split-side ux-split-side--right">
              <span class="ux-split-side__num" data-ux-tug-opp>${calc.finalOpp}%</span>
            </div>
          </div>
          ${renderSplitBarHtml({
            cls: 'ds-progress-bar ux-split-bar',
            attrs: 'data-ux-tug-bar',
            baseTick: true,
            baseShifted: calc.finalOpp !== calc.baseOpp,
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
      const oppEl = ctx.fn.step3BodyEl.querySelector('[data-ux-tug-opp]');
      const ourEl = ctx.fn.step3BodyEl.querySelector('[data-ux-tug-our]');
      const shiftEl = ctx.fn.step3BodyEl.querySelector('[data-ux-tug-shift]');

      barEl?.style.setProperty('--ratio-a', String(clampRatioUnit(next.finalOur)));
      baseTickEl?.style.setProperty('--base-a-scale', String(clampRatioUnit(next.baseOur)));
      if (baseTickEl) baseTickEl.dataset.shifted = String(next.finalOpp !== next.baseOpp);

      if (oppEl) oppEl.textContent = `${next.finalOpp}%`;
      if (ourEl) ourEl.textContent = `${next.finalOur}%`;

      if (shiftEl) {
        const netOurShift = next.finalOur - next.baseOur;
        if (next.isOverride) {
          shiftEl.textContent = `Override · ${next.text}`;
          shiftEl.dataset.tone = 'blue';
        } else if (netOurShift === 0) {
          shiftEl.textContent = 'At base';
          shiftEl.dataset.tone = 'neutral';
        } else if (netOurShift > 0) {
          shiftEl.textContent = `Insured +${netOurShift}%`;
          shiftEl.dataset.tone = 'blue';
        } else {
          shiftEl.textContent = `Insured ${netOurShift}%`;
          shiftEl.dataset.tone = 'blue';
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
      onMove: ({ factorId, targetStatus, cardEl, statusChanged }) => {
        if (c.isClosed) return;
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
      },
    });

    ctx.fn.step3BodyEl.querySelectorAll('[data-ux-factor-note]').forEach((inp) => {
      const syncNote = () => {
        const f = c.factors.find((x) => x.id === inp.dataset.uxFactorNote);
        if (!f) return;
        f.note = inp.value;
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
    const sig = getStep3Signature(chart, selectedEvidence);
    if (ctx.fn.step3WrapEl) ctx.fn.step3WrapEl.hidden = false;

    if (c.step3AnalysedKey !== sig || forceRun) {
      const targetKey = `${c.id}:${sig}:live:${forceRun ? Date.now() : 'init'}`;
      if (ctx.fn.step3AnalysingEl?.dataset.renderedKey === targetKey && !forceRun) return;
      if (ctx.fn.step3AnalysingEl) ctx.fn.step3AnalysingEl.dataset.renderedKey = targetKey;
      if (ctx.fn.step3BodyEl) {
        ctx.fn.step3BodyEl.innerHTML = '';
        ctx.fn.step3BodyEl.hidden = true;
      }
      ctx.fn.runningStepState[3] = true;
      ctx.fn.renderFloatBar(c);
      bridge.startStep3Analysis?.(buildStep3AnalysisRecord(c, chart, selectedEvidence), {
        instantCollapsed: false,
        onRerun: (guidance) => rerunStep3(c, guidance),
        rerunDisabled: Boolean(c.isClosed),
        onComplete: () => {
          ctx.fn.runningStepState[3] = false;
          if ((c.factors || []).filter((f) => !f.archivedUnder).length === 0) {
            c.factors.push(...synthesizeStep3Modifiers(chart, selectedEvidence));
          }
          c.step3AnalysedKey = sig;
          if (ctx.fn.step3AnalysingEl) ctx.fn.step3AnalysingEl.dataset.renderedKey = `${c.id}:${sig}:done`;
          renderStep3Body(c, true);
          ctx.fn.renderFloatBar(c);
        },
      });
      return;
    }

    ctx.fn.runningStepState[3] = false;
    const doneKey = `${c.id}:${sig}:done`;
    if (ctx.fn.step3AnalysingEl && ctx.fn.step3AnalysingEl.dataset.renderedKey !== doneKey) {
      ctx.fn.step3AnalysingEl.dataset.renderedKey = doneKey;
      bridge.startStep3Analysis?.(buildStep3AnalysisRecord(c, chart, selectedEvidence), {
        instantCollapsed: true,
        onRerun: (guidance) => rerunStep3(c, guidance),
        rerunDisabled: Boolean(c.isClosed),
      });
    }
    renderStep3Body(c, false);
    ctx.fn.renderFloatBar(c);
  };

  const openCloseCaseModal = (c) => {
    const dlg = dialogs.closeCase;
    if (!dlg || !c || c.isClosed) return;
    openDialogSmooth(dlg);
  };

  const renderStep4 = (c) => {
    const panel = ctx.fn.stepPanels[4];
    if (!panel) return;
    const closeDisposition = c.closeReason || 'Mutual settlement';
    panel.innerHTML = `
      <div class="ux-section">
        <section class="ux-info-canvas" aria-label="Export output">
          <div class="ux-canvas-head">
            <div class="ux-canvas-head__title-group">
              <h3 class="ux-canvas-head__title">${c.isClosed ? `Closed · ${esc(closeDisposition)}` : 'Case completion'}</h3>
            </div>
            ${c.isClosed ? `
              <div class="ux-toolbar-group">
                <ds-button variant="secondary" data-ux-reopen-case>Reopen case</ds-button>
              </div>
            ` : ''}
          </div>
          <div class="ux-empty-card">
            <div class="ds-platform-empty">
              <div class="ds-platform-empty__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none"><path d="M3.5 2L3.5 1.25C3.08579 1.25 2.75 1.58579 2.75 2L3.5 2ZM20.5 2H21.25C21.25 1.58579 20.9142 1.25 20.5 1.25V2ZM3.5 22H2.75C2.75 22.1989 2.82902 22.3897 2.96967 22.5303C3.11032 22.671 3.30109 22.75 3.5 22.75V22ZM13.5 22V22.75H13.8107L14.0303 22.5303L13.5 22ZM20.5 15L21.0303 15.5303L21.25 15.3107V15H20.5ZM13.5 15V14.25H12.75V15H13.5ZM3.5 2.75L20.5 2.75V1.25L3.5 1.25L3.5 2.75ZM4.25 22L4.25 2L2.75 2L2.75 22H4.25ZM3.5 22.75H13.5V21.25H3.5V22.75ZM21.25 15V2H19.75V15H21.25ZM14.0303 22.5303L21.0303 15.5303L19.9697 14.4697L12.9697 21.4697L14.0303 22.5303ZM14.25 22V15H12.75V22H14.25ZM13.5 15.75H20.5V14.25H13.5V15.75Z" fill="currentColor"/><path d="M8 7H16" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 11H12" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
              </div>
              <strong>No export data yet</strong>
              <p>Export dossiers and customer notices will appear here once output data is connected.</p>
            </div>
          </div>
        </section>
      </div>
    `;
    panel.querySelector('[data-ux-reopen-case]')?.addEventListener('click', () => ctx.fn.reopenCase(c));
    ctx.fn.renderFloatBar(c);
  };

  ctx.fn.getStep3Signature = getStep3Signature;
  ctx.fn.renderStep3Body = renderStep3Body;
  ctx.fn.renderStep3 = renderStep3;
  ctx.fn.openCloseCaseModal = openCloseCaseModal;
  ctx.fn.renderStep4 = renderStep4;
}
