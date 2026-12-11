import {
  ASK_AI_BUTTON_HTML,
  bindZeroJumpTabStage,
  clampRatioUnit,
  esc,
  getActivityCategoryBadge,
  renderScenarioPillHtml,
  renderSplitBarHtml,
} from '../../shared/formatters.js';
import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import { ARCHIVED_STAGE_OPTIONS, STAGE_META } from '../../data/constants.js';

export function registerGlobalViews(ctx) {
  const { bridge, getCase, logActivity, store } = ctx;

  let historyFilterType = 'ALL';

  let historyActorFilter = 'all';

  let historyCaseFilter = 'all';

  let historySearchQ = '';

  const renderGlobalHistoryView = () => {
    const sec = ctx.fn.viewSections.history;
    if (!sec) return;

    const actorOptions = [
      ['all', 'All actors'],
      ...Array.from(new Set(['Adjuster', 'AI VLM', 'System', ...store.activityLog.map((l) => l.actor).filter(Boolean)])).map((a) => [a, a]),
    ];
    const caseOptions = [
      ['all', 'All cases'],
      ...Array.from(new Set([...store.cases.map((c) => c.id), ...store.activityLog.map((l) => l.caseId).filter(Boolean)])).map((id) => [id, id]),
    ];

    const renderHistoryRows = () => {
      const tbodyEl = sec.querySelector('[data-ux-hist-tbody]');
      if (!tbodyEl) return;
      const filtered = store.activityLog.filter((l) =>
        (historyFilterType === 'ALL' || l.type === historyFilterType) &&
        (historyActorFilter === 'all' || l.actor === historyActorFilter) &&
        (historyCaseFilter === 'all' || l.caseId === historyCaseFilter) &&
        (!historySearchQ || `${l.caseId} ${l.action} ${l.actor} ${l.type}`.toLowerCase().includes(historySearchQ))
      );
      tbodyEl.innerHTML = filtered.length === 0
        ? `<tr class="ds-table__empty-row"><td colspan="5" class="ds-table__empty-cell">${store.activityLog.length === 0 ? 'No activity logs yet' : 'No matching activity logs'}</td></tr>`
        : filtered.map((l) => `
          <tr>
            <td class="ux-mono">${esc(l.time)}</td>
            <td><ds-button variant="ghost" size="sm" class="ux-mono ux-hist-case-link" data-ux-open-case="${esc(l.caseId)}">${esc(l.caseId)}</ds-button></td>
            <td><ds-badge pill tone="${getActivityCategoryBadge(l.type)}">${esc(l.type)}</ds-badge></td>
            <td>${esc(l.actor)}</td>
            <td>${esc(l.action)}</td>
          </tr>
        `).join('');
      tbodyEl.querySelectorAll('[data-ux-open-case]').forEach((b) => b.addEventListener('click', () => {
        ctx.fn.openCaseWorkbench(b.dataset.uxOpenCase, true);
      }));
      const resetBtn = sec.querySelector('[data-ux-hist-shell] [data-ds-filter-reset]');
      if (resetBtn) {
        resetBtn.hidden = !(historySearchQ || historyActorFilter !== 'all' || historyCaseFilter !== 'all');
      }
    };

    if (!sec.querySelector('[data-ux-hist-shell]')) {
      sec.innerHTML = `
        <header class="ds-workspace-header">
          <h1 class="ds-workspace-header__title">Activity log</h1>
          <div class="ds-workspace-header__actions">${ASK_AI_BUTTON_HTML}</div>
        </header>
        <div class="ds-filter-bar ds-workspace-toolbar" role="toolbar" aria-label="Activity log controls" data-ux-hist-shell>
          <div class="ds-filter-bar__group">
            <ds-input type="search" pill clearable value="${esc(historySearchQ)}" placeholder="Search case ID, actor, detail..." data-ux-hist-search aria-label="Filter history logs"></ds-input>

            <ds-select variant="filter" clearable data-ux-hist-actor placeholder="Actor" aria-label="Filter logs by actor"></ds-select>

            <ds-select variant="filter" clearable data-ux-hist-case placeholder="Case" aria-label="Filter logs by case"></ds-select>

            <ds-button variant="ghost" size="sm" icon-only data-ds-filter-reset aria-label="Clear all filters" title="Clear all filters" hidden>
              <ds-icon name="close" size="14"></ds-icon>
            </ds-button>
          </div>

          <div class="ds-filter-bar__actions">
            <ds-segmented size="sm" data-ux-hist-segmented value="${esc(historyFilterType)}" aria-label="Filter logs by category">
              ${['ALL', 'ANALYSIS', 'REPORT', 'NEGO', 'NOTIFY', 'CHAT', 'OTHER'].map((t) => `<button value="${t}">${t}</button>`).join('')}
            </ds-segmented>
          </div>
        </div>
        <div class="ds-table-wrap ds-workspace-table ux-tab-stage" tabindex="0" role="region" aria-label="Activity history" data-ux-hist-stage>
          <table class="ds-table" aria-label="Activity log">
            <thead><tr><th>Time</th><th>Case ID</th><th>Category</th><th>Actor</th><th>Detail</th></tr></thead>
            <tbody data-ux-hist-tbody></tbody>
          </table>
        </div>
      `;
      const histStageEl = sec.querySelector('[data-ux-hist-stage]');
      const histSeg = sec.querySelector('[data-ux-hist-segmented]');
      bindZeroJumpTabStage({
        tabsEl: histSeg,
        stageEl: histStageEl,
        scrollEl: histStageEl,
      });
      histSeg?.addEventListener('ds-change', (e) => {
        if (e.detail?.value && e.detail.value !== historyFilterType) {
          historyFilterType = e.detail.value;
          renderHistoryRows();
        }
      });
      const histSearchEl = sec.querySelector('[data-ux-hist-search]');
      const histActorEl = sec.querySelector('[data-ux-hist-actor]');
      const histCaseEl = sec.querySelector('[data-ux-hist-case]');
      histSearchEl?.addEventListener('input', (e) => {
        historySearchQ = (e.target.value || '').trim().toLowerCase();
        renderHistoryRows();
      });
      histActorEl?.addEventListener('ds-change', (e) => {
        historyActorFilter = e.detail?.value || 'all';
        renderHistoryRows();
      });
      histCaseEl?.addEventListener('ds-change', (e) => {
        historyCaseFilter = e.detail?.value || 'all';
        renderHistoryRows();
      });
      sec.querySelector('[data-ux-hist-shell] [data-ds-filter-reset]')?.addEventListener('click', () => {
        historySearchQ = '';
        historyActorFilter = 'all';
        historyCaseFilter = 'all';
        if (histSearchEl) histSearchEl.value = '';
        if (histActorEl) histActorEl.value = '';
        if (histCaseEl) histCaseEl.value = '';
        queueMicrotask(renderHistoryRows);
      });
    } else {
      const searchEl = sec.querySelector('[data-ux-hist-search]');
      if (searchEl && document.activeElement !== searchEl && searchEl.value !== historySearchQ) {
        searchEl.value = historySearchQ;
      }
    }

    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-hist-actor]'), actorOptions, historyActorFilter);
    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-hist-case]'), caseOptions, historyCaseFilter);
    renderHistoryRows();
    bridge.syncAgentTriggers?.();
  };

  let archivedSearchQ = '';

  let archivedStageFilter = 'all';

  let archivedScenarioFilter = 'all';

  let archivedViewMode = 'list';

  const ARCHIVED_SCENARIO_OPTIONS = [
    ['all', 'All scenarios'],
    ['pending', 'Pending'],
    ...KNIA_CHART_CATALOG.map((ch) => [ch.code, scenarioLabel(ch)]),
  ];

  const renderArchivedView = () => {
    const sec = ctx.fn.viewSections.archived;
    if (!sec) return;

    if (!sec.querySelector('[data-ux-arch-shell]')) {
      sec.innerHTML = `
        <header class="ds-workspace-header">
          <h1 class="ds-workspace-header__title">Archived cases</h1>
          <div class="ds-workspace-header__actions">${ASK_AI_BUTTON_HTML}</div>
        </header>
        <div class="ds-filter-bar ds-workspace-toolbar" role="toolbar" aria-label="Archived cases controls" data-ux-arch-shell>
          <div class="ds-filter-bar__group">
            <ds-input type="search" pill clearable data-ux-arch-search placeholder="Search archived cases..." aria-label="Search archived cases"></ds-input>

            <ds-select variant="filter" clearable data-ux-arch-stage placeholder="Stage" aria-label="Filter archived cases by stage"></ds-select>

            <ds-select variant="filter" clearable searchable search-placeholder="Search scenarios..." data-ux-arch-scenario placeholder="Scenario" aria-label="Filter archived cases by scenario"></ds-select>

            <ds-button variant="ghost" size="sm" icon-only data-ds-filter-reset aria-label="Clear all filters" title="Clear all filters" hidden>
              <ds-icon name="close" size="14"></ds-icon>
            </ds-button>
          </div>

          <div class="ds-filter-bar__actions">
            <ds-segmented class="ux-case-view-tabs" data-ux-arch-view value="${esc(archivedViewMode)}" aria-label="Archived cases display mode">
              <button value="list" data-icon="list-view" aria-label="List view" title="List view"></button>
              <button value="grid" data-icon="grid-view" aria-label="Grid view" title="Grid view"></button>
            </ds-segmented>
          </div>
        </div>

        <div class="ds-table-wrap ds-workspace-table" tabindex="0" role="region" aria-label="Archived cases table">
          <table class="ds-table" data-ux-arch-table aria-label="Archived cases">
            <thead>
              <tr>
                <th>Case ID</th>
                <th>License plate</th>
                <th>Stage</th>
                <th>Accident scenario</th>
                <th>Base ratio</th>
                <th class="ds-table__col-actions"></th>
              </tr>
            </thead>
            <tbody data-ux-arch-tbody>
              <tr class="ds-table__empty-row" data-ux-arch-empty hidden>
                <td colspan="6" class="ds-table__empty-cell">No archived cases</td>
              </tr>
            </tbody>
          </table>
          <div class="ux-case-grid" data-ux-arch-grid hidden></div>
          <div class="ux-case-grid-empty" data-ux-arch-grid-empty hidden>No archived cases</div>
        </div>
      `;

      const archSearchEl = sec.querySelector('[data-ux-arch-search]');
      const archStageEl = sec.querySelector('[data-ux-arch-stage]');
      const archScenarioEl = sec.querySelector('[data-ux-arch-scenario]');
      const archViewEl = sec.querySelector('[data-ux-arch-view]');
      ctx.fn.setFilterSelectOptions(archStageEl, ARCHIVED_STAGE_OPTIONS, archivedStageFilter);
      ctx.fn.setFilterSelectOptions(archScenarioEl, ARCHIVED_SCENARIO_OPTIONS, archivedScenarioFilter);

      archSearchEl?.addEventListener('input', (e) => {
        archivedSearchQ = (e.target.value || '').trim().toLowerCase();
        renderArchivedView();
      });
      archStageEl?.addEventListener('ds-change', (e) => {
        archivedStageFilter = e.detail?.value || 'all';
        renderArchivedView();
      });
      archScenarioEl?.addEventListener('ds-change', (e) => {
        archivedScenarioFilter = e.detail?.value || 'all';
        renderArchivedView();
      });
      sec.querySelector('[data-ux-arch-shell] [data-ds-filter-reset]')?.addEventListener('click', () => {
        archivedSearchQ = '';
        archivedStageFilter = 'all';
        archivedScenarioFilter = 'all';
        if (archSearchEl) archSearchEl.value = '';
        if (archStageEl) archStageEl.value = '';
        if (archScenarioEl) archScenarioEl.value = '';
        queueMicrotask(renderArchivedView);
      });
      archViewEl?.addEventListener('ds-change', (e) => {
        archivedViewMode = e.detail?.value === 'grid' ? 'grid' : 'list';
        renderArchivedView();
      });
    }

    const archResetBtn = sec.querySelector('[data-ux-arch-shell] [data-ds-filter-reset]');
    if (archResetBtn) {
      archResetBtn.hidden = !(archivedSearchQ || archivedStageFilter !== 'all' || archivedScenarioFilter !== 'all');
    }

    const tbodyEl = sec.querySelector('[data-ux-arch-tbody]');
    const tableEl = sec.querySelector('[data-ux-arch-table]');
    const emptyRowEl = sec.querySelector('[data-ux-arch-empty]');
    const gridEl = sec.querySelector('[data-ux-arch-grid]');
    const gridEmptyEl = sec.querySelector('[data-ux-arch-grid-empty]');
    if (!tbodyEl || !tableEl || !gridEl) return;

    tbodyEl.querySelectorAll('tr[data-arch-row]').forEach((r) => r.remove());

    const isGrid = archivedViewMode === 'grid';
    tableEl.hidden = isGrid;
    gridEl.hidden = !isGrid;

    const allArchived = store.cases.filter((c) => c.archived);
    const filtered = allArchived.filter((c) => {
      const stageInfo = STAGE_META[c.stage] || STAGE_META.pending_chart;
      const scenarioTitle = ctx.fn.getCaseScenarioTitle(c);
      const matchesStage = archivedStageFilter === 'all' || c.stage === archivedStageFilter || String(stageInfo.step) === archivedStageFilter;
      const matchesScenario = archivedScenarioFilter === 'all' || (c.selectedChart || 'pending') === archivedScenarioFilter;
      const haystack = `${c.id} ${c.plate} ${c.scenario || ''} ${c.selectedChart || ''} ${scenarioTitle} ${stageInfo.label} ${c.baseRatio}`.toLowerCase();
      const matchesSearch = !archivedSearchQ || haystack.includes(archivedSearchQ);
      return matchesStage && matchesScenario && matchesSearch;
    });

    const restoreBtnHtml = (caseId) => `
      <ds-button variant="ghost" size="sm" icon-only data-ux-restore="${esc(caseId)}" aria-label="Restore ${esc(caseId)}" title="Restore">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
      </ds-button>
    `;
    const cardRestoreBtnHtml = (caseId) => `
      <ds-button variant="ghost" size="sm" icon-only class="ux-case-grid-card__action" data-ux-restore="${esc(caseId)}" aria-label="Restore ${esc(caseId)}" title="Restore">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
      </ds-button>
    `;

    const gridCardsHtml = [];
    filtered.forEach((c, idx) => {
      const stageInfo = STAGE_META[c.stage] || STAGE_META.pending_chart;
      const scenarioTitle = ctx.fn.getCaseScenarioTitle(c);
      const thumbSrc = c.thumb || `./assets/video-thumbs/cam-0${(idx % 4) + 1}.jpg`;
      const tr = document.createElement('tr');
      tr.dataset.archRow = '';
      tr.dataset.caseId = c.id;
      tr.tabIndex = 0;
      tr.innerHTML = `
        <td>
          <div class="ux-case-id-cell">
            <span class="ux-case-row-thumb" aria-hidden="true">
              <img class="ux-case-row-thumb__img" src="${esc(thumbSrc)}" alt="" decoding="async" />
            </span>
            <code>${esc(c.id)}</code>
          </div>
        </td>
        <td>${esc(c.plate)}</td>
        <td><ds-badge pill tone="${stageInfo.badge}">${esc(stageInfo.label)}</ds-badge></td>
        <td>
          <div class="ux-case-scenario-cell">
            ${renderScenarioPillHtml(c)}
            <ds-tooltip class="ux-case-scenario-title-tooltip" when-truncated text="${esc(scenarioTitle)}" tabindex="0" aria-label="${esc(scenarioTitle)}">
              <span class="ux-case-scenario-cell__title">${esc(scenarioTitle)}</span>
            </ds-tooltip>
          </div>
        </td>
        <td>
          <div class="ds-ratio-cell">
            ${renderSplitBarHtml({
              cls: 'ds-progress-bar ux-ratio-bar--sm ux-ratio-bar--neutral',
              role: 'progressbar',
              ariaLabel: `Base ratio ${c.baseRatio}`,
              valuenow: c.baseInsuredPct,
            })}
            <span class="ds-ratio-cell__value">${esc(c.baseRatio)}</span>
          </div>
        </td>
        <td class="ds-table__col-actions">${restoreBtnHtml(c.id)}</td>
      `;
      tr.querySelector('.ux-ratio-bar')?.style.setProperty('--ratio-a', String(clampRatioUnit(c.baseInsuredPct)));
      tbodyEl.insertBefore(tr, emptyRowEl || null);

      gridCardsHtml.push(ctx.fn.renderCaseGridCardHtml({
        c,
        thumbSrc,
        stageInfo,
        actionBtnHtml: cardRestoreBtnHtml(c.id),
        cardAttr: 'data-arch-card',
        includeFilters: false,
      }));
    });

    gridEl.innerHTML = gridCardsHtml.join('');
    gridEl.querySelectorAll('.ux-ratio-bar').forEach((barEl) => {
      barEl.style.setProperty('--ratio-a', String(clampRatioUnit(barEl.getAttribute('aria-valuenow'))));
    });

    const emptyLabel = allArchived.length === 0 ? 'No archived cases' : 'No matching archived cases';
    if (emptyRowEl) {
      const emptyCell = emptyRowEl.querySelector('.ds-table__empty-cell');
      if (emptyCell) emptyCell.textContent = emptyLabel;
      emptyRowEl.hidden = isGrid || filtered.length > 0;
    }
    if (gridEmptyEl) {
      gridEmptyEl.textContent = emptyLabel;
      gridEmptyEl.hidden = !isGrid || filtered.length > 0;
    }

    sec.querySelectorAll('[data-ux-restore]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const c = getCase(btn.dataset.uxRestore);
        if (!c) return;
        c.archived = false;
        logActivity(c.id, 'OTHER', 'Restored case from Archive', 'Adjuster');
        ctx.fn.renderCaseQueueRows();
        renderArchivedView();
      });
    });

    sec.querySelectorAll('tr[data-arch-row], [data-arch-card]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('button, ds-button, ds-badge, ds-tooltip, a, input, select, textarea, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, label, [role="tooltip"], .ux-case-knia-pill')) return;
        if (el.dataset.caseId) ctx.fn.openCaseWorkbench(el.dataset.caseId, true);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target.closest('button, ds-button, ds-badge, ds-tooltip, a, input, select, textarea, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, label, [role="tooltip"], .ux-case-knia-pill')) return;
        e.preventDefault();
        if (el.dataset.caseId) ctx.fn.openCaseWorkbench(el.dataset.caseId, true);
      });
    });
    bridge.syncAgentTriggers?.();
  };

  const renderRuleManagementView = () => {
    const sec = ctx.fn.viewSections['rule-management'];
    if (!sec) return;
    sec.innerHTML = `
      <header class="ds-workspace-header">
        <h1 class="ds-workspace-header__title">Rule Management</h1>
        <div class="ds-workspace-header__actions">${ASK_AI_BUTTON_HTML}</div>
      </header>
      <div class="ux-view-scroll">
        <div class="ux-page-container">
          <div class="ux-empty-card">
            <div class="ds-platform-empty">
              <div class="ds-platform-empty__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none"><path d="M7.99908 22V22.75H8.30974L8.52941 22.5303L7.99908 22ZM21.9991 8L22.5294 8.53033C22.8223 8.23744 22.8223 7.76256 22.5294 7.46967L21.9991 8ZM2 16L1.46965 15.4697L1.25 15.6894V16H2ZM15.9991 2L16.5294 1.46967C16.3888 1.32901 16.198 1.25 15.9991 1.25C15.8001 1.25 15.6094 1.32903 15.4687 1.46969L15.9991 2ZM2 22H1.25V22.75H2V22ZM8.52941 22.5303L22.5294 8.53033L21.4687 7.46967L7.46875 21.4697L8.52941 22.5303ZM2.53035 16.5303L16.5294 2.53031L15.4687 1.46969L1.46965 15.4697L2.53035 16.5303ZM15.4687 2.53033L21.4687 8.53033L22.5294 7.46967L16.5294 1.46967L15.4687 2.53033ZM7.99908 21.25H2V22.75H7.99908V21.25ZM2.75 22V16H1.25V22H2.75Z" fill="currentColor"/><path d="M12 6L18 12" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M13 22L22 22" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
              </div>
              <strong>No rule data yet</strong>
              <p>Rule governance tables, divergence reviews, and proposals will appear here once datasets are connected.</p>
            </div>
          </div>
        </div>
      </div>
    `;
    bridge.syncAgentTriggers?.();
  };

  ctx.fn.renderGlobalHistoryView = renderGlobalHistoryView;
  ctx.fn.renderArchivedView = renderArchivedView;
  ctx.fn.renderRuleManagementView = renderRuleManagementView;
}
