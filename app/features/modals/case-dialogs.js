import {
  esc,
  getActivityCategoryBadge,
  modifierPartyLabel,
  nowStamp,
  renderMiniSplitSvg,
  renderVideoSlotMetaHtml,
} from '../../shared/formatters.js';
import { parseRatioInsuredPct } from '../../shared/ratio-math.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import { ICON_PLUS } from '../../data/icons.js';
import { SLOT_PRESETS } from '../../data/constants.js';
import {
  evaluateStatementAgainstCase,
  normalizeCaseVideosFromRows,
  normalizePartyStatements,
  syncCaseStatementContexts,
} from '../../shared/party-statements.js';

export function registerCaseDialogs(ctx) {
  const { bridge, closeDialogSmooth, dialogs, getCase, logActivity, openDialogSmooth, showUxToast, store } = ctx;

  let pendingStatementChange = null;

  const openStatementChangedModal = (c, callbacks = {}) => {
    const dlg = dialogs.statementChanged;
    if (!dlg || !c) return;
    pendingStatementChange = { caseRef: c, ...callbacks };
    openDialogSmooth(dlg);
  };

  ctx.fn.wireCaseDialogs = () => {
    const closedDlg = dialogs.closedEntry;
    const stmtChangedDlg = dialogs.statementChanged;

    stmtChangedDlg?.querySelector('[data-ux-stmt-keep]')?.addEventListener('click', () => {
      const ctxInfo = pendingStatementChange;
      pendingStatementChange = null;
      closeDialogSmooth(stmtChangedDlg);
      const c = ctxInfo?.caseRef;
      if (!c) return;
      logActivity(c.id, 'ANALYSIS', 'Party statements updated · Adjuster confirmed keeping current analysis result', 'Adjuster');
      showUxToast('Current analysis result kept and logged.');
      ctxInfo?.onKeep?.();
      if (store.activeNav === 'case-detail' && store.activeCaseId === c.id) {
        if (store.activeStep === 2) {
          const ch = KNIA_CHART_CATALOG.find((x) => x.code === (c.selectedChart || 'KNIA-205')) || KNIA_CHART_CATALOG[0];
          ctx.fn.renderStep2Body?.(c, ch, false);
        } else if (store.activeStep === 4) {
          ctx.fn.renderStep4?.(c);
        }
        ctx.fn.renderBanners?.(c);
      }
    });

    stmtChangedDlg?.querySelector('[data-ux-stmt-reanalyze]')?.addEventListener('click', () => {
      const ctxInfo = pendingStatementChange;
      pendingStatementChange = null;
      closeDialogSmooth(stmtChangedDlg);
      const c = ctxInfo?.caseRef;
      if (!c || c.isClosed) return;
      c.partyStatements = normalizePartyStatements(c.partyStatements).map((s) => evaluateStatementAgainstCase(s, c));
      syncCaseStatementContexts(c, c.partyStatements);
      c.analysisDone = false;
      c.lowMatchSimulation = false;
      if (c.stage === 'undetermined') c.stage = 'pending_chart';
      c.evidenceAnalysedChart = null;
      c.step3AnalysedKey = null;
      delete store.expandedScenarioByCase[c.id];
      store.activeConditionTarget = null;
      ctx.fn.clearTimelineRangeFocus?.(c, false);
      ctx.fn.renderStageOverlay?.(null);
      bridge.setVideoPlaying?.(false);
      ctx.state.lastCam1RefSec = 0;
      bridge.setScrubberValue?.(0);
      if (ctx.fn.analysingEl) delete ctx.fn.analysingEl.dataset.renderedKey;
      if (ctx.fn.step2AnalysingEl) delete ctx.fn.step2AnalysingEl.dataset.renderedKey;
      if (ctx.fn.step3AnalysingEl) delete ctx.fn.step3AnalysingEl.dataset.renderedKey;
      logActivity(c.id, 'ANALYSIS', 'Re-analyzing from Step 1 after party statement update', 'Adjuster');
      showUxToast('Re-analyzing from Step 1 with updated party statements.');
      ctxInfo?.onReanalyze?.();
      ctx.fn.renderCaseQueueRows?.();
      ctx.fn.syncStepperUI?.(c);
      ctx.fn.selectStep(1);
    });

    closedDlg?.querySelector('[data-ux-closed-view]')?.addEventListener('click', () => {
      const id = closedDlg.dataset.pendingCaseId;
      closeDialogSmooth(closedDlg);
      if (id) ctx.fn.openCaseWorkbench(id, false);
    });

    closedDlg?.querySelector('[data-ux-closed-reopen]')?.addEventListener('click', () => {
      const id = closedDlg.dataset.pendingCaseId;
      const c = id ? getCase(id) : null;
      if (!c) {
        closeDialogSmooth(closedDlg);
        return;
      }
      c.isClosed = false;
      c.stage = c.versions.length ? 'negotiating' : 'pending_chart';
      logActivity(c.id, 'OTHER', 'Reopened closed case from Queue prompt', 'Adjuster');
      ctx.fn.syncCaseClosedControls(c);
      closeDialogSmooth(closedDlg);
      ctx.fn.renderCaseQueueRows();
      ctx.fn.openCaseWorkbench(c.id, false);
    });

    document.querySelector('[data-action="manage-videos"]')?.addEventListener('click', () => {
      const dlg = dialogs.manageVideos;
      if (!dlg) return;
      const c = getCase();
      if (!c || c.isClosed) return;
      const body = dlg.querySelector('[data-ux-manage-videos-body]');
      const descEl = dlg.querySelector('[data-ux-mv-desc]');

      const presentVids = (c.videos || []).filter((v) => v.present);
      let mvRows = presentVids.length > 0
        ? presentVids.map((v, idx) => ({
            rowId: `mv-${v.slot}-${idx}`,
            slot: Number(v.slot),
            isDefault: Number(v.slot) === 1,
            file: {
              localFile: v.localFile,
              name: v.name || `cam0${v.slot}_synced.mp4`,
              durationSec: Number(v.durationSec) || 24,
              sizeMb: Number(v.sizeMb) || 36,
            },
            error: '',
          }))
        : [{ rowId: 'mv-default-1', slot: 1, isDefault: true, file: null, error: '' }];

      if (!mvRows.some((r) => r.isDefault) && mvRows.length < 4) {
        mvRows.unshift({ rowId: 'mv-default-1', slot: 1, isDefault: true, file: null, error: '' });
      }

      const commitMvRows = () => {
        const prevHasVideo = (c.videos || []).some((v) => v.present);
        c.videos = normalizeCaseVideosFromRows(mvRows, c.videos);
        const nextHasVideo = (c.videos || []).some((v) => v.present);
        if (prevHasVideo !== nextHasVideo) {
          c.evidenceAnalysedChart = null;
          c.step3AnalysedKey = null;
          c.factResolutionMap = {};
          c.selectedFactMap = {};
        }
        if (ctx.fn.videoCanvasEl?.dataset.activeCam) {
          const curSlot = Number(ctx.fn.videoCanvasEl.dataset.activeCam);
          const curMatch = c.videos.find((v) => Number(v.slot) === curSlot && v.present);
          if (!curMatch) {
            const fallbackCam = c.videos.find((x) => x.present);
            if (fallbackCam) bridge.setActiveCamera(String(fallbackCam.slot));
          }
        }
        ctx.fn.renderVideoTimeline(c);
        ctx.fn.renderCaseQueueRows();
        if (store.activeStep === 2) ctx.fn.renderStep2?.(c, false);
        else if (store.activeStep === 4) ctx.fn.renderStep4?.(c);
      };

      const renderManageVideosBody = () => {
        if (!body) return;
        const presentCount = mvRows.filter((x) => x.file).length;
        const getUsedSlots = (excludeId) => new Set(
          mvRows.filter((r) => r.rowId !== excludeId && Number(r.slot) > 0).map((r) => Number(r.slot))
        );

        body.innerHTML = `
          <div class="ux-mv-toolbar">
            <ds-button variant="secondary" size="sm" data-ux-mv-add ${mvRows.length >= 4 || c.isClosed ? 'disabled' : ''}>${ICON_PLUS}<span>Add video</span></ds-button>
          </div>
          <div class="ux-video-list">
            ${mvRows.map((row) => {
              const preset = SLOT_PRESETS.find((p) => p.slot === Number(row.slot));
              const usedSlots = getUsedSlots(row.rowId);
              const badgeTone = !row.file ? 'default' : 'green';
              const badgeText = !row.file ? 'Empty' : 'Active';
              const canRemove = (!row.file && !row.isDefault) || (Boolean(row.file) && presentCount > 1);
              return `
                <div class="ux-video-slot ux-video-slot--row" data-has-file="${Boolean(row.file)}" data-invalid="${Boolean(row.error)}">
                  <div class="ux-video-slot__head">
                    ${row.isDefault
                      ? `<span class="ux-video-slot__name">${esc(preset?.label || 'Front dashcam')}</span>`
                      : `<ds-select class="ux-video-slot__source-select" size="sm" placeholder="Select camera source" data-ux-mv-source="${esc(row.rowId)}" value="${row.slot ? esc(String(row.slot)) : ''}" aria-label="Select camera source">
                          ${SLOT_PRESETS.map((p) => `<option value="${p.slot}"${Number(row.slot) === p.slot ? ' selected' : ''}${usedSlots.has(p.slot) ? ' disabled' : ''}>${esc(p.label)}</option>`).join('')}
                        </ds-select>`}
                    <ds-badge pill tone="${badgeTone}">${badgeText}</ds-badge>
                  </div>
                  ${renderVideoSlotMetaHtml({
                    hasFile: Boolean(row.file),
                    error: row.error,
                    name: row.file?.name || '',
                    durationSec: row.file?.durationSec || 24,
                    sizeMb: row.file?.sizeMb || 0,
                    showSize: false,
                  })}
                  <div class="ux-video-slot__actions">
                    <ds-button variant="secondary" size="sm" data-ux-mv-toggle="${esc(row.rowId)}" ${c.isClosed ? 'disabled' : ''}>${row.file ? 'Replace' : 'Upload'}</ds-button>
                    ${canRemove ? `<ds-button variant="danger" size="sm" data-ux-mv-remove="${esc(row.rowId)}" ${c.isClosed ? 'disabled' : ''}>Remove</ds-button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;

        body.querySelector('[data-ux-mv-add]')?.addEventListener('click', () => {
          if (c.isClosed || mvRows.length >= 4) return;
          mvRows.push({
            rowId: `mv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            slot: '',
            isDefault: false,
            file: null,
            error: '',
          });
          renderManageVideosBody();
        });

        body.querySelectorAll('[data-ux-mv-source]').forEach((sel) => {
          const rowId = sel.dataset.uxMvSource;
          const usedSlots = getUsedSlots(rowId);
          sel.options = SLOT_PRESETS.map((p) => ({
            value: String(p.slot),
            label: p.label,
            disabled: usedSlots.has(p.slot),
          }));
          const row = mvRows.find((r) => r.rowId === rowId);
          sel.value = row?.slot ? String(row.slot) : '';
          sel.addEventListener('ds-change', (e) => {
            const target = mvRows.find((r) => r.rowId === rowId);
            if (!target) return;
            const prevSlot = target.slot;
            const nextSlot = Number(e.detail?.value || sel.value || 0);
            target.slot = nextSlot > 0 ? nextSlot : '';
            target.error = '';
            if (target.file && target.slot) {
              commitMvRows();
              logActivity(c.id, 'OTHER', `Moved camera feed CAM 0${prevSlot || '?'} -> CAM 0${target.slot}`, 'Adjuster');
            }
            renderManageVideosBody();
          });
        });

        body.querySelectorAll('[data-ux-mv-toggle]').forEach((b) => {
          b.addEventListener('click', () => {
            if (c.isClosed) return;
            const row = mvRows.find((x) => x.rowId === b.dataset.uxMvToggle);
            if (!row) return;
            if (!row.slot) {
              row.error = 'Select a camera source first.';
              renderManageVideosBody();
              return;
            }
            const preset = SLOT_PRESETS.find((p) => p.slot === Number(row.slot));
            row.file = {
              name: preset?.name || `cam0${row.slot}_synced.mp4`,
              durationSec: preset?.durationSec || 24,
              sizeMb: preset?.sizeMb || 36,
            };
            row.error = '';
            commitMvRows();
            logActivity(c.id, 'OTHER', `Updated video source ${preset?.label || `CAM 0${row.slot}`}`, 'Adjuster');
            renderManageVideosBody();
          });
        });

        body.querySelectorAll('[data-ux-mv-remove]').forEach((b) => {
          b.addEventListener('click', () => {
            if (c.isClosed) return;
            const rowId = b.dataset.uxMvRemove;
            const row = mvRows.find((x) => x.rowId === rowId);
            if (!row) return;
            if (row.file && presentCount <= 1) return;
            const removedSlot = row.slot;
            if (row.isDefault) {
              row.file = null;
              row.error = '';
            } else {
              mvRows = mvRows.filter((x) => x.rowId !== rowId);
            }
            if (removedSlot) {
              commitMvRows();
              logActivity(c.id, 'OTHER', `Removed video slot CAM 0${removedSlot}`, 'Adjuster');
            }
            renderManageVideosBody();
          });
        });
      };
      renderManageVideosBody();
      openDialogSmooth(dlg);
    });

    dialogs.versionWarning?.querySelector('[data-ux-confirm-v2]')?.addEventListener('click', () => {
      const id = dialogs.versionWarning.dataset.pendingCaseId;
      closeDialogSmooth(dialogs.versionWarning);
      ctx.fn.commitNewReportVersion(getCase(id), true);
    });

    dialogs.closeCase?.querySelector('[data-ux-close-form]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const c = getCase();
      if (!c) return;
      const reason = 'Closed';
      const memo = 'Closed during review.';
      c.isClosed = true;
      c.stage = 'closed';
      c.closeReason = reason;
      c.closeMemo = memo;
      c.closedAt = nowStamp();
      logActivity(c.id, 'OTHER', 'Closed case · Read-only activated', 'Adjuster');
      ctx.fn.syncCaseClosedControls(c);
      closeDialogSmooth(dialogs.closeCase);
      ctx.fn.renderCaseQueueRows();
      ctx.fn.renderBanners(c);
      ctx.fn.selectStep(4);
    });

    document.querySelector('[data-action="detail-history"]')?.addEventListener('click', () => {
      const dlg = dialogs.caseHistory;
      if (!dlg) return;
      const c = getCase();
      const logs = store.activityLog.filter((l) => l.caseId === c.id);
      dlg.querySelector('[data-ux-case-history-title]').textContent = `Activity log · ${c.id}`;
      dlg.querySelector('[data-ux-case-history-body]').innerHTML = `
        <div class="ds-table-wrap" tabindex="0">
          <table class="ds-table">
            <thead><tr><th>Time</th><th>Category</th><th>Actor</th><th>Detail</th></tr></thead>
            <tbody>
              ${logs.length ? logs.map((l) => `
                <tr>
                  <td class="ux-mono">${esc(l.time)}</td>
                  <td><ds-badge pill tone="${getActivityCategoryBadge(l.type)}">${esc(l.type)}</ds-badge></td>
                  <td>${esc(l.actor)}</td>
                  <td>${esc(l.action)}</td>
                </tr>
              `).join('') : '<tr><td colspan="4">No logs recorded.</td></tr>'}
            </tbody>
          </table>
        </div>
      `;
      openDialogSmooth(dlg);
    });
  };

  const syncSegmentedThumb = (segRoot) => {
    segRoot?.syncThumb?.();
  };

  const getChartTypeGroup = (ch) => {
    const cat = String(ch?.category || '').toLowerCase();
    if (cat.includes('signal')) return 'signal';
    if (cat.includes('turn')) return 'turn';
    if (cat.includes('lane')) return 'lane';
    if (cat.includes('rear')) return 'rear';
    return 'other';
  };

  const openKniaLibraryModal = (c) => {
    const dlg = dialogs.kniaLibrary;
    if (!dlg) return;

    const typeSeg = dlg.querySelector('[data-ux-lib-type-filter]');
    const search = dlg.querySelector('#ux-lib-search');
    let activeLibType = 'all';

    const applyManualChartSelection = (code) => {
      if (c.isClosed || !code) return;
      if (!Array.isArray(c.manualCharts)) c.manualCharts = [];
      if (!c.analysisDone || c.stage === 'undetermined') {
        c.lowMatchSimulation = true;
      }
      const baseMatches = c.lowMatchSimulation
        ? []
        : KNIA_CHART_CATALOG.filter((x) => !x.isManual && (x.fitByScenario?.[c.scenario] ?? 0) >= 20)
            .sort((a, b) => (b.fitByScenario?.[c.scenario] ?? 0) - (a.fitByScenario?.[c.scenario] ?? 0))
            .slice(0, 5);
      if (!baseMatches.some((x) => x.code === code)) {
        c.manualCharts = [code, ...c.manualCharts.filter((x) => x !== code)];
      }
      c.analysisDone = true;
      if (c.stage === 'undetermined') c.stage = 'pending_report';
      if (ctx.fn.step1WrapEl) ctx.fn.step1WrapEl.hidden = false;
      logActivity(c.id, 'ANALYSIS', `Added ${scenarioLabel(code)}`, 'Adjuster');
      ctx.fn.handleSelectChart(c, code, { forceExpand: true });
      ctx.fn.renderStep1(c, false);
      closeDialogSmooth(dlg);
      ctx.fn.renderBanners(c);
    };

    const stopAllLibSims = () => {
      dlg.querySelectorAll('.ux-lib-item').forEach((itemEl) => {
        if (itemEl._uxLibHoverTimer) {
          clearTimeout(itemEl._uxLibHoverTimer);
          itemEl._uxLibHoverTimer = 0;
        }
      });
      dlg.querySelectorAll('svg[data-ux-sim-type]').forEach((svgEl) => {
        ctx.fn.stopScenarioSimulation(svgEl);
      });
    };

    const renderLib = (q = '') => {
      const ql = q.trim().toLowerCase();
      const filtered = KNIA_CHART_CATALOG.filter((ch) => (
        (activeLibType === 'all' || getChartTypeGroup(ch) === activeLibType)
        && (!ql || `${ch.code} ${scenarioLabel(ch)} ${ch.category} ${ch.title}`.toLowerCase().includes(ql))
      ));
      const wrap = dlg.querySelector('[data-ux-library-list]');
      if (!wrap) return;
      stopAllLibSims();
      wrap.innerHTML = filtered.length === 0 ? '<p class="ux-lib-empty">No matching scenarios</p>' : `
        <div class="ux-lib-list">
          ${filtered.map((ch) => {
            const isSelected = c.selectedChart === ch.code;
            return `
              <div class="ux-lib-item" data-selected="${isSelected}">
                <div class="ux-lib-thumb" aria-hidden="true">${ctx.fn.buildScenarioSimulationSvg(ch, { animated: false })}</div>
                <div class="ux-lib-item__meta">
                  <span class="ux-lib-item__title">${esc(ch.title)}</span>
                  <span class="ux-lib-item__sub ux-num">${esc(scenarioLabel(ch))} · ${esc(ch.category)}</span>
                </div>
                <div class="ux-lib-item__end">
                  <span class="ux-ratio-chip">${renderMiniSplitSvg(parseRatioInsuredPct(ch.baseRatio, ch.insuredFault))}<span class="ux-metric-pair__val ux-num">${esc(ch.baseRatio)}</span></span>
                  <ds-button variant="${isSelected ? 'ghost' : 'primary'}" size="sm" data-ux-lib-pick="${esc(ch.code)}" ${c.isClosed ? 'disabled' : ''}>${isSelected ? 'Selected' : 'Use scenario'}</ds-button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      ctx.fn.mountScenarioSimulations(wrap);
      wrap.querySelectorAll('.ux-lib-item').forEach((itemEl) => {
        const svgEl = itemEl.querySelector('svg.ux-as-sim__svg');
        const thumbEl = itemEl.querySelector('.ux-lib-thumb');
        if (!svgEl) return;
        const clearLoop = () => {
          if (itemEl._uxLibHoverTimer) {
            clearTimeout(itemEl._uxLibHoverTimer);
            itemEl._uxLibHoverTimer = 0;
          }
        };
        const scheduleReplay = () => {
          clearLoop();
          if (ctx.fn.isSimReducedMotion()) return;
          itemEl._uxLibHoverTimer = window.setTimeout(() => {
            itemEl._uxLibHoverTimer = 0;
            if (!itemEl.isConnected || !svgEl.isConnected) return;
            if (!itemEl.matches(':hover') && !itemEl.matches(':focus-within')) return;
            ctx.fn.playScenarioSimulation(svgEl, { force: false });
            scheduleReplay();
          }, ctx.fn.KNIA_SIM_PLAY_MS + 650);
        };
        const startHoverSim = () => {
          ctx.fn.playScenarioSimulation(svgEl, { force: false });
          scheduleReplay();
        };
        const stopHoverSim = () => {
          clearLoop();
          ctx.fn.stopScenarioSimulation(svgEl);
        };
        itemEl.addEventListener('mouseenter', startHoverSim);
        itemEl.addEventListener('mouseleave', stopHoverSim);
        itemEl.addEventListener('focusin', startHoverSim);
        itemEl.addEventListener('focusout', (e) => {
          if (e.relatedTarget && itemEl.contains(e.relatedTarget)) return;
          stopHoverSim();
        });
        thumbEl?.addEventListener('click', (e) => {
          e.stopPropagation();
          clearLoop();
          ctx.fn.playScenarioSimulation(svgEl, { force: true });
          if (itemEl.matches(':hover') || itemEl.matches(':focus-within')) {
            scheduleReplay();
          }
        });
      });
      wrap.querySelectorAll('[data-ux-lib-pick]').forEach((b) => {
        b.addEventListener('click', () => applyManualChartSelection(b.dataset.uxLibPick));
      });
    };

    dlg._uxStopLibSims = stopAllLibSims;
    if (!dlg.dataset.uxLibCloseBound) {
      dlg.dataset.uxLibCloseBound = 'true';
      dlg.addEventListener('ux-dialog-closed', () => dlg._uxStopLibSims?.());
    }

    const resetTypeTabs = (nextType = 'all') => {
      activeLibType = nextType;
      if (typeSeg) typeSeg.value = activeLibType;
    };

    if (typeSeg) {
      typeSeg._onTypeChange = (nextVal) => {
        activeLibType = nextVal || 'all';
        renderLib(search?.value || '');
      };
      if (!typeSeg.dataset.uxLibBound) {
        typeSeg.dataset.uxLibBound = 'true';
        typeSeg.addEventListener('ds-change', (e) => {
          if (e.detail?.value) typeSeg._onTypeChange?.(e.detail.value);
        });
      }
    }

    if (search) {
      search.value = '';
      search.oninput = () => renderLib(search.value);
    }

    resetTypeTabs('all');
    renderLib('');
    openDialogSmooth(dlg);
    requestAnimationFrame(() => {
      syncSegmentedThumb(typeSeg);
      search?.focus({ preventScroll: true });
    });
  };

  const openAddModifierModal = (c) => {
    const dlg = dialogs.addModifier;
    if (!dlg || !c || c.isClosed) return;
    const form = dlg.querySelector('[data-ux-add-modifier-form]');
    const sideInput = dlg.querySelector('#ux-nf-side');
    const deltaInput = dlg.querySelector('#ux-nf-delta');
    const titleInput = dlg.querySelector('#ux-nf-title');
    const detailsInput = dlg.querySelector('#ux-nf-details');

    if (sideInput) sideInput.value = 'counterparty';
    if (deltaInput) deltaInput.value = '10';
    if (titleInput) titleInput.value = '';
    if (detailsInput) detailsInput.value = '';

    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault();
        if (c.isClosed) return;
        const side = sideInput?.value === 'insured' ? 'insured' : 'counterparty';
        const rawWeight = Math.abs(parseInt(deltaInput?.value || '10', 10) || 10);
        const title = (titleInput?.value || '').trim();
        if (!title) return;
        const details = (detailsInput?.value || '').trim() || 'Added manually during negotiation.';
        c.factors.push({
          id: `f-${Date.now()}`,
          side,
          group: 'Modifier',
          title,
          rationale: details,
          delta: rawWeight,
          status: 'negotiating',
          note: details,
        });
        logActivity(c.id, 'NEGO', `Added ${modifierPartyLabel({ side })} modifier: ${title} (${side === 'counterparty' ? '-' : '+'}${rawWeight}%)`, 'Adjuster');
        closeDialogSmooth(dlg);
        const primaryScrollEl = document.querySelector('.ds-detail-workspace--primary');
        const prevTop = primaryScrollEl ? primaryScrollEl.scrollTop : 0;
        ctx.fn.runWithViewTransition(() => {
          ctx.fn.renderStep3Body(c, false);
          ctx.fn.renderFloatBar(c);
          if (primaryScrollEl) primaryScrollEl.scrollTop = prevTop;
        });
      };
    }

    openDialogSmooth(dlg);
    requestAnimationFrame(() => {
      titleInput?.focus({ preventScroll: true });
    });
  };

  const openPdfPreviewModal = (c, heading) => {
    if (ctx.fn.openExportReportPreview) {
      ctx.fn.openExportReportPreview(c, heading);
      return;
    }
    const dlg = dialogs.pdfPreview;
    if (!dlg) return;
    dlg.classList.remove('ux-dialog--pdf-viewer', 'ux-dialog--fit-content', 'ux-dialog--compact-info', 'ux-dialog--scenario', 'ux-dialog--evidence', 'ux-dialog--fixed-680');
    dlg.querySelector('[data-ux-pdf-title]').textContent = `${heading} · ${c.id}`;
    dlg.querySelector('[data-ux-pdf-body]').innerHTML = `
      <div class="ux-empty-card">
        <div class="ds-platform-empty">
          <div class="ds-platform-empty__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none"><path d="M3.5 2L3.5 1.25C3.08579 1.25 2.75 1.58579 2.75 2L3.5 2ZM20.5 2H21.25C21.25 1.58579 20.9142 1.25 20.5 1.25V2ZM3.5 22H2.75C2.75 22.1989 2.82902 22.3897 2.96967 22.5303C3.11032 22.671 3.30109 22.75 3.5 22.75V22ZM13.5 22V22.75H13.8107L14.0303 22.5303L13.5 22ZM20.5 15L21.0303 15.5303L21.25 15.3107V15H20.5ZM13.5 15V14.25H12.75V15H13.5ZM3.5 2.75L20.5 2.75V1.25L3.5 1.25L3.5 2.75ZM4.25 22L4.25 2L2.75 2L2.75 22H4.25ZM3.5 22.75H13.5V21.25H3.5V22.75ZM21.25 15V2H19.75V15H21.25ZM14.0303 22.5303L21.0303 15.5303L19.9697 14.4697L12.9697 21.4697L14.0303 22.5303ZM14.25 22V15H12.75V22H14.25ZM13.5 15.75H20.5V14.25H13.5V15.75Z" fill="currentColor"/><path d="M8 7H16" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 11H12" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
          </div>
          <strong>No preview available yet</strong>
          <p>PDF preview will appear here once export templates are connected.</p>
        </div>
      </div>
    `;
    openDialogSmooth(dlg);
  };

  ctx.fn.openKniaLibraryModal = openKniaLibraryModal;
  ctx.fn.openAddModifierModal = openAddModifierModal;
  ctx.fn.openPdfPreviewModal = openPdfPreviewModal;
  ctx.fn.openStatementChangedModal = openStatementChangedModal;
}
