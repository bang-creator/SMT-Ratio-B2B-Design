import {
  esc,
  getActivityCategoryBadge,
  modifierPartyLabel,
  nowStamp,
  renderMiniSplitSvg,
  renderVideoSlotMetaHtml,
} from '../../shared/formatters.js';
import { getChartsForCase, parseRatioInsuredPct } from '../../shared/ratio-math.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';

export function registerCaseDialogs(ctx) {
  const { bridge, closeDialogSmooth, dialogs, getCase, logActivity, openDialogSmooth, store } = ctx;

  ctx.fn.wireCaseDialogs = () => {
    const closedDlg = dialogs.closedEntry;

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
      const renderManageVideosBody = () => {
        if (!body) return;
        const presentCount = c.videos.filter((x) => x.present).length;
        body.innerHTML = `
          <div class="ux-slot-grid">
            ${c.videos.map((v) => `
              <div class="ux-video-slot" data-has-file="${v.present}">
                <div class="ux-video-slot__head">
                  <div class="ux-video-slot__title-group">
                    <span class="ux-video-slot__kicker ux-num">CAM 0${v.slot}</span>
                    <span class="ux-video-slot__name">${esc(v.label)}</span>
                  </div>
                  <ds-badge pill tone="${v.present ? 'green' : 'default'}">${v.present ? 'Active' : 'Empty'}</ds-badge>
                </div>
                ${renderVideoSlotMetaHtml({
                  hasFile: v.present,
                  error: '',
                  name: v.name,
                  durationSec: v.durationSec,
                  sizeMb: v.sizeMb,
                })}
                <div class="ux-video-slot__actions">
                  <ds-button variant="secondary" size="sm" data-ux-mv-toggle="${v.slot}" ${c.isClosed ? 'disabled' : ''}>${v.present ? 'Replace' : 'Upload'}</ds-button>
                  ${v.present && presentCount > 1 ? `<ds-button variant="danger" size="sm" data-ux-mv-remove="${v.slot}" ${c.isClosed ? 'disabled' : ''}>Remove</ds-button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        `;
        body.querySelectorAll('[data-ux-mv-toggle]').forEach((b) => {
          b.addEventListener('click', () => {
            const v = c.videos.find((x) => x.slot === Number(b.dataset.uxMvToggle));
            if (!v || c.isClosed) return;
            v.present = true;
            v.name = `cam0${v.slot}_synced.mp4`;
            v.durationSec = 24;
            v.sizeMb = 36;
            logActivity(c.id, 'OTHER', `Updated video slot CAM 0${v.slot}`, 'Adjuster');
            renderManageVideosBody();
            ctx.fn.renderVideoTimeline(c);
          });
        });
        body.querySelectorAll('[data-ux-mv-remove]').forEach((b) => {
          b.addEventListener('click', () => {
            const v = c.videos.find((x) => x.slot === Number(b.dataset.uxMvRemove));
            if (!v || c.isClosed || c.videos.filter((x) => x.present).length <= 1) return;
            v.present = false;
            v.name = 'Empty slot';
            v.sizeMb = 0;
            if (ctx.fn.videoCanvasEl?.dataset.activeCam === String(v.slot)) {
              const fallbackCam = c.videos.find((x) => x.present);
              if (fallbackCam) bridge.setActiveCamera(String(fallbackCam.slot));
            }
            logActivity(c.id, 'OTHER', `Removed video slot CAM 0${v.slot}`, 'Adjuster');
            renderManageVideosBody();
            ctx.fn.renderVideoTimeline(c);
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

  const openChartCompareModal = (c) => {
    const dlg = dialogs.chartCompare;
    if (!dlg) return;
    const candidates = getChartsForCase(c).slice(0, 3);
    const body = dlg.querySelector('[data-ux-compare-body]');
    if (body) {
      body.innerHTML = `
        <div class="ds-table-wrap" tabindex="0">
          <table class="ds-table">
            <thead>
              <tr><th>Moment</th>${candidates.map((ch) => `<th>${esc(scenarioLabel(ch))} (${esc(ch.baseRatio)})</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${c.events.map((ev, rIdx) => `
                <tr>
                  <td><span class="ux-num">${esc(ev.time)}</span> · ${esc(ev.shortTag)}</td>
                  ${candidates.map((ch, cIdx) => {
                    const verdict = cIdx === 0 ? 'Supports' : (rIdx % 2 === 0 ? 'Unclear' : 'Conflicts');
                    const badge = verdict === 'Supports' ? 'green' : verdict === 'Unclear' ? 'yellow' : 'red';
                    return `<td><ds-badge pill tone="${badge}">${verdict}</ds-badge></td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    openDialogSmooth(dlg);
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
    const dlg = dialogs.pdfPreview;
    if (!dlg) return;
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

  ctx.fn.openChartCompareModal = openChartCompareModal;
  ctx.fn.openKniaLibraryModal = openKniaLibraryModal;
  ctx.fn.openAddModifierModal = openAddModifierModal;
  ctx.fn.openPdfPreviewModal = openPdfPreviewModal;
}
