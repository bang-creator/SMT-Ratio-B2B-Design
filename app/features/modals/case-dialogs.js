import { clarificationQuestions } from '../workbench/step1-reanalyse.js';
import { avatarSrc } from '../../shared/avatar.js';
import { peerColor } from '../workbench/collaboration.js';
import { mountAdjustmentTypes, renderSuggestedScenariosHtml } from '../../shared/ui-patterns.js';
import {
  esc,
  getActivityCategoryBadge,
  modifierPartyLabel,
  nowStamp,
  renderMiniSplitSvg,
  renderVideoSlotMetaHtml,
} from '../../shared/formatters.js';
import {
  getModifierDisplayPct,
  getSelectedChart,
  getTopAiSuggestedCharts,
  parseRatioInsuredPct,
} from '../../shared/ratio-math.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import { getLiveAdjustmentOptions, renderModifierBadgesHtml } from '../../data/modifier-catalog.js';
import { ICON_PLUS } from '../../data/icons.js';
import { SLOT_PRESETS } from '../../data/constants.js';
import {
  renderFieldReportPreviewHtml,
  syncCaseFieldReportContexts,
} from '../../shared/field-report.js';
import {
  normalizeCaseVideosFromRows,
} from '../../shared/party-statements.js';

export function registerCaseDialogs(ctx) {
  const { bridge, closeDialogSmooth, dialogs, getCase, logActivity, openDialogSmooth, showUxToast, store } = ctx;

  let pendingStatementChange = null;
  let pendingRerunConfirm = null;

  const openStatementChangedModal = (c, callbacks = {}) => {
    const dlg = dialogs.statementChanged;
    if (!dlg || !c) return;
    pendingStatementChange = { caseRef: c, ...callbacks };
    openDialogSmooth(dlg);
  };

  const openRerunConfirmModal = ({
    title = 'Re-analyse?',
    changes = [],
    description = 'Re-analysing will discard data from the previous analysis.',
    onConfirm,
  } = {}) => {
    const dlg = dialogs.rerunConfirm;
    if (!dlg) {
      onConfirm?.();
      return;
    }
    const titleEl = dlg.querySelector('[data-ux-rerun-title]');
    const descEl = dlg.querySelector('[data-ux-rerun-desc]');
    if (titleEl) titleEl.textContent = title;
    if (descEl) descEl.textContent = description;
    const recent = dlg.querySelector('[data-ux-recent-changes]');
    recent.hidden = !changes.length;
    recent.innerHTML = changes.length ? `
      <h3>Recent changes</h3>
      ${changes.map(event => {
        const color = peerColor(event.actor);
        return `
          <div class="ux-recent-changes__row">
            <img class="ds-avatar${color ? ' ux-collab-avatar' : ''}" data-presence-color="${color || ''}" alt="" src="${avatarSrc(event.actor)}">
            <div>
              <div class="ux-recent-changes__by">
                <span>${esc(event.actor)}</span>
                <ds-badge pill tone="default">${esc(event.verb)}</ds-badge>
                <time>${esc(event.time)}</time>
              </div>
              <div>${esc(event.action)}${event.verb === 'Renamed' ? ` · ${esc(event.after)}` : ''}</div>
            </div>
          </div>`;
      }).join('')}
    ` : '';
    pendingRerunConfirm = typeof onConfirm === 'function' ? onConfirm : null;
    openDialogSmooth(dlg);
  };

  ctx.fn.wireCaseDialogs = () => {
    const closedDlg = dialogs.closedEntry;
    const stmtChangedDlg = dialogs.statementChanged;
    const rerunDlg = dialogs.rerunConfirm;

    rerunDlg?.addEventListener('ds-close', (e) => {
      if (e.target !== rerunDlg) return;
      pendingRerunConfirm = null;
    });

    rerunDlg?.querySelector('[data-ux-rerun-confirm]')?.addEventListener('click', () => {
      const cb = pendingRerunConfirm;
      pendingRerunConfirm = null;
      closeDialogSmooth(rerunDlg);
      cb?.();
    });

    stmtChangedDlg?.querySelector('[data-ux-stmt-keep]')?.addEventListener('click', () => {
      const ctxInfo = pendingStatementChange;
      pendingStatementChange = null;
      closeDialogSmooth(stmtChangedDlg);
      const c = ctxInfo?.caseRef;
      if (!c) return;
      logActivity(c.id, 'ANALYSIS', 'Field report updated · Adjuster kept current analysis result', 'Adjuster');
      showUxToast('Current analysis result kept.');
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
      if (ctx.fn.forkDraftIfConfirmed?.(c, 'Field report updated', { invalidateFromStep: 1 }) === false) return;
      syncCaseFieldReportContexts(c);
      c.autoHaltReason = null;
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
      logActivity(c.id, 'ANALYSIS', 'Re-analysing Step 1 after field report update', 'Adjuster');
      showUxToast('Re-analysing Step 1 with updated field report.');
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
      const branchLabel = ctx.fn.sourceBranchLabel(c);
      const notice = dlg.querySelector('.ux-source-notice');
      const save = dlg.querySelector('[data-ux-mv-save]');
      const close = dlg.querySelector('[data-ux-dialog-close]');
      notice.hidden = save.hidden = true;
      close.textContent = 'Close';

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

      const originalFiles = new Map(mvRows.filter(row => row.file).map(row => [row.slot, row.file]));
      const commitMvRows = (message) => {
        if (branchLabel) {
          notice.textContent = `Saving will start Step 1 in a new draft. ${branchLabel} will keep its original videos and results.`;
          const filled = mvRows.filter(row => row.file);
          const changed = filled.length !== originalFiles.size || filled.some(row => row.file !== originalFiles.get(row.slot));
          notice.hidden = save.hidden = !changed;
          close.textContent = changed ? 'Cancel' : 'Close';
          save.onclick = () => {
            const draft = ctx.fn.branchForSourceEdit(c);
            if (!draft) return;
            c.videos = normalizeCaseVideosFromRows(mvRows, c.videos);
            closeDialogSmooth(dlg);
            ctx.fn.renderCaseQueueRows();
            ctx.fn.startSourceAnalysis(c, draft);
          };
          return;
        }
        logActivity(c.id, 'OTHER', message, 'Adjuster');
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
              const canRemove = !row.isDefault || Boolean(row.file);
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
                    <ds-button variant="secondary" data-ux-mv-toggle="${esc(row.rowId)}" ${c.isClosed ? 'disabled' : ''}>${row.file ? 'Replace' : 'Upload'}</ds-button>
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
              commitMvRows(`Moved camera feed CAM 0${prevSlot || '?'} -> CAM 0${target.slot}`);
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
              const used = getUsedSlots(row.rowId);
              let freeSlot = 1;
              for (let s = 1; s <= 4; s += 1) {
                if (!used.has(s)) {
                  freeSlot = s;
                  break;
                }
              }
              row.slot = freeSlot;
            }
            const preset = SLOT_PRESETS.find((p) => p.slot === Number(row.slot));
            row.file = {
              name: preset?.name || `cam0${row.slot}_synced.mp4`,
              durationSec: preset?.durationSec || 24,
              sizeMb: preset?.sizeMb || 36,
            };
            row.error = '';
            commitMvRows(`Updated video source ${preset?.label || `CAM 0${row.slot}`}`);
            renderManageVideosBody();
          });
        });

        body.querySelectorAll('[data-ux-mv-remove]').forEach((b) => {
          b.addEventListener('click', () => {
            if (c.isClosed) return;
            const rowId = b.dataset.uxMvRemove;
            const row = mvRows.find((x) => x.rowId === rowId);
            if (!row) return;
            const removedSlot = row.slot;
            if (row.isDefault) {
              row.file = null;
              row.error = '';
            } else {
              mvRows = mvRows.filter((x) => x.rowId !== rowId);
            }
            if (removedSlot) {
              commitMvRows(`Removed video slot CAM 0${removedSlot}`);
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
      ctx.fn.completeCaseClose(c);
    });

    ctx.fn.completeCaseClose = (c, actor = 'Adjuster') => {
      const reason = 'Closed';
      const memo = 'Closed during review.';
      c.isClosed = true;
      c.stage = 'closed';
      c.closeReason = reason;
      c.closeMemo = memo;
      c.closedAt = nowStamp();
      logActivity(c.id, 'OTHER', 'Closed case · Read-only activated', actor);
      ctx.fn.syncCaseClosedControls(c);
      if (dialogs.closeCase.open) closeDialogSmooth(dialogs.closeCase);
      ctx.fn.renderCaseQueueRows();
      ctx.fn.renderBanners(c);
      ctx.fn.selectStep(4);
    };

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
                  <td class="ux-mono ux-case-history__time">${esc(l.time)}</td>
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

  const openKniaLibraryModal = (c, options = {}) => {
    const dlg = dialogs.kniaLibrary;
    if (!dlg) return;

    const isKniaMode = options.mode === 'knia';
    const selectedKniaChart = options.selectedKniaChart || null;
    const titleEl = dlg.querySelector('#dlg-lib-title');
    const typeSeg = dlg.querySelector('[data-ux-lib-type-filter]');
    const search = dlg.querySelector('#ux-lib-search');
    let activeLibType = 'all';

    const clarify = options.mode === 'clarify';
    const methods = dlg.querySelector('[data-clarify-method]');
    const questionsPane = dlg.querySelector('[data-ux-lib-pane="questions"]');
    const catalog = dlg.querySelector('[data-ux-lib-pane="catalog"]');
    const summary = dlg.querySelector('[data-clarify-summary]');
    const proceed = dlg.querySelector('[data-clarify-continue]');
    const title = clarify ? 'Clarify' : isKniaMode ? 'Choose KNIA scenario' : 'Accident case library';
    dlg.dataset.uxLibMode = options.mode || 'step1';
    dlg.setAttribute('label', title);
    titleEl.textContent = title;
    typeSeg.hidden = isKniaMode || clarify;
    methods.hidden = !clarify || c.step1Result?.scenarioOnly;
    questionsPane.hidden = summary.hidden = proceed.hidden = !clarify;
    catalog.hidden = clarify;
    search.toggleAttribute('autofocus', !clarify);
    dlg.querySelector('[data-ux-lib-dismiss]').textContent = clarify ? 'Cancel' : 'Close';
    let selectedScenario;
    const draft = { answers: {} };
    const required = clarify ? c.step1Result.clarifications.filter(q => q.required && q.answer == null) : [];
    const syncChoice = () => {
      const byQuestions = methods.value === 'questions';
      const answered = required.filter(q => draft.answers[q.id]).length;
      questionsPane.hidden = !byQuestions;
      catalog.hidden = byQuestions;
      proceed.disabled = byQuestions ? answered < required.length : !selectedScenario;
      const progress = summary.querySelector('ds-progress');
      progress.hidden = !byQuestions;
      progress.max = required.length;
      progress.value = answered;
      summary.querySelector('span').textContent = byQuestions
        ? `${answered}/${required.length} answered`
        : selectedScenario ? scenarioLabel(selectedScenario) : 'Select one scenario';
    };
    if (search) {
      search.setAttribute('placeholder', isKniaMode ? 'Search KNIA scenario...' : 'Search accident case or reference...');
    }

    const applyManualChartSelection = (code) => {
      if (c.isClosed || !code) return;
      const preservedCode = isKniaMode ? selectedKniaChart : c.selectedChart;
      if (ctx.fn.isChartSelectionEnabled?.(code, preservedCode) === false) return;
      if (isKniaMode) {
        options.onSelect?.({ kniaChart: code });
        closeDialogSmooth(dlg);
        return;
      }
      if (clarify) {
        selectedScenario = KNIA_CHART_CATALOG.find(ch => ch.code === code);
        for (const button of catalog.querySelectorAll('[data-ux-lib-pick]')) {
          const selected = button.dataset.uxLibPick === code;
          button.closest('.ux-lib-item').dataset.selected = String(selected);
          button.setAttribute('aria-pressed', String(selected));
          button.variant = selected ? 'primary' : 'secondary';
          button.textContent = selected ? 'Selected' : 'Select';
        }
        syncChoice();
        return;
      }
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

    const renderLibCardHtml = (ch) => {
      const isSelected = (clarify ? selectedScenario?.code : isKniaMode ? selectedKniaChart : c.selectedChart) === ch.code;
      const variant = clarify ? (isSelected ? 'primary' : 'secondary') : (isSelected ? 'ghost' : 'primary');
      return `
        <div class="ux-lib-item" data-selected="${isSelected}">
          <div class="ux-lib-thumb" aria-hidden="true">${ctx.fn.buildScenarioSimulationSvg(ch, { animated: false })}</div>
          <div class="ux-lib-item__meta">
            <span class="ux-lib-item__title">${esc(ch.title)}</span>
            <span class="ux-lib-item__sub ux-num">${esc(scenarioLabel(ch))} · ${esc(ch.category)}</span>
          </div>
          <div class="ux-lib-item__end">
            <span class="ux-ratio-chip">${renderMiniSplitSvg(parseRatioInsuredPct(ch.baseRatio, ch.insuredFault))}<span class="ux-metric-pair__val ux-num">${esc(ch.baseRatio)}</span></span>
            <ds-button variant="${variant}" ${clarify ? `aria-pressed="${isSelected}"` : ''} data-ux-lib-pick="${esc(ch.code)}" ${c.isClosed ? 'disabled' : ''}>${isSelected ? 'Selected' : clarify ? 'Select' : 'Use scenario'}</ds-button>
          </div>
        </div>
      `;
    };

    const renderLib = (q = '') => {
      const ql = q.trim().toLowerCase();
      const matchesSearch = (ch) => (
        !ql || `${ch.code} ${scenarioLabel(ch)} ${ch.category} ${ch.title}`.toLowerCase().includes(ql)
      );
      const wrap = dlg.querySelector('[data-ux-library-list]');
      if (!wrap) return;
      stopAllLibSims();

      if (isKniaMode) {
        const appliedCode = c.selectedChart || null;
        // Fill the prototype's three slots before search so filtering never promotes other cards.
        const ranked = getTopAiSuggestedCharts(c, 4).filter((ch) => (
          ch.code !== appliedCode
          && ctx.fn.isChartSelectionEnabled?.(ch.code, selectedKniaChart) !== false
        ));
        const rankedCodes = new Set(ranked.map((ch) => ch.code));
        const available = KNIA_CHART_CATALOG.filter((ch) => (
          ch.code !== appliedCode
          && ctx.fn.isChartSelectionEnabled?.(ch.code, selectedKniaChart) !== false
        ));
        const suggested = [...ranked, ...available.filter((ch) => !rankedCodes.has(ch.code))].slice(0, 3);
        const suggestedCodes = new Set(suggested.map((ch) => ch.code));
        const aiSuggested = suggested.filter(matchesSearch);
        const otherCatalog = available.filter((ch) => !suggestedCodes.has(ch.code) && matchesSearch(ch));
        if (!aiSuggested.length && !otherCatalog.length) {
          wrap.innerHTML = '<p class="ux-lib-empty ux-lib-empty--inline">No matching KNIA scenarios</p>';
        } else {
          wrap.innerHTML = `
            <div class="ux-lib-knia-scroll ds-scrollbar">
              ${aiSuggested.length ? renderSuggestedScenariosHtml(`
                <div class="ux-lib-group ux-lib-group--suggested">
                  <div class="ux-lib-list">${aiSuggested.map(renderLibCardHtml).join('')}</div>
                </div>
              `) : ''}
              ${otherCatalog.length ? `
                <div class="ux-lib-group">
                  <div class="ux-lib-group__label">All accident scenarios</div>
                  <div class="ux-lib-list">${otherCatalog.map(renderLibCardHtml).join('')}</div>
                </div>
              ` : ''}
            </div>
          `;
        }
      } else {
        const filtered = KNIA_CHART_CATALOG.filter((ch) => (
          (activeLibType === 'all' || getChartTypeGroup(ch) === activeLibType)
          && ctx.fn.isChartSelectionEnabled?.(ch.code, c.selectedChart) !== false
          && matchesSearch(ch)
        ));
        wrap.innerHTML = filtered.length === 0 ? '<p class="ux-lib-empty">No matching accident cases</p>' : `
          <div class="ux-lib-list">
            ${filtered.map(renderLibCardHtml).join('')}
          </div>
        `;
      }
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

    dlg.addEventListener('ux-dialog-closed', () => {
      stopAllLibSims();
      catalog.querySelector('[data-ux-library-list]')?.replaceChildren();
      if (search) search.oninput = null;
      typeSeg._onTypeChange = null;
    }, { once: true });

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
    questionsPane.replaceChildren();
    if (clarify) {
      const questions = clarificationQuestions(c, draft);
      questionsPane.innerHTML = questions.html;
      questions.bind(questionsPane, syncChoice);
      methods.value = c.step1Result.scenarioOnly ? 'scenario' : 'questions';
      let loaded = false;
      const changeMethod = () => {
        syncChoice();
        if (catalog.hidden && loaded) stopAllLibSims();
        if (!catalog.hidden && !loaded) {
          renderLib('');
          loaded = true;
        }
      };
      changeMethod();
      methods.addEventListener('ds-change', changeMethod);
      proceed.onclick = () => {
        if (proceed.disabled) return;
        proceed.disabled = true;
        closeDialogSmooth(dlg);
        options.onContinue(methods.value === 'questions' ? { answers: draft.answers } : { scenario: selectedScenario });
      };
      dlg.addEventListener('ux-dialog-closed', () => {
        methods.removeEventListener('ds-change', changeMethod);
        proceed.onclick = null;
        questionsPane.replaceChildren();
      }, { once: true });
    } else {
      renderLib('');
    }
    openDialogSmooth(dlg);
    requestAnimationFrame(() => {
      if (clarify && !methods.hidden) {
        syncSegmentedThumb(methods);
        questionsPane.querySelector('[data-answer]')?.focus({ preventScroll: true });
      } else {
        if (!typeSeg.hidden) syncSegmentedThumb(typeSeg);
        search?.focus({ preventScroll: true });
      }
    });
  };

  const modState = {
    caseRef: null,
    mode: 'empty',
    catalogId: null,
    customCategory: '',
    adjustmentOption: null,
    query: '',
    activeIndex: -1,
  };

  const openAddModifierModal = (c) => {
    const dlg = dialogs.addModifier;
    if (!dlg || !c || c.isClosed) return;
    modState.caseRef = c;
    const chart = getSelectedChart(c);
    let liveOptions = getLiveAdjustmentOptions(store.rules, chart?.code, store.ruleModifierGroups);

    const form = dlg.querySelector('[data-ux-add-modifier-form]');
    const sideInput = dlg.querySelector('#ux-nf-side');
    const deltaInput = dlg.querySelector('#ux-nf-delta');
    const deltaSignEl = dlg.querySelector('[data-ux-nf-delta-sign]');
    const titleInput = dlg.querySelector('#ux-nf-title');
    const detailsInput = dlg.querySelector('#ux-nf-details');

    const popover = dlg.querySelector('#ux-nf-reason-popover');
    const triggerBtn = dlg.querySelector('[data-ux-mod-trigger]');
    const triggerValEl = dlg.querySelector('[data-ux-mod-value]');
    const searchInput = dlg.querySelector('[data-ux-mod-search]');
    const listEl = dlg.querySelector('[data-ux-mod-list]');
    const customBtn = dlg.querySelector('[data-ux-mod-custom]');
    const customLabelEl = dlg.querySelector('[data-ux-mod-custom-label]');
    const selectedBadgesEl = dlg.querySelector('[data-ux-mod-selected-badges]');
    const customWrapEl = dlg.querySelector('[data-ux-mod-custom-wrap]');
    const backCatalogBtn = dlg.querySelector('[data-ux-mod-back-catalog]');
    const reasonErrorEl = dlg.querySelector('[data-ux-mod-reason-error]');
    const catFieldEl = dlg.querySelector('[data-ux-mod-cat-field]');
    const catErrorEl = dlg.querySelector('[data-ux-mod-cat-error]');

    const resetCategory = mountAdjustmentTypes(dlg.querySelector('[data-ux-mod-cat-group]'), {
      otherLabel: 'Independent',
      onSelect: (key) => {
        modState.customCategory = key;
        if (catErrorEl) {
          catErrorEl.textContent = '';
          catErrorEl.hidden = true;
        }
      },
    });

    const clearErrors = () => {
      if (reasonErrorEl) {
        reasonErrorEl.textContent = '';
        reasonErrorEl.hidden = true;
      }
      if (catErrorEl) {
        catErrorEl.textContent = '';
        catErrorEl.hidden = true;
      }
    };

    const syncDeltaSign = () => {
      const catalogPct = modState.mode === 'catalog' ? Number(modState.adjustmentOption?.signedPct) : NaN;
      const rawPct = Number(deltaInput?.value);
      const signed = Number.isFinite(catalogPct)
        ? catalogPct
        : (Number.isFinite(rawPct) ? rawPct : 0);
      if (deltaSignEl) {
        deltaSignEl.textContent = Number.isFinite(catalogPct)
          ? (signed === 0 ? '' : signed < 0 ? '\u2212' : '+')
          : (sideInput?.value === 'insured' ? '+' : '\u2212');
        deltaSignEl.dataset.side = sideInput?.value === 'insured' ? 'insured' : 'counterparty';
      }
    };

    const syncFocusHighlight = () => {
      if (!listEl) return;
      const optBtns = Array.from(listEl.querySelectorAll('[data-ux-mod-opt]'));
      const navItems = customBtn ? [...optBtns, customBtn] : optBtns;
      navItems.forEach((btn, idx) => {
        btn.dataset.focused = idx === modState.activeIndex ? 'true' : 'false';
      });
      const activeBtn = navItems[modState.activeIndex];
      activeBtn?.scrollIntoView({ block: 'nearest' });
    };

    const getPickerOptions = () => {
      const currentChart = getSelectedChart(modState.caseRef);
      liveOptions = getLiveAdjustmentOptions(store.rules, currentChart?.code, store.ruleModifierGroups);
      const currentFactors = (modState.caseRef?.factors || []).filter((factor) => !factor.archivedUnder);
      const side = sideInput?.value === 'insured' ? 'insured' : 'counterparty';
      return liveOptions.filter((option) => !currentFactors.some((factor) => (
        factor.side === side
        && (factor.adjustmentId === option.ruleId || (factor.catalogId && factor.catalogId === option.catalogId))
      )));
    };

    const renderCatalogList = () => {
      if (!listEl) return;
      const q = modState.query.trim().toLowerCase();
      const available = getPickerOptions();
      const matches = available.filter((item) => {
        if (!q) return true;
        if (item.reason.toLowerCase().includes(q)) return true;
        if (item.category.toLowerCase().includes(q)) return true;
        return (item.keywords || []).some((kw) => kw.toLowerCase().includes(q));
      });
      modState.activeIndex = matches.length > 0 ? 0 : (customBtn ? 0 : -1);

      if (matches.length === 0) {
        const message = !liveOptions.length ? 'No active adjustments.'
          : !available.length ? 'All available adjustments have already been added for this party. Try switching parties.'
          : 'No adjustments found.';
        listEl.innerHTML = `<div class="ux-mod-picker__empty">${message}</div>`;
      } else {
        listEl.innerHTML = matches.map((item) => {
          const isSelected = modState.mode === 'catalog' && modState.catalogId === item.id;
          const signed = Number(item.signedPct) || 0;
          const signedLabel = `${signed < 0 ? '−' : '+'}${Math.abs(signed)}%`;
          return `
            <button type="button" class="ux-mod-picker__opt" role="option" aria-selected="${isSelected}" data-ux-mod-opt="${esc(item.id)}">
              <span class="ux-mod-picker__opt-main">
                <span class="ux-mod-picker__opt-title">${esc(item.reason)}</span>
                <span class="ux-mod-picker__opt-badges">${renderModifierBadgesHtml(item)}</span>
              </span>
              <span class="ux-mod-picker__opt-pts ux-num">${signedLabel}</span>
            </button>
          `;
        }).join('');
      }

      if (customLabelEl) {
        const trimmed = modState.query.trim();
        const exactMatch = trimmed
          ? available.some((item) => item.reason.toLowerCase() === trimmed.toLowerCase())
          : false;
        customLabelEl.textContent = trimmed && !exactMatch
          ? `Use "${trimmed}" as custom adjustment`
          : 'Custom adjustment...';
      }

      syncFocusHighlight();
    };

    const selectCatalogItem = (id) => {
      const item = getPickerOptions().find((option) => option.id === id);
      if (!item) return;
      modState.mode = 'catalog';
      modState.catalogId = item.id;
      modState.customCategory = '';
      modState.adjustmentOption = item;
      clearErrors();

      if (popover) popover.hidden = false;
      if (triggerValEl) {
        triggerValEl.textContent = item.reason;
        triggerValEl.dataset.placeholder = 'false';
      }
      if (selectedBadgesEl) {
        selectedBadgesEl.innerHTML = renderModifierBadgesHtml(item);
        selectedBadgesEl.hidden = false;
      }
      if (customWrapEl) customWrapEl.hidden = true;
      if (catFieldEl) catFieldEl.hidden = true;
      if (deltaInput) {
        deltaInput.value = String(Math.abs(Number(item.signedPct) || 0));
        deltaInput.disabled = true;
      }
      syncDeltaSign();
      popover?.hide?.(true);
    };

    const enterCustomMode = (prefillText = '') => {
      modState.mode = 'custom';
      modState.catalogId = null;
      modState.adjustmentOption = null;
      modState.customCategory = '';
      clearErrors();

      popover?.hide?.(false);
      if (popover) popover.hidden = true;
      if (selectedBadgesEl) {
        selectedBadgesEl.innerHTML = '';
        selectedBadgesEl.hidden = true;
      }
      if (customWrapEl) customWrapEl.hidden = false;
      if (catFieldEl) catFieldEl.hidden = false;
      resetCategory();
      if (titleInput) titleInput.value = prefillText;
      if (deltaInput) {
        deltaInput.disabled = false;
        if (!String(deltaInput.value ?? '').trim()) deltaInput.value = '10';
      }
      syncDeltaSign();
      requestAnimationFrame(() => {
        titleInput?.focus({ preventScroll: true });
      });
    };

    const returnToCatalog = (openDropdown = true) => {
      modState.mode = 'empty';
      modState.catalogId = null;
      modState.customCategory = '';
      modState.adjustmentOption = null;
      modState.query = '';
      clearErrors();

      if (customWrapEl) customWrapEl.hidden = true;
      if (catFieldEl) catFieldEl.hidden = true;
      if (selectedBadgesEl) {
        selectedBadgesEl.innerHTML = '';
        selectedBadgesEl.hidden = true;
      }
      if (popover) popover.hidden = false;
      if (triggerValEl) {
        triggerValEl.textContent = 'Select or search adjustment...';
        triggerValEl.dataset.placeholder = 'true';
      }
      if (searchInput) searchInput.value = '';
      if (titleInput) titleInput.value = '';
      if (deltaInput) {
        deltaInput.value = '10';
        deltaInput.disabled = true;
      }
      renderCatalogList();
      if (openDropdown && popover) {
        popover.show?.();
        requestAnimationFrame(() => {
          searchInput?.focus({ preventScroll: true });
        });
      }
    };

    // Reset modal state on every open
    modState.mode = 'empty';
    modState.catalogId = null;
    modState.customCategory = '';
    modState.adjustmentOption = null;
    modState.query = '';
    modState.activeIndex = -1;
    clearErrors();

    if (sideInput) sideInput.value = 'counterparty';
    if (deltaInput) {
      deltaInput.value = '10';
      deltaInput.disabled = true;
    }
    if (titleInput) titleInput.value = '';
    if (detailsInput) detailsInput.value = '';
    if (searchInput) searchInput.value = '';
    if (popover) {
      popover.hidden = false;
      popover.open = false;
    }
    if (triggerBtn) triggerBtn.setAttribute('aria-expanded', 'false');
    if (triggerValEl) {
      triggerValEl.textContent = 'Select or search adjustment...';
      triggerValEl.dataset.placeholder = 'true';
    }
    if (selectedBadgesEl) {
      selectedBadgesEl.innerHTML = '';
      selectedBadgesEl.hidden = true;
    }
    if (customWrapEl) customWrapEl.hidden = true;
    if (catFieldEl) catFieldEl.hidden = true;
    resetCategory();
    syncDeltaSign();
    renderCatalogList();

    if (!dlg.dataset.modPickerBound) {
      dlg.dataset.modPickerBound = 'true';

      triggerBtn?.addEventListener('click', () => {
        if (popover?.open) {
          popover.hide?.(false);
        } else {
          modState.query = '';
          if (searchInput) searchInput.value = '';
          renderCatalogList();
          popover?.show?.();
          requestAnimationFrame(() => {
            searchInput?.focus({ preventScroll: true });
          });
        }
      });

      popover?.addEventListener('ds-open', () => {
        triggerBtn?.setAttribute('aria-expanded', 'true');
      });

      popover?.addEventListener('ds-close', () => {
        triggerBtn?.setAttribute('aria-expanded', 'false');
      });

      dlg.addEventListener('ds-close', () => {
        popover?.hide?.(false);
      });

      searchInput?.addEventListener('input', () => {
        modState.query = searchInput.value || '';
        renderCatalogList();
      });

      searchInput?.addEventListener('keydown', (e) => {
        const optBtns = Array.from(listEl?.querySelectorAll('[data-ux-mod-opt]') || []);
        const navItems = customBtn ? [...optBtns, customBtn] : optBtns;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (navItems.length > 0) {
            modState.activeIndex = (modState.activeIndex + 1) % navItems.length;
            syncFocusHighlight();
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (navItems.length > 0) {
            modState.activeIndex = modState.activeIndex <= 0 ? navItems.length - 1 : modState.activeIndex - 1;
            syncFocusHighlight();
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const target = navItems[modState.activeIndex] || navItems[0];
          target?.click();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          popover?.hide?.(true);
        }
      });

      listEl?.addEventListener('click', (e) => {
        const optBtn = e.target.closest('[data-ux-mod-opt]');
        if (!optBtn) return;
        selectCatalogItem(optBtn.dataset.uxModOpt);
      });

      customBtn?.addEventListener('click', () => {
        enterCustomMode(modState.query.trim());
      });

      backCatalogBtn?.addEventListener('click', () => {
        returnToCatalog(true);
      });

      titleInput?.addEventListener('ds-input', () => {
        if (reasonErrorEl && !reasonErrorEl.hidden) {
          reasonErrorEl.textContent = '';
          reasonErrorEl.hidden = true;
        }
      });

      sideInput?.addEventListener('ds-change', () => {
        syncDeltaSign();
        if (modState.mode === 'empty' || modState.mode === 'catalog') renderCatalogList();
      });
      sideInput?.addEventListener('change', () => {
        syncDeltaSign();
        if (modState.mode === 'empty' || modState.mode === 'catalog') renderCatalogList();
      });

      if (deltaInput) {
        deltaInput.addEventListener('input', syncDeltaSign);
        deltaInput.addEventListener('ds-input', syncDeltaSign);
      }

      form?.addEventListener('submit', (e) => {
        e.preventDefault();
        const targetCase = modState.caseRef;
        if (!targetCase || targetCase.isClosed) return;

        clearErrors();
        const side = sideInput?.value === 'insured' ? 'insured' : 'counterparty';
        const details = (detailsInput?.value || '').trim() || 'Added manually during negotiation.';

        let newFactor = null;
        if (modState.mode === 'empty') {
          if (reasonErrorEl) {
            reasonErrorEl.textContent = 'Select an active adjustment.';
            reasonErrorEl.hidden = false;
          }
          return;
        } else if (modState.mode === 'catalog') {
          const item = modState.adjustmentOption;
          if (!item) return;
          const currentFactors = (targetCase.factors || []).filter((factor) => !factor.archivedUnder);
          const duplicate = currentFactors.some((factor) => (
            factor.side === side
            && (factor.adjustmentId === item.ruleId || (factor.catalogId && factor.catalogId === item.catalogId))
          ));
          if (duplicate) {
            if (reasonErrorEl) {
              reasonErrorEl.textContent = 'Adjustment already selected for this party.';
              reasonErrorEl.hidden = false;
            }
            return;
          }
          newFactor = {
            id: `f-${Date.now()}`,
            catalogId: item.catalogId || null,
            adjustmentId: item.ruleId || null,
            side,
            group: 'Adjustment',
            title: item.reason,
            category: item.category,
            exclusive: Boolean(item.exclusive),
            orGroup: item.orGroup ?? null,
            exclusionGroupName: item.groupName || '',
            trigger: item.trigger || '',
            signedPct: item.signedPct,
            rationale: details,
            delta: item.points,
            status: 'negotiating',
            note: details,
          };
        } else {
          const title = (titleInput?.value || '').trim() || 'Custom adjustment';
          const category = modState.customCategory || 'Mitigating';
          const parsedWeight = parseInt(String(deltaInput?.value ?? ''), 10);
          const rawWeight = Number.isFinite(parsedWeight) ? Math.max(0, parsedWeight) : 10;
          newFactor = {
            id: `f-${Date.now()}`,
            catalogId: null,
            adjustmentId: null,
            side,
            group: 'Adjustment',
            title,
            category,
            exclusive: false,
            orGroup: null,
            exclusionGroupName: '',
            trigger: '',
            signedPct: side === 'counterparty' ? -rawWeight : rawWeight,
            rationale: details,
            delta: rawWeight,
            status: 'negotiating',
            note: details,
          };
        }

        if (targetCase === ctx.fn.currentVideoCase?.()) {
          targetCase.factors.push(newFactor);
          popover?.hide?.(false);
          closeDialogSmooth(dlg);
          ctx.fn.refreshVideoNegotiation();
          return;
        }
        if (ctx.fn.forkDraftIfConfirmed?.(targetCase, 'Manual edit · Step 3', { invalidateFromStep: 3 }) === false) return;
        targetCase.factors.push(newFactor);
        const displayPct = getModifierDisplayPct(newFactor);
        const deltaLog = displayPct === 0 ? '0%' : `${displayPct > 0 ? '+' : ''}${displayPct}%`;
        logActivity(targetCase.id, 'NEGO', `Added ${modifierPartyLabel({ side })} adjustment: ${newFactor.title} (${deltaLog})`, 'Adjuster');
        popover?.hide?.(false);
        closeDialogSmooth(dlg);
        const primaryScrollEl = document.querySelector('.ds-detail-workspace--primary');
        const prevTop = primaryScrollEl ? primaryScrollEl.scrollTop : 0;
        ctx.fn.runWithViewTransition(() => {
          ctx.fn.renderStep3Body(targetCase, false);
          ctx.fn.renderFloatBar(targetCase);
          if (primaryScrollEl) primaryScrollEl.scrollTop = prevTop;
        });
      });
    }

    openDialogSmooth(dlg);
    requestAnimationFrame(() => {
      triggerBtn?.focus({ preventScroll: true });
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

  const openFieldReportPreview = (report) => {
    const dlg = dialogs.pdfPreview;
    if (!dlg || !report) return;
    dlg.classList.remove('ux-dialog--compact-info', 'ux-dialog--scenario', 'ux-dialog--evidence', 'ux-dialog--fixed-680', 'ux-dialog--pdf-viewer', 'ux-dialog--refs');
    dlg.classList.add('ux-dialog--fit-content');
    const titleEl = dlg.querySelector('[data-ux-pdf-title]');
    const bodyEl = dlg.querySelector('[data-ux-pdf-body]');
    if (titleEl) titleEl.textContent = report.fileName || 'Field report';
    if (bodyEl) bodyEl.innerHTML = renderFieldReportPreviewHtml(report);
    openDialogSmooth(dlg);
  };

  ctx.fn.openKniaLibraryModal = openKniaLibraryModal;
  ctx.fn.openAddModifierModal = openAddModifierModal;
  ctx.fn.openPdfPreviewModal = openPdfPreviewModal;
  ctx.fn.openFieldReportPreview = openFieldReportPreview;
  ctx.fn.openStatementChangedModal = openStatementChangedModal;
  ctx.fn.openRerunConfirmModal = openRerunConfirmModal;
}
